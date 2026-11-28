# Convite por link com aprovação — design curto

Data: 2026-11-28 · Complementa `2026-11-28-multi-rifas-design.md`.

**Intenção:** facilitar a entrada de organizadores numa rifa sem o dono digitar e-mail por e-mail,
mantendo controle de quem entra.

**Decisões do usuário**
- Convite por e-mail continua; o link é uma opção a mais.
- Permissões do dia a dia continuam padrão; a única permissão configurável é **aceitar novos
  membros**, por colaborador, definida pelo dono.
- Não gostou de checkbox solta: usar controle integrado (chave liga/desliga / seletor segmentado).

**Design (propostas do Claude)**
- Aba Colaboradores ganha "Link de convite": gerar, copiar/compartilhar, trocar (invalida o
  anterior). Token aleatório por rifa, guardado no banco.
- Quem abre `/#/convite/<token>` entra ou cria conta e gera um **pedido de entrada pendente**
  (não entra direto, sem senha). Token inválido → mensagem clara.
- "Pedidos pendentes" na aba Colaboradores com Aprovar / Recusar — visível ao dono e a quem tem a
  permissão; aprovar vira colaborador.
- Cada colaborador tem uma chave "Pode aprovar novos membros" (só o dono altera). Superadmin
  equivale a dono.
- "Sem premiação" do ranking vira seletor segmentado "Sem premiação | Com premiação" (a confirmar
  qual era a "checkbox perdida").

**Banco:** `rifas.convite_token`, `rifa_membros.pode_aprovar boolean default false`,
`rifa_pedidos(rifa_id, user_id, criado_em, unique)`; funções `gerar_link_convite`,
`pedir_entrada(token)`, `pedidos_rifa`, `aprovar_pedido`, `recusar_pedido`,
`definir_pode_aprovar`; RLS/definer como o resto. Entregue como migração que o usuário roda.

**Fora do escopo:** tela de configurações pessoais (texto, tema, animações) — próxima funcionalidade.
