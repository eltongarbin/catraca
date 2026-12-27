# F04 — API de parceiros: contrato

## Autenticação comum

Header obrigatório `X-Api-Key`; SHA-256 do valor é comparado ao hash ativo em `partner_api_keys`. Ausente/inválido: HTTP 401 `{"error":"unauthorized"}`. A validação precede leitura do body, validação de rota ou consulta de recursos protegidos.

## Endpoints

### `GET /api/partner/events`

200 `{"events":[...]}`; somente eventos publicados, futuros e com `available > 0` (rascunhos, cancelados e esgotados são omitidos). `available` é a capacidade menos tickets `pending + confirmed`. Campos públicos mínimos: `id`, `name`, `startsAt`, `venue`, `available` e `priceCents`.

### `POST /api/partner/events/{eventId}/purchases`

Body estrito: `{"participantName":"...","participantEmail":"...","cardNumber":"0000000000000001"}`. Campo PAN é somente entrada efêmera. Em sucesso HTTP 202 `{"ticketId":"...","status":"pending","ticketCode":"...","priceCents":1234}`. Erros, nesta ordem depois da autenticação: body inválido → 422 `{"error":"invalid_request"}`; evento ausente, não publicado, passado ou cancelado → 404 `{"error":"event_not_available"}`; sem vagas → 409 `{"error":"sold_out"}`.

### `GET /api/partner/tickets/{ticketId}`

200 com `ticketId`, `eventId`, `status`, `ticketCode`, `priceCents`, `createdAt`; ticket desconhecido → 404 `{"error":"ticket_not_found"}`. Outros erros não expõem PAN, chave, hashes ou stack.

## Invariantes

Uma compra usa o mesmo serviço e transação de web: bloqueio de evento, inventário `pending + confirmed`, preço congelado, código único e job assíncrono. `X-Api-Key` autentica o consumidor de API; não substitui validação do estado do evento.