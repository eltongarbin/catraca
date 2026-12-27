# F03 — Compras, tickets e pagamentos: especificação

## Objetivo

Reservar inventário de forma atômica, emitir ticket pendente com preço congelado, simular pagamento de modo assíncrono e apresentar tickets do participante.

## Compra

- Web exige participante autenticado; compra por parceiro aceita nome/e-mail informados sem exigir conta local. O ticket conserva o snapshot do comprador e `participant_id` pode ser nulo apenas em compras de parceiro.
- Cartão é validado como exatamente 16 dígitos antes de criar ticket. Número completo não é persistido nem registrado. Apenas `approved` e `run_at` simulados são colocados na fila/outbox.
- Na transação: bloquear evento; verificar `published`, não cancelado, futuro e capacidade (`pending + confirmed < capacity`); criar ticket `pending` com código único e preço atual; criar job de pagamento; commit e responder 202 sem aguardar worker.
- Recusa muda para `declined` e libera vaga. Aprovação muda para `confirmed`. `cancelled` e `refunded` são terminais contra resposta atrasada.

## Simulação e worker

Sufixo `0001`: aprova após 2–5s; `0002`: recusa após 2–5s; `0003`: aprova após 30–40s; `0004`: recusa após 30–40s; demais: recusa após 2–5s. Worker reivindica jobs devidos com segurança concorrente, bloqueia evento antes do ticket e aplica update condicional a `pending`.

## Ingressos e cancelamento

Participante consulta somente tickets ligados ao próprio principal. Parceiro consulta usando endpoint autenticado. Código de ingresso é aleatório/único. Preço fica imutável no ticket. Cancelamento coordenado por F02 atualiza evento, pendentes para `cancelled`, confirmados para `refunded` e invalida jobs, em menos de 10s.

## Aceite

R03, R05–R09 e transições de R11: 202 pendente, mapa de sufixos, ocupação concorrente exata, vaga liberada após recusa/estorno, unicidade, snapshot de preço, isolamento, e corrida de resposta lenta após cancelamento.