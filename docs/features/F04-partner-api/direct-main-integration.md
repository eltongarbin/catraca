# F04 integracao direta na main

Esta branch reconcilia a feature F04 com a entrega publicada em `main`. A API de parceiros continua reutilizando os servicos transacionais compartilhados para inventario e tickets; esta integracao adiciona cobertura da validacao de IDs de tickets e preserva o contrato HTTP de `ticket_not_found`.

## Evidencia

- Codigo da API: `src/modules/partner-api/`
- Contrato: `contract.md`
- Cobertura unitária: `tests/unit/partner-operations.test.ts`

A integracao direta foi preparada em paralelo com F05 e deve ser revisada pelo mesmo fluxo de gates da main.
