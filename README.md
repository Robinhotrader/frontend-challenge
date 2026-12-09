# KURIO — Marketplace de NFTs
Projeto localizado no link
https://frontend-challenge-three-dusky.vercel.app/

Implementação demonstrativa do desafio Frontend da Jungle Gaming. A interface, o catálogo, as contas e as compras usam dados fictícios: nenhuma carteira real é conectada e nenhuma transação blockchain é enviada.

## Requisitos

- Node.js 22.12 ou superior e npm.
- Google Chrome instalado para usar os testes Playwright com `PLAYWRIGHT_CHANNEL=chrome`; alternativamente, instale o Chromium do Playwright com `npm run setup:browser`.
- Lighthouse 13.6.0 é baixado pelo `npx` quando a auditoria é executada. A primeira execução precisa de acesso ao npm.

## Rodar o projeto

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Abra a URL local mostrada pelo Vite. Os mocks MSW e o canal Socket.IO compatível são ligados por padrão e também fazem parte do build de demonstração.

`VITE_ENABLE_MOCKS=true` mantém os mocks ligados. Use `false` somente quando houver um backend compatível disponível; esta entrega não depende de backend privado. A API do front-end usa `/api` na mesma origem.

## Contas fictícias

| E-mail | Senha |
| --- | --- |
| `ana@kurio.test` | `jungle123` |
| `bruno@kurio.test` | `jungle123` |

Os dados simulados ficam no IndexedDB do navegador para permitir refresh. O controle **Controles da demonstração**, no rodapé, permite escolher um cenário e **Restaurar dados de teste** para voltar ao catálogo, contas, carrinhos, carteiras e pedidos iniciais.

## Cenários reproduzíveis

Escolha um cenário no rodapé. Para repetir um fluxo limpo, restaure os dados antes de começar.

| Cenário | O que demonstra |
| --- | --- |
| Pagamento aprovado | Compra confirmada, recibo e remoção dos itens comprados |
| Catálogo vazio | Estado sem resultados |
| Rede lenta | Skeletons e carregamento demorado |
| Respostas fora de ordem | Busca rápida após uma consulta lenta |
| Falha de rede | Erro de conexão e recuperação por nova tentativa |
| Falha ao salvar favorito | Atualização otimista com rollback |
| Sessão expirada | Redirecionamento para login e retomada do fluxo |
| Pagamento recusado | Recibo de recusa e carrinho preservado |
| Preço alterado antes de pagar | Evento `nft.updated`, nova cotação e confirmação renovada |
| Edição esgotada | Atualização de disponibilidade e bloqueio do checkout |
| Pedido pendente por tempo esgotado | Reenvio idempotente que recupera o pedido existente |
| Eventos repetidos e antigos | Duplicatas e versões anteriores não regridem o catálogo/carrinho |

O cupom `JUNGLE10` dá 10% de desconto e `WELCOME5` dá 5%; `INVALIDO` demonstra a resposta de validação. Os mocks também retornam erros HTTP tipados para validação, conflito, autorização e indisponibilidade.

## Fluxos principais

1. No catálogo, use as abas Todos os NFTs, Novos lançamentos (14 dias) e Em alta, pesquise “Emerald”, combine categoria e rede, ajuste a faixa de preço, ordene e avance de página. As nove categorias simuladas são Arte digital, Fotografia, Música, Arte 3D, Colecionáveis, Generativa, Jogos, Assinaturas e Utilidade. Os parâmetros ficam na URL, que pode ser recarregada e percorrida com voltar/avançar.
2. Abra um NFT diretamente por `/nft/nft-001`, salve um favorito depois de entrar e adicione um item ao carrinho.
3. Aplique um cupom no carrinho. Quantidades, estoque, subtotal, desconto, taxa e total são recalculados pela API simulada.
4. Faça login, abra o pagamento, selecione uma carteira fictícia, conecte-a, revise os valores e confirme o pedido.
5. O recibo só aparece após a confirmação simulada. Em falha ou recusa, os itens permanecem disponíveis para nova tentativa.
6. Em **Perfil → Compras**, consulte os pedidos da conta, seus itens, valores e estado da simulação.

