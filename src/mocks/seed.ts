const apeImage = "/kurio-ape.webp"
import elderMonkImage from "@/assets/kurio-monk-elder.jpg"
import youngCapImage from "@/assets/kurio-young-cap.jpg"
import babyNoHatImage from "@/assets/kurio-baby-no-hat.jpg"
import youngNoHatImage from "@/assets/kurio-young-no-hat.jpg"
import artistBeretImage from "@/assets/kurio-artist-beret.jpg"
import type { MockDatabase, Nft, Wallet } from "@/lib/types"

export const CATALOG_SEED_VERSION = 5
const dayInMs = 24 * 60 * 60 * 1000

const names = [
  "Emerald Ape #042", "Sage Nomad #009", "Neon Vessel #552", "Baby Canopy #118",
  "Violet Nomad #314", "Canopy Runner #104", "Jungle Signal #077", "Golden Hour #201",
  "Quiet Orbit #650", "Wild Current #018", "Moonlit Grove #411", "Solar Drift #205",
  "Prism Keeper #093", "Moss Runner #581", "Ether Garden #124", "Velvet Echo #706",
  "Canopy Dream #331", "Pixel Shaman #047", "Ancient Circuit #992", "Amber Bloom #164",
  "Forest Frequency #521", "Blue Canopy #088", "Rune Collector #719", "Sunset Relic #234",
  "Dream Weaver #861", "Jade Signal #153", "Golden Nomad #940", "Misty Horizon #061",
  "Hidden Temple #327", "Night Orchard #401",
]

const creators = ["Luna Costa", "Rafa Moraes", "K. Santos", "Studio Canopy", "Nina Vale"]
const categories = ["Arte digital", "Fotografia", "Música", "Arte 3D", "Colecionáveis", "Generativa", "Jogos", "Assinaturas", "Utilidade"] as const
const networks = ["Ethereum", "Polygon", "Solana"] as const
const prices = ["1.19", "1.69", "1.99", "1.29", "1.39", "1.79", "0.89", "2.05", "0.65", "1.18"]
const additionalArt = Object.entries(import.meta.glob<string>("@/assets/kurio-nft-*.jpg", { eager: true, import: "default" }))
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([, image]) => image)
const characterDescriptions = [
  "Um macaco de pelo castanho com olhos verdes, jaqueta violeta e acabamento dourado.",
  "Um jovem macaco de pelo escuro, olhos azuis, boné vinho e jaqueta lilás.",
  "Um macaco ruivo de olhos dourados, fones no pescoço e jaqueta azul-petróleo.",
  "Um macaco de pelo prateado, olhos lavanda, óculos ameixa e jaqueta mostarda.",
  "Um monge macaco idoso de pelo castanho acinzentado, olhos cor de avelã e túnica azul-petróleo.",
  "Um sábio macaco idoso de pelo branco, olhos azuis, turbante ameixa e túnica dourada.",
  "Um monge macaco idoso de pelo cinza, olhos verdes, túnica vinho e pingente de jade.",
  "Um sábio macaco de pelo cobre, barba branca, chapéu oliva e veste azul-marinho.",
  "Um jovem macaco de pelo castanho, olhos azuis, brinco dourado e paletó azul-marinho.",
  "Um jovem macaco de pelo claro, olhos violeta, moletom mostarda e colete jeans.",
  "Um jovem macaco ruivo de olhos âmbar, faixa ameixa e jaqueta verde-musgo.",
  "Um jovem macaco de pelo escuro e grisalho, óculos redondos, casaco carvão e cachecol verde-azulado.",
  "Um macaco bebê de pelo cinza-claro, olhos lavanda e colete de tricô coral.",
  "Um macaco bebê de pelo castanho-escuro, olhos dourados, jardineira menta e lenço azul.",
  "Um macaco bebê ruivo de olhos verde-azulados, roupa amarela e cachecol listrado.",
  "Um macaco bebê de pelo prateado, olhos cor de avelã e jardineira azul-clara.",
  "Uma artista macaca de pelo escuro, olhos turquesa, boina açafrão e casaco azul-petróleo.",
  "Uma artista macaca de pelo prateado, olhos violeta, avental azul e lenço coral.",
  "Uma artista macaca ruiva de olhos âmbar, boina verde e casaco marfim.",
  "Uma artista macaca de pelo carvão, olhos aqua, gorro laranja e jaqueta ameixa.",
  "Um jovem macaco de pelo escuro, olhos azuis, boné vinho e jaqueta varsity lilás.",
  "Um macaco de pelo cinza-claro, olhos verdes, boné azul-marinho e jaqueta mostarda.",
  "Um macaco de pelo carvão, olhos âmbar, chapéu bucket claro e jaqueta verde-petróleo.",
  "Um jovem macaco canela de olhos violeta, gorro azul e jaqueta bordô.",
]
const characterArt = [
  { image: apeImage, description: "Um macaco colecionável de pelo castanho, óculos redondos e jaqueta verde-esmeralda." },
  { image: elderMonkImage, description: "Um monge macaco idoso de pelo prateado, túnica ameixa e chapéu bucket verde-oliva." },
  { image: youngNoHatImage, description: "Um jovem macaco de pelo escuro, sem chapéu, com paletó marfim e gola verde." },
  { image: babyNoHatImage, description: "Um macaco bebê de pelo dourado, sem chapéu, com roupa de tricô e cachecol menta." },
  { image: artistBeretImage, description: "Uma artista macaca de pelo ruivo, boina índigo e casaco de pintura ameixa." },
  { image: youngCapImage, description: "Um jovem macaco sorridente de boné verde e jaqueta varsity esmeralda." },
  ...additionalArt.map((image, index) => ({ image, description: characterDescriptions[index] })),
]

