import type { Collector } from "@/lib/types"

const tokenKey = "kurio.session.token"
const visitorKey = "kurio.visitor.id"

export function getAccessToken(): string | null {
  return typeof localStorage === "undefined" ? null : localStorage.getItem(tokenKey)
}

export function saveAccessToken(token: string): void {
  localStorage.setItem(tokenKey, token)
}

export function clearAccessToken(): void {
  localStorage.removeItem(tokenKey)
}

export function getVisitorId(): string {
  if (typeof localStorage === "undefined") return "guest"
  const stored = localStorage.getItem(visitorKey)
  if (stored) return stored
  const id = `guest-${crypto.randomUUID()}`
  localStorage.setItem(visitorKey, id)
  return id
}

export function getCachedCollector(): Collector | null {
  if (typeof localStorage === "undefined") return null
  const stored = localStorage.getItem("kurio.session.collector")
  if (!stored) return null
  try {
    return JSON.parse(stored) as Collector
  } catch {
    return null
  }
}

export function saveCachedCollector(user: Collector): void {
  localStorage.setItem("kurio.session.collector", JSON.stringify(user))
}

export function clearCachedCollector(): void {
  localStorage.removeItem("kurio.session.collector")
}
