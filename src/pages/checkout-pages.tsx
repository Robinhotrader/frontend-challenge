import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, CircleDashed, ShieldCheck, WalletCards } from "lucide-react"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { getCachedCollector, getVisitorId } from "@/lib/session"
import type { Order } from "@/lib/types"

const idempotencyStorageKey = "kurio.checkout.idempotency"

function createIdempotencyKey() {
  const existing = sessionStorage.getItem(idempotencyStorageKey)
  if (existing) return existing
  const key = `kurio-${crypto.randomUUID()}`
  sessionStorage.setItem(idempotencyStorageKey, key)
  return key
}

function CheckoutPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const owner = getCachedCollector()?.id ?? getVisitorId()
  const cartKey = ["cart", owner]
  const cart = useQuery({ queryKey: cartKey, queryFn: services.cart })
  const wallets = useQuery({ queryKey: ["wallets", getCachedCollector()?.id], queryFn: services.wallets, retry: false })
  const profile = useQuery({ queryKey: ["profile", getCachedCollector()?.id], queryFn: services.profile, retry: false })
  const quote = useQuery({
    queryKey: ["checkout-quote", owner, cart.data?.version, cart.data?.couponCode],
    queryFn: services.quote,
    enabled: Boolean(cart.data?.items.length),
    staleTime: 0,
    retry: false,
  })
  const [walletId, setWalletId] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [customerName, setCustomerName] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [feedback, setFeedback] = useState("")
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    const onNftUpdated = () => {
      setReviewed(false)
      setFeedback("O preço ou a disponibilidade mudou. Revise a nova cotação antes de confirmar.")
    }
    window.addEventListener("kurio:nft-updated", onNftUpdated)
    return () => window.removeEventListener("kurio:nft-updated", onNftUpdated)
  }, [])

  const order = useMutation({
    mutationFn: () => {
      const wallet = wallets.data?.wallets.find((entry) => entry.id === (walletId ?? wallets.data?.wallets[0]?.id))
      if (!wallet) throw new Error("Selecione uma carteira antes de continuar.")
      return services.createOrder(wallet.id, wallet.network, createIdempotencyKey(), customerName?.trim() ?? profile.data?.user.name ?? "", email?.trim() ?? profile.data?.user.email ?? "")
    },
    onSuccess: (result) => {
      sessionStorage.removeItem(idempotencyStorageKey)
      setRecovering(false)
      void queryClient.invalidateQueries({ queryKey: ["orders"] })
      void navigate({ to: "/orders/$orderId", params: { orderId: result.order.id } })
    },
    onError: (error) => {
      setRecovering(true)
      setFeedback(getApiError(error, "Não foi possível enviar o pedido. O carrinho foi preservado."))
    },
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback("")
    const nameValue = customerName ?? profile.data?.user.name ?? ""
    const emailValue = email ?? profile.data?.user.email ?? ""
    if (!nameValue.trim() || !/^\S+@\S+\.\S+$/.test(emailValue)) {
      setFeedback("Preencha seu nome e um e-mail válido.")
      return
    }
    if (!connected) {
      setFeedback("Conecte a carteira simulada antes de revisar o pagamento.")
      return
    }
    if (!reviewed) {
      setFeedback("Marque a confirmação para revisar os valores antes de enviar.")
      return
    }
    order.mutate()
  }

  const selectedWallet = wallets.data?.wallets.find((wallet) => wallet.id === (walletId ?? wallets.data?.wallets[0]?.id))
  const noItems = cart.data && cart.data.items.length === 0

  if (cart.isPending) return <main className="page-wrap"><div className="cart-skeleton" aria-label="Carregando checkout" aria-busy="true"><span /><span /></div></main>
  if (noItems) return <main className="page-wrap empty-cart"><h1>Seu carrinho está vazio</h1><p>Adicione uma peça antes de continuar para o pagamento.</p><Link className="hero-cta" to="/" hash="marketplace">Explorar NFTs <ArrowRight size={16} /></Link></main>

  return (
    <main className="page-wrap checkout-page">
      <Link className="back-link" to="/cart"><ArrowLeft size={16} /> Voltar ao carrinho</Link>
      <div className="page-heading"><p className="section-eyebrow">Compra simulada</p><h1>Pagamento</h1><p>Revise seus dados, escolha a carteira e confirme o pedido.</p></div>
      <form className="checkout-layout" onSubmit={submit}>
        <div className="checkout-form-column">
          <section className="checkout-card" aria-labelledby="collector-heading">
            <div className="checkout-card__heading"><span className="step-number">01</span><div><h2 id="collector-heading">Dados do colecionador</h2><p>Usaremos estes dados para o recibo do pedido.</p></div></div>
            <div className="form-grid">
              <label>Nome completo<input autoComplete="name" required value={customerName ?? profile.data?.user.name ?? ""} onChange={(event) => setCustomerName(event.target.value)} /></label>
              <label>E-mail<input autoComplete="email" type="email" required value={email ?? profile.data?.user.email ?? ""} onChange={(event) => setEmail(event.target.value)} /></label>
            </div>
          </section>

          <section className="checkout-card" aria-labelledby="wallet-heading">
            <div className="checkout-card__heading"><span className="step-number">02</span><div><h2 id="wallet-heading">Carteira e rede</h2><p>Os pagamentos são simulados; nenhuma extensão ou blockchain será acessada.</p></div></div>
            {wallets.isPending ? <div className="inline-loading" role="status">Carregando carteiras…</div> : wallets.isError ? (
              <div className="inline-feedback" role="alert">{getApiError(wallets.error, "Entre novamente para carregar suas carteiras.")} <Link to="/login">Entrar</Link></div>
            ) : wallets.data?.wallets.length ? (
              <>
                <label className="field-label" htmlFor="wallet-select">Carteira cadastrada</label>
                <select id="wallet-select" value={walletId ?? wallets.data.wallets[0]?.id ?? ""} onChange={(event) => { setWalletId(event.target.value); setConnected(false) }}>
                  {wallets.data.wallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name} · {wallet.network} · {wallet.address}</option>)}
                </select>
                <div className="wallet-connection">
                  <div className="wallet-connection__icon"><WalletCards size={19} /></div>
                  <div><strong>{selectedWallet?.network ?? "Rede"}</strong><span>{selectedWallet?.address ?? "Selecione uma carteira"}</span></div>
                  <button className={`secondary-button${connected ? " is-connected" : ""}`} type="button" onClick={() => setConnected((value) => !value)}>{connected ? "Desconectar" : "Conectar"}</button>
                </div>
                <Link className="text-link" to="/wallets">Gerenciar carteiras</Link>
              </>
            ) : (
              <div className="state-panel state-panel--compact"><h3>Nenhuma carteira cadastrada</h3><p>Adicione uma carteira de demonstração para seguir.</p><Link className="secondary-button" to="/wallets">Adicionar carteira</Link></div>
            )}
          </section>

          <section className="checkout-card" aria-labelledby="review-heading">
            <div className="checkout-card__heading"><span className="step-number">03</span><div><h2 id="review-heading">Revisão final</h2><p>O preço e a disponibilidade são revalidados antes do envio.</p></div></div>
            {quote.isPending ? <div className="inline-loading" role="status">Atualizando cotação…</div> : quote.isError ? (
              <div className="quote-error" role="alert"><AlertTriangle size={19} /><div><strong>{getApiError(quote.error, "A cotação precisa ser atualizada.")}</strong><p>Revise o carrinho e gere uma nova cotação antes de confirmar.</p></div><button className="secondary-button" type="button" onClick={() => void quote.refetch()}>Recalcular</button></div>
            ) : (
              <div className="checkout-review">
                {(cart.data?.items ?? []).map((item) => <div className="checkout-review__item" key={item.nftId}><span>{item.quantity} × {item.nft.name}</span><strong>{item.lineTotalEth} ETH</strong></div>)}
                <div className="summary-row"><span>Subtotal</span><strong>{quote.data?.subtotalEth} ETH</strong></div>
                <div className="summary-row"><span>Desconto</span><strong>− {quote.data?.discountEth} ETH</strong></div>
                <div className="summary-row"><span>Taxa de rede</span><strong>{quote.data?.networkFeeEth} ETH</strong></div>
                <div className="summary-total"><span>Total</span><strong>{quote.data?.totalEth} ETH</strong></div>
                <label className="review-checkbox"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> <span>Revisei os itens e o total antes de enviar o pedido.</span></label>
              </div>
            )}
          </section>
        </div>

        <aside className="checkout-submit-card">
          <div className="checkout-submit-card__seal"><ShieldCheck size={21} aria-hidden="true" /></div>
          <h2>Pedido protegido</h2>
          <p>Seu pedido só será confirmado quando a simulação retornar sucesso.</p>
          <div className="checkout-submit-card__total"><span>Total da compra</span><strong>{quote.data?.totalEth ?? cart.data?.totalEth} ETH</strong></div>
          <button className="hero-cta checkout-submit" type="submit" disabled={order.isPending || quote.isError || !wallets.data?.wallets.length}>
            {order.isPending ? "Enviando pedido…" : recovering ? "Recuperar tentativa" : "Confirmar compra"}<ArrowRight size={16} aria-hidden="true" />
          </button>
          {feedback && <p className="inline-feedback" role="alert">{feedback}</p>}
          {recovering && <p className="recovery-note">A mesma chave de idempotência será reutilizada para evitar pedido duplicado.</p>}
          <p className="checkout-submit-card__note"><CircleDashed size={14} aria-hidden="true" /> Nenhuma transação real será enviada.</p>
        </aside>
      </form>
    </main>
  )
}

