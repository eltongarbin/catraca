# F02 — Eventos e gestão: especificação

## Objetivo e escopo

Organizadores autenticados criam, editam, publicam e cancelam seus próprios eventos. Visitantes consultam a vitrine de eventos publicados ainda disponíveis. Um evento guarda nome (1–120), data/hora futura, local (1–200), capacidade inteira >=1 e preço positivo em centavos.

## Regras

- Novo evento começa `draft`; somente `published` pode aparecer na vitrine e aceitar compra.
- A vitrine omite eventos sem vaga restante; disponibilidade é capacidade menos tickets `pending + confirmed`. O detalhe de evento `published` futuro permanece acessível após esgotamento, embora novas compras sejam recusadas.
- Edição exige propriedade, evento não cancelado e validação integral. Capacidade não pode ficar abaixo de tickets `pending + confirmed`. Mudança de preço afeta apenas compras futuras.
- Publicação exige evento válido e não cancelado; publicação/cancelamento são estados persistidos, sem exclusão física.
- Cancelar é irreversível, retira imediatamente o evento da vitrine e bloqueia edição, publicação e novas compras. A operação coordena, numa única transação, tickets pendentes → `cancelled`, confirmados → `refunded` e jobs pendentes como concluídos/obsoletos.
- Operador com papel organizer só pode ler ou alterar eventos próprios. Não revelar recurso de outro organizador.
- Datas são persistidas como `timestamptz` UTC; entrada precisa conter offset.

## Requisitos e aceite

R01–R04, parte de R11 e R13. Testar validação de campos, rascunho por padrão, vitrine, propriedade por URL/API, edição de capacidade sob reserva, snapshot de preço e cancelamento irreversível com resposta tardia do worker.

## Fora de escopo

Recorrência, assentos, gestão avançada de fuso horário, upload de mídia, exclusão de evento e publicação programada.