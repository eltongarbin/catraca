# F01 — Identidade e seed: plano

## Pré-condições

- Wave 0 congelou `Principal`, `UserRole`, esquema inicial e utilitários de banco.
- Banco PostgreSQL acessível via `DATABASE_URL`; segredo de sessão configurado fora do repositório.

## Implementação

1. Criar módulo `src/modules/auth/` para hash de senha, criação/resolução/invalidação de sessão, registro/login/logout e guards.
2. Criar handlers App Router para registro, login, logout e sessão atual; limitar erros sem revelar existência de conta.
3. Criar formulários e estados de autenticação acessíveis; limitar cadastro público a participante.
4. Implementar `scripts/seed.ts` idempotente, lendo credenciais locais por ambiente com defaults de demonstração, persistindo hashes e não imprimindo segredos.
5. Adicionar testes unitários, PostgreSQL/HTTP e E2E cobrindo ciclo de sessão, papéis e seed repetido.

## Arquivos sob propriedade F01

`src/modules/auth/**`, adaptadores/UX de autenticação em `src/app/`, `scripts/seed.ts` e testes específicos de auth. Mudanças no contrato compartilhado ou migrações devem ser coordenadas antes de alterar.

## Gates

- `npm run lint`, `npm run typecheck`, `npm run test:unit`.
- Integração: cadastro duplicado, papel adulterado, cookie/hash, logout e seed em duas execuções.
- E2E: participante entra e sai; usuário não autenticado não acessa gestão; participantes não usam rotas de organizador.

## Riscos e mitigação

- **Vazamento de credenciais em logs:** não registrar corpo de autenticação nem exceções com valores; testar respostas genéricas.
- **Sessão roubada/reutilizada:** token aleatório, hash no banco, expiração, cookie HttpOnly e limpeza no logout.
- **Seed destrutivo:** somente upsert de identidades locais em banco explicitamente configurado; sem truncates ou exclusões.