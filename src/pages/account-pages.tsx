import { useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowUpRight, Check, Edit3, Plus, ShieldCheck, Trash2, WalletCards } from "lucide-react"
import NftCard from "@/components/nft-card"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { getCachedCollector, saveCachedCollector } from "@/lib/session"
import type { NetworkName, Order, Wallet } from "@/lib/types"

const orderStatusLabels: Record<Order["status"], string> = {
  pending: "Em processamento",
  confirmed: "Concluída",
  rejected: "Recusada",
}

function formatOrderDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
}

function ProfilePage() {
  const queryClient = useQueryClient()
  const userId = getCachedCollector()?.id ?? "anonymous"
  const profileKey = ["profile", userId]
  const favoritesKey = ["favorites", userId]
  const profile = useQuery({ queryKey: profileKey, queryFn: services.profile, retry: false })
  const favoriteIds = useQuery({ queryKey: favoritesKey, queryFn: services.favorites, retry: false })
  const savedItems = useQuery({
    queryKey: ["favorite-nfts", userId, favoriteIds.data?.ids],
    queryFn: async () => Promise.all((favoriteIds.data?.ids ?? []).map(async (id) => (await services.nft(id)).nft)),
    enabled: Boolean(favoriteIds.data?.ids.length),
  })
  const [name, setName] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [avatar, setAvatar] = useState<string | null>(null)
  const [profileMessage, setProfileMessage] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [passwordMessage, setPasswordMessage] = useState("")

  const saveProfile = useMutation({
    mutationFn: () => {
      const current = profile.data?.user
      return services.updateProfile({
        name: name === null ? current?.name ?? "" : name.trim(),
        email: email === null ? current?.email ?? "" : email.trim(),
        avatar: avatar === null ? current?.avatar ?? "" : avatar.trim() || (name ?? current?.name ?? "").slice(0, 2).toUpperCase(),
      })
    },
    onSuccess: ({ user }) => {
      setProfileMessage("Perfil atualizado.")
      setName(user.name)
      setEmail(user.email)
      setAvatar(user.avatar)
      saveCachedCollector(user)
      queryClient.setQueryData(profileKey, { user })
      queryClient.setQueryData(["session"], { user })
      void queryClient.invalidateQueries({ queryKey: ["profile"] })
    },
    onError: (error) => setProfileMessage(getApiError(error)),
  })
  const changePassword = useMutation({
    mutationFn: () => services.changePassword(currentPassword, newPassword),
    onSuccess: () => { setCurrentPassword(""); setNewPassword(""); setPasswordMessage("Senha alterada.") },
    onError: (error) => setPasswordMessage(getApiError(error)),
  })
  const removeFavorite = useMutation({
    mutationFn: (id: string) => services.removeFavorite(id),
    onSuccess: (result) => {
      queryClient.setQueryData(favoritesKey, result)
      void queryClient.invalidateQueries({ queryKey: ["favorite-nfts", userId] })
    },
  })

  const user = profile.data?.user

  const submitProfile = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setProfileMessage(""); saveProfile.mutate() }
  const submitPassword = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPasswordMessage(""); changePassword.mutate() }

  if (profile.isPending) return <main className="page-wrap"><div className="inline-loading" role="status">Carregando perfil…</div></main>
  if (profile.isError || !user) return <main className="page-wrap"><div className="state-panel" role="alert"><h1>Entre para acessar seu perfil</h1><p>{getApiError(profile.error, "Sua sessão expirou ou não está ativa.")}</p><Link className="hero-cta" to="/login" search={{ redirect: "/profile" }}>Entrar</Link></div></main>

  return (
    <main className="page-wrap account-page">
      <div className="page-heading"><p className="section-eyebrow">Área do colecionador</p><h1>Meu perfil</h1><p>Seus dados, favoritos, compras e segurança da conta.</p></div>
      <div className="account-layout">
        <aside className="account-nav" aria-label="Menu da conta">
          <div className="account-identity"><span className="account-avatar">{user.avatar}</span><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
          <Link className="account-nav__link is-active" to="/profile">Perfil</Link>
          <Link className="account-nav__link" to="/wallets">Carteiras</Link>
          <Link className="account-nav__link" to="/purchases">Compras</Link>
          <Link className="account-nav__link" to="/cart">Carrinho</Link>
        </aside>
        <div className="account-content">
          <section className="account-card" aria-labelledby="profile-info-title">
            <div className="account-card__heading"><div><p className="section-eyebrow">Seus dados</p><h2 id="profile-info-title">Informações pessoais</h2></div><span className="profile-large-avatar">{avatar || user.avatar}</span></div>
            <form className="form-grid" onSubmit={submitProfile}>
              <label>Nome<input autoComplete="name" required minLength={2} value={name ?? user.name} onChange={(event) => setName(event.target.value)} /></label>
              <label>E-mail<input autoComplete="email" type="email" required value={email ?? user.email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Iniciais do avatar<input maxLength={2} value={avatar ?? user.avatar} onChange={(event) => setAvatar(event.target.value.toUpperCase())} /><small>Use até duas letras para a imagem do perfil.</small></label>
              <div className="form-actions"><button className="hero-cta" type="submit" disabled={saveProfile.isPending}>{saveProfile.isPending ? "Salvando…" : "Salvar alterações"}</button>{profileMessage && <p role="status">{profileMessage}</p>}</div>
            </form>
          </section>

          <section className="account-card" aria-labelledby="password-title">
            <div className="account-card__heading"><div><p className="section-eyebrow">Segurança</p><h2 id="password-title">Alterar senha</h2></div><ShieldCheck size={21} aria-hidden="true" /></div>
            <form className="form-grid" onSubmit={submitPassword}>
              <label>Senha atual<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
              <label>Nova senha<input type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
              <div className="form-actions"><button className="secondary-button" type="submit" disabled={changePassword.isPending}>{changePassword.isPending ? "Atualizando…" : "Atualizar senha"}</button>{passwordMessage && <p role="status">{passwordMessage}</p>}</div>
            </form>
          </section>

          <section className="account-card" aria-labelledby="favorites-title">
            <div className="account-card__heading"><div><p className="section-eyebrow">Sua lista</p><h2 id="favorites-title">NFTs favoritos</h2></div><span>{favoriteIds.data?.ids.length ?? 0} salvos</span></div>
            {savedItems.isPending && favoriteIds.data?.ids.length ? <div className="inline-loading" role="status">Carregando favoritos…</div> : savedItems.data?.length ? <div className="nft-grid nft-grid--three">{savedItems.data.map((nft) => <NftCard key={nft.id} nft={nft} favorite onToggleFavorite={(id) => removeFavorite.mutate(id)} />)}</div> : <p className="muted-copy">Seus NFTs favoritos aparecerão aqui.</p>}
          </section>
        </div>
      </div>
    </main>
  )
}

