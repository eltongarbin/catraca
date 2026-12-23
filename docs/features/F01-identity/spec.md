# F01 — Identidade e seed: especificação

## Objetivo

Dar identidade autenticada a participantes e organizadores, separar permissões por papel e fornecer contas locais repetíveis para desenvolvimento e aceite.

## Escopo

- Cadastro público cria somente participante; organizadores não podem ser cadastrados pela interface pública.
- Login por e-mail/senha, logout e resolução da sessão atual.
- Sessões opacas em cookie; somente o hash do token aleatório é persistido.
- Guards reutilizáveis para participante e organizador.
- Seed repetível de dois organizadores distintos, um participante e uma chave de parceiro de demonstração. Os valores do seed são apenas locais.
- Expiração e remoção de sessões expiradas.

## Fora de escopo

Recuperação de senha, MFA, convite de organizador, provedor externo de identidade, e-mail e gestão de múltiplos dispositivos.

## Requisitos e critérios verificáveis

- **R13:** papéis e identidade são usados por eventos e operações; um organizador nunca obtém acesso a recursos de outro organizador.
- Registro normaliza e-mail para minúsculas, valida campos, rejeita e-mail duplicado e nunca aceita o papel enviado pelo cliente.
- Login inválido não revela se o e-mail existe; logout invalida a sessão persistida e limpa o cookie.
- Cookie é `HttpOnly`, `SameSite=Lax`, `Path=/`, com `Secure` em produção e validade limitada.
- Token de sessão tem pelo menos 256 bits de entropia; banco guarda apenas SHA-256 do token.
- Senha usa hash adaptativo com salt e fator de trabalho seguro; senha em texto claro não é persistida nem registrada.
- Seed repetido não duplica usuários nem chaves e não redefine senha/chave já modificadas fora do banco local.
- Visitante, participante e organizador são distinguíveis em todo guard; operações negadas não executam a ação de domínio.

## Evidências

Testes unitários de validação e hash; integração PostgreSQL de registro, sessão, logout e seed; HTTP/E2E para redirecionamentos/negações e isolamento R13.