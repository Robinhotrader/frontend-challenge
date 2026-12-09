import { toSocketIo } from "@mswjs/socket.io-binding"
import { http, HttpResponse, ws } from "msw"
import type { CartLine, Collector, MockDatabase, MockUser, Nft, NftCategory, NetworkName, Order, Wallet } from "@/lib/types"
import { hashPassword } from "@/mocks/seed"
import { readMockDatabase, resetMockDatabase, updateMockDatabase } from "@/mocks/store"

const ETH = 10n ** 18n
const NETWORK_FEE = "0.002"
const websocketEndpoint =
  typeof location !== "undefined"
    ? new URL("/api/socket.io/", location.origin).toString()
    : "ws://localhost/api/socket.io/"
const socketLink = ws.link(websocketEndpoint)
const activeSockets = new Map<ReturnType<typeof toSocketIo>, string>()

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function toUnits(value: string): bigint {
  const [whole, fraction = ""] = value.split(".")
  return BigInt(whole || "0") * ETH + BigInt(fraction.padEnd(18, "0").slice(0, 18) || "0")
}

function fromUnits(value: bigint): string {
  const whole = value / ETH
  const fraction = (value % ETH).toString().padStart(18, "0").slice(0, 4).replace(/0+$/, "")
  return fraction ? `${whole}.${fraction}` : `${whole}.0`
}

function getOwner(request: Request, database: MockDatabase): string {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  const session = token ? database.sessions[token] : undefined
  if (session && Date.parse(session.expiresAt) > Date.now()) return session.userId
  return request.headers.get("x-kurio-visitor") || "guest"
}

function getUser(request: Request, database: MockDatabase) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  const session = token ? database.sessions[token] : undefined
  if (!session || Date.parse(session.expiresAt) <= Date.now()) return undefined
  return database.users[session.userId]
}

function publicUser(user: MockUser): Collector {
  return { id: user.id, name: user.name, email: user.email, avatar: user.avatar }
}

function ownsOrder(order: Order, user: Collector): boolean {
  if (order.ownerId) return order.ownerId === user.id
  return order.customerEmail.trim().toLowerCase() === user.email.toLowerCase()
}

function unauthorized() {
  return HttpResponse.json({ code: "UNAUTHENTICATED", message: "Entre para continuar." }, { status: 401 })
}

function calculateCart(database: MockDatabase, owner: string) {
  const cart = database.carts[owner] ?? { items: [], couponCode: null, version: 1 }
  const items = cart.items.flatMap((line) => {
    const nft = database.nfts.find((entry) => entry.id === line.nftId)
    if (!nft) return []
    return [{ ...line, nft, lineTotalEth: fromUnits(toUnits(nft.priceEth) * BigInt(line.quantity)) }]
  })
  const subtotal = items.reduce((sum, item) => sum + toUnits(item.nft.priceEth) * BigInt(item.quantity), 0n)
  const discountRate = cart.couponCode === "JUNGLE10" ? 10n : cart.couponCode === "WELCOME5" ? 5n : 0n
  const discount = (subtotal * discountRate) / 100n
  const fee = items.length ? toUnits(NETWORK_FEE) : 0n
  return {
    items,
    subtotalEth: fromUnits(subtotal),
    discountEth: fromUnits(discount),
    networkFeeEth: fromUnits(fee),
    totalEth: fromUnits(subtotal - discount + fee),
    couponCode: cart.couponCode,
    version: cart.version,
  }
}

function sortNfts(items: Nft[], sort: string) {
  const output = [...items]
  if (sort === "price-asc") output.sort((a, b) => toUnits(a.priceEth) < toUnits(b.priceEth) ? -1 : 1)
  else if (sort === "price-desc") output.sort((a, b) => toUnits(a.priceEth) > toUnits(b.priceEth) ? -1 : 1)
  else if (sort === "popular") output.sort((a, b) => b.trendScore - a.trendScore)
  else output.sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt))
  return output
}

