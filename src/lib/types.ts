export type NftCategory = "Arte digital" | "Fotografia" | "Música" | "Arte 3D" | "Colecionáveis" | "Generativa" | "Jogos" | "Assinaturas" | "Utilidade"
export type NetworkName = "Ethereum" | "Polygon" | "Solana"
export type OrderStatus = "pending" | "confirmed" | "rejected"

export interface Nft {
  id: string
  name: string
  creator: string
  category: NftCategory
  network: NetworkName
  priceEth: string
  edition: number
  available: number
  description: string
  image: string
  listedAt: string
  trendScore: number
  version: number
}

export interface Collector {
  id: string
  name: string
  email: string
  avatar: string
}

export interface MockUser extends Collector {
  passwordHash: string
}

export interface Wallet {
  id: string
  name: string
  address: string
  network: NetworkName
  primary: boolean
}

export interface CartLine {
  nftId: string
  quantity: number
}

export interface CartResponse {
  items: Array<CartLine & { nft: Nft; lineTotalEth: string }>
  subtotalEth: string
  discountEth: string
  networkFeeEth: string
  totalEth: string
  couponCode: string | null
  version: number
}

export interface Order {
  id: string
  ownerId?: string
  status: OrderStatus
  transactionReference: string
  items: Array<CartLine & { name: string; priceEth: string; lineTotalEth: string }>
  subtotalEth: string
  discountEth: string
  networkFeeEth: string
  totalEth: string
  walletAddress: string
  network: NetworkName
  customerName: string
  customerEmail: string
  createdAt: string
  version: number
}

export interface CatalogResponse {
  items: Nft[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  categoryCounts: Partial<Record<NftCategory, number>>
  networkCounts: Partial<Record<NetworkName, number>>
}

export interface CatalogSearch {
  q: string
  category: string
  network: string
  view: "all" | "new" | "trending"
  sort: "recent" | "price-asc" | "price-desc" | "popular"
  page: number
  minEth: string
  maxEth: string
}

export interface MockDatabase {
  users: Record<string, MockUser>
  sessions: Record<string, { userId: string; expiresAt: string }>
  nfts: Nft[]
  favorites: Record<string, string[]>
  carts: Record<string, { items: CartLine[]; couponCode: string | null; version: number }>
  wallets: Record<string, Wallet[]>
  orders: Record<string, Order>
  idempotency: Record<string, { orderId: string; payload: string }>
  scenario: "success" | "empty-results" | "slow" | "out-of-order" | "network-error" | "favorites-error" | "session-expired" | "payment-rejected" | "price-changed" | "sold-out" | "timeout" | "event-replay"
  catalogSeedVersion: number
  version: number
}