if (characterArt.length !== names.length) {
  throw new Error(`O catálogo precisa de ${names.length} artes exclusivas; encontrou ${characterArt.length}.`)
}

export const seedNfts: Nft[] = names.map((name, index) => ({
  id: `nft-${String(index + 1).padStart(3, "0")}`,
  name,
  creator: creators[index % creators.length],
  category: categories[index % categories.length],
  network: networks[index % networks.length],
  priceEth: prices[index % prices.length],
  edition: 50 + ((index * 13) % 450),
  available: index === 4 ? 0 : 1 + ((index * 7) % 17),
  description: `${characterArt[index].description} Esta peça digital da coleção KURIO inclui certificado e histórico de propriedade simulados.`,
  image: characterArt[index].image,
  listedAt: new Date(Date.now() - (index % 30) * dayInMs).toISOString(),
  trendScore: 100 - ((index * 37) % 100),
  version: 1,
}))

const initialUsers = [
  { id: "user-ana", name: "Ana Costa", email: "ana@kurio.test", avatar: "AC" },
  { id: "user-bruno", name: "Bruno Santos", email: "bruno@kurio.test", avatar: "BS" },
]

export async function hashPassword(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(password)
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function createSeedDatabase(): Promise<MockDatabase> {
  const passwordHash = await hashPassword("jungle123")
  const users = Object.fromEntries(
    initialUsers.map((user) => [user.id, { ...user, passwordHash }]),
  )
  const wallets: Record<string, Wallet[]> = {
    "user-ana": [
      { id: "wallet-ana-1", name: "MetaMask", address: "0x71C7...4A91", network: "Ethereum", primary: true },
      { id: "wallet-ana-2", name: "Polygon wallet", address: "0xB20D...98E2", network: "Polygon", primary: false },
    ],
    "user-bruno": [
      { id: "wallet-bruno-1", name: "Phantom", address: "7xP9...q2Lm", network: "Solana", primary: true },
    ],
  }
  return {
    users,
    sessions: {},
    nfts: structuredClone(seedNfts),
    favorites: { "user-ana": ["nft-001", "nft-004"], "user-bruno": ["nft-003"] },
    carts: {
      guest: { items: [], couponCode: null, version: 1 },
      "user-ana": { items: [], couponCode: null, version: 1 },
      "user-bruno": { items: [], couponCode: null, version: 1 },
    },
    wallets,
    orders: {},
    idempotency: {},
    scenario: "success",
    catalogSeedVersion: CATALOG_SEED_VERSION,
    version: 1,
  }
}
