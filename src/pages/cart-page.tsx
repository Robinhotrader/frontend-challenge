import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, ArrowRight, Minus, Plus, Trash2 } from "lucide-react"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { getCachedCollector, getVisitorId } from "@/lib/session"

function CartPage() {
  const queryClient = useQueryClient()
  const owner = getCachedCollector()?.id ?? getVisitorId()
  const cartKey = ["cart", owner]
  const cart = useQuery({ queryKey: cartKey, queryFn: services.cart })
  const [coupon, setCoupon] = useState("")
  const [feedback, setFeedback] = useState("")
  useEffect(() => {
    const onNftUpdated = (event: Event) => {
      const nft = (event as CustomEvent<{ nft: { id: string } }>).detail.nft
      if (cart.data?.items.some((line) => line.nftId === nft.id)) setFeedback("O preço ou a disponibilidade mudou. Confira o resumo atualizado antes de continuar.")
    }
    window.addEventListener("kurio:nft-updated", onNftUpdated)
    return () => window.removeEventListener("kurio:nft-updated", onNftUpdated)
  }, [cart.data?.items])
  const updateCart = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity?: number }) => quantity === undefined ? services.removeCartItem(id) : services.updateCartItem(id, quantity),
    onSuccess: (next) => { queryClient.setQueryData(cartKey, next); setFeedback("") },
    onError: (error) => setFeedback(getApiError(error)),
  })
  const couponMutation = useMutation({
    mutationFn: (code: string) => services.applyCoupon(code),
    onSuccess: (next) => { queryClient.setQueryData(cartKey, next); setFeedback(`Cupom ${next.couponCode} aplicado.`) },
    onError: (error) => setFeedback(getApiError(error, "Esse cupom não pode ser aplicado.")),
  })
  const removeCoupon = useMutation({
    mutationFn: services.removeCoupon,
    onSuccess: (next) => { queryClient.setQueryData(cartKey, next); setFeedback("Cupom removido.") },
  })

  const submitCoupon = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (coupon.trim()) couponMutation.mutate(coupon)
  }
  const lines = cart.data?.items ?? []

  return (
    <main className="page-wrap cart-page">
      <Link className="back-link" to="/" hash="marketplace"><ArrowLeft size={16} /> Continuar explorando</Link>
      <div className="page-heading"><p className="section-eyebrow">Sua coleção</p><h1>Carrinho</h1><p>Revise os itens e confira os valores antes de continuar.</p></div>
      {cart.isPending ? <div className="cart-skeleton" aria-label="Carregando carrinho" aria-busy="true"><span /><span /><span /></div> : cart.isError ? (
        <div className="state-panel" role="alert"><h2>Não conseguimos abrir o carrinho</h2><p>{getApiError(cart.error)}</p><button className="secondary-button" type="button" onClick={() => void cart.refetch()}>Tentar novamente</button></div>
      ) : lines.length === 0 ? (
        <div className="empty-cart"><div className="empty-cart__icon" aria-hidden="true">◇</div><h2>Seu carrinho está vazio</h2><p>Descubra uma peça que combine com você e ela aparecerá aqui.</p><Link className="hero-cta" to="/" hash="marketplace">Explorar NFTs <ArrowRight size={16} /></Link></div>
      ) : (
        <div className="cart-layout">
          <section className="cart-items" aria-label="Itens no carrinho">
            {lines.map((line) => (
              <article className="cart-line" key={line.nftId}>
                <Link className="cart-line__image" to="/nft/$nftId" params={{ nftId: line.nftId }}><img src={line.nft.image} alt={`Arte de ${line.nft.name}`} width={768} height={768} loading="lazy" decoding="async" /></Link>
                <div className="cart-line__details">
                  <Link className="cart-line__name" to="/nft/$nftId" params={{ nftId: line.nftId }}>{line.nft.name}</Link>
                  <span>por {line.nft.creator} · {line.nft.network}</span>
                  {line.quantity > line.nft.available && <span className="stock-warning" role="alert">Edição indisponível na quantidade atual. Ajuste o item para continuar.</span>}
                  <div className="cart-line__quantity">
                    <button type="button" aria-label={`Diminuir quantidade de ${line.nft.name}`} disabled={line.quantity <= 1 || updateCart.isPending} onClick={() => updateCart.mutate({ id: line.nftId, quantity: line.quantity - 1 })}><Minus size={14} /></button>
                    <output aria-live="polite">{line.quantity}</output>
                    <button type="button" aria-label={`Aumentar quantidade de ${line.nft.name}`} disabled={line.quantity >= line.nft.available || updateCart.isPending} onClick={() => updateCart.mutate({ id: line.nftId, quantity: line.quantity + 1 })}><Plus size={14} /></button>
                  </div>
                </div>
                <div className="cart-line__price"><strong>{line.lineTotalEth} ETH</strong><span>{line.nft.priceEth} ETH cada</span></div>
                <button className="remove-item" type="button" aria-label={`Remover ${line.nft.name}`} disabled={updateCart.isPending} onClick={() => updateCart.mutate({ id: line.nftId })}><Trash2 size={17} /></button>
              </article>
            ))}
            <form className="coupon-form" onSubmit={submitCoupon}>
              <label htmlFor="coupon-code">Cupom de desconto</label>
              <div><input id="coupon-code" value={coupon} onChange={(event) => setCoupon(event.target.value)} placeholder="Ex.: JUNGLE10" autoComplete="off" /><button type="submit" disabled={couponMutation.isPending}>{couponMutation.isPending ? "Aplicando…" : "Aplicar"}</button></div>
              <small>Cupons de demonstração: JUNGLE10 e WELCOME5.</small>
            </form>
            {cart.data?.couponCode && <div className="applied-coupon"><span>Cupom {cart.data.couponCode} aplicado</span><button type="button" onClick={() => removeCoupon.mutate()} disabled={removeCoupon.isPending}>Remover</button></div>}
            {feedback && <p className="inline-feedback" role="status">{feedback}</p>}
          </section>

          <aside className="cart-summary" aria-label="Resumo do carrinho">
            <h2>Resumo do pedido</h2>
            <div className="summary-row"><span>Subtotal</span><strong>{cart.data?.subtotalEth} ETH</strong></div>
            <div className="summary-row"><span>Desconto</span><strong>− {cart.data?.discountEth} ETH</strong></div>
            <div className="summary-row"><span>Taxa de rede</span><strong>{cart.data?.networkFeeEth} ETH</strong></div>
            <div className="summary-total"><span>Total estimado</span><strong>{cart.data?.totalEth} ETH</strong></div>
            <p className="summary-note">A cotação será confirmada novamente na etapa de pagamento.</p>
            <Link className="hero-cta cart-checkout" to="/checkout">Continuar para pagamento <ArrowRight size={16} /></Link>
            <p className="summary-secure">Seus itens permanecem no carrinho se o pagamento falhar.</p>
          </aside>
        </div>
      )}
    </main>
  )
}

export default CartPage
