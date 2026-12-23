# F05 — Check-in e painel: contrato

## Check-in

`checkIn({ organizerId, eventId, ticketCode })` verifica propriedade/autorização; para ticket de evento diferente ou inexistente retorna exatamente `Ingresso inválido para este evento`; em seguida evento cancelado → `Evento cancelado`; ticket cujo status não seja `confirmed` → `Ingresso não confirmado`; existência de check-in → `Ingresso já utilizado`; então grava check-in e retorna `Entrada liberada`. Ordem das mensagens não pode mudar. Nenhum resultado altera status de ticket.

`check_ins.ticket_id` é único. Chamadas concorrentes podem produzir uma única liberação; demais chamadas retornam `Ingresso já utilizado`.

## Painel

`getEventMetrics(organizerId, eventId)` só retorna evento próprio. Retorna capacidade, occupied (`pending + confirmed`), available (não negativa e zero para cancelado), contagem por status, check-ins, gross revenue (`confirmed + refunded` × snapshot), refunds (`refunded` × snapshot), net revenue (`gross - refunds`), tudo em centavos inteiros.

## Autorização e HTTP

Sem sessão: 401; papel incorreto: 403; evento alheio/inexistente: 404. O painel nunca aceita organizerId informado pelo cliente como autoridade; usa o principal autenticado. Operações de check-in exigem organizer dono do evento. Resultados funcionais são apresentados sem incluir segredos ou dados do cartão.