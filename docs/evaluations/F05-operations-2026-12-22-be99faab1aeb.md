# Avaliação integrada final — checklist R01–R13

- Data: 2026-12-22
- Escopo: verificação integrada dos requisitos R01–R13 no checkout local, com foco operacional em F05 (check-in e painel).
- Base: checkout da branch `feature/wave-0-foundation`, base `ac40206`; alterações avaliadas estão no worktree, sem commit.
- Resultado: **13/13 requisitos atendidos** conforme a matriz e as evidências abaixo. Entrega remota segue bloqueada pela decisão explícita de trabalhar somente localmente e pela ausência de destino remoto.
- Snapshot SHA-256: `be99faab1aebd7d0aa524321140d3dbaa8eb1dacd4bb8f7502c346d29eefb8cc`.
- Snapshot digest (SHA-256): `be99faab1aebd7d0aa524321140d3dbaa8eb1dacd4bb8f7502c346d29eefb8cc`

## Base do snapshot

O digest desta avaliação cobre os quatro arquivos de evidência `docs/PRD.md`, `scripts/acceptance.ts`, `tests/e2e/purchase.spec.ts` e `tests/integration/platform.test.ts`, ordenados por bytes UTF-8 e agregados como `caminho + NUL + conteúdo + NUL`. É um snapshot explícito da base de evidências, não um digest de todos os arquivos da implementação. O relatório, o índice `docs/state.md` e o verificador de avaliações não fazem parte dessa entrada.

## Checklist e evidências

| Requisito | Veredito | Evidência verificada |
|---|---|---|
| R01 — campos e validação de evento | Atendido | Testes de integração HTTP cobrem campos obrigatórios, data futura, capacidade inteira e preço válido. |
| R02 — rascunho, vitrine e venda publicada | Atendido | Testes de integração cobrem publicação, listagens pública/parceiro e bloqueio de compra para evento indisponível. |
| R03 — capacidade ocupada e preço futuro | Atendido | Testes de integração cobrem ocupação por pendentes+confirmados, edição de capacidade e snapshot histórico; aceite cobre lotação concorrente. |
| R04 — URL de gestão do próprio evento | Atendido | Novo E2E autentica o organizador dono e verifica a página de gestão e métricas; integração cobre autorização e isolamento. |
| R05 — compra reserva ticket pendente | Atendido | Integração cobre compra web/API, estado `pending`, código e preço congelado; E2E cobre checkout no navegador. |
| R06 — capacidade sob concorrência | Atendido | Duas rodadas de 30 compras simultâneas: cada uma produziu 5 compras aceitas e 25 respostas `sold_out`. |
| R07 — aprovação/recusa do gateway simulado | Atendido | Integração verifica os resultados simulados e que estados não pendentes não são sobrescritos. |
| R08 — recusa libera vaga | Atendido | Integração verifica liberação de ocupação e nova compra, inclusive corrida com cancelamento. |
| R09 — código único e consulta de tickets | Atendido | Integração verifica criação/consulta e autorização de parceiro; E2E confere código e ticket persistido. |
| R10 — check-in e precedência de mensagens | Atendido | Integração verifica concorrência/idempotência, mensagens/precedência contratual e que o ticket mantém seu status. |
| R11 — cancelamento irreversível e estornos em menos de 10s | Atendido | Integração cobre corrida com worker, estados terminais, idempotência e limite de tempo. |
| R12 — métricas e preço histórico | Atendido | Integração verifica métricas por status, ocupação, receita/estorno pelo snapshot e inventário compartilhado web/API. |
| R13 — isolamento por organizador | Atendido | Integração verifica isolamento de gestão/métricas/check-in; E2E demonstra acesso do organizador dono à própria gestão. |

## Gates executados

- `npm run lint`: passou.
- `npm run typecheck`: passou.
- `npm run test:unit`: 9 testes aprovados, 0 falhas.
- Gate Docker isolado: passou com migração, build, seed, 10 testes de integração, duas rodadas de aceite concorrente e 2 testes E2E.
- Smoke da stack de produto em projeto Compose temporário e isolado, com PostgreSQL em porta alternativa: startup, migração, seed, health check, restart, segunda checagem de health e teardown passaram; container, volume e rede temporários foram removidos. O serviço preexistente na porta 5432 não foi interrompido nem alterado.
- O plugin `buildx` não estava disponível; Docker usou o builder clássico como fallback e o gate terminou com sucesso. O aviso de ajuste do `tsconfig.json` foi emitido durante o build no container.
- As avaliações históricas foram preservadas. Nenhum remote, push ou PR foi criado ou configurado.
