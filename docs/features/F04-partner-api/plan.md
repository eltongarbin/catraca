# F04 — API de parceiros: plano

## Pré-condições

Contratos F02/F03 estabilizados, compra compartilhada disponível e hash de chave de parceiro provisionado pelo seed local.

## Implementação

1. Criar middleware/helper que lê `X-Api-Key`, calcula SHA-256 e compara com hash ativo sem vazar chave.
2. Criar handlers dos três endpoints em `src/app/api/partner/**`; autenticar primeiro, depois validar JSON.
3. Reutilizar listagem de eventos, serviço transacional de compra e leitura de ticket; handlers convertem erros de domínio sem regras duplicadas.
4. Testar chave ausente/incorreta antes de corpo malformado, todos os erros e a integração do ticket pela web/worker/painel/check-in/cancelamento.

## Arquivos sob propriedade F04

`src/modules/partner-api/**`, `src/app/api/partner/**` e testes de contrato F04. Não alterar regras de compra/ticket nem esquema de F03 sem coordenar.

## Gates

Lint/typecheck/unit; integração de contrato HTTP; prova de que compra parceira ocupa a mesma capacidade e worker altera o ticket retornado.

## Riscos

- Divergência web/API: sempre chamar serviços compartilhados.
- Erros de precedência por parsing antecipado: autenticação ocorre antes de acessar `request.json()`.