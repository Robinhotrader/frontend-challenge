import { useState, type FormEvent } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { ArrowLeft, ArrowRight, ChevronDown, SlidersHorizontal } from "lucide-react"
import HeroBanner from "@/components/hero-banner"
import NftCard from "@/components/nft-card"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { getAccessToken, getCachedCollector } from "@/lib/session"
import type { CatalogSearch, NetworkName, NftCategory } from "@/lib/types"

const categories: NftCategory[] = ["Arte digital", "Fotografia", "Música", "Arte 3D", "Colecionáveis", "Generativa", "Jogos", "Assinaturas", "Utilidade"]
const networks: NetworkName[] = ["Ethereum", "Polygon", "Solana"]
const MIN_PRICE_ETH = 0.02
const MAX_PRICE_ETH = 12.3

function formatPrice(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function CatalogPage() {
  const routeSearch = useSearch({ from: "/" })
  const search: CatalogSearch = {
    q: "", category: "", network: "", view: "all", sort: "recent", page: 1, minEth: "", maxEth: "",
    ...routeSearch,
  }
  const navigate = useNavigate({ from: "/" })
  const queryClient = useQueryClient()
  const userId = getCachedCollector()?.id ?? "anonymous"
  const [minPrice, setMinPrice] = useState(search.minEth)
  const [maxPrice, setMaxPrice] = useState(search.maxEth)
  const rangeMin = Math.max(MIN_PRICE_ETH, Math.min(Number(minPrice) || MIN_PRICE_ETH, MAX_PRICE_ETH - 0.01))
  const rangeMax = Math.max(rangeMin + 0.01, Math.min(Number(maxPrice) || MAX_PRICE_ETH, MAX_PRICE_ETH))
  const minPercent = ((rangeMin - MIN_PRICE_ETH) / (MAX_PRICE_ETH - MIN_PRICE_ETH)) * 100
  const maxPercent = ((rangeMax - MIN_PRICE_ETH) / (MAX_PRICE_ETH - MIN_PRICE_ETH)) * 100
  const [feedback, setFeedback] = useState("")
  const catalog = useQuery({
    queryKey: ["nfts", search],
    queryFn: ({ signal }) => services.catalog(search, signal),
    placeholderData: keepPreviousData,
  })
  const favoriteKey = ["favorites", userId]
  const favorites = useQuery({ queryKey: favoriteKey, queryFn: services.favorites, enabled: Boolean(getAccessToken()), retry: false })
  const favoriteMutation = useMutation({
    mutationFn: ({ id, remove }: { id: string; remove: boolean }) => remove ? services.removeFavorite(id) : services.addFavorite(id),
    onMutate: async ({ id, remove }) => {
      await queryClient.cancelQueries({ queryKey: favoriteKey })
      const previous = queryClient.getQueryData<{ ids: string[] }>(favoriteKey) ?? { ids: [] }
      const ids = previous?.ids ?? []
      queryClient.setQueryData(favoriteKey, { ids: remove ? ids.filter((item) => item !== id) : [...ids, id] })
      return { previous }
    },
    onError: (error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(favoriteKey, context.previous)
      setFeedback(getApiError(error, "Não foi possível salvar o favorito. Tente novamente."))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: favoriteKey }),
  })

  const updateSearch = (patch: Partial<CatalogSearch>, resetScroll = true) => {
    void navigate({ search: (previous) => ({ ...previous, ...patch, page: patch.page ?? 1 }), resetScroll })
  }

  const applyPrice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    updateSearch({ minEth: minPrice.trim(), maxEth: maxPrice.trim() })
  }

  const toggleFavorite = (id: string) => {
    if (!getAccessToken()) {
      setFeedback("Entre na sua conta para salvar NFTs nos favoritos.")
      return
    }
    const remove = (favorites.data?.ids ?? []).includes(id)
    favoriteMutation.mutate({ id, remove })
  }

  const creatorFilter = (creator: string) => updateSearch({ q: creator, category: "", network: "", page: 1 })
  const items = catalog.data?.items ?? []
  const pageCount = catalog.data?.pageCount ?? 1

  return (
    <>
      <HeroBanner />
      <section className="marketplace-content" id="marketplace" aria-labelledby="marketplace-title">
        <div className="marketplace-heading">
          <div>
            <p className="section-eyebrow">Descubra novas peças</p>
            <h2 id="marketplace-title">Explore o mercado</h2>
          </div>
          <p className="marketplace-heading__aside">Colecionáveis digitais selecionados pela comunidade KURIO.</p>
        </div>

        {feedback && <p className="inline-feedback" role="status">{feedback}</p>}

        <div className="catalog-layout">
          <aside className="catalog-filters" aria-label="Filtros do catálogo">
            <div className="catalog-filters__title"><SlidersHorizontal size={16} aria-hidden="true" /> Filtros</div>
            <fieldset className="catalog-filters__section catalog-filters__section--collections">
              <legend>Coleções</legend>
              <label className="sr-only" htmlFor="category-filter">Categoria</label>
              <select className="filter-choice-list" id="category-filter" size={categories.length + 1} value={search.category} onChange={(event) => updateSearch({ category: event.target.value })}>
                <option value="">Todas as categorias</option>
                {categories.map((category) => <option value={category} key={category}>{category} ({catalog.data?.categoryCounts?.[category] ?? 0})</option>)}
              </select>
            </fieldset>

            <fieldset className="catalog-filters__section catalog-filters__section--networks">
              <legend>Rede</legend>
              <label className="sr-only" htmlFor="network-filter">Rede</label>
              <select className="filter-choice-list" id="network-filter" size={networks.length + 1} value={search.network} onChange={(event) => updateSearch({ network: event.target.value })}>
                <option value="">Todas as redes</option>
                {networks.map((network) => <option value={network} key={network}>{network} ({catalog.data?.networkCounts?.[network] ?? 0})</option>)}
              </select>
            </fieldset>

            <form className="price-filter" onSubmit={applyPrice}>
              <p className="filter-label">Faixa de preço <small>ETH</small></p>
              <div className="price-range" aria-label="Ajuste da faixa de preço">
                <div className="price-range__track" aria-hidden="true"><span style={{ left: `${minPercent}%`, right: `${100 - maxPercent}%` }} /></div>
                <label className="sr-only" htmlFor="min-price-range">Controle deslizante do preço mínimo em ETH</label>
                <input id="min-price-range" type="range" min={MIN_PRICE_ETH} max={MAX_PRICE_ETH} step="0.01" value={rangeMin} aria-label="Controle deslizante do preço mínimo em ETH" onChange={(event) => setMinPrice(Math.min(Number(event.target.value), rangeMax - 0.01).toFixed(2))} />
                <label className="sr-only" htmlFor="max-price-range">Controle deslizante do preço máximo em ETH</label>
                <input id="max-price-range" type="range" min={MIN_PRICE_ETH} max={MAX_PRICE_ETH} step="0.01" value={rangeMax} aria-label="Controle deslizante do preço máximo em ETH" onChange={(event) => setMaxPrice(Math.max(Number(event.target.value), rangeMin + 0.01).toFixed(2))} />
              </div>
              <p className="price-range__value">Preço: {formatPrice(rangeMin)} – {formatPrice(rangeMax)} ETH</p>
              <div className="price-filter__fields">
                <label><span className="sr-only">Preço mínimo em ETH</span><input aria-label="Preço mínimo em ETH" inputMode="decimal" placeholder="Mín." value={minPrice} onChange={(event) => setMinPrice(event.target.value)} /></label>
                <span aria-hidden="true">—</span>
                <label><span className="sr-only">Preço máximo em ETH</span><input aria-label="Preço máximo em ETH" inputMode="decimal" placeholder="Máx." value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label>
              </div>
              <button className="filter-apply" type="submit">Aplicar</button>
            </form>

            <button className="filter-reset" type="button" onClick={() => {
              setMinPrice("")
              setMaxPrice("")
              updateSearch({ q: "", category: "", network: "", minEth: "", maxEth: "", sort: "recent", page: 1 })
            }}>Limpar filtros</button>
          </aside>

          <div className="catalog-results">
            <div className="catalog-toolbar">
              <div className="catalog-tabs" role="group" aria-label="Visualização do catálogo">
                <button className={`catalog-tab${search.view === "all" ? " is-active" : ""}`} type="button" aria-pressed={search.view === "all"} onClick={() => updateSearch({ view: "all", sort: "recent" })}>Todos os NFTs</button>
                <button className={`catalog-tab${search.view === "new" ? " is-active" : ""}`} type="button" aria-pressed={search.view === "new"} onClick={() => updateSearch({ view: "new", sort: "recent" })}>Novos lançamentos</button>
                <button className={`catalog-tab${search.view === "trending" ? " is-active" : ""}`} type="button" aria-pressed={search.view === "trending"} onClick={() => updateSearch({ view: "trending", sort: "popular" })}>Em alta</button>
              </div>
              <label className="sort-select">
                <span>Ordenar</span>
                <select aria-label="Ordenar NFTs" value={search.sort} onChange={(event) => {
                  const sort = event.target.value as CatalogSearch["sort"]
                  updateSearch({ sort, view: sort === "popular" ? "trending" : "all" })
                }}>
                  <option value="recent">Mais recentes</option>
                  <option value="price-asc">Menor preço</option>
                  <option value="price-desc">Maior preço</option>
                  <option value="popular">Mais populares</option>
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
            </div>
            <p className="catalog-toolbar__count">{catalog.isFetching && catalog.data ? "Atualizando…" : `${catalog.data?.total ?? 0} NFTs encontrados`}</p>

            {catalog.isPending ? (
              <div className="nft-grid" aria-label="Carregando NFTs" aria-busy="true">
                {Array.from({ length: 9 }, (_, index) => <div className="nft-skeleton" key={index}><span /><i /><i /></div>)}
              </div>
            ) : catalog.isError ? (
              <div className="state-panel" role="alert">
                <h3>Não conseguimos carregar o catálogo</h3>
                <p>{getApiError(catalog.error)}</p>
                <button className="secondary-button" type="button" onClick={() => void catalog.refetch()}>Tentar novamente</button>
              </div>
            ) : items.length === 0 ? (
              <div className="state-panel" role="status">
                <h3>Nenhum NFT encontrado</h3>
                <p>Ajuste a busca ou limpe os filtros para ver outras coleções.</p>
                <button className="secondary-button" type="button" onClick={() => updateSearch({ q: "", category: "", network: "", minEth: "", maxEth: "", page: 1 })}>Limpar busca</button>
              </div>
            ) : (
              <div className="nft-grid">
                {items.map((nft) => (
                  <NftCard key={nft.id} nft={nft} favorite={(favorites.data?.ids ?? []).includes(nft.id)} onToggleFavorite={toggleFavorite} />
                ))}
              </div>
            )}

            {pageCount > 1 && (
              <nav className="pagination" aria-label="Paginação do catálogo">
                <button className="pagination__button" type="button" aria-label="Página anterior" disabled={search.page <= 1} onClick={() => updateSearch({ page: search.page - 1 }, false)}><ArrowLeft size={16} /></button>
                <span>Página <strong>{search.page}</strong> de {pageCount}</span>
                <button className="pagination__button" type="button" aria-label="Próxima página" disabled={search.page >= pageCount} onClick={() => updateSearch({ page: search.page + 1 }, false)}><ArrowRight size={16} /></button>
              </nav>
            )}
          </div>
        </div>
      </section>

      <section className="creators-strip" id="featured-creators" aria-labelledby="creators-title">
        <div className="creators-strip__heading">
          <div><p className="section-eyebrow">Arte com assinatura</p><h2 id="creators-title">Criadores em destaque</h2></div>
          <p>Conheça quem está construindo a próxima geração de colecionáveis digitais.</p>
        </div>
        <div className="creator-list">
          {["Luna Costa", "Rafa Moraes", "Studio Canopy", "Nina Vale"].map((creator, index) => (
            <button className="creator-chip" type="button" key={creator} onClick={() => creatorFilter(creator)}>
              <span className={`creator-chip__avatar tone-${index + 1}`} aria-hidden="true">{creator.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>
              <span>{creator}</span><span className="creator-chip__arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
      </section>
    </>
  )
}

export default CatalogPage
