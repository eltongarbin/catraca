# AGENTS.md

## Produto e mapa

Catraca é um MVP de venda de ingressos para eventos pequenos. O projeto é um monólito modular Next.js/TypeScript com PostgreSQL, handlers HTTP no App Router e worker Node separado para simulação de pagamentos. Regras funcionais e rastreabilidade estão em `docs/PRD.md`; contratos por feature estão em `docs/features/`; status local de entrega em `docs/state.md`.

## Regras de colaboração

- Mantenha a propriedade por módulo: `auth` → F01; `events` → F02; `tickets` e `payments` → F03; `partner-api` → F04; `operations` → F05. Compartilhe apenas contratos estáveis em `src/lib/` e na Wave 0.
- Web e API chamam os mesmos serviços de domínio. Não replique regras de capacidade, pagamento ou autorização em handlers.
- Não armazene nem escreva em log PAN/cartão completo, senhas, cookie de sessão ou API keys. Persistir somente hashes de credenciais e o resultado simulado do cartão. Seed é somente local.
- Todas as datas persistidas são `timestamptz` em UTC. Valores monetários são centavos inteiros.
- Compras, edição de capacidade e cancelamento bloqueiam a linha do evento (`SELECT ... FOR UPDATE`). Em cancelamento e worker, manter a ordem de locks evento → ticket. Atualizações de pagamento condicionam `status = 'pending'`.
- Não transforme check-in em status de ticket. Unicidade do check-in é garantida no banco.
- Mantenha mensagens do check-in e códigos/precedência de erros da API exatamente como especificados em `contract.md`.
- Não introduza gateway real, serviço externo ou segredo requerido para rodar localmente.
- Não leia `.gitignore` nem arquivos ignorados sem autorização explícita do usuário. Não inspeccione `.env`, dumps locais ou artefatos gerados.
- Antes de concluir, rode `npm run lint`, `npm run typecheck`, `npm run test:unit` e, quando Docker estiver disponível, `docker compose run --rm test`. Relate qualquer gate bloqueado.

## Comandos de desenvolvimento

- Instalar: `npm install`
- Subir stack local: `docker compose up --build -d` (o serviço `web` usa `NODE_ENV=production`, então o seed de demonstração é ignorado).
- Seed local da stack Compose, após `web` estar ativo: `docker compose exec -e NODE_ENV=development web npm run db:seed` (cria contas e chave locais; não cria eventos).
- Parar stack e liberar portas: `docker compose down --remove-orphans`
- Rodar todos os gates isolados: `docker compose run --rm test`
- Desenvolvimento web: `npm run dev`
- Worker: `npm run worker`
- Migrações: `npm run db:migrate`
- Seed idempotente em desenvolvimento local: `npm run db:seed`

## Estrutura

- `src/app/`: páginas e adaptadores HTTP.
- `src/modules/`: serviços de domínio por feature.
- `src/lib/`: tipos, validação, DB e helpers compartilhados.
- `db/migrations/`: SQL versionado, somente aditivo após a migração inicial.
- `tests/`: unitários, integração HTTP/PostgreSQL, aceite concorrente e navegador.
- `docs/evaluations/`: relatórios de avaliação imutáveis, nomeados com data e SHA.