function OrderStatusPage() {
  const { orderId } = useParams({ from: "/orders/$orderId" })
  const queryClient = useQueryClient()
  const orderQuery = useQuery({
    queryKey: ["order", orderId],
    queryFn: async () => {
      const current = queryClient.getQueryData<{ order: Order }>(["order", orderId])
      const latest = await services.order(orderId)
      return current && current.order.version > latest.order.version ? current : latest
    },
    refetchInterval: (query) => query.state.data?.order.status === "pending" ? 700 : false,
  })
  const order = orderQuery.data?.order

  useEffect(() => {
    if (order?.status === "confirmed") {
      void queryClient.invalidateQueries({ queryKey: ["cart"] })
    }
    if (order && order.status !== "pending") {
      void queryClient.invalidateQueries({ queryKey: ["orders"] })
    }
  }, [order?.status, queryClient])

  if (orderQuery.isPending) return <main className="page-wrap"><div className="inline-loading" role="status">Recuperando seu pedido…</div></main>
  if (orderQuery.isError || !order) return <main className="page-wrap"><div className="state-panel" role="alert"><h1>Não encontramos esse pedido</h1><p>{getApiError(orderQuery.error)}</p><Link className="hero-cta" to="/cart">Voltar ao carrinho</Link></div></main>

  if (order.status === "pending") return (
    <main className="page-wrap order-state order-state--pending" aria-live="polite">
      <div className="order-state__icon"><CircleDashed size={32} aria-hidden="true" /></div>
      <p className="section-eyebrow">Pedido {order.id.slice(-8)}</p><h1>Confirmando sua compra</h1>
      <p>Estamos aguardando o resultado da simulação. Esta página atualiza automaticamente e também recupera o pedido após recarregar.</p>
      <div className="pending-pulse" role="status">Pagamento pendente</div>
      <Link className="text-link" to="/cart">Voltar ao carrinho</Link>
    </main>
  )

  if (order.status === "rejected") return (
    <main className="page-wrap order-state order-state--rejected" aria-live="polite">
      <div className="order-state__icon"><AlertTriangle size={31} aria-hidden="true" /></div>
      <p className="section-eyebrow">Pedido {order.id.slice(-8)}</p><h1>Pagamento recusado</h1>
      <p>A simulação não confirmou o pagamento. Seus NFTs continuam no carrinho e você pode tentar novamente.</p>
      <Link className="hero-cta" to="/cart">Revisar carrinho <ArrowRight size={16} /></Link>
    </main>
  )

  return (
    <main className="page-wrap receipt-page" aria-live="polite">
      <div className="receipt-success"><div className="order-state__icon"><CheckCircle2 size={34} aria-hidden="true" /></div><p className="section-eyebrow">Pedido confirmado</p><h1>Compra concluída</h1><p>O pagamento simulado foi confirmado. Guarde o resumo deste pedido.</p></div>
      <section className="receipt-card" aria-label="Recibo do pedido">
        <div className="receipt-card__top"><div><span>Pedido</span><strong>{order.id}</strong></div><div><span>Data</span><strong>{new Date(order.createdAt).toLocaleString("pt-BR")}</strong></div></div>
        <div className="receipt-card__items">{order.items.map((item) => <div className="checkout-review__item" key={item.nftId}><span>{item.quantity} × {item.name}</span><strong>{item.lineTotalEth} ETH</strong></div>)}</div>
        <div className="summary-row"><span>Subtotal</span><strong>{order.subtotalEth} ETH</strong></div><div className="summary-row"><span>Desconto</span><strong>− {order.discountEth} ETH</strong></div><div className="summary-row"><span>Taxa de rede</span><strong>{order.networkFeeEth} ETH</strong></div><div className="summary-total"><span>Total pago</span><strong>{order.totalEth} ETH</strong></div>
        <div className="receipt-card__transaction"><span>Carteira</span><strong>{order.walletAddress} · {order.network}</strong><span>Referência simulada</span><strong>{order.transactionReference}</strong></div>
      </section>
      <div className="receipt-actions"><Link className="hero-cta" to="/">Voltar ao mercado <ArrowRight size={16} /></Link><Link className="secondary-button" to="/profile">Ver perfil</Link></div>
    </main>
  )
}

export { CheckoutPage, OrderStatusPage }
