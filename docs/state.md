# Estado da implementação

Atualizado em 2026-12-22.

## Situação de publicação atual

- Repositório `eltongarbin/catraca` no GitHub: público, com `main` como branch padrão. Em 2026-12-22, `origin/main` foi verificado no commit `63c69ee05c92b2261b47d836b0102173b0ecff55`; o snapshot completo do produto já está em `main`.
- A autenticação do GitHub CLI e o acesso de escrita foram confirmados pela publicação dos refs e pela criação dos PRs abaixo.
- Branches remotas de revisão publicadas: `review/wave0` e `review/f01`–`review/f05`; consulte a [lista de branches no GitHub](https://github.com/eltongarbin/catraca/branches/all).
- PRs retrospectivos, abertos em 2026-12-22 para revisão/visibilidade — não são uma rota de integração e **não devem ser mesclados em `main`**:

| PR | Feature | Base → head |
|---|---|---|
| [#1 — F01: identidade e sessão segura](https://github.com/eltongarbin/catraca/pull/1) | F01 | `review/wave0` → `review/f01` |
| [#2 — F02: eventos e gestão](https://github.com/eltongarbin/catraca/pull/2) | F02 | `review/f01` → `review/f02` |
| [#3 — F03: compras, tickets e pagamentos simulados](https://github.com/eltongarbin/catraca/pull/3) | F03 | `review/f02` → `review/f03` |
| [#4 — F04: API de parceiros](https://github.com/eltongarbin/catraca/pull/4) | F04 | `review/f03` → `review/f04` |
| [#5 — F05: operações, métricas e check-in](https://github.com/eltongarbin/catraca/pull/5) | F05 | `review/f03` → `review/f05` |

- Os cinco PRs continuam abertos; nenhum foi mesclado. A sequência de revisão segue as dependências F01 → F02 → F03 → F04/F05, com F04 e F05 paralelas.
- Na árvore combinada usada para validar a publicação retrospectiva, `npm run evaluations:verify` (13 relatórios), `npm run lint`, `npm run typecheck` e `npm run test:unit` (9 aprovados, 0 falhas) passaram. O gate Docker ficou bloqueado no daemon ao ler o blob da imagem `postgres:17-alpine` (`input/output error`), antes da execução dos testes; esse resultado não indica falha dos testes do projeto.
- A afirmação de entrega sem remote/PR na seção de rastreabilidade de `docs/PRD.md` descreve o snapshot local anterior. O estado corrente está registrado aqui. Para preservar os seis manifestos históricos que incluem `docs/PRD.md`, seus bytes pré-correção estão em `docs/evaluation-snapshots/PRD-before-correction-2026-12-22.txt`; `scripts/verify-evaluations.ts` usa essa cópia somente para esses seis relatórios e verifica os demais inputs no checkout. Novas avaliações usam o PRD corrente.

## Snapshot local inicial da avaliação

Os itens abaixo registram o estado local antes da publicação das branches, não o status remoto atual:

- Checkout local naquele momento: branch `feature/wave-0-foundation`; base `ac40206`; nenhum remote configurado.
- Push/publicação e criação de repositório remoto ainda ficavam a cargo do usuário naquele ponto do histórico.
- Wave 0 e fluxos F01–F05: implementação local disponível naquele checkout.
- Registro histórico: suites locais e gate Docker completo passaram em 2026-12-21. Esse resultado é histórico e não representa execução da avaliação atual.
- Gates desta alteração (2026-12-22): `npm run lint`, `npm run typecheck`, `npm run test:unit` (8 aprovados, 0 falhas) e gate Docker completo `docker compose --progress quiet --env-file /dev/null run --build --rm test` passaram. O gate Docker também aprovou 4 testes de integração, as duas rodadas de aceitação concorrente e 1 teste E2E.
- Aviso não bloqueante observado nos unitários: Node emitiu aviso de depreciação de `module.register()`.
- Avisos não bloqueantes no build Docker: npm reportou ESLint deprecated, 2 vulnerabilidades em dependências (1 baixa, 1 alta) e aviso de install script para esbuild; o buildx ausente acionou fallback ao builder clássico.
- Verificador de avaliações: `npm run evaluations:verify` passou isoladamente e no `test:ci` do gate Docker, confirmando 5 relatórios e seus hashes SHA-256.
- Avaliações independentes dos contratos F01–F05: relatórios abaixo. Revisões posteriores ou erratas devem criar novos arquivos, sem editar ou substituir relatórios já indexados (política append-only). SHA-256 detecta alteração não atualizada no índice, mas não impede alteração deliberada simultânea do relatório e do índice; o histórico Git é a trilha de auditoria.
  - `docs/evaluations/F01-identity-2026-12-22-49c1aa4d5deb.md` — snapshot `49c1aa4d5deb`; SHA-256 `e4c40991e6a37563e38c208f18cfd08462448d026c3496cfd0a2f59fdd6d54be`
  - `docs/evaluations/F02-events-2026-12-22-49c1aa4d5deb.md` — snapshot `49c1aa4d5deb`; SHA-256 `8fa2ad08be4212df90d6989a0773f9674ed6266d9f79d88a0fa90015c698c6fd`
  - `docs/evaluations/F03-ticketing-2026-12-22-49c1aa4d5deb.md` — snapshot `49c1aa4d5deb`; SHA-256 `7943db6d78323000f4163c0cc9f1d4574b2a869dcc25199097893a7d900f5a52`
  - `docs/evaluations/F04-partner-api-2026-12-22-49c1aa4d5deb.md` — snapshot `49c1aa4d5deb`; SHA-256 `198cc9d6145e27543e9f2775f50b52351da6495b91955a3ab5e27b5784b6b4e5`
  - `docs/evaluations/F05-operations-2026-12-22-49c1aa4d5deb.md` — snapshot `49c1aa4d5deb`; SHA-256 `585210e92317240e3a32ad14d6caa1eea1a4b6b2177723009f49d7cfea76c506`
  - `docs/evaluations/F01-identity-2026-12-22-1c323b62de38.md` — snapshot `1c323b62de38`; SHA-256 `8c6055576777b5edf9238d115ead0009500b4548ec609efc70fa5a48f7258d0d`
- Snapshot de implementação: `49c1aa4d5deb35ddf7a76cfe68c0164e44fa2ddd8108d4987ceab9c98ae0c0ac` (66 caminhos de entrada, ordenados por bytes UTF-8; SHA-256 de `caminho + NUL + conteúdo + NUL`). É um digest de conteúdo do worktree em 2026-12-22, não o SHA do commit-base `ac40206`. Foram excluídos `scripts/verify-evaluations.ts`, `docs/state.md` e `docs/evaluations/` por serem artefatos da avaliação.
- Registro histórico daquele snapshot: ainda não havia remote configurado nem PR criado. O estado posterior está resumido em [Situação de publicação atual](#situação-de-publicação-atual).

## Acompanhamento F01 — bloqueio do seed em produção (2026-12-22)

- `npm run lint`, `npm run typecheck` e `npm run test:unit` passaram; 9 testes unitários aprovados, 0 falhas. O aviso Node de depreciação `module.register()` foi não bloqueante.
- `docker compose --progress quiet --env-file /dev/null run --build --rm test` passou: lint, typecheck, 9 testes unitários, migração, build, seed de teste, 4 testes de integração, duas rodadas de aceitação concorrente e 1 teste E2E. O `buildx` ausente acionou fallback ao builder clássico; o gate completou com sucesso.
- `docker compose --profile test --env-file /dev/null config` confirmou `CATRACA_ENV=local` e `NODE_ENV=production` no serviço `web`, e `NODE_ENV=test` no serviço `test`; `ALLOW_DEMO_SEED` não está configurada no serviço `web`. O Compose local não foi iniciado contra o volume persistente.
- `git diff --check` e `git diff --cached --check` passaram.
- `npm run evaluations:verify` passou após indexar o relatório de acompanhamento: 6 relatórios indexados e hashes SHA-256 verificados; aviso de depreciação `module.register()` não bloqueante.
- Snapshot da avaliação de acompanhamento F01: `1c323b62de380f0b4d005b2712e419ffecb70f314c9e11027673f054643a0fd6` (67 caminhos; conjunto anterior de 66 acrescido de `docker-compose.yml`; SHA-256 de `caminho + NUL + conteúdo + NUL`, após ordenação por bytes UTF-8). Ver detalhes e exclusões em `docs/evaluations/F01-identity-2026-12-22-1c323b62de38.md`.

## Fechamento do checklist R01–R13 (2026-12-22)

- Matriz de `docs/PRD.md` atualizada: R01–R13 marcados como atendidos somente com referências a testes HTTP/integração, aceite concorrente e E2E; R04 e R13 agora também têm evidência de navegador para gestão do próprio evento.
- Gates locais: `npm run lint`, `npm run typecheck` e `npm run test:unit` passaram (9 unitários aprovados). Gate Docker isolado completo passou com migração, build, seed, 10 testes de integração, duas rodadas concorrentes (cada uma: 5 compras aceitas e 25 `sold_out`) e 2 testes E2E.
- Fluxo da stack de produto, em projeto Compose isolado e porta PostgreSQL alternativa: startup, migração, seed, health check, restart, nova checagem de health e teardown passaram; recursos temporários do projeto foram removidos. O serviço preexistente na porta 5432 não foi alterado.
- Build Docker: `buildx` indisponível acionou fallback não bloqueante ao builder clássico; gate concluiu com sucesso. A mensagem de ajuste do `tsconfig.json` ocorreu dentro do container.
- No fechamento deste checklist — anterior à publicação de branches registrada depois — a entrega ainda permanecia local por decisão explícita: nenhum remote, repositório remoto, push ou PR havia sido criado/configurado naquele ponto.
- `docs/evaluations/F05-operations-2026-12-22-be99faab1aeb.md` — snapshot `be99faab1aeb`; SHA-256 `b4b0aeda03bd273bbd4c5805162675815cf5ea95c90efbc67126b8ed58415120`
- Pós-indexação: `npm run evaluations:verify` passou, validando 7 relatórios indexados e seus hashes SHA-256; `git diff --check` e `git diff --cached --check` passaram. Aviso Node de depreciação `module.register()` foi não bloqueante.

## Auditoria de dependências (2026-12-22)

- `npm audit` foi executado, mas terminou com código 1 antes de retornar achados: o endpoint de advisories do registry/proxy configurado respondeu HTTP 400.
- Resultado inconclusivo: esta execução não confirma nem descarta vulnerabilidades. O registro anterior de duas vulnerabilidades em `docs/state.md:11` permanece histórico e precisa de nova validação quando o endpoint de auditoria estiver disponível.

## Reavaliação atual F01–F05 (2026-12-22)

Esta seção supersede os vereditos e as contagens de testes das rodadas anteriores acima. Os relatórios históricos continuam preservados; estes cinco relatórios foram escritos para a reavaliação do checkout atual, com manifestos de inputs reproduzíveis.

- Vereditos desta rodada: F01 Identidade, F02 Eventos, F03 Ingressos/Pagamento simulado, F04 API de parceiros e F05 Operações — **Atendido** para cada escopo de contrato, com limites indicados individualmente nos relatórios.
- Lacuna de segurança fechada em F01: o seed local ignora a execução se `CATRACA_ENV` **ou** `NODE_ENV` for `production`; o unitário cobre ambos os conflitos de configuração, inclusive `CATRACA_ENV=local` com `NODE_ENV=production`.
- Gates locais após a correção: `npm run lint`, `npm run typecheck` e `npm run test:unit` passaram; 9 testes unitários aprovados, 0 falhas.
- Gate Docker completo após a correção: `docker compose --progress quiet --env-file /dev/null run --build --rm test` passou com lint, typecheck, 9 unitários, migração, build, seed, 12 testes de integração, duas rodadas de aceite (5 compras aceitas e 25 `sold_out` por rodada) e 2 testes E2E.
- Avisos não bloqueantes desta execução: Node reportou depreciação de `module.register()`; buildx ausente acionou fallback ao builder clássico; build sem cache; Next.js ajustou o `tsconfig.json` somente dentro do container.
- A auditoria de dependências permanece **inconclusiva**, pois o endpoint de advisories respondeu HTTP 400. Não foi declarada como aprovada.
- Relatórios desta reavaliação (snapshot digest e hash SHA-256 integral do arquivo):
  - `docs/evaluations/F01-identity-2026-12-22-0f26c1dc6793.md` — snapshot `0f26c1dc6793`; SHA-256 `8e11e90cf6dc89cf29cb727fa0df9d3f61bd833a64020ac4c2092d528a88f98a`
  - `docs/evaluations/F02-events-2026-12-22-76c82c1e142a.md` — snapshot `76c82c1e142a`; SHA-256 `c875276db1aab7f8bff270efdeee4fec666bb2a5a095cd6b66726ade5b5d3cd8`
  - `docs/evaluations/F03-ticketing-2026-12-22-1f54a5c21807.md` — snapshot `1f54a5c21807`; SHA-256 `09ec069e0afb0eae4878702b5aa0e31c64d25bc1ec9fe747b0fc5d8acf8a3dce`
  - `docs/evaluations/F04-partner-api-2026-12-22-74809f008640.md` — snapshot `74809f008640`; SHA-256 `17ce9b19dc8e224dba6f70ad65f2a22caf422ae104d520f1e477f5f0014f32e6`
  - `docs/evaluations/F05-operations-2026-12-22-1aee91c21fbe.md` — snapshot `1aee91c21fbe`; SHA-256 `59144d2a7bbf1f01e6ef99e576a9c6fffeb59848a521a4826625b0148a904006`

## Reconciliação independente F01–F05 (2026-12-22)

- Revisão independente das cinco avaliações: as alegações materiais de F01–F05 estão respaldadas pelos contratos, código e testes inspecionados; não foi encontrada razão para retirar veredito ou reescrever relatório. F02–F05 permanecem nos relatórios atuais, sem relatórios duplicados.
- Ressalva F01: login/registro definem `Secure` a partir de `NODE_ENV=production`; a configuração Compose local avaliada usa esse valor. O seed considera `CATRACA_ENV=production` ou `NODE_ENV=production`, então a combinação conflitante `CATRACA_ENV=production`/`NODE_ENV=development` bloqueia o seed mas não habilita `Secure`. A configuração conflitante não está demonstrada como runtime suportado. O escopo e limite estão registrados no relatório append-only abaixo; nenhum código foi alterado.
- F02: isolamento/autorização, regras de publicação e comportamento público estão sustentados; não foi atribuído aos relatórios teste específico de corrida entre edição de capacidade e compra.
- F03: concorrência de compras, worker, cancelamento e isolamento/preço estão respaldados pelos testes citados; PAN completo não é persistido, embora exista transitoriamente na memória da requisição.
- F04: precedência da API key, armazenamento por hash, respostas exatas, inventário compartilhado e projeção limitada estão respaldados; PAN não é persistido.
- F05: precedência e mensagens exatas, check-in separado com unicidade no banco, status do ticket inalterado e métricas isoladas por organizer estão respaldados. Não é teste de carga de produção.
- A revisão independente foi somente leitura. Após indexar este relatório, `npm run lint`, `npm run typecheck`, `npm run test:unit` (9 aprovados, 0 falhas) e `npm run evaluations:verify` (13 relatórios) passaram. O gate `docker compose --progress quiet --env-file /dev/null run --build --rm test` também passou: 9 unitários, migração, build, seed, 12 testes de integração, duas rodadas concorrentes (5 compras aceitas e 25 `sold_out` por rodada) e 2 testes E2E. Avisos não bloqueantes: `module.register()` deprecado nos unitários, buildx ausente com fallback ao builder clássico, build sem cache e ajuste de `tsconfig.json` pelo Next.js dentro do container.
- Auditoria npm continua **bloqueada/inconclusiva**: após a indicação de que o serviço deveria estar disponível, `npm audit` foi executado novamente em 2026-12-22; o endpoint Nexus de advisories configurado (`/repository/ifood-npm/-/npm/v1/security/advisories/bulk`) voltou HTTP 400 (`npm error audit endpoint returned an error`) e não retornou advisories. Portanto não há resultado de vulnerabilidades conclusivo; não foi declarada aprovada nem consultado registry público.
- Relatório suplementar append-only (snapshot digest e hash SHA-256 integral):
  - `docs/evaluations/F01-identity-2026-12-22-b00d72ee6228.md` — snapshot `b00d72ee6228`; SHA-256 `30aefd46615255f78dfb3fde0c141a2c8015a9e225b62109a87a02de4a24560e`
