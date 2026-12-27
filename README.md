# Catraca

MVP local de venda de ingressos para eventos pequenos: eventos, vitrine, compras pendentes, pagamento simulado assíncrono, ingressos, check-in, painel do organizador e API de parceiros.

## Pré-requisitos

- Docker Engine com Docker Compose v2 para executar a stack completa e o gate integrado.
- Node.js 24, 25 ou 26 e npm para desenvolvimento sem Docker (o projeto requer Node `>=24 <27`).
- PostgreSQL compatível quando executado sem Docker.

## Executar com Docker

Suba a stack:

```sh
docker compose up --build -d
```

O serviço `migrate` aplica as migrações antes de `web` e `worker` iniciarem. O Compose inicia `web` com `NODE_ENV=production`; por proteção, o seed de demonstração é **ignorado** nesse modo. Para criar as contas e a chave locais depois que `web` estiver ativo, execute explicitamente:

```sh
docker compose exec -e NODE_ENV=development web npm run db:seed
```

Esse seed é somente para uso local e não cria eventos de exemplo. Entre com uma das contas de organizador, crie e publique um evento para testar a vitrine e as compras.

### Endereços locais

- Produto e vitrine: <http://localhost:3000>
- Health check: <http://localhost:3000/api/health>
- API de parceiros: <http://localhost:3000/api/partner/>

### Credenciais locais de demonstração

Disponíveis após executar o seed local acima; nunca use esses valores em ambiente publicado:

| Papel | E-mail | Senha |
|---|---|---|
| Organizador 1 | `organizador1@catraca.local` | `organizador123` |
| Organizador 2 | `organizador2@catraca.local` | `organizador123` |
| Participante | `participante@catraca.local` | `participante123` |

Chave de parceiro local: `local-demo-partner-key-change-me`, enviada no header `X-Api-Key`. O seed persiste hashes de senha e da chave, não os valores em texto puro. Para alterar os defaults do Compose, defina `SESSION_SECRET` e `PARTNER_API_KEY` no ambiente antes de iniciar a stack.

Pare os containers e libere as portas:

```sh
docker compose down --remove-orphans
```

Os dados de desenvolvimento permanecem no volume `catraca-db`. Para apagar também esse volume (ação destrutiva sobre os dados locais), use `docker compose down --remove-orphans --volumes`.

## Desenvolvimento sem Docker

Com um PostgreSQL local compatível disponível:

```sh
npm install
export DATABASE_URL='postgres://catraca:catraca@localhost:5432/catraca'
export SESSION_SECRET='local-dev-session-secret-change-me-32-chars'
export PARTNER_API_KEY='local-demo-partner-key-change-me'
npm run db:migrate
npm run db:seed
npm run dev                  # terminal 1
npm run worker               # terminal 2
```

Não há gateway, credencial externa ou pagamento real. Não publique valores locais de `SESSION_SECRET`, `PARTNER_API_KEY` nem as credenciais de demonstração.

## API de parceiros

Use `X-Api-Key: local-demo-partner-key-change-me` nas chamadas locais. Com `BASE_URL=http://localhost:3000`, os endpoints são:

- `GET $BASE_URL/api/partner/events`
- `POST $BASE_URL/api/partner/events/{eventId}/purchases`
- `GET $BASE_URL/api/partner/tickets/{ticketId}`

A criação de compra responde `202 Accepted` e retorna o ticket como `pending`; o worker atualiza o mesmo ticket consumido pelos fluxos web. O contrato, os códigos e a precedência de erros estão em [F04 — contrato da API de parceiros](docs/features/F04-partner-api/contract.md).

## Stack e decisões

- **Next.js com TypeScript em monólito modular:** mantém páginas, handlers HTTP e serviços de domínio no mesmo projeto, permitindo que web e API reutilizem as mesmas regras sem duplicá-las.
- **PostgreSQL:** centraliza integridade e concorrência com transações, constraints e locks explícitos; valores monetários são centavos inteiros e datas persistidas são `timestamptz` em UTC.
- **Worker Node separado:** desacopla a decisão simulada de pagamento do request de compra sem introduzir gateway ou serviço externo no MVP.

### Capacidade concorrente (R06)

Cada compra reserva capacidade dentro de uma transação que bloqueia a linha do evento; tickets `pending` e `confirmed` ocupam vagas. Assim, compras concorrentes não podem confirmar mais tickets que a capacidade disponível. O aceite local executa duas rodadas de 30 compras concorrentes para um evento com capacidade 5; cada rodada registra 5 aceitas e 25 rejeitadas como `sold_out`. Isso é evidência de aceitação local, não um teste de carga em produção.

### Pagamento simulado assíncrono (R07)