## Comandos

```powershell
npm run dev                 # desenvolvimento com mocks
npm run typecheck           # TypeScript
npm run lint                # ESLint
npm run build               # build de produção
npm run preview             # servir dist localmente
npm run setup:browser       # instalar Chromium do Playwright no projeto
npm run test:e2e            # testes de fluxo, responsividade e regressão visual
npm run test:e2e:ui         # abrir o Playwright UI
npm run lighthouse:audit    # 3 execuções por tela e perfil; 12 medições no total
npm run lighthouse:mobile   # 6 medições mobile
npm run lighthouse:desktop  # 6 medições desktop
```

O Playwright reutiliza o Chrome já instalado desta forma no PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = "chrome"
npm run test:e2e
```

Os E2E cobrem 390, 768 e 1440 pixels, fluxos de conta, catálogo, carrinho, compra, erros e Socket.IO. Os baselines de início (desktop/mobile), detalhe, carrinho e pagamento ficam em `e2e/visual.spec.ts-snapshots/`. Falhas guardam screenshot e trace em `test-results/`; o relatório HTML fica em `playwright-report/`.

## Auditoria Lighthouse

Execute `npm run build` e então `npm run lighthouse:audit`. O script inicia `vite preview`, usa o cenário inicial dos mocks e audita início e `/nft/nft-001` em mobile e desktop, três vezes cada. A configuração versionada está em `lighthouse-audit.config.json`. Relatórios HTML/JSON e as medianas de Performance, Accessibility, Best Practices, SEO, LCP, CLS e TBT são salvos em `reports/lighthouse/`.

**Estado desta execução:** a matriz automatizada de 12 medições continua pendente porque o `npx` não conseguiu baixar Lighthouse neste ambiente (`ERR_SSL_CIPHER_OPERATION_FAILED`); `reports/lighthouse/summary.json` registra a tentativa interrompida. Em uma medição manual única no Edge Lighthouse 13.5.0, a página inicial em mobile marcou Performance 96, Accessibility 100, Best Practices 100 e SEO 100. Esse resultado pontual não substitui as três execuções por rota e perfil nem as medianas; repita `npm run lighthouse:audit` em uma conexão npm funcional antes de declarar todas as metas como verificadas.

Metas: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95 e SEO ≥ 90. Registre a mediana de cada categoria; as medições variam com o hardware e navegador usados. Caso uma meta não seja alcançada, use cada JSON para identificar os audits responsáveis e documente a causa junto do resumo.

## Deploy

O projeto tem `vercel.json` para direcionar rotas da aplicação para `index.html`, permitindo abrir e atualizar detalhes, perfil, compras e recibos diretamente. O comando `npm run build` gera `dist/`. Na Vercel, selecione Vite, use `npm run build` como comando de build e `dist` como pasta de saída. Mantenha `VITE_ENABLE_MOCKS=true` no deploy demonstrativo.

## Decisões e limitações conhecidas

- O catálogo demonstrativo traz 30 retratos distintos de macacos colecionáveis, com variações de idade, pelagem, olhos, roupas, acessórios e fundos. Nomes, criadores e preços são fixtures locais, não coleções reais.
- O layout implementa a direção visual descrita no README oficial — marrom escuro, acento laranja, cabeçalho, hero e catálogo — mas os arquivos de vídeo enviados em outro chat não estão disponíveis neste checkout. Consulte `ARCHITECTURE.md` para ver as substituições visuais registradas.
- Login, carteira, conectividade, preço, pedido, referência de transação e links de rede são apenas simulações. Não use credenciais reais.
- O formulário de novidades no rodapé é uma prévia local: não envia nem armazena endereços de e-mail.
- `npm run lighthouse:audit` precisa baixar Lighthouse pelo npm e abrir o Chrome local; resultados dependem do ambiente.

## Arquitetura

Contratos REST simulados, sessão, cache, eventos, persistência, limites do transporte e desvios visuais estão documentados em [`ARCHITECTURE.md`](./ARCHITECTURE.md).
