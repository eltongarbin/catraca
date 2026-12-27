# F01 — Identidade e seed: contrato

## Tipos estáveis

- Papel: `organizer | participant`.
- `Principal`: `{ id, email, displayName, role }`.
- Visitante é ausência de `Principal`, não um papel persistido.

## HTTP

- `POST /api/auth/register`: JSON `{ displayName, email, password }`; cria participante e inicia sessão; sucesso 201 com principal (sem hash/token).
- `POST /api/auth/login`: JSON `{ email, password }`; sucesso 200 com principal e cookie de sessão.
- `POST /api/auth/logout`: invalida sessão quando presente, remove cookie; sucesso 204 e idempotente.
- `GET /api/auth/me`: principal atual 200 ou `401 {"error":"unauthorized"}`.
- Dados inválidos: 422 `{"error":"invalid_request"}`. E-mail já registrado: 409 `{"error":"email_in_use"}`. Login inválido: 401 `{"error":"invalid_credentials"}`.

## Segurança de sessão

Cookie `catraca_session`, token aleatório de 32 bytes codificado em base64url; persistir `SHA-256(token)` em `sessions.token_hash`, nunca o token. Expiração em 7 dias. `HttpOnly; SameSite=Lax; Path=/`; incluir `Secure` em produção. Logout apaga a linha correspondente e expira o cookie. Senha: hash adaptativo com salt (preferir scrypt via `node:crypto`); nunca comparar ou armazenar em texto claro.

## Autorização

`requirePrincipal` exige sessão válida; `requireRole("organizer")` e `requireRole("participant")` verificam papel após autenticação. Recursos de organizador também exigem igualdade entre `organizer_id` e `principal.id`; papel não substitui propriedade.

## Seed

Dois organizadores (`organizador1@catraca.local`, `organizador2@catraca.local`), um participante (`participante@catraca.local`) e chave local de parceiro. Configuração vem de ambiente; defaults somente para uso local. Seed idempotente não retorna nem imprime credenciais e não remove outros dados.

## Mapeamento de critérios do PRD

| Critério | Itens verificáveis neste contrato |
|---|---|
| F01 | Seed, endpoints HTTP, segurança de sessão e autorização acima são verificáveis por `tests/unit/auth-security.test.ts` e pelos cenários de registro/login/logout/roles em `tests/integration/platform.test.ts`. |