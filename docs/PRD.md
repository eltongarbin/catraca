# PRD — Catraca MVP

## Objetivo

Permitir que organizadores de eventos pequenos publiquem eventos e acompanhem ingressos; participantes comprem ingressos com confirmação assíncrona simulada; equipe valide entradas; parceiros integrem-se por API autenticada.

## Papéis

- **Visitante:** consulta eventos publicados disponíveis; pode registrar-se e entrar.
- **Participante:** compra ingresso, acompanha o próprio ticket e apresenta o código.
- **Organizador:** cria e administra apenas os eventos de sua propriedade; consulta painel e faz check-in.
- **Parceiro:** cliente server-to-server autorizado por `X-Api-Key`, limitado aos endpoints de parceiro.

## Features / grafo de dependências

| ID | Feature | `provides` | `consumes` | Requisitos |
|---|---|---|---|---|
| F01 | Identidade e seed | principal autenticado, papel, sessão segura, contas demo | PostgreSQL | R13 |
| F02 | Eventos e gestão | evento publicado/disponível, CRUD restrito, vitrine, cancelamento | F01 | R01–R04, parte de R11, R13 |
| F03 | Compras, tickets e pagamentos | ticket, compra atômica, outbox/worker, estado e preço congelado | F01, F02 | R03, R05–R09, parte de R11 |
| F04 | API de parceiros | endpoints e erros do contrato de parceiros | eventos/compra/ticket de F02/F03 | integração R05–R09, R12 |
| F05 | Check-in e painel | check-in idempotente e métricas por evento | F01–F03 | R10–R13 |

```mermaid
graph LR
  F01["F01 Identidade"] --> F02["F02 Eventos"]
  F01 --> F03["F03 Compras e tickets"]
  F02 --> F03
  F02 --> F04["F04 API parceiros"]
  F03 --> F04
  F01 --> F05["F05 Operações"]
  F02 --> F05
  F03 --> F05
```

## Critérios de aceite individuais

- **F01:** seed repetível cria dois organizadores distintos e um participante; registro/login/logout funcionam; sessão usa cookie seguro e token armazenado somente como hash; permissões distinguem os papéis.
- **F02:** eventos começam `draft`; criação valida nome, data futura, local, capacidade inteira ≥1 e preço >0; publicação põe evento na vitrine; edição respeita ocupação; cancelar evento publicado é irreversível e bloqueia edição/publicação/vendas.
- **F03:** compra válida retorna 202 com ticket `pending`; cartão de 16 dígitos validado antes de criar ticket; worker simula os quatro sufixos com janela correta; capacidade é atômica; código é único; recusa libera vaga; preço fica congelado; consulta lista somente tickets do participante.
- **F04:** `X-Api-Key` validada antes do corpo; rotas e erros seguem contrato; compra API afeta o mesmo inventário e estado usado por web, worker, painel, check-in e cancelamento.
- **F05:** mensagens e precedência exatas de R10; check-in não altera status do ticket e não ocorre mais de uma vez; painel calcula ocupação, receita pelo preço comprado e estornos; isolamento por propriedade.

## Critérios cross-feature

Cada aresta do grafo acima tem ao menos um critério verificável, referido pelo mesmo ID no contrato de uma ou mais features consumidoras.

| ID | Dependência | Critério verificável |
|---|---|---|
| CF01 | F01 → F02 | A identidade e o papel da sessão determinam as operações de gestão; apenas o organizador proprietário acessa evento por lista, URL ou API. |
| CF02 | F01 → F03 | A compra web usa o participante autenticado da sessão, sem aceitar identidade do body; “Meus ingressos” retorna somente ingressos vinculados a esse participante. |
| CF03 | F02 → F03 | Compra e edição de capacidade serializam pelo evento; eventos indisponíveis não aceitam compra; cancelamento coordena transições dos tickets com o worker. |
| CF04 | F02 → F04 | A listagem de parceiros projeta somente eventos publicados, futuros e com vaga, calculando disponibilidade dos tickets pendentes e confirmados. |
| CF05 | F03 → F04 | Compras de parceiro usam o serviço transacional e o inventário/ticket/job compartilhados; a API não cria participante fictício e consulta status e check-in sem alterar o contrato web. |
| CF06 | F01 → F05 | Check-in e painel exigem sessão de organizador e verificam a propriedade do evento, sem confiar em organizerId enviado pelo cliente. |
| CF07 | F02 → F05 | Cancelamento do evento bloqueia novas vendas/check-ins, encerra tickets conforme R11 e faz a disponibilidade do painel chegar a zero. |
| CF08 | F03 → F05 | Métricas reconciliam tickets de todas as origens; somente pendentes e confirmados ocupam vagas, check-in não altera status, e preço/estorno usam o snapshot de cada compra. |


## Waves

