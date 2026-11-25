import { expect, test, type Page } from "@playwright/test"

const demoEmail = "ana@kurio.test"
const demoPassword = "jungle123"
const nftId = "nft-002"

async function openScenarioControls(page: Page) {
  const disclosure = page.locator(".demo-controls")
  if (!(await disclosure.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await disclosure.locator("summary").click()
  }
}

async function resetDemo(page: Page) {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
  await openScenarioControls(page)
  const reload = page.waitForNavigation({ waitUntil: "load" })
  await page.getByRole("button", { name: "Restaurar dados de teste" }).click()
  await reload
  await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
}

async function setScenario(page: Page, value: "success" | "empty-results" | "slow" | "out-of-order" | "network-error" | "favorites-error" | "session-expired" | "payment-rejected" | "price-changed" | "sold-out" | "timeout" | "event-replay") {
  await openScenarioControls(page)
  await page.getByLabel("Cenário de demonstração").selectOption(value)
  await expect(page.getByText("Cenário de demonstração atualizado.")).toBeVisible()
}

async function addTestNft(page: Page) {
  await page.goto(`/nft/${nftId}`)
  await expect(page.getByRole("heading", { name: "Sage Nomad #009" })).toBeVisible()
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click()
  await expect(page.getByRole("status").filter({ hasText: "NFT adicionado ao carrinho." })).toBeVisible()
}

async function signIn(page: Page, destination = "/profile", email = demoEmail, password = demoPassword) {
  await page.goto(`/login?redirect=${encodeURIComponent(destination)}`)
  await page.getByLabel("E-mail", { exact: true }).fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await page.waitForURL((url) => url.pathname === destination)
}

async function pay(page: Page) {
  await expect(page.getByText("Total da compra")).toBeVisible()
  await page.getByRole("button", { name: "Conectar", exact: true }).click()
  await page.getByLabel("Revisei os itens e o total antes de enviar o pedido.").check()
  await page.getByRole("button", { name: "Confirmar compra" }).click()
  await page.waitForURL(/\/orders\/order-/)
}

test.beforeEach(async ({ page }) => {
  await resetDemo(page)
})

test("catálogo oferece busca, filtros, ordenação e páginas", async ({ page }) => {
  await expect(page.locator(".nft-card")).toHaveCount(9)
  await page.locator(".pagination").scrollIntoViewIfNeeded()
  const scrollBeforePageChange = await page.evaluate(() => window.scrollY)
  await page.getByRole("button", { name: "Próxima página" }).click()
  await expect(page.getByText("Página 2 de 4")).toBeVisible()
  const scrollAfterPageChange = await page.evaluate(() => window.scrollY)
  expect(Math.abs(scrollAfterPageChange - scrollBeforePageChange)).toBeLessThanOrEqual(2)
  await page.getByRole("textbox", { name: "Buscar NFTs" }).first().fill("Emerald Ape #042")
  await page.getByRole("textbox", { name: "Buscar NFTs" }).first().press("Enter")
  await expect(page).toHaveURL(/q=Emerald\+Ape\+%23042/)
  await expect(page.getByRole("link", { name: "Emerald Ape #042", exact: true })).toBeVisible()
  await page.getByLabel("Categoria", { exact: true }).selectOption("Arte digital")
  await expect(page.getByText(/NFTs encontrados/)).toBeVisible()
  await page.getByLabel("Ordenar NFTs").selectOption("price-asc")
})

test("filtros combinados sobrevivem a refresh e histórico do navegador", async ({ page }) => {
  await page.goto("/?q=Emerald%20Ape")
  await page.getByLabel("Categoria", { exact: true }).selectOption("Arte digital")
  await page.getByLabel("Rede", { exact: true }).selectOption("Ethereum")
  await expect(page.getByRole("link", { name: "Emerald Ape #042", exact: true })).toBeVisible()
  await expect(page).toHaveURL(/q=Emerald.*category=Arte\+digital.*network=Ethereum/)
  await page.reload()
  await expect(page.getByRole("link", { name: "Emerald Ape #042", exact: true })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/category=Arte\+digital/)
})

test("detalhe do NFT adiciona ao carrinho e mantém o item ao recarregar", async ({ page }) => {
  await addTestNft(page)
  await page.reload()
  await page.goto("/cart")
  await expect(page.locator(".cart-line__name")).toHaveText("Sage Nomad #009")
  await expect(page.getByText("1.69 ETH cada")).toBeVisible()
})

test("detalhe direto trata NFT inexistente e edição esgotada", async ({ page }) => {
  await page.goto("/nft/nao-existe")
  await expect(page.getByRole("heading", { name: "NFT não encontrado" })).toBeVisible()
  await page.goto("/nft/nft-005")
  await expect(page.locator(".detail-price-box p")).toContainText("Edição esgotada")
  await expect(page.getByRole("button", { name: "Adicionar ao carrinho" })).toHaveCount(0)
})

test("favoritos pedem login e ficam ligados à conta", async ({ page }) => {
  await page.goto("/nft/nft-001")
  await page.getByRole("button", { name: "Adicionar aos favoritos" }).click()
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await page.getByLabel("E-mail", { exact: true }).fill(demoEmail)
  await page.getByLabel("Senha", { exact: true }).fill(demoPassword)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await page.waitForURL(/\/nft\/nft-001/)
  await expect(page.getByRole("button", { name: "Remover dos favoritos" })).toHaveAttribute("aria-pressed", "true")
  await page.goto("/profile")
  await expect(page.getByRole("heading", { name: "NFTs favoritos" })).toBeVisible()
  await expect(page.locator(".nft-card__name").filter({ hasText: "Emerald Ape #042" })).toBeVisible()
})

test("novo colecionador consegue criar uma conta", async ({ page }) => {
  const email = `colecionador-${Date.now()}@kurio.test`
  await page.goto("/register")
  await page.getByLabel("Nome", { exact: true }).fill("Colecionador Teste")
  await page.getByLabel("E-mail", { exact: true }).fill(email)
  await page.getByLabel(/^Senha/).fill("minhasenha123")
  await page.getByRole("button", { name: "Criar conta" }).click()
  await page.waitForURL(/\/profile/)
  await expect(page.getByRole("heading", { name: "Meu perfil" })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
})

test("página privada redireciona e retorna depois do login", async ({ page }) => {
  await page.goto("/wallets")
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await page.getByLabel("E-mail", { exact: true }).fill(demoEmail)
  await page.getByLabel("Senha", { exact: true }).fill(demoPassword)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await page.waitForURL(/\/wallets/)
  await expect(page.getByRole("heading", { name: "Minhas carteiras" })).toBeVisible()
})

test("perfil atualiza nome e senha sem expor o hash", async ({ page }) => {
  await signIn(page)
  await page.getByLabel("E-mail", { exact: true }).fill("bruno@kurio.test")
  await page.getByRole("button", { name: "Salvar alterações" }).click()
  await expect(page.getByText("Este e-mail já está em uso.")).toBeVisible()
  await page.getByLabel("E-mail", { exact: true }).fill(demoEmail)
  await page.getByLabel("Nome", { exact: true }).fill("Ana Costa Atualizada")
  await page.getByLabel("Iniciais do avatar").fill("AA")
  await page.getByRole("button", { name: "Salvar alterações" }).click()
  await expect(page.getByText("Perfil atualizado.")).toBeVisible()
  await expect(page.locator(".profile-large-avatar")).toHaveText("AA")
  await page.getByLabel("Senha atual").fill(demoPassword)
  await page.getByLabel("Nova senha").fill("nova-senha-123")
  await page.getByRole("button", { name: "Atualizar senha" }).click()
  await expect(page.getByText("Senha alterada.")).toBeVisible()
  const cachedUser = await page.evaluate(() => localStorage.getItem("kurio.session.collector"))
  expect(cachedUser).not.toContain("passwordHash")
  await page.getByRole("button", { name: "Sair", exact: true }).click()
  await signIn(page, "/profile", demoEmail, "nova-senha-123")
  await expect(page.getByText("Ana Costa Atualizada")).toBeVisible()
})

test("colecionador gerencia carteiras", async ({ page }) => {
  await signIn(page, "/wallets")
  await page.getByLabel("Nome da carteira").fill("x")
  await page.getByLabel("Endereço").fill("123")
  await page.locator(".account-content form select").selectOption("Ethereum")
  await page.getByRole("button", { name: "Adicionar carteira" }).click()
  await expect(page.getByText(/pelo menos 2 caracteres/)).toBeVisible()
  await page.getByLabel("Nome da carteira").fill("Carteira de teste")
  await page.getByLabel("Endereço").fill("0xTESTE123456")
  await page.locator(".account-content form select").selectOption("Ethereum")
  await page.getByRole("button", { name: "Adicionar carteira" }).click()
  await expect(page.getByText("Carteira de teste", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Tornar principal" }).last().click()
  const selectedWallet = page.locator(".wallet-row").filter({ hasText: "Carteira de teste" })
  await expect(selectedWallet.locator(".primary-badge")).toBeVisible()
  await expect(page.locator(".primary-badge")).toHaveCount(1)
  await page.getByRole("button", { name: "Editar Carteira de teste" }).click()
  await page.getByLabel("Nome", { exact: true }).last().fill("Carteira editada")
  await page.getByRole("button", { name: "Salvar" }).click()
  await expect(page.getByRole("button", { name: "Editar Carteira editada" })).toBeVisible()
  await page.getByRole("button", { name: "Remover Carteira editada" }).click()
  await expect(page.getByRole("button", { name: "Editar Carteira editada" })).toHaveCount(0)
})

test("carrinho recalcula quantidade e aplica ou recusa cupons", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/cart")
  await page.getByRole("button", { name: "Aumentar quantidade de Sage Nomad #009" }).click()
  await expect(page.locator(".cart-line__quantity output")).toHaveText("2")
  await page.getByLabel("Cupom de desconto").fill("INVALIDO")
  await page.getByRole("button", { name: "Aplicar" }).click()
  await expect(page.getByText("Cupom inválido ou expirado.")).toBeVisible()
  await page.getByLabel("Cupom de desconto").fill("JUNGLE10")
  await page.getByRole("button", { name: "Aplicar" }).click()
  await expect(page.getByText("Cupom JUNGLE10 aplicado.")).toBeVisible()
  await expect(page.getByText("0.338 ETH")).toBeVisible()
  await page.getByRole("button", { name: "Remover Sage Nomad #009" }).click()
  await expect(page.getByRole("heading", { name: "Seu carrinho está vazio" })).toBeVisible()
})

test("carrinho de visitante é associado à conta no login", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/checkout")
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await page.getByLabel("E-mail", { exact: true }).fill(demoEmail)
  await page.getByLabel("Senha", { exact: true }).fill(demoPassword)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await page.waitForURL(/\/checkout/)
  await expect(page.getByText("Sage Nomad #009")).toBeVisible()
})

test("checkout aprovado gera recibo e limpa o item comprado", async ({ page }) => {
  await addTestNft(page)
  await signIn(page, "/checkout")
  await pay(page)
  await expect(page.getByRole("heading", { name: "Compra concluída" })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText("Referência simulada")).toBeVisible()
  const user = await page.evaluate(() => JSON.parse(localStorage.getItem("kurio.session.collector") ?? "{}"))
  expect(user.passwordHash).toBeUndefined()
  await page.goto("/cart")
  await expect(page.getByRole("heading", { name: "Seu carrinho está vazio" })).toBeVisible()
})

test("pagamento recusado mantém os itens para nova tentativa", async ({ page }) => {
  await setScenario(page, "payment-rejected")
  await addTestNft(page)
  await signIn(page, "/checkout")
  await pay(page)
  await expect(page.getByRole("heading", { name: "Pagamento recusado" })).toBeVisible({ timeout: 10_000 })
  await page.goto("/cart")
  await expect(page.locator(".cart-line__name")).toHaveText("Sage Nomad #009")
})

test("mudança de preço bloqueia o envio até atualizar a cotação", async ({ page }) => {
  await addTestNft(page)
  await signIn(page, "/checkout")
  await expect(page.getByText("Total da compra")).toBeVisible()
  await setScenario(page, "price-changed")
  await expect(page.getByText(/O preço mudou/)).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole("button", { name: "Confirmar compra" })).toBeDisabled()
  await setScenario(page, "success")
  await page.getByRole("button", { name: "Recalcular" }).click()
  await expect(page.getByText("Total da compra")).toBeVisible()
  await expect(page.getByRole("button", { name: "Confirmar compra" })).toBeEnabled()
})

test("evento de preço atualiza o resumo do carrinho aberto", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/cart")
  await setScenario(page, "price-changed")
  await expect(page.getByRole("status").filter({ hasText: "O preço ou a disponibilidade mudou" })).toBeVisible()
  await expect(page.locator(".cart-line__price strong")).toHaveText("1.79 ETH")
  await expect(page.locator(".cart-summary .summary-total strong")).toHaveText("1.792 ETH")
})

