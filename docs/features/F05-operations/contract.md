# F05 — Check-in e painel: contrato

## Check-in

`checkIn({ organizerId, eventId, ticketCode })` verifica propriedade/autorização; para ticket de evento diferente ou inexistente retorna exatamente `Ingresso inválido para este evento`; em seguida evento cancelado → `Evento cancelado`; ticket cujo status não seja `confirmed` → `Ingresso não confirmado`; existência de check-in → `Ingresso já utilizado`; então grava check-in e retorna `Entrada liberada`. Ordem das mensagens não pode mudar. Nenhum resultado altera status de ticket.

`check_ins.ticket_id` é único. Chamadas concorrentes podem produzir uma única liberação; demais chamadas retornam `Ingresso já utilizado`.

## Painel

`getEventMetrics(organizerId, eventId)` só retorna evento próprio. Retorna capacidade, occupied (`pending + confirmed`), available (não negativa e zero para cancelado), contagem por status, check-ins e receita (`confirmed` × snapshot). Estornados são apresentados pela contagem `byStatus.refunded`, não como receita; os campos históricos de estorno em centavos podem ser preservados, mas não são somados à receita nem subtraídos dela.

## Autorização e HTTP

Sem sessão: 401; papel incorreto: 403; evento alheio/inexistente: 404. O painel nunca aceita organizerId informado pelo cliente como autoridade; usa o principal autenticado. Operações de check-in exigem organizer dono do evento. Resultados funcionais são apresentados sem incluir segredos ou dados do cartão.

## Mapeamento de critérios do PRD

| Critério | Itens verificáveis neste contrato |
|---|---|
| F05 | Mensagens/precedência, unicidade, status inalterado, métricas e autorização acima; `tests/integration/platform.test.ts` cobre esses cenários e o isolamento por propriedade. |
| CF06 (F01 → F05) | Autenticação e papel precedem operações; principal da sessão determina o organizador e `organizerId` do cliente não é autoridade. |
| CF07 (F02 → F05) | Check-in retorna “Evento cancelado” depois de validar evento/ticket; painel reporta disponibilidade zero para evento cancelado. |
| CF08 (F03 → F05) | Occupied soma `pending + confirmed`; métricas separam check-ins, status, receita e estorno com preço snapshot; check-in não altera status. |