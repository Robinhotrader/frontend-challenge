import type { Socket } from "socket.io-client"
import type { Nft, Order } from "@/lib/types"
import { getAccessToken } from "@/lib/session"

let activeSocket: Socket | undefined

export function resubscribeRealtime() {
  if (activeSocket?.connected) activeSocket.emit("subscribe", { token: getAccessToken() })
}

export async function startRealtime(onNft: (nft: Nft) => void, onOrder: (order: Order) => void, onConnection: (connected: boolean) => void) {
  const { io } = await import("socket.io-client")
  activeSocket?.disconnect()
  const socket = io({
    path: "/api/socket.io/",
    transports: ["websocket"],
    auth: { token: getAccessToken() },
    reconnectionAttempts: 5,
    timeout: 5_000,
  })
  activeSocket = socket
  socket.on("connect", () => {
    onConnection(true)
    socket.emit("subscribe", { token: getAccessToken() })
  })
  socket.on("disconnect", () => onConnection(false))
  socket.on("connect_error", () => onConnection(false))
  socket.on("nft.updated", (nft: Nft) => onNft(nft))
  socket.on("order.updated", (order: Order) => onOrder(order))
  return () => {
    socket.disconnect()
    if (activeSocket === socket) activeSocket = undefined
  }
}