function PurchasesPage() {
  const user = getCachedCollector()
  const userId = user?.id ?? "anonymous"
  const orders = useQuery({
    queryKey: ["orders", userId],
    queryFn: services.orders,
    retry: false,
    refetchOnMount: "always",
    refetchInterval: (query) => query.state.data?.orders.some((order) => order.status === "pending") ? 700 : false,
  })
  const orderList = orders.data?.orders ?? []

  if (orders.isPending) return <main className="page-wrap"><div className="inline-loading" role="status">Carregando compras…</div></main>
  if (orders.isError) return <main className="page-wrap"><div className="state-panel" role="alert"><h1>Não conseguimos carregar suas compras</h1><p>{getApiError(orders.error)}</p><button className="secondary-button" type="button" onClick={() => void orders.refetch()}>Tentar novamente</button></div></main>

  return (
    <main className="page-wrap account-page">
      <div className="page-heading"><p className="section-eyebrow">Área do colecionador</p><h1>Compras realizadas</h1><p>Consulte seus pedidos, itens e comprovantes da demonstração.</p></div>
      <div className="account-layout">
        <aside className="account-nav" aria-label="Menu da conta">
          <div className="account-identity"><span className="account-avatar">{user?.avatar}</span><div><strong>{user?.name}</strong><span>{user?.email}</span></div></div>
          <Link className="account-nav__link" to="/profile">Perfil</Link>
          <Link className="account-nav__link" to="/wallets">Carteiras</Link>
          <Link className="account-nav__link is-active" to="/purchases">Compras</Link>
          <Link className="account-nav__link" to="/cart">Carrinho</Link>
        </aside>
        <div className="account-content">
          <section className="account-card" aria-labelledby="purchase-history-title">
            <div className="account-card__heading"><div><p className="section-eyebrow">Histórico</p><h2 id="purchase-history-title">Seus pedidos</h2></div><span>{orderList.length} {orderList.length === 1 ? "pedido" : "pedidos"}</span></div>
            {orderList.length ? (
              <div className="purchase-history__list">
                {orderList.map((order) => (
                  <article className="purchase-order" key={order.id}>
                    <div className="purchase-order__top">
                      <div className="purchase-order__heading"><h3>Pedido {order.id.slice(-8).toUpperCase()}</h3><span>{formatOrderDate(order.createdAt)} · {order.network}</span></div>
                      <span className={`purchase-status purchase-status--${order.status}`}>{orderStatusLabels[order.status]}</span>
                    </div>
                    <ul className="purchase-order__items">
                      {order.items.map((item) => <li key={item.nftId}><span>{item.quantity} × {item.name}</span><strong>{item.lineTotalEth} ETH</strong></li>)}
                    </ul>
                    <div className="purchase-order__footer">
                      <div className="purchase-order__total"><span>Total</span><strong>{order.totalEth} ETH</strong></div>
                      <Link className="purchase-order__link" to="/orders/$orderId" params={{ orderId: order.id }}>Ver pedido <ArrowUpRight size={15} aria-hidden="true" /></Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-purchases" role="status"><p>Suas compras aparecerão aqui depois que um pedido for criado.</p><Link className="hero-cta" to="/">Explorar NFTs<ArrowUpRight size={15} aria-hidden="true" /></Link></div>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}

function WalletsPage() {
  const queryClient = useQueryClient()
  const userId = getCachedCollector()?.id ?? "anonymous"
  const walletsKey = ["wallets", userId]
  const wallets = useQuery({ queryKey: walletsKey, queryFn: services.wallets, retry: false })
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [network, setNetwork] = useState<NetworkName>("Ethereum")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [editAddress, setEditAddress] = useState("")
  const [feedback, setFeedback] = useState("")
  const syncWallets = (result: { wallets: Wallet[] }) => queryClient.setQueryData(walletsKey, result)
  const createWallet = useMutation({
    mutationFn: () => services.createWallet({ name: name.trim(), address: address.trim(), network }),
    onSuccess: (result) => { syncWallets(result); setName(""); setAddress(""); setFeedback("Carteira adicionada.") },
    onError: (error) => setFeedback(getApiError(error)),
  })
  const updateWallet = useMutation({
    mutationFn: ({ id, values }: { id: string; values: Partial<Wallet> }) => services.updateWallet(id, values),
    onSuccess: (result) => { syncWallets(result); setEditingId(null); setFeedback("Carteira atualizada.") },
    onError: (error) => setFeedback(getApiError(error)),
  })
  const deleteWallet = useMutation({
    mutationFn: services.deleteWallet,
    onSuccess: (result) => { syncWallets(result); setFeedback("Carteira removida.") },
    onError: (error) => setFeedback(getApiError(error)),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setFeedback(""); createWallet.mutate() }
  const list = wallets.data?.wallets ?? []
  if (wallets.isPending) return <main className="page-wrap"><div className="inline-loading" role="status">Carregando carteiras…</div></main>
  if (wallets.isError) return <main className="page-wrap"><div className="state-panel" role="alert"><h1>Entre para acessar suas carteiras</h1><p>{getApiError(wallets.error)}</p><Link className="hero-cta" to="/login" search={{ redirect: "/wallets" }}>Entrar</Link></div></main>

  return (
    <main className="page-wrap account-page">
      <div className="page-heading"><p className="section-eyebrow">Conta do colecionador</p><h1>Minhas carteiras</h1><p>Cadastre e escolha carteiras fictícias para os pagamentos de demonstração.</p></div>
      <div className="account-layout">
        <aside className="account-nav" aria-label="Menu da conta"><div className="account-identity"><span className="account-avatar">{getCachedCollector()?.avatar}</span><div><strong>{getCachedCollector()?.name}</strong><span>{getCachedCollector()?.email}</span></div></div><Link className="account-nav__link" to="/profile">Perfil</Link><Link className="account-nav__link is-active" to="/wallets">Carteiras</Link><Link className="account-nav__link" to="/purchases">Compras</Link><Link className="account-nav__link" to="/cart">Carrinho</Link></aside>
        <div className="account-content">
          <section className="account-card" aria-labelledby="wallet-list-title"><div className="account-card__heading"><div><p className="section-eyebrow">Endereços</p><h2 id="wallet-list-title">Carteiras cadastradas</h2></div><span>{list.length} carteiras</span></div>
            {list.length ? <div className="wallet-list">{list.map((wallet) => (
              <article className="wallet-row" key={wallet.id}>
                <div className="wallet-row__icon"><WalletCards size={19} /></div>
                <div className="wallet-row__main">
                  {editingId === wallet.id ? (
                    <div className="wallet-edit"><label>Nome<input value={editName} onChange={(event) => setEditName(event.target.value)} /></label><label>Endereço<input value={editAddress} onChange={(event) => setEditAddress(event.target.value)} /></label><div><button className="secondary-button" type="button" onClick={() => updateWallet.mutate({ id: wallet.id, values: { name: editName, address: editAddress } })}>Salvar</button><button className="text-button" type="button" onClick={() => setEditingId(null)}>Cancelar</button></div></div>
                  ) : <><strong>{wallet.name}{wallet.primary && <span className="primary-badge"><Check size={12} /> Principal</span>}</strong><span>{wallet.address} · {wallet.network}</span></>}
                </div>
                <div className="wallet-row__actions">
                  {!wallet.primary && <button className="text-button" type="button" onClick={() => updateWallet.mutate({ id: wallet.id, values: { primary: true } })}>Tornar principal</button>}
                  {editingId !== wallet.id && <button className="icon-text-button" type="button" aria-label={`Editar ${wallet.name}`} onClick={() => { setEditingId(wallet.id); setEditName(wallet.name); setEditAddress(wallet.address) }}><Edit3 size={16} /></button>}
                  <button className="icon-text-button danger" type="button" aria-label={`Remover ${wallet.name}`} onClick={() => deleteWallet.mutate(wallet.id)}><Trash2 size={16} /></button>
                </div>
              </article>
            ))}</div> : <p className="muted-copy">Nenhuma carteira cadastrada ainda.</p>}
          </section>

          <section className="account-card" aria-labelledby="add-wallet-title"><div className="account-card__heading"><div><p className="section-eyebrow">Nova carteira</p><h2 id="add-wallet-title">Adicionar carteira</h2></div><Plus size={20} aria-hidden="true" /></div>
            <form className="form-grid" onSubmit={submit}>
              <label>Nome da carteira<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Minha carteira" /></label>
              <label>Endereço<input required value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Endereço fictício para demonstração" /></label>
              <label>Rede<select value={network} onChange={(event) => setNetwork(event.target.value as NetworkName)}><option>Ethereum</option><option>Polygon</option><option>Solana</option></select></label>
              <div className="form-actions"><button className="hero-cta" type="submit" disabled={createWallet.isPending}>{createWallet.isPending ? "Adicionando…" : "Adicionar carteira"}<Plus size={15} /></button>{feedback && <p role="status">{feedback}</p>}</div>
            </form>
          </section>
        </div>
      </div>
    </main>
  )
}

export { ProfilePage, PurchasesPage, WalletsPage }
