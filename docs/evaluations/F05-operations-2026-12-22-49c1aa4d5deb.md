# Avaliação de contrato — F05 Operações

- Data da avaliação: 2026-12-22
- Decisão: **Aprovado com ressalvas**
- Escopo: contrato F05, check-in, precedência de erros, unicidade, métricas operacionais, autorização e testes relacionados.
- Snapshot digest (SHA-256): `49c1aa4d5deb35ddf7a76cfe68c0164e44fa2ddd8108d4987ceab9c98ae0c0ac`

## Identificação reproduzível do snapshot

O digest não é o SHA do commit-base `ac40206`. Foi calculado sobre os conteúdos do worktree, naquele momento, dos 66 caminhos retornados por `git ls-files` nos conjuntos `src/`, `tests/`, `scripts/`, `db/migrations/`, `docs/PRD.md`, `docs/features/*/contract.md` e arquivos de configuração de lint/build/typecheck. Os caminhos foram ordenados por bytes UTF-8; para cada arquivo, a entrada do hash foi `caminho + NUL + bytes do conteúdo + NUL`, agregada em SHA-256. `scripts/verify-evaluations.ts`, `docs/state.md` e os relatórios foram excluídos como artefatos da avaliação; a lista e os conteúdos de entrada eram os do worktree em 2026-12-22. O índice em `docs/state.md` associa este prefixo ao SHA-256 integral do relatório.

## Evidências e decisão

A revisão de `src/modules/operations/operations.service.ts`, handlers em `src/app/api/organizer/events/` e `db/migrations/001_initial.sql` não demonstrou incompatibilidade funcional confirmada com `docs/features/F05-operations/contract.md`. O caminho de check-in segue a precedência e as mensagens definidas pelo contrato, reserva unicidade no banco e mantém a ordem de locks evento → ticket. As métricas são calculadas a partir dos registros de venda/pagamento sem converter check-in em status do ingresso. A autorização é vinculada ao organizador/principal do evento.

## Cobertura e lacunas

`tests/unit/partner-operations.test.ts` exercita precedência e mensagens, mas usa constantes compartilhadas para as expectativas, o que não é uma verificação totalmente independente dos textos normativos do contrato. A suíte de plataforma está em `tests/integration/platform.test.ts`. Permanecem lacunas de asserções HTTP específicas para 401/403 e de verificação detalhada das métricas de histórico de preço, receita, refunds, net e contagem de todos os estados. A existência de implementação ou de execução de uma suíte geral não substitui essas asserções direcionadas.

Os resultados atuais dos gates são consolidados em `docs/state.md`; os resultados históricos de 2026-12-21 não foram usados como se fossem execução desta avaliação.

## Conclusão

**Aprovado com ressalvas**, com as lacunas de evidência acima explicitadas. Recomenda-se testar os códigos HTTP e os textos em valores literais derivados do contrato, além de completar os casos de métricas.