test("catálogo vazio e falha de rede têm estados e ação de recuperação", async ({ page }) => {
  await setScenario(page, "empty-results")
  await expect(page.getByRole("heading", { name: "Nenhum NFT encontrado" })).toBeVisible()
  await setScenario(page, "network-error")
  await expect(page.getByRole("heading", { name: "Não conseguimos carregar o catálogo" })).toBeVisible()
  await setScenario(page, "success")
  await page.getByRole("button", { name: "Tentar novamente" }).click()
  await expect(page.locator(".nft-card")).toHaveCount(9)
})

test("catálogo mostra skeleton enquanto a rede está lenta", async ({ page }) => {
  await setScenario(page, "slow")
  await page.reload()
  await expect(page.getByLabel("Carregando NFTs")).toBeVisible()
  await expect(page.locator(".nft-card")).toHaveCount(9, { timeout: 15_000 })
})

test("favorito otimista volta ao estado anterior quando a API falha", async ({ page }) => {
  await signIn(page)
  await page.getByRole("textbox", { name: "Buscar NFTs" }).first().fill("Sage Nomad")
  await page.getByRole("textbox", { name: "Buscar NFTs" }).first().press("Enter")
  const favorite = page.locator(".nft-card").filter({ hasText: "Sage Nomad #009" }).locator("button.nft-card__favorite")
  await expect(favorite).toBeVisible()
  await setScenario(page, "favorites-error")
  await favorite.click()
  await expect(favorite).toHaveAttribute("aria-pressed", "true")
  await expect(favorite).toHaveAttribute("aria-pressed", "false")
  await expect(page.getByRole("status").filter({ hasText: "Não foi possível salvar o favorito" })).toBeVisible()
})

