# Arquitetura da demonstração KURIO

## Organização

- `src/app/router.tsx`: rotas TanStack Router, parâmetros pesquisáveis e proteção de telas autenticadas.
- `src/pages/`: catálogo, detalhe, carrinho, checkout/recibo, login/cadastro, perfil, compras e carteiras.
- `src/lib/services.ts`: contratos consumidos pela interface; chamadas Axios em `src/lib/api.ts`.
- `src/lib/query-client.ts`: configuração TanStack Query; `src/lib/realtime.ts`: ciclo de vida do Socket.IO.
- `src/mocks/handlers.ts`: endpoints REST, estado de demonstração e transporte WebSocket compatível com Socket.IO.
- `src/mocks/store.ts` e `src/mocks/seed.ts`: persistência IndexedDB e dados iniciais.
- `e2e/`: jornadas Playwright e baselines visuais.

## Contratos REST simulados

Todas as rotas usam a origem atual e o prefixo `/api`. Axios envia `x-kurio-visitor`; quando há sessão, envia também `Authorization: Bearer <token>`. Erros contêm `code` e, quando útil para a interface, `message`.

| Recurso | Métodos e rotas | Regras principais |
| --- | --- | --- |
| Sessão | `GET /session`, `POST /auth/login`, `POST /auth/register`, `POST /auth/logout` | Cadastro/login retornam colecionador público; senha nunca retorna à interface. Sessão expira e é validada por `GET /session`. |
| Catálogo | `GET /nfts?q&category&network&sort&page&minEth&maxEth`, `GET /nfts/:id` | Busca, filtros combináveis, ordenação, páginas e acesso direto. Preços são strings decimais. |
| Favoritos | `GET /favorites`, `POST /favorites/:id`, `DELETE /favorites/:id` | Exigem sessão e são separados por usuário. A inclusão no catálogo é otimista e reverte em caso de erro. |
| Carrinho | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`, `POST /cart/coupon`, `DELETE /cart/coupon` | Carrinho visitante usa identificador próprio; no login, os itens são mesclados com o do usuário e limitados pelo estoque. A resposta inclui linhas e totais. |
| Cotação | `POST /checkout/quote` | Revalida preço, estoque e cupom e calcula subtotal, desconto, taxa, total e versão. Conflito de preço/estoque pede uma nova revisão. |
| Pedidos | `POST /orders`, `GET /orders`, `GET /orders/:id` | Exigem sessão e retornam somente pedidos do colecionador atual. `POST` exige `Idempotency-Key`; reutilizar a chave com o mesmo conteúdo recupera o pedido, conteúdo diferente conflita. O recibo é snapshot do pedido. |
| Perfil | `GET /profile`, `PATCH /profile`, `PATCH /profile/password` | Atualiza nome, e-mail, iniciais do avatar e senha; hash não aparece no objeto público. |
| Carteiras | `GET /wallets`, `POST /wallets`, `PATCH /wallets/:id`, `DELETE /wallets/:id` | Endereços fictícios; cadastro valida nome, endereço e rede. Uma carteira pode ser principal. |
| Demonstração | `PATCH /dev/scenario`, `POST /dev/reset` | Seleciona cenários reprodutíveis e restaura integralmente os fixtures. Só é disponibilizado pelo servidor MSW. |

## Sessão, cache e carrinho

O token simulado e o colecionador público ficam em `localStorage`; senha não é persistida no navegador. O estado IndexedDB dos mocks guarda senhas apenas como hash SHA-256 para permitir autenticação de demonstração. O token é revalidado ao entrar em telas privadas. Login mescla o carrinho de visitante com o do usuário; logout limpa as queries privadas e troca a assinatura de tempo real.

TanStack Query usa `staleTime` global de 20 segundos, uma nova tentativa para consultas e nenhuma repetição de mutations. O catálogo inclui todos os filtros na chave e encaminha o `AbortSignal` do Query ao Axios, descartando consultas antigas. Cotação não repete automaticamente em conflito: o usuário precisa conferir e confirmar novamente. Favoritos aplicam alteração otimista e rollback. Preço e totais de ETH viajam como strings; os mocks calculam unidades com `BigInt`.

O carrinho e as entidades do mock persistem no IndexedDB para refresh. Cada reset restaura usuários, catálogo, favoritos, carrinhos, carteiras, pedidos e cenário padrão. Cada novo pedido armazena o identificador do usuário dono; pedidos antigos sem esse campo são associados pelo e-mail da conta. O pedido mantém snapshot de nome, preço, quantidade, taxa e total para que alterações futuras no catálogo não mudem o recibo. A página de compras lista os pedidos do usuário em ordem cronológica inversa e mantém o link para o recibo.

## Socket.IO e reconciliação

O cliente usa `socket.io-client`, caminho `/api/socket.io/` e transporte WebSocket. No build de demonstração, `@mswjs/socket.io-binding` traduz o protocolo Socket.IO sobre o WebSocket interceptado pelo MSW; não há servidor de produção. O cliente envia `subscribe` com o token e recebe `sync.ready`.

- `nft.updated` carrega o NFT, identificador estável e `version`; o cliente só aceita versão superior, atualiza consultas de catálogo/detalhe/carrinho e invalida carrinho e cotação.
- `order.updated` carrega o pedido e sua versão. O cache descarta duplicatas/versões antigas e invalida o carrinho após confirmação. Eventos privados são emitidos apenas para sockets inscritos no usuário dono do pedido.
- Ao reconectar, recursos ativos são invalidados e reconciliados pelas rotas REST. O cenário “Eventos repetidos e antigos” emite uma atualização válida duas vezes e uma versão anterior para exercitar a guarda.
- O vínculo de socket do MSW é uma simulação de demonstração local; não implementa autenticação, escala ou garantias de entrega de um servidor Socket.IO real.

## Falhas e UX

O seletor do rodapé cobre sucesso, vazio, rede lenta, respostas fora de ordem, falha de rede, erro de favorito, sessão expirada, pagamento recusado, preço alterado, edição esgotada, timeout/idempotência e replay de eventos. O reset é o caminho para repetir uma jornada sem resíduos. MSW retorna status 401, 404, 409, 422 e 504 nos fluxos correspondentes, além de falha de conexão.

Os formulários possuem labels e validação nativa; feedback assíncrono usa regiões de status/alerta. Há link para pular conteúdo, foco visível, navegação móvel recolhível e layouts ajustados para 390/768/1440 pixels. Skeletons são mostrados durante carregamentos dependentes de rede.

## Direção visual e limitações

Os assets anexados ao chat de origem não aparecem como arquivos recuperáveis neste workspace; o projeto contém a arte principal do macaco e 29 retratos adicionais exclusivos para o catálogo KURIO. Cada um dos 30 NFTs de exemplo aponta para uma imagem própria, com variações de idade, pelagem, olhos, roupas, acessórios e fundos. Os outros módulos editoriais do vídeo de referência não foram reproduzidos.

As abas do catálogo são alimentadas por metadados locais: “Novos lançamentos” considera os últimos 14 dias e “Em alta” ordena pela pontuação simulada de tendência. Esses valores fazem parte dos mocks, sem chamadas a serviços externos.

Quando os vídeos/frames Figma estiverem disponíveis no projeto, substitua os placeholders das fixtures por imagens individuais e compare tipografia, hierarquia, proporções e conteúdo com as baselines em `e2e/visual.spec.ts-snapshots/`. As credenciais, carteiras, pagamentos, links e referências de transação são deliberadamente fictícios. Um backend real, extensões de wallet e blockchain estão fora do escopo do enunciado.

## Auditoria

`lighthouse-audit.config.json` fixa as duas páginas, os perfis, três repetições por combinação e as metas. `scripts/audit-lighthouse.mjs` gera HTML/JSON individual, `summary.json`, medianas de categoria e métricas LCP/CLS/TBT, além de registrar sistema, Node e Chrome. Execute em build de produção com mocks ativos; evite comparar resultados de máquinas diferentes como se fossem medições idênticas.