function scheduleOrderUpdate(orderId: string, ownerId: string, status: "confirmed" | "rejected") {
  setTimeout(() => {
    void updateMockDatabase((database) => {
      const order = database.orders[orderId]
      if (!order || order.status !== "pending") return database
      const updated: Order = {
        ...order,
        status,
        transactionReference: status === "confirmed" ? `0xKURIO${order.id.slice(-6).toUpperCase()}` : "PAYMENT_DECLINED",
        version: order.version + 1,
      }
      database.orders[orderId] = updated
      if (status === "confirmed") {
        const cart = database.carts[ownerId]
        if (cart) {
          for (const purchased of order.items) {
            const line = cart.items.find((entry) => entry.nftId === purchased.nftId)
            if (!line) continue
            line.quantity -= purchased.quantity
            if (line.quantity <= 0) cart.items = cart.items.filter((entry) => entry.nftId !== purchased.nftId)
          }
          cart.version += 1
        }
      }
      database.version += 1
      for (const [socket, socketOwner] of activeSockets) {
        if (socketOwner === ownerId) socket.client.emit("order.updated", updated)
      }
      return database
    })
  }, 450)
}

function broadcastNftUpdate(nft: Nft) {
  for (const socket of activeSockets.keys()) socket.client.emit("nft.updated", nft)
}

