# Catraca

MVP de venda de ingressos para eventos pequenos. Este repositório está sendo organizado para integração incremental das waves; enquanto os PRs dependentes não forem integrados, `main` contém apenas a fundação compartilhada (Wave 0) e **não representa ainda a aplicação completa**.

## Estado desta branch

- Fundação compartilhada: Wave 0.
- Sequência necessária para preservar as dependências do código: F01 → F03 → F02 → F04/F05 (F04 e F05 em paralelo).
- O snapshot completo do produto permanece preservado no commit [`5995920`](https://github.com/eltongarbin/catraca/tree/5995920), na referência de recuperação `recovery/catraca-integrated-5995920`.
- Os PRs ainda precisam ser abertos no GitHub. Os links Compare serão publicados aqui depois que as branches estiverem disponíveis no remoto.

## Aplicação completa e execução local

Consulte o [README do snapshot integrado](https://github.com/eltongarbin/catraca/blob/5995920/README.md) para arquitetura, comandos de execução, URLs locais, credenciais exclusivamente de demonstração, API, pagamentos simulados, concorrência e limites das avaliações independentes.

## Documentação

- [PRD](docs/PRD.md)
- Contratos das features serão integrados junto com seus respectivos PRs.
