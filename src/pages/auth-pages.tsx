import { useState, type FormEvent } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useSearch } from "@tanstack/react-router"
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react"
import { getApiError } from "@/lib/api"
import { services } from "@/lib/services"
import { saveAccessToken, saveCachedCollector } from "@/lib/session"
import { resubscribeRealtime } from "@/lib/realtime"

function finishLogin(accessToken: string, user: Awaited<ReturnType<typeof services.login>>["user"], queryClient: ReturnType<typeof useQueryClient>) {
  saveAccessToken(accessToken)
  saveCachedCollector(user)
  resubscribeRealtime()
  queryClient.clear()
  queryClient.setQueryData(["session"], { user })
}

function LoginPage() {
  const queryClient = useQueryClient()
  const search = useSearch({ from: "/login" })
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [feedback, setFeedback] = useState("")
  const login = useMutation({
    mutationFn: () => services.login(email.trim(), password),
    onSuccess: ({ accessToken, user }) => {
      finishLogin(accessToken, user, queryClient)
      const target = search.redirect?.startsWith("/") && !search.redirect.startsWith("//") ? search.redirect : "/profile"
      window.location.assign(target)
    },
    onError: (error) => setFeedback(getApiError(error, "Não foi possível entrar.")),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback("")
    login.mutate()
  }

  return (
    <main className="auth-page page-wrap">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Voltar ao mercado</Link>
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-mark"><span className="brand__mark" aria-hidden="true" /></div>
        <p className="section-eyebrow">Bem-vindo de volta</p><h1 id="login-title">Entre na KURIO</h1>
        <p className="auth-intro">Acesse seus favoritos, carteiras e pedidos.</p>
        <form className="stacked-form" onSubmit={submit}>
          <label>E-mail<input type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Senha<input type="password" name="password" autoComplete="current-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {feedback && <p className="inline-feedback" role="alert">{feedback}</p>}
          <button className="hero-cta auth-submit" type="submit" disabled={login.isPending}>{login.isPending ? "Entrando…" : "Entrar"}<ArrowRight size={16} /></button>
        </form>
        <div className="demo-credentials"><strong>Contas para demonstração</strong><span>ana@kurio.test · jungle123</span><span>bruno@kurio.test · jungle123</span></div>
        <p className="auth-switch">Ainda não tem conta? <Link to="/register">Criar conta</Link></p>
        <p className="auth-security"><ShieldCheck size={14} aria-hidden="true" /> Autenticação simulada com dados fictícios.</p>
      </section>
      <button className="text-button auth-reset" type="button" onClick={async () => {
        await services.reset()
        setFeedback("Cenário restaurado. Use uma das contas de demonstração.")
      }}>Restaurar cenário de demonstração</button>
    </main>
  )
}

function RegisterPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [feedback, setFeedback] = useState("")
  const register = useMutation({
    mutationFn: async () => {
      await services.register(name.trim(), email.trim(), password)
      return services.login(email.trim(), password)
    },
    onSuccess: ({ accessToken, user }) => {
      finishLogin(accessToken, user, queryClient)
      void navigate({ to: "/profile" })
    },
    onError: (error) => setFeedback(getApiError(error, "Não foi possível criar a conta.")),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback("")
    register.mutate()
  }

  return (
    <main className="auth-page page-wrap">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Voltar ao mercado</Link>
      <section className="auth-card" aria-labelledby="register-title">
        <div className="auth-mark"><span className="brand__mark" aria-hidden="true" /></div>
        <p className="section-eyebrow">Sua próxima coleção começa aqui</p><h1 id="register-title">Crie sua conta</h1>
        <p className="auth-intro">Use um e-mail fictício para explorar a experiência simulada.</p>
        <form className="stacked-form" onSubmit={submit}>
          <label>Nome<input autoComplete="name" required minLength={2} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>E-mail<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Senha<input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /><small>Use ao menos 8 caracteres.</small></label>
          {feedback && <p className="inline-feedback" role="alert">{feedback}</p>}
          <button className="hero-cta auth-submit" type="submit" disabled={register.isPending}>{register.isPending ? "Criando…" : "Criar conta"}<ArrowRight size={16} /></button>
        </form>
        <p className="auth-switch">Já tem conta? <Link to="/login">Entrar</Link></p>
        <p className="auth-security"><ShieldCheck size={14} aria-hidden="true" /> Senhas são guardadas com hash apenas no mock.</p>
      </section>
    </main>
  )
}

export { LoginPage, RegisterPage }
