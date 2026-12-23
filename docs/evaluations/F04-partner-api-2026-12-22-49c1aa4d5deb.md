# Avaliação de contrato — F04 API de parceiros

- Data da avaliação: 2026-12-22
- Decisão: **Aprovado com ressalvas**
- Escopo: contrato F04, autenticação de parceiro, listagem de eventos, compra e consulta de ingresso, serviços e testes relacionados.
- Snapshot digest (SHA-256): `49c1aa4d5deb35ddf7a76cfe68c0164e44fa2ddd8108d4987ceab9c98ae0c0ac`

## Identificação reproduzível do snapshot

O digest não é o SHA do commit-base `ac40206`. Foi calculado sobre os conteúdos do worktree, naquele momento, dos 66 caminhos retornados por `git ls-files` nos conjuntos `src/`, `tests/`, `scripts/`, `db/migrations/`, `docs/PRD.md`, `docs/features/*/contract.md` e arquivos de configuração de lint/build/typecheck. Os caminhos foram ordenados por bytes UTF-8; para cada arquivo, a entrada do hash foi `caminho + NUL + bytes do conteúdo + NUL`, agregada em SHA-256. `scripts/verify-evaluations.ts`, `docs/state.md` e os relatórios foram excluídos como artefatos da avaliação; a lista e os conteúdos de entrada eram os do worktree em 2026-12-22. O índice em `docs/state.md` associa este prefixo ao SHA-256 integral do relatório.

## Evidências e decisão

A revisão de `src/app/api/partner/`, `src/modules/partner-api/partner-api.service.ts` e dos serviços de compra compartilhados não demonstrou violação funcional confirmada. Os handlers verificam autenticação antes de processar o corpo ou validar identificadores de rota, e a compra delega ao serviço de domínio comum, evitando duplicação das regras de capacidade e pagamento. A validação de chave compara digests, conforme a implementação de segurança compartilhada. Ver `docs/features/F04-partner-api/contract.md` e `docs/PRD.md`.

O contrato não deixa inequívoca a visibilidade de eventos esgotados na listagem de parceiros; a implementação os exclui. Sem regra contratual conclusiva, não classificamos isso como quebra, mas a expectativa deve ser fixada.

## Cobertura e lacunas

`tests/unit/partner-operations.test.ts` cobre que endpoints de parceiro rejeitam credenciais ausentes/inválidas antes de processar payload ou IDs. A suíte de plataforma está em `tests/integration/platform.test.ts`. A revisão não encontrou evidência direta suficiente de compra parceira bem-sucedida, consulta autorizada bem-sucedida de ticket, listagem autorizada de eventos e alguns casos de falha após autenticação válida. São lacunas de teste, não evidência de comportamento incorreto.

Os resultados atuais dos gates são consolidados em `docs/state.md`; os resultados históricos de 2026-12-21 não foram usados como se fossem execução desta avaliação.

## Conclusão

**Aprovado com ressalvas**, condicionado a esclarecer a regra de eventos esgotados e a cobrir os caminhos autorizados de sucesso e falha.