test("sessão expirada retorna ao login e permite entrar com outro usuário", async ({ page }) => {
  await signIn(page)
  await setScenario(page, "session-expired")
  await expect(page).toHaveURL(/\/login\?redirect=/)
  await signIn(page, "/profile", "bruno@kurio.test", demoPassword)
  await expect(page.getByText("Bruno Santos")).toBeVisible()
  await expect(page.getByText("Ana Costa Atualizada")).toHaveCount(0)
})

test("indisponibilidade recebida por Socket.IO bloqueia a compra", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/cart")
  await setScenario(page, "sold-out")
  await expect(page.getByRole("alert").filter({ hasText: "Edição indisponível" })).toBeVisible()
  await page.goto("/checkout")
  await signIn(page, "/checkout")
  await expect(page.getByText(/não tem mais unidades suficientes/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Confirmar compra" })).toBeDisabled()
})

test("eventos repetidos ou antigos não revertem preço no carrinho", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/cart")
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.realtime), { timeout: 10_000 }).toBe("connected")
  await setScenario(page, "event-replay")
  const unitPrice = page.locator(".cart-line__price span")
  await expect(unitPrice).toHaveText("1.79 ETH cada")
  await page.waitForTimeout(250)
  await expect(unitPrice).toHaveText("1.79 ETH cada")
})

