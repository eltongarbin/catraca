# F02 — Eventos e gestão: plano

## Pré-condições

Contratos de F01 (principal/guards) e Wave 0 (esquema de evento, validação e DB) congelados.

## Implementação

1. Implementar `events.service.ts` com CRUD, lista da vitrine e lista de gestão usando SQL parametrizado.
2. Cada edição de capacidade bloqueia a linha do evento e conta `pending + confirmed` antes do update.
3. Organizar cancelamento em coordenação única: camada de events verifica propriedade e chama a operação transacional de tickets/cancelamento, que bloqueia evento antes dos tickets. Não duplicar transições em route handlers.
4. Criar páginas de vitrine, detalhe, painel/lista do organizador e formulários de criar/editar/publicar/cancelar.
5. Adicionar testes unitários/integração HTTP e E2E com dois organizadores, participante e visitante.

## Arquivos sob propriedade F02

`src/modules/events/**`, páginas e adaptadores de eventos em `src/app/`, testes F02. Transição de estados de ticket pertence a F03; alterações no schema compartilhado requerem coordenação.

## Gates

Lint/typecheck/unitários; integração de propriedade, capacidade, estados e cancelamento; E2E de vitrine e URL direta por principal.

## Riscos

- Corrida entre compra/edição/cancelamento: todos serializam pelo row lock do evento.
- Vazamento cross-tenant: cada query de gestão filtra por `organizer_id`; verificar tentativas por UUID alheio.