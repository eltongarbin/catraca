# F04 — API de parceiros: especificação

## Objetivo e escopo

Expor consulta de eventos e tickets e iniciar compra de ingresso para clientes server-to-server autenticados por `X-Api-Key`, reutilizando serviços de F02/F03.

## Rotas

- `GET /api/partner/events`: eventos publicados, futuros e com vaga restante; eventos esgotados são omitidos. `available = capacity - (pending + confirmed)`.
- `POST /api/partner/events/{eventId}/purchases`: comprador `{ participantName, participantEmail, cardNumber }`; cria ticket pendente compartilhando inventário web.
- `GET /api/partner/tickets/{ticketId}`: estado e dados do ticket identificado.

## Segurança e precedência

Validar chave antes de interpretar/validar corpo. Persistir apenas hash SHA-256 da chave e comparação em tempo constante. Não registrar chave, PAN, corpo integral de compra ou detalhes sensíveis. Respostas de erro têm códigos/ordem definidos no contrato.

## Aceite

Integração R05–R09 e R12: status/erros exatos, eventos excluem rascunhos/cancelados, compra consome mesmo estoque, ticket e worker compartilhados e consultas de ticket autenticadas.