test("socket reconecta e sincroniza após a rede voltar", async ({ page }) => {
  await addTestNft(page)
  await page.goto("/cart")
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.realtime), { timeout: 10_000 }).toBe("connected")
  await page.context().setOffline(true)
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.realtime), { timeout: 5_000 }).toBe("offline")
  await page.context().setOffline(false)
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.realtime), { timeout: 15_000 }).toBe("connected")
  await expect(page.locator(".cart-line__name")).toHaveText("Sage Nomad #009")
})

test("skip link aparece e funciona com teclado", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
  const skipLink = page.getByRole("link", { name: "Pular para o conteúdo" })
  await page.evaluate(() => {
    document.body.tabIndex = -1
    document.body.focus()
  })
  await page.keyboard.press("Tab")
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toBeVisible()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#main-content$/)
})

test("navegação móvel pode ser aberta e usada pelo teclado", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const menuButton = page.locator(".menu-toggle")
  await menuButton.focus()
  await page.keyboard.press("Enter")
  await expect(menuButton).toHaveAttribute("aria-expanded", "true")

  await page.keyboard.press("Tab")
  await expect(page.getByRole("textbox", { name: "Buscar NFTs" })).toBeFocused()
  await page.keyboard.press("Tab")
  const homeLink = page.getByRole("navigation", { name: "Navegação móvel" }).getByRole("link", { name: "Início" })
  await expect(homeLink).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(menuButton).toHaveAttribute("aria-expanded", "false")
})

