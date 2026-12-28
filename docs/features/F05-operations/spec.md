# F05 — Check-in e painel: especificação

## Objetivo

Permitir que o organizador responsável valide a entrada de tickets de seu evento e acompanhe inventário, estados, receita e estornos.

## Check-in

- Somente organizer autenticado e proprietário do evento executa check-in.
- Ticket deve pertencer ao evento, estar confirmado e não possuir check-in anterior.
- Check-in não altera `tickets.status`; grava uma linha separada em `check_ins`, cuja unicidade por ticket é garantida no banco.
- Mensagens e precedência exatas: ticket inexistente/de outro evento → `Ingresso inválido para este evento`; evento cancelado → `Evento cancelado`; ticket não confirmado → `Ingresso não confirmado`; já usado → `Ingresso já utilizado`; caso válido → `Entrada liberada`.

## Painel

Por evento próprio: contagem pending, confirmed, declined, cancelled, refunded, check-ins; ocupação pending+confirmed; vagas `max(capacity - occupied, 0)` (zero se cancelado); receita igual à soma dos tickets confirmed pelo preço congelado. Estornados são apresentados pela contagem refunded; não são somados à receita. Compras via API e web devem aparecer na mesma fonte. Escopo é sempre evento de propriedade do organizador.

## Requisitos e aceite

R10–R13. Provar mensagens e precedência, idempotência contra check-in duplicado/concorrente, isolamento por organizer, contagens e receita com preço antigo, compras de parceiro e estornos.