export const handlers = [
  http.get("/api/session", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    return user ? HttpResponse.json({ user: publicUser(user) }) : unauthorized()
  }),

  http.post("/api/auth/login", async ({ request }) => {
    const body = (await request.json()) as { email?: string; password?: string }
    const database = await readMockDatabase()
    const email = body.email?.trim().toLowerCase() ?? ""
    const user = Object.values(database.users).find((entry) => entry.email.toLowerCase() === email)
    const valid = user && body.password && (await hashPassword(body.password)) === user.passwordHash
    if (!valid || !user) {
      return HttpResponse.json({ code: "INVALID_CREDENTIALS", message: "E-mail ou senha inválidos." }, { status: 401 })
    }
    const token = `session-${user.id}-${crypto.randomUUID()}`
    const guestId = request.headers.get("x-kurio-visitor") || "guest"
    await updateMockDatabase((state) => {
      state.sessions[token] = { userId: user.id, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString() }
      const guestCart = state.carts[guestId]?.items ?? []
      const userCart = state.carts[user.id] ?? { items: [], couponCode: null, version: 1 }
      for (const item of guestCart) {
        const existing = userCart.items.find((line) => line.nftId === item.nftId)
        if (existing) existing.quantity = Math.min(existing.quantity + item.quantity, 99)
        else userCart.items.push(item)
      }
      userCart.version += 1
      state.carts[user.id] = userCart
      state.carts[guestId] = { items: [], couponCode: null, version: userCart.version }
      return state
    })
    return HttpResponse.json({ accessToken: token, user: publicUser(user) })
  }),

  http.post("/api/auth/register", async ({ request }) => {
    const body = (await request.json()) as { name?: string; email?: string; password?: string }
    const name = body.name?.trim() ?? ""
    const email = body.email?.trim().toLowerCase() ?? ""
    const password = body.password ?? ""
    if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
      return HttpResponse.json({ code: "VALIDATION_ERROR", message: "Confira nome, e-mail e senha (mínimo 8 caracteres)." }, { status: 422 })
    }
    const database = await readMockDatabase()
    if (Object.values(database.users).some((user) => user.email.toLowerCase() === email)) {
      return HttpResponse.json({ code: "EMAIL_CONFLICT", message: "Este e-mail já tem uma conta." }, { status: 409 })
    }
    const id = `user-${crypto.randomUUID()}`
    const user = { id, name, email, avatar: name.slice(0, 2).toUpperCase(), passwordHash: await hashPassword(password) }
    await updateMockDatabase((state) => {
      state.users[id] = user
      state.favorites[id] = []
      state.carts[id] = { items: [], couponCode: null, version: 1 }
      state.wallets[id] = []
      return state
    })
    return HttpResponse.json({ user: publicUser(user) }, { status: 201 })
  }),

  http.post("/api/auth/logout", async ({ request }) => {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    if (token) await updateMockDatabase((database) => {
      delete database.sessions[token]
      return database
    })
    return new HttpResponse(null, { status: 204 })
  }),

  http.get("/api/nfts", async ({ request }) => {
    const database = await readMockDatabase()
    const categoryCounts = database.nfts.reduce<Partial<Record<NftCategory, number>>>((counts, nft) => {
      counts[nft.category] = (counts[nft.category] ?? 0) + 1
      return counts
    }, {})
    const networkCounts = database.nfts.reduce<Partial<Record<NetworkName, number>>>((counts, nft) => {
      counts[nft.network] = (counts[nft.network] ?? 0) + 1
      return counts
    }, {})
    const facets = { categoryCounts, networkCounts }
    const url = new URL(request.url)
    const query = url.searchParams.get("q")?.trim().toLowerCase() ?? ""
    const category = url.searchParams.get("category") ?? ""
    const network = url.searchParams.get("network") ?? ""
    const view = url.searchParams.get("view") ?? "all"
    const sort = url.searchParams.get("sort") ?? "recent"
    const minEth = url.searchParams.get("minEth") ?? ""
    const maxEth = url.searchParams.get("maxEth") ?? ""
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1)
    const pageSize = 9
    if (database.scenario === "network-error") return HttpResponse.error()
    if (database.scenario === "slow") await delay(1_200)
    if (database.scenario === "out-of-order") await delay(query === "lag" ? 1_200 : 60)
    if (database.scenario === "empty-results") return HttpResponse.json({ items: [], total: 0, page, pageSize, pageCount: 1, ...facets })
    const newListingsCutoff = Date.now() - 14 * 24 * 60 * 60 * 1000
    const matching = sortNfts(database.nfts.filter((nft) => {
      const matchesQuery = !query || `${nft.name} ${nft.creator}`.toLowerCase().includes(query)
      return matchesQuery && (!category || nft.category === category) && (!network || nft.network === network)
        && (view !== "new" || Date.parse(nft.listedAt) >= newListingsCutoff)
        && (!minEth || toUnits(nft.priceEth) >= toUnits(minEth))
        && (!maxEth || toUnits(nft.priceEth) <= toUnits(maxEth))
    }), view === "trending" ? "popular" : sort)
    const start = (page - 1) * pageSize
    return HttpResponse.json({ items: matching.slice(start, start + pageSize), total: matching.length, page, pageSize, pageCount: Math.max(1, Math.ceil(matching.length / pageSize)), ...facets })
  }),

  http.get("/api/nfts/:id", async ({ params }) => {
    const database = await readMockDatabase()
    if (database.scenario === "network-error") return HttpResponse.error()
    if (database.scenario === "slow") await delay(1_200)
    const nft = database.nfts.find((entry) => entry.id === params.id)
    return nft ? HttpResponse.json({ nft }) : HttpResponse.json({ code: "NOT_FOUND", message: "NFT não encontrado." }, { status: 404 })
  }),

  http.get("/api/favorites", async ({ request }) => {
    const database = await readMockDatabase()
    if (database.scenario === "network-error" || database.scenario === "favorites-error") return HttpResponse.error()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    return HttpResponse.json({ ids: database.favorites[user.id] ?? [] })
  }),

  http.post("/api/favorites/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    if (database.scenario === "favorites-error") await delay(1_200)
    if (database.scenario === "network-error" || database.scenario === "favorites-error") return HttpResponse.error()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    if (!database.nfts.some((nft) => nft.id === params.id)) return HttpResponse.json({ code: "NOT_FOUND" }, { status: 404 })
    const updated = await updateMockDatabase((state) => {
      const favorites = state.favorites[user.id] ?? []
      state.favorites[user.id] = favorites.includes(String(params.id)) ? favorites : [...favorites, String(params.id)]
      return state
    })
    return HttpResponse.json({ ids: updated.favorites[user.id] })
  }),

  http.delete("/api/favorites/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    if (database.scenario === "network-error" || database.scenario === "favorites-error") return HttpResponse.error()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const updated = await updateMockDatabase((state) => {
      state.favorites[user.id] = (state.favorites[user.id] ?? []).filter((id) => id !== params.id)
      return state
    })
    return HttpResponse.json({ ids: updated.favorites[user.id] })
  }),

  http.get("/api/cart", async ({ request }) => {
    const database = await readMockDatabase()
    if (database.scenario === "network-error") return HttpResponse.error()
    if (database.scenario === "slow") await delay(900)
    return HttpResponse.json(calculateCart(database, getOwner(request, database)))
  }),

  http.post("/api/cart/items", async ({ request }) => {
    const body = (await request.json()) as { nftId?: string; quantity?: number }
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const nft = database.nfts.find((entry) => entry.id === body.nftId)
    if (!nft) return HttpResponse.json({ code: "NOT_FOUND", message: "NFT não encontrado." }, { status: 404 })
    const quantity = Math.max(1, Math.floor(body.quantity ?? 1))
    const current = database.carts[owner]?.items.find((line) => line.nftId === nft.id)?.quantity ?? 0
    if (current + quantity > nft.available) return HttpResponse.json({ code: "OUT_OF_STOCK", message: "A edição disponível não comporta essa quantidade." }, { status: 409 })
    const updated = await updateMockDatabase((state) => {
      const cart = state.carts[owner] ?? { items: [], couponCode: null, version: 1 }
      const existing = cart.items.find((line) => line.nftId === nft.id)
      if (existing) existing.quantity += quantity
      else cart.items.push({ nftId: nft.id, quantity })
      cart.version += 1
      state.carts[owner] = cart
      return state
    })
    return HttpResponse.json(calculateCart(updated, owner), { status: 201 })
  }),

  http.patch("/api/cart/items/:id", async ({ request, params }) => {
    const body = (await request.json()) as { quantity?: number }
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const nft = database.nfts.find((entry) => entry.id === params.id)
    const quantity = Math.floor(body.quantity ?? 0)
    if (!nft || quantity < 1 || quantity > nft.available) return HttpResponse.json({ code: "INVALID_QUANTITY", message: "Quantidade indisponível." }, { status: 409 })
    const updated = await updateMockDatabase((state) => {
      const cart = state.carts[owner] ?? { items: [], couponCode: null, version: 1 }
      const line = cart.items.find((entry) => entry.nftId === params.id)
      if (line) line.quantity = quantity
      cart.version += 1
      state.carts[owner] = cart
      return state
    })
    return HttpResponse.json(calculateCart(updated, owner))
  }),

  http.delete("/api/cart/items/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const updated = await updateMockDatabase((state) => {
      const cart = state.carts[owner] ?? { items: [], couponCode: null, version: 1 }
      cart.items = cart.items.filter((line) => line.nftId !== params.id)
      cart.version += 1
      state.carts[owner] = cart
      return state
    })
    return HttpResponse.json(calculateCart(updated, owner))
  }),

  http.post("/api/cart/coupon", async ({ request }) => {
    const body = (await request.json()) as { code?: string }
    const code = body.code?.trim().toUpperCase() ?? ""
    if (!(["JUNGLE10", "WELCOME5"] as string[]).includes(code)) return HttpResponse.json({ code: "COUPON_INVALID", message: "Cupom inválido ou expirado." }, { status: 422 })
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const updated = await updateMockDatabase((state) => {
      const cart = state.carts[owner] ?? { items: [], couponCode: null, version: 1 }
      cart.couponCode = code
      cart.version += 1
      state.carts[owner] = cart
      return state
    })
    return HttpResponse.json(calculateCart(updated, owner))
  }),

  http.delete("/api/cart/coupon", async ({ request }) => {
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const updated = await updateMockDatabase((state) => {
      const cart = state.carts[owner] ?? { items: [], couponCode: null, version: 1 }
      cart.couponCode = null
      cart.version += 1
      state.carts[owner] = cart
      return state
    })
    return HttpResponse.json(calculateCart(updated, owner))
  }),

  http.post("/api/checkout/quote", async ({ request }) => {
    const body = (await request.json()) as { couponCode?: string | null; items?: CartLine[] }
    const database = await readMockDatabase()
    const owner = getOwner(request, database)
    const current = calculateCart(database, owner)
    const cartItems = body.items ?? current.items.map(({ nftId, quantity }) => ({ nftId, quantity }))
    const changedItems = cartItems.map((line) => ({ ...line, nft: database.nfts.find((nft) => nft.id === line.nftId) })).filter((line) => line.nft)
    const unavailable = changedItems.find((line) => line.quantity > line.nft!.available)
    if (unavailable) return HttpResponse.json({ code: "OUT_OF_STOCK", message: `${unavailable.nft!.name} não tem mais unidades suficientes. Atualize o carrinho antes de pagar.` }, { status: 409 })
    const subtotal = changedItems.reduce((sum, line) => sum + toUnits(line.nft!.priceEth) * BigInt(line.quantity), 0n)
    const coupon = (body.couponCode ?? current.couponCode ?? "").toUpperCase()
    if (coupon && !(["JUNGLE10", "WELCOME5"] as string[]).includes(coupon)) return HttpResponse.json({ code: "COUPON_INVALID", message: "Cupom inválido." }, { status: 422 })
    const rate = coupon === "JUNGLE10" ? 10n : coupon === "WELCOME5" ? 5n : 0n
    const discount = subtotal * rate / 100n
    const fee = changedItems.length ? toUnits(NETWORK_FEE) : 0n
    if (database.scenario === "price-changed") {
      const changed = await updateMockDatabase((state) => {
        state.scenario = "success"
        state.version += 1
        return state
      })
      return HttpResponse.json({ code: "QUOTE_CHANGED", message: "O preço mudou. Revise o novo total antes de confirmar.", version: changed.version }, { status: 409 })
    }
    return HttpResponse.json({
      subtotalEth: fromUnits(subtotal),
      discountEth: fromUnits(discount),
      networkFeeEth: fromUnits(fee),
      totalEth: fromUnits(subtotal - discount + fee),
      couponCode: coupon || null,
      version: database.version,
      expiresAt: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
    })
  }),

  http.get("/api/orders", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    if (database.scenario === "network-error") return HttpResponse.error()
    const orders = Object.values(database.orders)
      .filter((order) => ownsOrder(order, user))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return HttpResponse.json({ orders })
  }),

  http.post("/api/orders", async ({ request }) => {
    const user = getUser(request, await readMockDatabase())
    if (!user) return unauthorized()
    const body = (await request.json()) as { walletId?: string; network?: NetworkName; customerName?: string; email?: string }
    const idempotencyKey = request.headers.get("idempotency-key")
    if (!idempotencyKey) return HttpResponse.json({ code: "IDEMPOTENCY_KEY_REQUIRED" }, { status: 400 })
    const database = await readMockDatabase()
    const wallet = (database.wallets[user.id] ?? []).find((entry) => entry.id === body.walletId)
    if (!wallet || wallet.network !== body.network) return HttpResponse.json({ code: "WALLET_INVALID", message: "Selecione uma carteira válida para essa rede." }, { status: 422 })
    const cart = calculateCart(database, user.id)
    if (!cart.items.length) return HttpResponse.json({ code: "CART_EMPTY", message: "Seu carrinho está vazio." }, { status: 422 })
    const signature = JSON.stringify({ walletId: body.walletId, network: body.network, items: cart.items.map(({ nftId, quantity }) => [nftId, quantity]) })
    const existing = database.idempotency[idempotencyKey]
    if (existing) {
      if (existing.payload !== signature) return HttpResponse.json({ code: "IDEMPOTENCY_CONFLICT", message: "Esta chave já foi usada para outro pedido." }, { status: 409 })
      const recoveredOrder = database.orders[existing.orderId]
      if (recoveredOrder?.status === "pending" && database.scenario !== "timeout") scheduleOrderUpdate(existing.orderId, user.id, database.scenario === "payment-rejected" ? "rejected" : "confirmed")
      return HttpResponse.json({ order: recoveredOrder, recovered: true })
    }
    const scenario = database.scenario
    const orderId = `order-${crypto.randomUUID()}`
    const order: Order = {
      id: orderId,
      ownerId: user.id,
      status: "pending",
      transactionReference: "",
      items: cart.items.map(({ nftId, quantity, nft, lineTotalEth }) => ({ nftId, quantity, name: nft.name, priceEth: nft.priceEth, lineTotalEth })),
      subtotalEth: cart.subtotalEth,
      discountEth: cart.discountEth,
      networkFeeEth: cart.networkFeeEth,
      totalEth: cart.totalEth,
      walletAddress: wallet.address,
      network: wallet.network,
      customerName: body.customerName?.trim() || user.name,
      customerEmail: body.email?.trim() || user.email,
      createdAt: new Date().toISOString(),
      version: 1,
    }
    await updateMockDatabase((state) => {
      state.orders[orderId] = order
      state.idempotency[idempotencyKey] = { orderId, payload: signature }
      state.version += 1
      return state
    })
    if (scenario !== "timeout") scheduleOrderUpdate(orderId, user.id, scenario === "payment-rejected" ? "rejected" : "confirmed")
    if (scenario === "timeout") return HttpResponse.json({ code: "TIMEOUT", message: "A resposta atrasou. Recupere pelo mesmo identificador para evitar compra duplicada." }, { status: 504 })
    return HttpResponse.json({ order, recovered: false }, { status: 202 })
  }),

  http.get("/api/orders/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const order = database.orders[String(params.id)]
    return order && ownsOrder(order, user)
      ? HttpResponse.json({ order })
      : HttpResponse.json({ code: "NOT_FOUND", message: "Pedido não encontrado." }, { status: 404 })
  }),

  http.get("/api/profile", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    return user ? HttpResponse.json({ user: publicUser(user) }) : unauthorized()
  }),

  http.patch("/api/profile", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const body = (await request.json()) as { name?: string; email?: string; avatar?: string }
    const name = body.name?.trim() ?? user.name
    const email = body.email?.trim().toLowerCase() ?? user.email
    if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) return HttpResponse.json({ code: "VALIDATION_ERROR", message: "Nome ou e-mail inválido." }, { status: 422 })
    if (Object.values(database.users).some((entry) => entry.id !== user.id && entry.email.toLowerCase() === email)) return HttpResponse.json({ code: "EMAIL_CONFLICT", message: "Este e-mail já está em uso." }, { status: 409 })
    const updated = await updateMockDatabase((state) => {
      state.users[user.id] = { ...state.users[user.id], name, email, avatar: body.avatar?.slice(0, 2).toUpperCase() || name.slice(0, 2).toUpperCase() }
      return state
    })
    return HttpResponse.json({ user: publicUser(updated.users[user.id]) })
  }),

  http.patch("/api/profile/password", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const body = (await request.json()) as { currentPassword?: string; newPassword?: string }
    if ((await hashPassword(body.currentPassword ?? "")) !== user.passwordHash) return HttpResponse.json({ code: "PASSWORD_INVALID", message: "A senha atual não confere." }, { status: 422 })
    if ((body.newPassword ?? "").length < 8) return HttpResponse.json({ code: "VALIDATION_ERROR", message: "A nova senha precisa ter pelo menos 8 caracteres." }, { status: 422 })
    const newPasswordHash = await hashPassword(body.newPassword ?? "")
    await updateMockDatabase((state) => {
      state.users[user.id].passwordHash = newPasswordHash
      return state
    })
    return HttpResponse.json({ changed: true })
  }),

  http.get("/api/wallets", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    return user ? HttpResponse.json({ wallets: database.wallets[user.id] ?? [] }) : unauthorized()
  }),

  http.post("/api/wallets", async ({ request }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const body = (await request.json()) as { name?: string; address?: string; network?: NetworkName }
    const name = body.name?.trim() ?? ""
    const address = body.address?.trim() ?? ""
    const network = body.network
    if (name.length < 2 || address.length < 8 || !["Ethereum", "Polygon", "Solana"].includes(network ?? "")) return HttpResponse.json({ code: "VALIDATION_ERROR", message: "Use um nome com pelo menos 2 caracteres, um endereço com pelo menos 8 caracteres e uma rede válida." }, { status: 422 })
    const wallet: Wallet = { id: `wallet-${crypto.randomUUID()}`, name, address, network: network as NetworkName, primary: false }
    const updated = await updateMockDatabase((state) => {
      state.wallets[user.id] = [...(state.wallets[user.id] ?? []), wallet]
      return state
    })
    return HttpResponse.json({ wallets: updated.wallets[user.id] }, { status: 201 })
  }),

  http.patch("/api/wallets/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const body = (await request.json()) as { name?: string; address?: string; network?: NetworkName; primary?: boolean }
    if ((body.name !== undefined && body.name.trim().length < 2) || (body.address !== undefined && body.address.trim().length < 8) || (body.network !== undefined && !["Ethereum", "Polygon", "Solana"].includes(body.network))) {
      return HttpResponse.json({ code: "VALIDATION_ERROR", message: "Confira o nome, o endereço e a rede da carteira." }, { status: 422 })
    }
    const updated = await updateMockDatabase((state) => {
      const wallets = state.wallets[user.id] ?? []
      const target = wallets.find((wallet) => wallet.id === params.id)
      if (target) {
        if (body.name !== undefined) target.name = body.name.trim()
        if (body.address !== undefined) target.address = body.address.trim()
        if (body.network !== undefined) target.network = body.network
        if (body.primary) wallets.forEach((wallet) => { wallet.primary = wallet.id === target.id })
      }
      state.wallets[user.id] = wallets
      return state
    })
    return HttpResponse.json({ wallets: updated.wallets[user.id] ?? [] })
  }),

  http.delete("/api/wallets/:id", async ({ request, params }) => {
    const database = await readMockDatabase()
    const user = getUser(request, database)
    if (!user) return unauthorized()
    const updated = await updateMockDatabase((state) => {
      const wallets = state.wallets[user.id] ?? []
      state.wallets[user.id] = wallets.filter((wallet) => wallet.id !== params.id)
      if (!state.wallets[user.id].some((wallet) => wallet.primary) && state.wallets[user.id][0]) state.wallets[user.id][0].primary = true
      return state
    })
    return HttpResponse.json({ wallets: updated.wallets[user.id] ?? [] })
  }),

  http.patch("/api/dev/scenario", async ({ request }) => {
    const body = (await request.json()) as { scenario?: MockDatabase["scenario"] }
    if (!body.scenario || !["success", "empty-results", "slow", "out-of-order", "network-error", "favorites-error", "session-expired", "payment-rejected", "price-changed", "sold-out", "timeout", "event-replay"].includes(body.scenario)) return HttpResponse.json({ code: "INVALID_SCENARIO" }, { status: 422 })
    let staleNft: Nft | undefined
    const updated = await updateMockDatabase((state) => {
      state.scenario = body.scenario!
      if (body.scenario === "session-expired") {
        for (const session of Object.values(state.sessions)) session.expiresAt = new Date(0).toISOString()
      }
      if (body.scenario === "sold-out") {
        const nft = state.nfts.find((entry) => entry.id === "nft-002")
        if (nft && nft.available > 0) {
          nft.available = 0
          nft.version += 1
          state.version += 1
        }
      }
      if (body.scenario === "price-changed") {
        const nft = state.nfts.find((entry) => entry.id === "nft-002")
        if (nft) {
          nft.priceEth = fromUnits(toUnits(nft.priceEth) + toUnits("0.1"))
          nft.version += 1
          state.version += 1
        }
      }
      if (body.scenario === "event-replay") {
        const nft = state.nfts.find((entry) => entry.id === "nft-002")
        if (nft) {
          staleNft = structuredClone(nft)
          nft.priceEth = fromUnits(toUnits(nft.priceEth) + toUnits("0.1"))
          nft.version += 1
          state.version += 1
        }
      }
      return state
    })
    if (body.scenario === "sold-out") {
      const nft = updated.nfts.find((entry) => entry.id === "nft-002")
      if (nft) broadcastNftUpdate(nft)
    }
    if (body.scenario === "price-changed") {
      const nft = updated.nfts.find((entry) => entry.id === "nft-002")
      if (nft) broadcastNftUpdate(nft)
    }
    if (body.scenario === "event-replay") {
      const nft = updated.nfts.find((entry) => entry.id === "nft-002")
      if (nft) {
        broadcastNftUpdate(nft)
        broadcastNftUpdate(nft)
        if (staleNft) broadcastNftUpdate(staleNft)
      }
    }
    if (body.scenario === "session-expired") {
      for (const socket of activeSockets.keys()) activeSockets.set(socket, "")
    }
    return HttpResponse.json({ scenario: updated.scenario })
  }),

  http.post("/api/dev/reset", async () => {
    await resetMockDatabase()
    return HttpResponse.json({ reset: true })
  }),

  socketLink.addEventListener("connection", (connection) => {
    const socket = toSocketIo(connection)
    activeSockets.set(socket, "")
    socket.client.on("subscribe", async (_event, identity?: { token?: string }) => {
      const database = await readMockDatabase()
      const token = identity?.token
      const session = token ? database.sessions[token] : undefined
      const owner = session && Date.parse(session.expiresAt) > Date.now() ? session.userId : ""
      activeSockets.set(socket, owner)
      socket.client.emit("sync.ready", { version: database.version })
    })
    connection.client.addEventListener("close", () => activeSockets.delete(socket))
  }),
]
