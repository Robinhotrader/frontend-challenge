import { useState, type FormEvent } from "react"
import { Outlet, Link } from "@tanstack/react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import SiteHeader from "@/components/site-header"
import { services } from "@/lib/services"
import { getApiError } from "@/lib/api"
import { clearAccessToken, clearCachedCollector } from "@/lib/session"
import type { MockDatabase } from "@/lib/types"
import "./App.css"

function App() {
  const [scenarioMessage, setScenarioMessage] = useState("")
  const [newsletterMessage, setNewsletterMessage] = useState("")
  const [selectedScenario, setSelectedScenario] = useState<MockDatabase["scenario"]>(() => {
    const stored = localStorage.getItem("kurio.demo.scenario") as MockDatabase["scenario"] | null
    return stored && ["success", "empty-results", "slow", "out-of-order", "network-error", "favorites-error", "session-expired", "payment-rejected", "price-changed", "sold-out", "timeout", "event-replay"].includes(stored) ? stored : "success"
  })
  const queryClient = useQueryClient()
  const scenario = useMutation({
    mutationFn: (value: MockDatabase["scenario"]) => services.scenario(value),
    onSuccess: (_result, value) => {
      setSelectedScenario(value)
      localStorage.setItem("kurio.demo.scenario", value)
      setScenarioMessage("Cenário de demonstração atualizado.")
      if (["empty-results", "slow", "out-of-order", "network-error", "sold-out", "price-changed"].includes(value)) {
        void queryClient.invalidateQueries({ queryKey: ["nfts"] })
        void queryClient.invalidateQueries({ queryKey: ["nft"] })
        void queryClient.invalidateQueries({ queryKey: ["cart"] })
      }
      if (value === "session-expired") void queryClient.invalidateQueries({ queryKey: ["session"] })
    },
    onError: (error) => setScenarioMessage(getApiError(error)),
  })
  const reset = useMutation({
    mutationFn: services.reset,
    onSuccess: () => {
      clearAccessToken()
      clearCachedCollector()
      localStorage.removeItem("kurio.demo.scenario")
      queryClient.clear()
      setSelectedScenario("success")
      window.location.assign("/")
    },
    onError: (error) => setScenarioMessage(getApiError(error)),
  })

  const submitNewsletter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    event.currentTarget.reset()
    setNewsletterMessage("Obrigado pelo interesse! Esta demonstração não envia e-mails.")
  }

  return (
    <div className="marketplace-shell">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <SiteHeader />
      <main id="main-content"><Outlet /></main>
      <footer className="site-footer" id="guide">
        <section className="footer-newsletter" aria-labelledby="footer-newsletter-title">
          <div className="footer-newsletter__copy">
            <p className="footer-newsletter__eyebrow">Novidades KURIO</p>
            <h2 id="footer-newsletter-title">Antecipe-se ao próximo lançamento</h2>
            <p>Receba novidades de coleções, criadores e peças que chegam ao mercado.</p>
          </div>
          <form className="footer-newsletter__form" onSubmit={submitNewsletter}>
            <div className="footer-newsletter__field">
              <input aria-label="Seu e-mail para receber novidades" type="email" autoComplete="email" placeholder="Digite seu e-mail..." required />
              <button type="submit">Enviar</button>
            </div>
            <p className="footer-newsletter__note">Prévia demonstrativa: nenhum e-mail é enviado ou armazenado.</p>
            {newsletterMessage && <p className="footer-newsletter__status" role="status">{newsletterMessage}</p>}
          </form>
        </section>
        <div className="site-footer__top">
          <Link className="brand" to="/" aria-label="KURIO, início"><span className="brand__mark" aria-hidden="true" /><span className="brand__name">KURIO</span></Link>
          <p>Arte digital para colecionar, descobrir e compartilhar.</p>
          <div className="footer-links"><Link to="/">Mercado</Link><Link to="/profile">Minha conta</Link><Link to="/cart">Carrinho</Link></div>
        </div>
        <details className="demo-controls">
          <summary>Controles da demonstração</summary>
          <div className="demo-controls__body">
            <label>Cenário de demonstração<select value={selectedScenario} onChange={(event) => { setScenarioMessage(""); scenario.mutate(event.target.value as MockDatabase["scenario"]) }} disabled={scenario.isPending}>
              <option value="success">Pagamento aprovado</option>
              <option value="empty-results">Catálogo vazio</option>
              <option value="slow">Rede lenta</option>
              <option value="out-of-order">Respostas fora de ordem</option>
              <option value="network-error">Falha de rede</option>
              <option value="favorites-error">Falha ao salvar favorito</option>
              <option value="session-expired">Sessão expirada</option>
              <option value="payment-rejected">Pagamento recusado</option>
              <option value="price-changed">Preço alterado antes de pagar</option>
              <option value="sold-out">Edição esgotada</option>
              <option value="timeout">Pedido pendente por tempo esgotado</option>
              <option value="event-replay">Eventos repetidos e antigos</option>
            </select></label>
            <button className="secondary-button" type="button" onClick={() => reset.mutate()} disabled={reset.isPending}>{reset.isPending ? "Restaurando…" : "Restaurar dados de teste"}</button>
            {scenarioMessage && <p role="status">{scenarioMessage}</p>}
          </div>
        </details>
        <p className="site-footer__bottom">© 2026 KURIO · Experiência demonstrativa com dados fictícios.</p>
      </footer>
    </div>
  )
}

export default App