test("timeout recupera o mesmo pedido sem duplicá-lo", async ({ page }) => {
  await setScenario(page, "timeout")
  await addTestNft(page)
  await signIn(page, "/checkout")
  await expect(page.getByText("Total da compra")).toBeVisible()
  await page.getByRole("button", { name: "Conectar", exact: true }).click()
  await page.getByLabel("Revisei os itens e o total antes de enviar o pedido.").check()
  await page.getByRole("button", { name: "Confirmar compra" }).click()
  await expect(page.getByRole("button", { name: "Recuperar tentativa" })).toBeEnabled()
  await setScenario(page, "success")
  await page.getByRole("button", { name: "Recuperar tentativa" }).click()
  await page.waitForURL(/\/orders\/order-/)
  await expect(page.getByRole("heading", { name: "Compra concluída" })).toBeVisible({ timeout: 10_000 })
  const orderCount = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("kurio-marketplace-mocks", 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const state = await new Promise<{ orders: Record<string, unknown> }>((resolve, reject) => {
      const request = db.transaction("app-state", "readonly").objectStore("app-state").get("state")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    db.close()
    return Object.keys(state.orders).length
  })
  expect(orderCount).toBe(1)
})

test("atualizações Socket.IO estabelecem o canal de demonstração", async ({ page }) => {
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.realtime), { timeout: 10_000 }).toBe("connected")
})

test("checkout e conta continuam sem overflow no celular e tablet", async ({ page }) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/")
    await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }))
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await addTestNft(page)
  await signIn(page, "/checkout")
  await pay(page)
  await expect(page.getByRole("heading", { name: "Compra concluída" })).toBeVisible({ timeout: 10_000 })
  for (const route of ["/profile", "/wallets"]) {
    await page.goto(route)
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }))
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)
  }
})
