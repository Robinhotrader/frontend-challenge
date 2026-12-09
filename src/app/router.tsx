import { createRootRoute, createRoute, createRouter, lazyRouteComponent, redirect } from "@tanstack/react-router"
import App from "@/App"
import { clearAccessToken, clearCachedCollector, getAccessToken } from "@/lib/session"
import { services } from "@/lib/services"
import type { CatalogSearch } from "@/lib/types"

const CatalogPage = lazyRouteComponent(() => import("@/pages/catalog-page"))
const NftDetailPage = lazyRouteComponent(() => import("@/pages/nft-detail-page"))
const CartPage = lazyRouteComponent(() => import("@/pages/cart-page"))
const CheckoutPage = lazyRouteComponent(() => import("@/pages/checkout-pages"), "CheckoutPage")
const OrderStatusPage = lazyRouteComponent(() => import("@/pages/checkout-pages"), "OrderStatusPage")
const LoginPage = lazyRouteComponent(() => import("@/pages/auth-pages"), "LoginPage")
const RegisterPage = lazyRouteComponent(() => import("@/pages/auth-pages"), "RegisterPage")
const ProfilePage = lazyRouteComponent(() => import("@/pages/account-pages"), "ProfilePage")
const PurchasesPage = lazyRouteComponent(() => import("@/pages/account-pages"), "PurchasesPage")
const WalletsPage = lazyRouteComponent(() => import("@/pages/account-pages"), "WalletsPage")

const rootRoute = createRootRoute({
  component: App,
  notFoundComponent: () => <main className="page-wrap"><section className="state-panel"><p className="section-eyebrow">Página não encontrada</p><h1>Esse endereço não existe</h1><a className="hero-cta" href="/">Voltar ao mercado</a></section></main>,
})

function validateCatalogSearch(search: Record<string, unknown>): Partial<CatalogSearch> {
  const sort = search.sort
  return {
    q: typeof search.q === "string" ? search.q : "",
    category: typeof search.category === "string" ? search.category : "",
    network: typeof search.network === "string" ? search.network : "",
    view: search.view === "new" || search.view === "trending" ? search.view : "all",
    sort: sort === "price-asc" || sort === "price-desc" || sort === "popular" ? sort : "recent",
    page: Number.isFinite(Number(search.page)) && Number(search.page) > 0 ? Math.floor(Number(search.page)) : 1,
    minEth: typeof search.minEth === "string" ? search.minEth : "",
    maxEth: typeof search.maxEth === "string" ? search.maxEth : "",
  }
}

function validateLoginSearch(search: Record<string, unknown>): { redirect?: string } {
  return { redirect: typeof search.redirect === "string" ? search.redirect : undefined }
}

async function requireCollector({ location }: { location: { href: string } }) {
  if (!getAccessToken()) throw redirect({ to: "/login", search: { redirect: location.href } })
  try {
    await services.session()
  } catch {
    clearAccessToken()
    clearCachedCollector()
    throw redirect({ to: "/login", search: { redirect: location.href } })
  }
}

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", validateSearch: validateCatalogSearch, component: CatalogPage })
const detailRoute = createRoute({ getParentRoute: () => rootRoute, path: "/nft/$nftId", component: NftDetailPage })
const cartRoute = createRoute({ getParentRoute: () => rootRoute, path: "/cart", component: CartPage })
const checkoutRoute = createRoute({ getParentRoute: () => rootRoute, path: "/checkout", beforeLoad: requireCollector, component: CheckoutPage })
const orderRoute = createRoute({ getParentRoute: () => rootRoute, path: "/orders/$orderId", beforeLoad: requireCollector, component: OrderStatusPage })
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: "/login", validateSearch: validateLoginSearch, component: LoginPage })
const registerRoute = createRoute({ getParentRoute: () => rootRoute, path: "/register", component: RegisterPage })
const profileRoute = createRoute({ getParentRoute: () => rootRoute, path: "/profile", beforeLoad: requireCollector, component: ProfilePage })
const purchasesRoute = createRoute({ getParentRoute: () => rootRoute, path: "/purchases", beforeLoad: requireCollector, component: PurchasesPage })
const walletsRoute = createRoute({ getParentRoute: () => rootRoute, path: "/wallets", beforeLoad: requireCollector, component: WalletsPage })

const routeTree = rootRoute.addChildren([indexRoute, detailRoute, cartRoute, checkoutRoute, orderRoute, loginRoute, registerRoute, profileRoute, purchasesRoute, walletsRoute])

export const router = createRouter({ routeTree, defaultPreload: "intent", scrollRestoration: true })

declare module "@tanstack/react-router" {
  interface Register { router: typeof router }
}
