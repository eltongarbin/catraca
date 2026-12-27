# F03 — Compras, tickets e pagamentos: contrato

## Tipos

`TicketStatus = pending | confirmed | declined | cancelled | refunded`. A compra web exige `PurchaseInput = { participantName, participantEmail, cardNumber }`; nome/e-mail vêm do perfil autenticado e o ID do participante vem da sessão, nunca do body. A compra anônima de parceiro usa internamente `{ participantEmail, cardNumber }`, com `participantId` e `participantName` nulos; o adaptador F04 aceita externamente `{ buyerEmail, cardNumber }`. `PurchaseAccepted = { ticketId, status: "pending", ticketCode, priceCents }` é a projeção interna compartilhada e não define os campos externos de F04.

## Serviço compartilhado

`purchaseTicket({ eventId, purchaser, cardNumber })` recebe a união de comprador autenticado (ID, nome e e-mail) ou comprador anônimo (somente e-mail); o adaptador web só usa o primeiro e o adaptador F04 só usa o segundo. Valida o formato correspondente antes da persistência, reduz o cartão imediatamente a `{approved, runAt}`, descarta PAN, usa transação/lock de evento e grava ticket + job atomicamente. Retorna somente após commit. Falhas: `event_not_available` 404; `sold_out` 409; input inválido 422 `invalid_request`.

## Worker

Job possui somente ticketId/eventId, boolean de decisão, runAt, estado e timestamps; nunca PAN. Em uma única transação, o worker seleciona o próximo job pendente e devido em ordem estável (`runAt`, depois ID), bloqueando primeiro a linha do evento com `FOR UPDATE OF events SKIP LOCKED`; assim, se outro worker ou cancelamento já mantém o lock de um evento, ele avança para outro evento devido sem esperar. Em seguida bloqueia na ordem evento → ticket → job e revalida pendência/vencimento pelo relógio do banco. Um job ainda elegível aplica `confirmed` ou `declined` somente enquanto o ticket permanece `pending`, e conclui o job; se o ticket já for terminal, conclui o job sem reverter seu estado. A contagem de `processDuePaymentJobs(maxJobs)` inclui somente jobs efetivamente consumidos e ignora limites não finitos ou não positivos.

## Transições de cancelamento

`cancelEventTickets(eventId)` executa atomicamente: lock evento; se cancelado retorna idempotentemente; marca `cancelled`; bloqueia tickets (evento → tickets); muda `pending`→`cancelled`, `confirmed`→`refunded`; conclui jobs pendentes. Nenhuma resposta do gateway restaura estado terminal.

## Leitura e dados

`listParticipantTickets(userId)` filtra por participant_id. Compras parceiras sem usuário não aparecem em “Meus ingressos”; ficam consultáveis somente pelo endpoint de parceiro autenticado. O campo `price_cents` do ticket nunca é recalculado com preço atual do evento. Código é único no banco.

## Mapeamento de critérios do PRD

| Critério | Itens verificáveis neste contrato |
|---|---|
| F03 | Serviço compartilhado, worker, transições de cancelamento e leitura acima; `tests/integration/platform.test.ts` verifica status, inventário, worker, cancelamento e leitura isolada. |
| CF02 (F01 → F03) | Compra web obtém ID/nome/e-mail da sessão/perfil, não do body; `listParticipantTickets` filtra pelo participante autenticado. |
| CF03 (F02 → F03) | Compra bloqueia e verifica evento/inventário; update de capacidade e cancelamento seguem o lock do evento; eventos indisponíveis não aceitam compra. |
| CF08 (F03 → F05) | Estados `pending + confirmed` definem ocupação; check-in é separado do status; preço e estorno usam o snapshot do ticket; os mesmos tickets incluem origem web ou API. |