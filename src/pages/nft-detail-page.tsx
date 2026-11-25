import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { ArrowLeft, ArrowUpRight, Heart, ShieldCheck, ShoppingBag } from "lucide-react"
import NftCard from "@/components/nft-card"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { getAccessToken, getCachedCollector, getVisitorId } from "@/lib/session"
import type { CatalogSearch } from "@/lib/types"

function NftDetailPage() {
  const { nftId } = useParams({ from: "/nft/$nftId" })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = getCachedCollector()?.id ?? "anonymous"
  const owner = getCachedCollector()?.id ?? getVisitorId()
  const [quantity, setQuantity] = useState(1)
  const [feedback, setFeedback] = useState("")
  const detail = useQuery({ queryKey: ["nft", nftId], queryFn: () => services.nft(nftId) })
  const favoriteKey = ["favorites", userId]
  const favorites = useQuery({ queryKey: favoriteKey, queryFn: services.favorites, enabled: Boolean(getAccessToken()), retry: false })
  const relatedSearch: CatalogSearch = { q: "", category: "", network: "", view: "all", sort: "popular", page: 1, minEth: "", maxEth: "" }
  const related = useQuery({ queryKey: ["nfts", relatedSearch], queryFn: () => services.catalog(relatedSearch) })
  const addToCart = useMutation({
    mutationFn: () => services.addCartItem(nftId, quantity),
    onSuccess: (cart) => {
      queryClient.setQueryData(["cart", owner], cart)
      setFeedback("NFT adicionado ao carrinho.")
    },
    onError: (error) => setFeedback(getApiError(error)),
  })
  const toggleFavorite = useMutation({
    mutationFn: (remove: boolean) => remove ? services.removeFavorite(nftId) : services.addFavorite(nftId),
    onSuccess: (result) => queryClient.setQueryData(favoriteKey, result),
    onError: (error) => setFeedback(getApiError(error, "Entre para salvar este NFT.")),
  })

  if (detail.isPending) return <main className="detail-page"><div className="detail-skeleton" aria-label="Carregando NFT" aria-busy="true" /></main>
  if (detail.isError) return (
    <main className="page-wrap detail-page">
      <Link className="back-link" to="/" hash="marketplace"><ArrowLeft size={16} /> Voltar ao mercado</Link>
      <div className="state-panel" role="alert"><h1>NFT não encontrado</h1><p>{getApiError(detail.error, "Esse colecionável não está mais disponível.")}</p><Link className="hero-cta" to="/">Explorar o mercado</Link></div>
    </main>
  )

  const nft = detail.data.nft
  const favorite = (favorites.data?.ids ?? []).includes(nft.id)
  const availableQuantity = Math.max(1, Math.min(nft.available, 99))
  const similar = (related.data?.items ?? []).filter((item) => item.id !== nft.id).slice(0, 3)

  return (
    <main className="page-wrap detail-page">
      <Link className="back-link" to="/" hash="marketplace"><ArrowLeft size={16} /> Voltar ao mercado</Link>
      <section className="detail-layout" aria-labelledby="detail-title">
        <div className="detail-art">
          <div className="detail-art__canvas"><img src={nft.image} alt={`Arte digital do NFT ${nft.name}`} width={768} height={768} fetchPriority="high" decoding="async" /></div>
          <p className="detail-art__caption"><ShieldCheck size={15} aria-hidden="true" /> Certificado digital de propriedade simulado</p>
        </div>
        <div className="detail-copy">
          <div className="detail-tags"><span>{nft.category}</span><span>{nft.network}</span></div>
          <p className="section-eyebrow">Coleção KURIO</p>
          <h1 id="detail-title">{nft.name}</h1>
          <p className="detail-creator">Criado por <strong>{nft.creator}</strong></p>
          <p className="detail-description">{nft.description}</p>

          <div className="detail-price-box">
            <span>Preço atual</span>
            <strong>{nft.priceEth} <small>ETH</small></strong>
            <p>{nft.available > 0 ? `${nft.available} unidades disponíveis` : "Edição esgotada"} · edição de {nft.edition}</p>
          </div>

          {nft.available > 0 && (
            <div className="detail-purchase-row">
              <label className="quantity-control"><span>Quantidade</span>
                <span className="quantity-control__buttons">
                  <button type="button" aria-label="Diminuir quantidade" onClick={() => setQuantity((value) => Math.max(1, value - 1))} disabled={quantity <= 1}>−</button>
                  <output aria-live="polite">{quantity}</output>
                  <button type="button" aria-label="Aumentar quantidade" onClick={() => setQuantity((value) => Math.min(availableQuantity, value + 1))} disabled={quantity >= availableQuantity}>+</button>
                </span>
              </label>
              <button className="hero-cta detail-buy" type="button" onClick={() => addToCart.mutate()} disabled={addToCart.isPending}>
                <ShoppingBag size={17} aria-hidden="true" /> {addToCart.isPending ? "Adicionando…" : "Adicionar ao carrinho"}
              </button>
            </div>
          )}

          <button className={`favorite-action${favorite ? " is-favorite" : ""}`} type="button" aria-pressed={favorite} onClick={() => {
            if (!getAccessToken()) { setFeedback("Entre na sua conta para manter favoritos sincronizados."); void navigate({ to: "/login", search: { redirect: `/nft/${nft.id}` } }); return }
            toggleFavorite.mutate(favorite)
          }}>
            <Heart size={17} fill={favorite ? "currentColor" : "none"} aria-hidden="true" /> {favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
          </button>
          {feedback && <p className="inline-feedback" role="status">{feedback}</p>}

          <div className="detail-metadata">
            <div><span>Rede</span><strong>{nft.network}</strong></div>
            <div><span>Categoria</span><strong>{nft.category}</strong></div>
            <div><span>Identificador</span><strong>{nft.id}</strong></div>
          </div>
          <Link className="detail-share" to="/cart">Ver carrinho <ArrowUpRight size={15} /></Link>
        </div>
      </section>

      {similar.length > 0 && <section className="related-section"><div className="marketplace-heading"><div><p className="section-eyebrow">Mais para descobrir</p><h2>Peças semelhantes</h2></div></div><div className="nft-grid nft-grid--three">{similar.map((item) => <NftCard key={item.id} nft={item} />)}</div></section>}
    </main>
  )
}

export default NftDetailPage
