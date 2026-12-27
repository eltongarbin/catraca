# F02 — Eventos e gestão: contrato

## Estado e dados

`EventStatus = draft | published | cancelled`. Campos persistidos: UUID, organizerId, name, startsAt UTC, venue, capacity, priceCents, status e timestamps. Preço é inteiro em centavos.

## Serviço de domínio

- `createEvent(organizerId, input)` cria `draft`.
- `updateEvent(organizerId, eventId, input)` exige propriedade, bloqueia evento e rejeita capacidade menor que reservas/confirmados (`capacity_below_occupied`).
- `publishEvent(organizerId, eventId)` exige propriedade e estado `draft` ou `published`; cancelado não pode publicar.
- `listPublicEvents()` retorna apenas eventos `published`, futuros e com ao menos uma vaga restante; disponibilidade é `capacity - (pending + confirmed)`. Não inclui cancelados, rascunhos ou esgotados.
- `getPublicEvent(eventId)` mantém o detalhe consultável para evento `published` futuro mesmo quando esgotado; indisponibilidade para nova compra não apaga a página/detalhe público.
- `listOrganizerEvents(organizerId)` só retorna os próprios.
- `cancelOwnedEvent(organizerId, eventId)` verifica propriedade e delega a transação de cancelamento integrada a F03; evento e tickets são terminalmente atualizados antes de responder.

## HTTP e falhas

Rotas de gestão autenticadas sob `/api/organizer/events` (incluindo detalhe/edição, publicação, cancelamento, check-in e métricas); API adapters devem retornar 401 sem sessão, 403 para papel incorreto, 404 para ID inexistente ou não pertencente ao principal, 422 `invalid_request` e 409 `capacity_below_occupied`/`event_cancelled` conforme aplicável. Nenhum handler repete regras de domínio.

## Corrida e invariantes

Compra, atualização de capacidade e cancelamento adquirem `SELECT ... FOR UPDATE` no evento. Cancelamento e worker seguem ordem evento → ticket; cancelamento atualiza tickets pendentes/confirmados e jobs dentro da mesma transação. Eventos cancelados não aceitam compra ou publicação.

## Mapeamento de critérios do PRD

| Critério | Itens verificáveis neste contrato |
|---|---|
| F02 | Estado/dados, validações, rotas de gestão, disponibilidade e corrida acima; `tests/integration/platform.test.ts` cobre validação, publicação, propriedade, capacidade e cancelamento. |
| CF01 (F01 → F02) | Rotas de gestão exigem sessão/role e filtram pelo `organizerId` autenticado; evento alheio/inexistente retorna 404. |
| CF03 (F02 → F03) | Compra, edição de capacidade e cancelamento serializam pelo lock do evento; evento indisponível não aceita compra; cancelamento e worker usam ordem evento → ticket. |
| CF07 (F02 → F05) | `cancelOwnedEvent` coordena as transições terminais de tickets; evento cancelado não vende e as operações de F05/painel refletem a disponibilidade zero. |