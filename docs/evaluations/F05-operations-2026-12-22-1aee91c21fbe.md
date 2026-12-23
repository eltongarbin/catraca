# Avaliação F05 — Operações

- Data: 2026-12-22
- Escopo: contrato F05, check-in, unicidade concorrente, mensagens e precedência de erros, métricas e isolamento por organizer.
- Veredito: **Atendido**.

## Evidências

- Check-in é persistido separadamente do status do ticket e a unicidade é garantida pela restrição do banco. O teste de integração executa chamadas concorrentes, confirma um único check-in, verifica que o status do ticket não muda e confirma o escopo das métricas por organizer.
- A suíte unitária verifica a precedência prevista e as mensagens exatas do check-in; a integração também confronta essas mensagens com o contrato HTTP.
- Métricas são testadas para todos os estados de ticket, incluindo contagem de estados ocupados, e os handlers delegam a agregação ao serviço de operations com escopo de organizer.
- O gate completo mais recente passou por lint, typecheck, testes unitários, build, migração, 12 testes de integração, duas rodadas de aceite concorrente e 2 testes E2E.

## Limites da conclusão

Esta avaliação atesta as regras funcionais e de isolamento cobertas por testes locais. Não representa monitoramento ou operação em produção, nem um exercício de carga sobre volume real de check-ins.

- Snapshot digest (SHA-256): `1aee91c21fbe71977aaa6f2bfe0c10ccd904dc71264015f7fa04d40c4782e7cf`

```snapshot-manifest
{
  "version": 1,
  "algorithm": "sha256(path + NUL + content + NUL), paths sorted by UTF-8 bytes",
  "inputs": [
    "db/migrations/001_initial.sql",
    "docs/PRD.md",
    "docs/features/F05-operations/contract.md",
    "src/app/api/organizer/events/[eventId]/check-in/route.ts",
    "src/app/api/organizer/events/[eventId]/metrics/route.ts",
    "src/modules/operations/operations.service.ts",
    "tests/integration/platform.test.ts",
    "tests/unit/partner-operations.test.ts"
  ],
  "exclusions": [
    "docs/evaluations/",
    "docs/state.md",
    "scripts/verify-evaluations.ts"
  ]
}
```