- **Wave 0 — fundação:** contrato e tipos compartilhados, PRD/SDD, esquema/migrações, Compose e skeleton de gates.
- **Wave 1 — paralela:** F01 e F02, branches separadas, com interface de identidade/evento congelada.
- **Wave 2:** F03; compra, worker, capacidade, tickets e transições por cancelamento.
- **Wave 3 — paralela:** F04 e F05, consumindo os serviços compartilhados.
- **Wave 4:** integrar branches locais e rodar aceite em checkout limpo; relatórios de avaliação independentes.

## Rastreabilidade dos requisitos

| Requisito | Resumo | Status | Evidência registrada |
|---|---|---|---|
| R01 | Campos e validação de evento | **Atendido** | `tests/integration/platform.test.ts`: validação HTTP dos campos obrigatórios, data futura, capacidade inteira e preço válido. |
| R02 | Rascunho, vitrine e venda somente publicado | **Atendido** | `tests/integration/platform.test.ts`: publicação, listagem pública e de parceiros, exclusão de eventos indisponíveis e rejeição de compra quando o evento não pode ser vendido. |
| R03 | Capacidade não abaixo de pendentes+confirmados; preço futuro | **Atendido** | `tests/integration/platform.test.ts`: edição de capacidade respeita ocupação; preço atualizado não altera snapshots de tickets existentes; `scripts/acceptance.ts`: lotação sob concorrência. |
| R04 | URL de gestão própria | **Atendido** | `tests/e2e/purchase.spec.ts`: organizador faz login e abre `/manage/{eventId}` do próprio evento; `tests/integration/platform.test.ts`: autorização e isolamento dos endpoints de gestão. |
| R05 | Compra cria reserva pendente | **Atendido** | `tests/integration/platform.test.ts`: compras web e de parceiro criam ticket `pending`, código e preço congelado; `tests/e2e/purchase.spec.ts`: checkout no navegador. |
| R06 | Compra nasce pendente e não espera o gateway | **Atendido** | `tests/integration/platform.test.ts`: compra web/API retorna enquanto ticket está `pending`; job é processado separadamente pelo worker. |
| R07 | Sem vaga, rejeição e limite sob concorrência | **Atendido** | `tests/integration/platform.test.ts`: evento esgotado rejeita compra; `scripts/acceptance.ts`: duas rodadas independentes de 30 compras simultâneas aceitam exatamente 5 e rejeitam 25 com `sold_out`. |
| R08 | Aprovação/recusa; recusa libera vaga | **Atendido** | `tests/integration/platform.test.ts`: worker aplica a decisão simulada e atualiza somente tickets pendentes; recusa libera capacidade para nova compra. |
| R09 | Código único e consulta de ingressos | **Atendido** | `tests/integration/platform.test.ts`: geração e consulta de ticket, incluindo consulta do parceiro autenticado; `tests/e2e/purchase.spec.ts`: código e ticket persistido conferidos no fluxo de navegador. |
| R10 | Check-in e mensagens/precedência | **Atendido** | `tests/integration/platform.test.ts`: concorrência/idempotência, mensagens e precedência do contrato; check-in não muda o status do ticket. |
| R11 | Cancelamento irreversível, bloqueios e estornos <10s | **Atendido** | `tests/integration/platform.test.ts`: cancelamento versus worker, estados terminais, idempotência e verificação do limite de tempo. |
| R12 | Painel e preço histórico | **Atendido** | `tests/integration/platform.test.ts`: métricas por status, ocupação, receita/estorno pelo snapshot comprado e compras web/API no inventário compartilhado. |
| R13 | Isolamento por organizador | **Atendido** | `tests/integration/platform.test.ts`: acesso HTTP de gestão, métricas e check-in isolados por propriedade; o E2E de gestão verifica acesso do organizador dono. |

> Escopo da verificação: R01, R04 e R13 refletem verificações anteriores cujos fluxos não foram alterados por esta correção. R02–R03 e R05–R12 foram revalidados no worktree atual em 2026-12-27: `docker compose --progress quiet --env-file /dev/null run --build --rm test` concluiu com sucesso, incluindo 11 testes unitários, migração, build, seed, 12 testes de integração, duas rodadas de aceite concorrente (5 compras aceitas e 25 `sold_out` por rodada) e 2 testes E2E. Os relatórios independentes datados de 2026-12-22 permanecem imutáveis e seus digests são verificados contra os inputs históricos arquivados; esses vereditos antigos não avaliam alterações posteriores. O estado de publicação e os gates estão em `docs/state.md`.

## Fora de escopo

Pagamento real, gateway externo, e-mail/notificações, cadastro de organizadores, compra de vários ingressos por pedido, mapa/assentos, transferência/auto-cancelamento pelo participante, atualização em tempo real, deploy remoto, administração avançada de fuso horário. Datas são armazenadas em UTC.
