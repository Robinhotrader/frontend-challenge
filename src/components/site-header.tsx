import { useEffect, useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { ArrowUpRight, Heart, Menu, Search, ShoppingBag, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { services } from "@/lib/services"
import { clearAccessToken, clearCachedCollector, getAccessToken, getCachedCollector, getVisitorId } from "@/lib/session"
import { resubscribeRealtime } from "@/lib/realtime"

const navigation = [
  { label: "Início", to: "/", hash: undefined },
  { label: "Mercado", to: "/", hash: "marketplace" },
  { label: "Criadores", to: "/", hash: "featured-creators" },
  { label: "Aprenda", to: "/", hash: "guide" },
] as const

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchText, setSearchText] = useState("")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const session = useQuery({ queryKey: ["session"], queryFn: services.session, enabled: Boolean(getAccessToken()), retry: false })
  const cachedCollector = getCachedCollector()
  const collector = session.data?.user ?? cachedCollector
  const owner = collector?.id ?? getVisitorId()
  const cart = useQuery({ queryKey: ["cart", owner], queryFn: services.cart, staleTime: 10_000 })
  const logout = useMutation({
    mutationFn: services.logout,
    onSettled: () => {
      clearAccessToken()
      clearCachedCollector()
      queryClient.clear()
      resubscribeRealtime()
      void navigate({ to: "/" })
    },
  })

  useEffect(() => {
    if (!session.isError || !getAccessToken()) return
    const redirect = `${window.location.pathname}${window.location.search}`
    clearAccessToken()
    clearCachedCollector()
    queryClient.clear()
    resubscribeRealtime()
    void navigate({ to: "/login", search: { redirect } })
  }, [session.isError, queryClient, navigate])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setMenuOpen(false)
    void navigate({
      to: "/",
      search: { q: searchText.trim(), category: "", network: "", sort: "recent", page: 1 },
      hash: "marketplace",
    })
  }

  const closeMenu = () => setMenuOpen(false)
  const cartCount = cart.data?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0
  const signedIn = Boolean(collector)
  const collectorName = collector?.name.trim().split(/\s+/)[0] || "Meu perfil"

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link className="brand" to="/" hash="inicio" aria-label="KURIO, início">
          <span className="brand__mark" aria-hidden="true" />
          <span className="brand__name">KURIO</span>
        </Link>

        <nav className="site-nav site-nav--desktop" aria-label="Navegação principal">
          {navigation.map((item) => (
            <Link className="site-nav__link" to={item.to} hash={item.hash} activeOptions={{ exact: true, includeHash: true, includeSearch: false }} key={item.label}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="site-header__actions">
          <form className="site-search" role="search" onSubmit={submitSearch}>
            <Search size={17} strokeWidth={1.8} aria-hidden="true" />
            <input aria-label="Buscar NFTs" placeholder="Buscar NFTs" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
            {searchText && <button className="search-clear" type="button" aria-label="Limpar busca" onClick={() => setSearchText("")}>×</button>}
          </form>
          <Link className="header-icon" to="/profile" aria-label="Favoritos e perfil">
            <Heart size={18} strokeWidth={1.8} />
          </Link>
          <Link className="header-icon header-icon--cart" to="/cart" aria-label={`Carrinho, ${cartCount} itens`}>
            <ShoppingBag size={18} strokeWidth={1.8} />
            {cartCount > 0 && <span className="cart-count" aria-hidden="true">{cartCount}</span>}
          </Link>
          {signedIn ? (
            <Link className="login-link login-link--profile" to="/profile" aria-label={`Perfil de ${collectorName}`} title={collectorName}>
              {collectorName}
            </Link>
          ) : (
            <Link className="login-link" to="/login">Entrar <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" /></Link>
          )}
          {signedIn && <button className="logout-link" type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>Sair</button>}
          <Button
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            size="icon-lg"
            variant="ghost"
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>
      </div>

      <nav className={`site-nav site-nav--mobile${menuOpen ? " is-open" : ""}`} aria-label="Navegação móvel" aria-hidden={!menuOpen}>
        <form className="site-search site-search--mobile" role="search" onSubmit={submitSearch}>
          <Search size={17} strokeWidth={1.8} aria-hidden="true" />
          <input aria-label="Buscar NFTs" placeholder="Buscar NFTs" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          {searchText && <button className="search-clear" type="button" aria-label="Limpar busca" onClick={() => setSearchText("")}>×</button>}
        </form>
        {navigation.map((item) => (
          <Link className="site-nav__link" to={item.to} hash={item.hash} activeOptions={{ exact: true, includeHash: true, includeSearch: false }} key={item.label} tabIndex={menuOpen ? 0 : -1} onClick={closeMenu}>
            {item.label}
          </Link>
        ))}
        <Link className="site-nav__link" to="/cart" tabIndex={menuOpen ? 0 : -1} onClick={closeMenu}>Carrinho ({cartCount})</Link>
        <Link className="site-nav__login" to={signedIn ? "/profile" : "/login"} aria-label={signedIn ? `Perfil de ${collectorName}` : undefined} tabIndex={menuOpen ? 0 : -1} onClick={closeMenu}>
          {signedIn ? collectorName : "Entrar"} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        {signedIn && <button className="mobile-logout" type="button" tabIndex={menuOpen ? 0 : -1} onClick={() => logout.mutate()}>Sair da conta</button>}
      </nav>
    </header>
  )
}

export default SiteHeader
