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

1. Organizador 2 não acessa evento do Organizador 1 via URL ou API; participante e visitante também não acessam gestão.
2. Web e parceiro chamam o mesmo serviço transacional e compartilham dados de ingressos.
3. Duas rodadas independentes de 30 compras simultâneas, com lotação 5, produzem exatamente 5 respostas 202 e 25 respostas 409 cada.
4. Cancelamento retorna em até 10 segundos com pendentes cancelados e confirmados estornados; resposta do gateway atrasada não reverte nenhum status.
5. Alteração do preço não reescreve snapshots existentes; recusa/estorno libera ocupação.

## Waves

- **Wave 0 — fundação:** contrato e tipos compartilhados, PRD/SDD, esquema/migrações, Compose e skeleton de gates.
- **Wave 1 — paralela:** F01 e F02, branches separadas, com interface de identidade/evento congelada.
- **Wave 2:** F03; compra, worker, capacidade, tickets e transições por cancelamento.
- **Wave 3 — paralela:** F04 e F05, consumindo os serviços compartilhados.
- **Wave 4:** integrar branches locais e rodar aceite em checkout limpo; relatórios de avaliação independentes.

## Rastreabilidade dos requisitos

| Requisito | Resumo | Status | Evidência verificada |
|---|---|---|---|
| R01 | Campos e validação de evento | **Atendido** | `tests/integration/platform.test.ts`: validação HTTP dos campos obrigatórios, data futura, capacidade inteira e preço válido. |
| R02 | Rascunho, vitrine e venda somente publicado | **Atendido** | `tests/integration/platform.test.ts`: publicação, listagem pública e de parceiros, exclusão de eventos indisponíveis e rejeição de compra quando o evento não pode ser vendido. |
| R03 | Capacidade não abaixo de pendentes+confirmados; preço futuro | **Atendido** | `tests/integration/platform.test.ts`: edição de capacidade respeita ocupação; preço atualizado não altera snapshots de tickets existentes; `scripts/acceptance.ts`: lotação sob concorrência. |
| R04 | URL de gestão própria | **Atendido** | `tests/e2e/purchase.spec.ts`: organizador faz login e abre `/manage/{eventId}` do próprio evento; `tests/integration/platform.test.ts`: autorização e isolamento dos endpoints de gestão. |
| R05 | Compra cria reserva pendente | **Atendido** | `tests/integration/platform.test.ts`: compras web e de parceiro criam ticket `pending`, código e preço congelado; `tests/e2e/purchase.spec.ts`: checkout no navegador. |
| R06 | Capacidade sob concorrência | **Atendido** | `scripts/acceptance.ts`: duas rodadas independentes de 30 compras simultâneas; cada uma aceita exatamente 5 e retorna 25 `sold_out`. |
| R07 | Resultado gateway aprova/recusa | **Atendido** | `tests/integration/platform.test.ts`: worker aplica aprovação e recusa conforme resultado simulado e não sobrescreve estados não pendentes. |
| R08 | Recusa libera vaga | **Atendido** | `tests/integration/platform.test.ts`: recusa deixa de ocupar capacidade e permite nova compra; cenários de corrida com cancelamento cobertos. |
| R09 | Código único e consulta de ingressos | **Atendido** | `tests/integration/platform.test.ts`: geração e consulta de ticket, incluindo consulta do parceiro autenticado; `tests/e2e/purchase.spec.ts`: código e ticket persistido conferidos no fluxo de navegador. |
| R10 | Check-in e mensagens/precedência | **Atendido** | `tests/integration/platform.test.ts`: concorrência/idempotência, mensagens e precedência do contrato; check-in não muda o status do ticket. |
| R11 | Cancelamento irreversível, bloqueios e estornos <10s | **Atendido** | `tests/integration/platform.test.ts`: cancelamento versus worker, estados terminais, idempotência e verificação do limite de tempo. |
| R12 | Painel e preço histórico | **Atendido** | `tests/integration/platform.test.ts`: métricas por status, ocupação, receita/estorno pelo snapshot comprado e compras web/API no inventário compartilhado. |
| R13 | Isolamento por organizador | **Atendido** | `tests/integration/platform.test.ts`: acesso HTTP de gestão, métricas e check-in isolados por propriedade; o E2E de gestão verifica acesso do organizador dono. |

> Escopo da verificação: R01–R13 foram conferidos no checkout local pelos testes listados e pelos gates registrados em `docs/state.md`. A ausência de remote ou PR descreve aquele snapshot local anterior, quando a entrega remota permanecia bloqueada por decisão de trabalhar somente localmente. Para o estado atual de publicação, consulte `docs/state.md`.

## Fora de escopo

Pagamento real, gateway externo, e-mail/notificações, cadastro de organizadores, compra de vários ingressos por pedido, mapa/assentos, transferência/auto-cancelamento pelo participante, atualização em tempo real, deploy remoto, administração avançada de fuso horário. Datas são armazenadas em UTC.
