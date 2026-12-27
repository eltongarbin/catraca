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

O Compose aplica as migrações primeiro e executa um serviço `seed` one-shot local; `web` aguarda o seed concluir e `worker` aguarda a migração. O seed usa `CATRACA_ENV=local` e `NODE_ENV=development`, é idempotente e roda automaticamente antes de `web`; não é necessário executar um passo manual. O serviço `web` mantém `NODE_ENV=production`, e os guards de produção do seed continuam ativos. O seed é somente para uso local e não cria eventos de exemplo. Entre com uma das contas de organizador, crie e publique um evento para testar a vitrine e as compras.

### Endereços locais

- Produto e vitrine: <http://localhost:3000>
- Health check: <http://localhost:3000/api/health>
- API de parceiros: <http://localhost:3000/api/partner/>

### Credenciais locais de demonstração

Disponíveis depois que `docker compose up --build -d` concluir o seed local automático; nunca use esses valores em ambiente publicado:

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

### Capacidade concorrente (R07)

Cada compra reserva capacidade dentro de uma transação que bloqueia a linha do evento; tickets `pending` e `confirmed` ocupam vagas. Sem vaga, a compra é recusada como `sold_out` (HTTP 409 na API de parceiros). O aceite local executa duas rodadas de 30 compras concorrentes para um evento com capacidade 5; cada rodada registra 5 aceitas e 25 rejeitadas como `sold_out`. Isso é evidência de aceitação local, não um teste de carga em produção.

### Compra pendente e pagamento simulado (R06, R08)

A compra registra ticket pendente e job com decisão simulada e prazo de execução, e responde `202 Accepted` sem aguardar o resultado (R06). O worker Node busca jobs vencidos, processa-os em transação e só atualiza tickets que continuam `pending`. O cartão simulado pode aprovar e confirmar o ticket ou recusar e declinar, liberando a vaga (R08); cancelamento e worker seguem a ordem de locks evento → ticket → job. Nenhum pagamento real é processado.

### Avaliação independente

Cada relatório de feature registra um avaliador separado do implementador, ou limitações da evidência disponível. Os snapshots históricos são verificáveis por manifesto e SHA-256. Esta documentação não afirma isolamento técnico de sessões que não possa ser comprovado pelo histórico; o estado atual da publicação e das avaliações está em [docs/state.md](docs/state.md).

## Regras de entrega

- Este projeto usa um único repositório Git.
- Os PRs da wave paralela precisam continuar visíveis no GitHub; branches podem ser removidas depois da integração.
- Os links dos PRs #1–#5 estão na seção [Waves paralelas e publicação](#waves-paralelas-e-publicação).
- A situação publicada é reconciliada em [docs/state.md](docs/state.md); não considere um relatório verde como substituto do fluxo do avaliador contra a main.

## Documentação e rastreabilidade

- [PRD](docs/PRD.md) — requisitos, waves e critérios de aceite.
- [`AGENTS.md`](AGENTS.md) — regras de colaboração, limites e comandos de desenvolvimento.
- [Estado local da implementação](docs/state.md) — resultados datados, limitações e índice dos relatórios de avaliação.
- [Todos os relatórios de avaliação](docs/evaluations/) — registros históricos sujeitos à política append-only.

| Feature | Especificação | Plano | Contrato | Último relatório histórico (snapshot de 2026-12-22) |
|---|---|---|---|---|
| F01 — Identidade e sessão | [spec](docs/features/F01-identity/spec.md) | [plano](docs/features/F01-identity/plan.md) | [contrato](docs/features/F01-identity/contract.md) | [relatório](docs/evaluations/F01-identity-2026-12-22-0f26c1dc6793.md); [suplemento da reconciliação](docs/evaluations/F01-identity-2026-12-22-b00d72ee6228.md) |
| F02 — Eventos | [spec](docs/features/F02-events/spec.md) | [plano](docs/features/F02-events/plan.md) | [contrato](docs/features/F02-events/contract.md) | [relatório](docs/evaluations/F02-events-2026-12-22-76c82c1e142a.md) |
| F03 — Ingressos e pagamento simulado | [spec](docs/features/F03-ticketing/spec.md) | [plano](docs/features/F03-ticketing/plan.md) | [contrato](docs/features/F03-ticketing/contract.md) | [relatório](docs/evaluations/F03-ticketing-2026-12-22-1f54a5c21807.md) |
| F04 — API de parceiros | [spec](docs/features/F04-partner-api/spec.md) | [plano](docs/features/F04-partner-api/plan.md) | [contrato](docs/features/F04-partner-api/contract.md) | [relatório](docs/evaluations/F04-partner-api-2026-12-22-74809f008640.md) |
| F05 — Operações | [spec](docs/features/F05-operations/spec.md) | [plano](docs/features/F05-operations/plan.md) | [contrato](docs/features/F05-operations/contract.md) | [relatório](docs/evaluations/F05-operations-2026-12-22-1aee91c21fbe.md) |

As avaliações registram revisão independente read-only, manifestos de inputs e hashes para reproduzir/verificar os snapshots. Isso não cria isolamento técnico nem impede adulteração deliberada conjunta do relatório e do índice; o histórico Git é a trilha de auditoria. Os vereditos são limitados ao escopo de cada contrato e às evidências locais descritas nos relatórios. Esses arquivos datam de 2026-12-22 e não avaliam as alterações locais atuais de F04/Compose; é necessária nova avaliação após a criação do commit final. A auditoria de dependências registrada em `docs/state.md` é inconclusiva: o endpoint configurado respondeu HTTP 400, então não foi declarada aprovada nem conclusiva quanto a vulnerabilidades.

## Waves paralelas e publicação

Os PRs #1–#5 abaixo fazem parte da cadeia histórica de revisão `review/wave0` → `review/f01` → `review/f02` → `review/f03` → `review/f04`/`review/f05`, em 2026-12-23, mas não têm `main` como base. A wave de integração atual foi registrada diretamente em `main` pelos PRs [#9 — F04: API de parceiros](https://github.com/eltongarbin/catraca/pull/9) e [#10 — F05: operações](https://github.com/eltongarbin/catraca/pull/10), criados a partir de branches independentes e mesclados em 2026-12-27. O empilhamento histórico reflete as dependências do produto: F01 → F02 → F03 → F04/F05, com F04 e F05 em paralelo.

Os commits visíveis dos dois PRs mostram branches paralelas criadas a partir da mesma `main`, com commits de features anteriores à integração e PRs finais direcionados a `main`. Consulte [docs/state.md](docs/state.md) para o registro da wave direta.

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
