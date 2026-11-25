import axios from "axios"
import { getAccessToken, getVisitorId } from "@/lib/session"
import { mocksReady } from "@/mocks/ready"

export const api = axios.create({ baseURL: "/api", timeout: 8_000 })

api.interceptors.request.use(async (config) => {
  await mocksReady
  const token = getAccessToken()
  config.headers.set("x-kurio-visitor", getVisitorId())
  if (token) config.headers.set("Authorization", `Bearer ${token}`)
  return config
})

export function getApiError(error: unknown, fallback = "Não foi possível concluir. Tente novamente."): string {
  if (axios.isAxiosError<{ message?: string }>(error)) return error.response?.data?.message ?? fallback
  return error instanceof Error ? error.message : fallback
}
