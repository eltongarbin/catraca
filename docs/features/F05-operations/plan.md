# F05 — Check-in e painel: plano

## Pré-condições

F01 identity guards, F02 propriedade de eventos e F03 estados/preço/check-ins disponíveis.

## Implementação

1. Implementar serviço de check-in com verificações em ordem contratual e insert único em `check_ins`.
2. Mapear conflito de unicidade para resultado `used`; não alterar status do ticket.
3. Implementar consulta de métricas agregada no PostgreSQL, com filtro obrigatório por organizerId e preço snapshot.
4. Criar páginas operacionais de evento com resumo de capacidade, métricas, busca de código e resultado textual acessível.
5. Criar unit/integration/E2E cobrindo ordem de precedência, duplicidade, isolamento e cenário integrado de compras/estornos.

## Arquivos sob propriedade F05

`src/modules/operations/**`, páginas/handlers de operações em `src/app/` e testes F05. Não mover estado de check-in para ticket nem duplicar lógica de compra.

## Gates

Lint/typecheck/unit; testes PostgreSQL com concorrência de check-in; E2E com organizer 1 e 2 e dados de ambos; painel comparado com linhas de ticket/check-in.

## Riscos

- Duplo acesso sob concorrência: restrição UNIQUE(ticket_id) e tratamento de conflito.
- Receita incorreta após alteração de preço/refund: usar `tickets.price_cents` e somar apenas tickets confirmed; estornados são contados separadamente.