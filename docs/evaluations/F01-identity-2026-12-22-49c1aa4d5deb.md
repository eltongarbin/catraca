# Avaliação de contrato — F01 Identidade

- Data da avaliação: 2026-12-22
- Decisão: **Reprovado**
- Escopo: contrato F01, autenticação, segurança de credenciais, rotas de identidade, seed e testes relacionados.
- Snapshot digest (SHA-256): `49c1aa4d5deb35ddf7a76cfe68c0164e44fa2ddd8108d4987ceab9c98ae0c0ac`

## Identificação reproduzível do snapshot

O digest não é o SHA do commit-base `ac40206`. Foi calculado sobre os conteúdos do worktree, naquele momento, dos 66 caminhos retornados por `git ls-files` nos conjuntos `src/`, `tests/`, `scripts/`, `db/migrations/`, `docs/PRD.md`, `docs/features/*/contract.md` e arquivos de configuração de lint/build/typecheck. Os caminhos foram ordenados por bytes UTF-8; para cada arquivo, a entrada do hash foi `caminho + NUL + bytes do conteúdo + NUL`, agregada em SHA-256. `scripts/verify-evaluations.ts`, `docs/state.md` e os relatórios foram excluídos como artefatos da avaliação; a lista e os conteúdos de entrada eram os do worktree em 2026-12-22. O índice em `docs/state.md` associa este prefixo ao SHA-256 integral do relatório.

## Evidências e decisão

Foi identificada uma incompatibilidade direta com o contrato: `docs/features/F01-identity/contract.md` restringe os defaults de demonstração ao uso local, mas `scripts/seed.ts` permite que o seed prossiga em `NODE_ENV=production` quando `ALLOW_DEMO_SEED=true` e mantém fallbacks de credenciais/chave quando as variáveis correspondentes não são fornecidas (`scripts/seed.ts`). Assim, uma configuração de produção com essa flag habilitada pode criar/usar credenciais de demonstração. A flag depende de configuração operacional e não impede o uso dos defaults em produção; por isso, a cláusula “somente local” não está garantida pelo código.

A revisão observou boas propriedades de segurança no fluxo comum: senhas são verificadas por hash com sal, tokens de sessão são opacos e somente seu digest é persistido, e a chave de parceiro é comparada por digest (`src/modules/auth/security.ts`, `src/modules/auth/auth.service.ts`, `tests/unit/auth-security.test.ts`). Esses controles não eliminam a incompatibilidade do seed descrita acima.

## Cobertura e lacunas

A suíte unitária cobre hash/verificação de senha, persistência por digest de chave, geração/digest de sessão e rejeição de mismatch. Há cobertura de integração de fluxos de autenticação no conjunto de plataforma (`tests/integration/platform.test.ts`). A revisão não encontrou evidência de cobertura completa e independente para registro, logout/invalidação, `/me`, atributos e expiração do cookie, nem para bloquear fallbacks do seed em produção. Essas lacunas são falta de evidência, além da violação específica já demonstrada.

Os resultados atuais dos gates são consolidados em `docs/state.md`; os resultados históricos de 2026-12-21 não foram usados como se fossem execução desta avaliação.

## Conclusão

**Reprovado** até que o seed impeça defaults de demonstração fora do ambiente local ou o contrato seja alterado e aprovado por quem mantém o produto. Nenhuma mudança de fluxo do produto foi feita como parte desta avaliação.
