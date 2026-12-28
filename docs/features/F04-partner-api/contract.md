# F04 — API de parceiros: contrato

## Autenticação comum

As três rotas exigem `X-Api-Key`. A aplicação compara o SHA-256 da chave apresentada com os hashes ativos em `partner_api_keys`; chave ausente ou inválida responde HTTP 401 `{"error":"unauthorized"}`. A autenticação ocorre antes de interpretar o corpo, validar IDs de rota ou consultar recursos protegidos. Não registrar chave, PAN, corpo integral da compra, hashes ou stack trace.

## Endpoints

### `GET /api/partner/events`

Responde HTTP 200 com um array JSON na raiz (sem envelope). Inclui eventos publicados, futuros e não cancelados, inclusive esgotados com `availableSeats: 0`. Cada item contém exatamente `id`, `name`, `startsAt`, `priceCents` e `availableSeats`. `availableSeats` é lotação menos tickets `pending` e `confirmed`, limitada a zero; tickets recusados, cancelados ou estornados não ocupam vaga.

### `POST /api/partner/events/{eventId}/purchases`

O header `Content-Type` deve indicar `application/json` (parâmetros como `charset=utf-8` são aceitos); caso contrário, após autenticar a API key e antes de interpretar o corpo, responde HTTP 415 `{"error":"unsupported_media_type"}`. O body é estrito e contém somente `buyerEmail` (e-mail válido) e `cardNumber` (16 dígitos). O PAN existe apenas durante a requisição para decidir o resultado simulado; não é persistido ou registrado. Compras de parceiro mantêm `participant_id` e `participant_name` nulos e preservam o e-mail do comprador, sem criar participante fictício.

Sucesso: HTTP 202 com exatamente `ticketId`, `code` e `status`; o status inicial é `pending`. Depois da autenticação e da validação do Content-Type, a precedência é: body inválido (incluindo JSON malformado, campo extra, campo ausente, e-mail inválido ou cartão inválido) → HTTP 422 `{"error":"invalid_request"}`; evento inexistente, em rascunho, cancelado ou indisponível → HTTP 404 `{"error":"event_not_available"}`; falta de vaga → HTTP 409 `{"error":"sold_out"}`.

### `GET /api/partner/tickets/{ticketId}`

Consulta ticket de qualquer canal de venda e responde HTTP 200 com exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn`. `checkedIn` é booleano derivado da existência de `checked_in_at`; check-in não altera o status. Ticket inexistente ou ID inválido responde HTTP 404 `{"error":"ticket_not_found"}`.

## Invariantes e dependências

Uma compra usa `purchaseTicket`, o mesmo serviço transacional da web: bloqueia a linha do evento, verifica o inventário comum (`pending + confirmed`), congela o preço, gera código único e enfileira a decisão do pagamento simulado para o worker. Tickets de parceiro participam da lotação, painel, check-in e cancelamento como os demais tickets. A compra parceira não cria conta e não aparece em “Meus ingressos”. A API key autentica o consumidor, mas não substitui validação do estado do evento.

## Mapeamento de critérios do PRD

| Critério | Itens verificáveis neste contrato |
|---|---|
| F04 | Endpoints e respostas nas seções acima; erros, precedência de autenticação e invariantes compartilhadas; `tests/integration/platform.test.ts` cobre projeções, persistência anônima, worker, check-in, cancelamento e inventário compartilhado. |
| CF04 (F02 → F04) | `GET /api/partner/events` inclui eventos publicados e futuros, inclusive esgotados com `availableSeats: 0`, e deriva disponibilidade de `pending + confirmed`. |
| CF05 (F03 → F04) | Compra usa `purchaseTicket` e inventário/ticket/job compartilhados, sem participante fictício; consulta separa `checkedIn` do status; a projeção da API não muda os formatos web. |
