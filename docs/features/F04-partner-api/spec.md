# F04 — API de parceiros: especificação

## Objetivo e escopo

Expor consulta de eventos e tickets e iniciar compra de ingresso para clientes server-to-server autenticados por `X-Api-Key`, reutilizando serviços de domínio de F02/F03 sem duplicar regras de disponibilidade, compra ou transições.

## Rotas

- `GET /api/partner/events`: responde array JSON na raiz, com eventos publicados e futuros, inclusive esgotados com `availableSeats: 0`; cada item contém `id`, `name`, `startsAt`, `priceCents` e `availableSeats`. A disponibilidade é capacidade menos tickets `pending + confirmed`, limitada a zero.
- `POST /api/partner/events/{eventId}/purchases`: aceita body estrito `{ buyerEmail, cardNumber }`; cria ticket pendente e usa inventário compartilhado. A compra não fica vinculada a participante.
- `GET /api/partner/tickets/{ticketId}`: consulta ticket de qualquer canal e retorna `ticketId`, `code`, `eventId`, `status` e `checkedIn`; check-in é dado separado do status.

## Segurança e precedência

Validar a chave antes de interpretar/validar corpo, IDs de rota ou consultar recursos. Persistir apenas hash SHA-256 da chave e comparar de forma constante. Nunca registrar chave, PAN, corpo integral de compra ou detalhes sensíveis. Para compra, após autenticação, validar body antes de consultar evento; os códigos e a precedência restantes estão definidos no contrato.

## Aceite e rastreabilidade

- **F04:** os três endpoints, campos, status HTTP e erros correspondem ao [contrato](contract.md); testes de integração verificam precedência, body estrito, projeções e ciclo do ticket.
- **CF04 (F02 → F04):** a listagem de parceiros deriva a disponibilidade da mesma ocupação de eventos e omite eventos que não podem ser vendidos.
- **CF05 (F03 → F04):** compra e consulta compartilham ticket, inventário, worker, check-in e cancelamento; não criam participante fictício nem alteram as projeções web.