A compra registra ticket pendente e job com decisão simulada e prazo de execução, e responde `202 Accepted` sem aguardar o resultado. O worker Node busca jobs vencidos, processa-os em transação e só atualiza tickets que continuam `pending`; cancelamento e worker seguem a ordem de locks evento → ticket → job. O resultado é aprovação ou recusa simulada; nenhum pagamento real é processado.

## Documentação e rastreabilidade

- [PRD](docs/PRD.md) — requisitos, waves e critérios de aceite.
- [`AGENTS.md`](AGENTS.md) — regras de colaboração, limites e comandos de desenvolvimento.
- [Estado local da implementação](docs/state.md) — resultados datados, limitações e índice dos relatórios de avaliação.
- [Todos os relatórios de avaliação](docs/evaluations/) — registros históricos sujeitos à política append-only.

| Feature | Especificação | Plano | Contrato | Avaliação da reavaliação atual |
|---|---|---|---|---|
| F01 — Identidade e sessão | [spec](docs/features/F01-identity/spec.md) | [plano](docs/features/F01-identity/plan.md) | [contrato](docs/features/F01-identity/contract.md) | [relatório](docs/evaluations/F01-identity-2026-12-22-0f26c1dc6793.md); [suplemento da reconciliação](docs/evaluations/F01-identity-2026-12-22-b00d72ee6228.md) |
| F02 — Eventos | [spec](docs/features/F02-events/spec.md) | [plano](docs/features/F02-events/plan.md) | [contrato](docs/features/F02-events/contract.md) | [relatório](docs/evaluations/F02-events-2026-12-22-76c82c1e142a.md) |
| F03 — Ingressos e pagamento simulado | [spec](docs/features/F03-ticketing/spec.md) | [plano](docs/features/F03-ticketing/plan.md) | [contrato](docs/features/F03-ticketing/contract.md) | [relatório](docs/evaluations/F03-ticketing-2026-12-22-1f54a5c21807.md) |
| F04 — API de parceiros | [spec](docs/features/F04-partner-api/spec.md) | [plano](docs/features/F04-partner-api/plan.md) | [contrato](docs/features/F04-partner-api/contract.md) | [relatório](docs/evaluations/F04-partner-api-2026-12-22-74809f008640.md) |
| F05 — Operações | [spec](docs/features/F05-operations/spec.md) | [plano](docs/features/F05-operations/plan.md) | [contrato](docs/features/F05-operations/contract.md) | [relatório](docs/evaluations/F05-operations-2026-12-22-1aee91c21fbe.md) |

As avaliações registram revisão independente read-only, manifestos de inputs e hashes para reproduzir/verificar os snapshots. Isso não cria isolamento técnico nem impede adulteração deliberada conjunta do relatório e do índice; o histórico Git é a trilha de auditoria. Os vereditos são limitados ao escopo de cada contrato e às evidências locais descritas nos relatórios. A auditoria de dependências registrada em `docs/state.md` é inconclusiva: o endpoint configurado respondeu HTTP 400, então não foi declarada aprovada nem conclusiva quanto a vulnerabilidades.

## Waves paralelas e publicação

Os PRs abaixo são retrospectivos, para revisão e visibilidade do histórico. O snapshot completo do produto já está em `main`; estes PRs não são uma rota de integração e **não devem ser mesclados em `main`**. O empilhamento reflete as dependências do produto: F01 → F02 → F03 → F04/F05, com F04 e F05 em paralelo.

| PR | Feature | Base → head |
|---|---|---|
| [#1 — F01: identidade e sessão segura](https://github.com/eltongarbin/catraca/pull/1) | F01 | `review/wave0` → `review/f01` |
| [#2 — F02: eventos e gestão](https://github.com/eltongarbin/catraca/pull/2) | F02 | `review/f01` → `review/f02` |
| [#3 — F03: compras, tickets e pagamentos simulados](https://github.com/eltongarbin/catraca/pull/3) | F03 | `review/f02` → `review/f03` |
| [#4 — F04: API de parceiros](https://github.com/eltongarbin/catraca/pull/4) | F04 | `review/f03` → `review/f04` |
| [#5 — F05: operações, métricas e check-in](https://github.com/eltongarbin/catraca/pull/5) | F05 | `review/f03` → `review/f05` |

O status atual dos refs, PRs e gates está em [docs/state.md](docs/state.md).

## Gates de validação

Gates locais:

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run evaluations:verify
```

Gate completo em ambiente Docker de teste isolado:

```sh
docker compose --progress quiet --env-file /dev/null run --build --rm test
```

O serviço de teste usa PostgreSQL separado e não persistente, não o volume de desenvolvimento `catraca-db`. O gate inclui lint, typecheck, testes unitários, migração, build, integração HTTP, aceitação concorrente e E2E de navegador. Consulte [o estado](docs/state.md) para os resultados datados de cada execução; resultados registrados não substituem uma nova execução dos gates.
