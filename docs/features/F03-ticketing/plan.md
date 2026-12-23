# F03 — Compras, tickets e pagamentos: plano

## Pré-condições

Contratos de F01/F02 e esquema compartilhado congelados. Definir `participant_id NULL` somente para compras server-to-server antes de executar implementação; web continua vinculada a participante.

## Implementação

1. Implementar validação/adaptação de compra e serviço transacional comum para web/API.
2. Bloquear evento, validar disponibilidade/capacidade, criar ticket com preço snapshot/código único e enfileirar decisão simulada na mesma transação.
3. Implementar worker que busca candidatos vencidos sem lock na consulta inicial e, por candidato, em transação, bloqueia evento → ticket → job e revalida elegibilidade; transição condicional pendente e sem log de dados sensíveis. A implementação não reivindica jobs com `FOR UPDATE SKIP LOCKED`.
4. Implementar endpoint/página de compra e “Meus ingressos”, com polling manual/refresh normal (sem atualização em tempo real).
5. Implementar operação de cancelamento compartilhada consumida por F02, incluindo invalidação de jobs e transições pendente/confirmado.
6. Adicionar testes unitários, integração Postgres/worker, duas rodadas HTTP de 30 compras/capacidade 5, cancelamento tardio e E2E.

## Arquivos sob propriedade F03

`src/modules/tickets/**`, `src/modules/payments/**`, `scripts/acceptance.ts`, testes F03. F04 apenas adapta contrato HTTP e chama serviço comum; F02 é dono de CRUD e autorização de evento.

## Gates

Lint/typecheck/unit; migração/worker; duas rodadas concorrentes independentes, cada uma 5 respostas 202/25 respostas 409; teste de cancelamento com job atrasado; E2E.

## Riscos

- Sobrerreserva: serialização na linha do evento e contagem no banco dentro da transação.
- Resultado atrasado reabre ingresso: estado condicional e lock ordering.
- PAN em armazenamento/log: extrair decisão e prazo antes da transação; não incluir número na exceção, job ou logs.