# Avaliação de contrato — F03 Ingressos e pagamentos

- Data da avaliação: 2026-12-22
- Decisão: **Aprovado com ressalvas**
- Escopo: contrato F03, compra, reserva de capacidade, emissão de ingresso, cancelamento, simulação de pagamento, worker, persistência e testes relacionados.
- Snapshot digest (SHA-256): `49c1aa4d5deb35ddf7a76cfe68c0164e44fa2ddd8108d4987ceab9c98ae0c0ac`

## Identificação reproduzível do snapshot

O digest não é o SHA do commit-base `ac40206`. Foi calculado sobre os conteúdos do worktree, naquele momento, dos 66 caminhos retornados por `git ls-files` nos conjuntos `src/`, `tests/`, `scripts/`, `db/migrations/`, `docs/PRD.md`, `docs/features/*/contract.md` e arquivos de configuração de lint/build/typecheck. Os caminhos foram ordenados por bytes UTF-8; para cada arquivo, a entrada do hash foi `caminho + NUL + bytes do conteúdo + NUL`, agregada em SHA-256. `scripts/verify-evaluations.ts`, `docs/state.md` e os relatórios foram excluídos como artefatos da avaliação; a lista e os conteúdos de entrada eram os do worktree em 2026-12-22. O índice em `docs/state.md` associa este prefixo ao SHA-256 integral do relatório.

## Evidências e decisão

A revisão de `src/modules/tickets/purchase.service.ts`, `src/modules/tickets/cancellation.service.ts`, `src/modules/tickets/tickets.service.ts`, `src/modules/payments/worker.ts` e `db/migrations/001_initial.sql` não demonstrou violação funcional confirmada. A compra delega a um serviço compartilhado, coordena a capacidade com bloqueio da linha do evento, preserva snapshot do preço, descarta os dados completos do cartão e persiste somente o resultado simulado. O cancelamento e o worker mantêm as transições de pagamento condicionadas a `pending` e respeitam a ordem de locks evento → ticket nos caminhos revisados. Ver contrato `docs/features/F03-ticketing/contract.md` e critérios em `docs/PRD.md`.

Resta uma ressalva de interpretação no claim de jobs de pagamento: a seleção inicial de jobs vencidos não aparenta obter lock concorrente antes do processamento; as atualizações posteriores são protegidas por transição condicionada ao estado. A revisão não demonstrou uma falha de estado resultante, mas o texto contratual sobre claim/lock concorrente deveria especificar se exige claim atômico com `FOR UPDATE SKIP LOCKED` ou se a guarda de transição é suficiente.

## Cobertura e lacunas

Os testes unitários em `tests/unit/ticketing.test.ts` cobrem validação da compra e decisões/delays simulados; a suíte de plataforma está em `tests/integration/platform.test.ts`. `scripts/acceptance.ts` cobre as duas rodadas de 30 compras concorrentes do PRD: para cada evento de capacidade 5, verifica 5 aceitas, 25 `sold_out`, exatamente 5 ingressos e reservas ocupadas e 5 jobs de pagamento. Permanecem lacunas de evidência para isolamento da listagem de ingressos do participante, preço histórico após alteração, unicidade observada com múltiplos códigos e corrida entre pagamento atrasado e cancelamento. Execuções do gate completo e seus números devem ser consultados em `docs/state.md`.

Os resultados atuais dos gates são consolidados em `docs/state.md`; os resultados históricos de 2026-12-21 não foram usados como se fossem execução desta avaliação.

## Conclusão

**Aprovado com ressalvas**: não foi confirmada violação no fluxo revisado, mas a semântica do claim concorrente e as lacunas de cobertura acima precisam permanecer visíveis até serem esclarecidas ou testadas.
