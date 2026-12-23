# F03 — Compras, tickets e pagamentos: contrato

## Tipos

`TicketStatus = pending | confirmed | declined | cancelled | refunded`. `PurchaseInput = { participantName, participantEmail, cardNumber }`. `PurchaseAccepted = { ticketId, status: "pending", ticketCode, priceCents }`. `participantId` é opcional no registro para origem de parceiro; para web é obrigatório e obtido da sessão, nunca do body.

## Serviço compartilhado

`purchaseTicket({ eventId, purchaser, cardNumber })` recebe purchaser validado com nome/e-mail e opcional principal. Valida cartão antes da persistência, reduz o dado imediatamente a `{approved, runAt}`, descarta PAN, usa transação/lock de evento, e grava ticket + job atomicamente. Retorna somente após commit. Falhas: `event_not_available` 404; `sold_out` 409; input inválido 422 `invalid_request`.

## Worker

Job possui somente ticketId/eventId, boolean de decisão, runAt, estado e timestamps; nunca PAN. Em uma única transação, o worker seleciona o próximo job pendente e devido em ordem estável (`runAt`, depois ID), bloqueando primeiro a linha do evento com `FOR UPDATE OF events SKIP LOCKED`; assim, se outro worker ou cancelamento já mantém o lock de um evento, ele avança para outro evento devido sem esperar. Em seguida bloqueia na ordem evento → ticket → job e revalida pendência/vencimento pelo relógio do banco. Um job ainda elegível aplica `confirmed` ou `declined` somente enquanto o ticket permanece `pending`, e conclui o job; se o ticket já for terminal, conclui o job sem reverter seu estado. A contagem de `processDuePaymentJobs(maxJobs)` inclui somente jobs efetivamente consumidos e ignora limites não finitos ou não positivos.

## Transições de cancelamento

`cancelEventTickets(eventId)` executa atomicamente: lock evento; se cancelado retorna idempotentemente; marca `cancelled`; bloqueia tickets (evento → tickets); muda `pending`→`cancelled`, `confirmed`→`refunded`; conclui jobs pendentes. Nenhuma resposta do gateway restaura estado terminal.

## Leitura e dados

`listParticipantTickets(userId)` filtra por participant_id. Compras parceiras sem usuário não aparecem em “Meus ingressos”; ficam consultáveis somente pelo endpoint de parceiro autenticado. O campo `price_cents` do ticket nunca é recalculado com preço atual do evento. Código é único no banco.