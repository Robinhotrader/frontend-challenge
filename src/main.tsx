import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import './index.css'
import { router } from './app/router'
import { queryClient } from './lib/query-client'
import { startRealtime } from './lib/realtime'
import { mocksEnabled, mocksReady } from './mocks/ready'
import type { CartResponse, CatalogResponse, Nft } from './lib/types'

const root = createRoot(document.getElementById('root')!)
root.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)

if (mocksEnabled) {
  void mocksReady.then(() => startRealtime(
    (nft: Nft) => {
      const detail = queryClient.getQueryData<{ nft: Nft }>(['nft', nft.id])
      if (detail && detail.nft.version >= nft.version) return
      queryClient.setQueryData(['nft', nft.id], { nft })
      queryClient.setQueriesData<CatalogResponse>({ queryKey: ['nfts'] }, (previous) => previous
        ? { ...previous, items: previous.items.map((item) => item.id === nft.id && item.version < nft.version ? nft : item) }
        : previous)
      queryClient.setQueriesData<CartResponse>({ queryKey: ['cart'] }, (previous) => previous
        ? { ...previous, items: previous.items.map((line) => line.nftId === nft.id && line.nft.version < nft.version ? { ...line, nft } : line) }
        : previous)
      window.dispatchEvent(new CustomEvent('kurio:nft-updated', { detail: { nft } }))
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['checkout-quote'] })
    },
    (order) => {
      const previous = queryClient.getQueryData<{ order: typeof order }>(['order', order.id])
      if (previous && previous.order.version >= order.version) return
      queryClient.setQueryData(['order', order.id], { order })
      if (order.status === 'confirmed') void queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
    (connected) => {
      document.documentElement.dataset.realtime = connected ? 'connected' : 'offline'
      if (connected) {
        void queryClient.invalidateQueries({ queryKey: ['nfts'] })
        void queryClient.invalidateQueries({ queryKey: ['nft'] })
        void queryClient.invalidateQueries({ queryKey: ['cart'] })
        void queryClient.invalidateQueries({ queryKey: ['order'] })
      }
    },
  )).catch((error: unknown) => {
    console.error('Não foi possível iniciar os mocks e o canal em tempo real.', error)
  })
}