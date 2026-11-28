# Lote da Sorte: guia de várias rifas

O site agora comporta **várias rifas**. Cada rifa tem um **dono** (quem criou), que pode convidar **colaboradores** (quem ajuda a vender). Cada rifa tem o seu **link público**, onde qualquer pessoa vê os números vendidos, o ranking e os ganhadores. Os organizadores entram com e-mail e senha, criados no próprio site.

O código está em https://github.com/LuisRivalta/RifaArq-Urb.

## Os links
- `/#/entrar`: organizadores entram ou criam a conta.
- `/#/painel`: lista das suas rifas e botão para criar outra.
- `/#/r/natal-arq-urb`: página pública da Rifa de Natal (é o que se divulga para o grupo).
- `/#/r/natal-arq-urb/admin`: administração da Rifa de Natal (vender, sortear, configurar).
- O link antigo (o endereço do site sem nada depois) leva direto para a Rifa de Natal.

Cada rifa nova ganha o seu próprio link no formato `/#/r/<código-da-rifa>`.

## Migração do projeto que já existe (fazer UMA vez)

> **Atenção:** a migração **apaga as vendas atuais** (combinado). E **só pode rodar uma vez**: se tentar de novo, o script para com erro, de propósito. Se der erro no meio, nada é alterado e dá para corrigir e tentar outra vez.

Faça na ordem:

1. **(Recomendado)** No Supabase, **Storage → comprovantes**: selecione todos os arquivos e apague. Assim não sobram comprovantes soltos.
2. Confira em **Authentication → Users** que as duas contas já existem: a da namorada (que será a dona da Rifa de Natal) e a do Luis. Se faltar alguma, crie em **Add user → Create new user** (marque **Auto Confirm User**).
3. Abra o arquivo `supabase/migracao-2026-11-28-multi-rifas.sql`. No começo há duas linhas com `COLOQUE_EMAIL_DA_NAMORADA` e `COLOQUE_SEU_EMAIL`. Troque cada uma pelo e-mail da conta correspondente, mantendo as aspas.
4. No **SQL Editor**, cole o arquivo inteiro e clique em **Run**.
5. Ainda no SQL Editor, cole e rode `supabase/teste.sql` **uma vez**. Ele usa dados de exemplo e desfaz tudo no final. Tem que terminar **sem erro** (aparece "TODOS OS TESTES PASSARAM"). Se der erro, não divulgue o site: avise quem fez o sistema.
6. **Authentication → Sign In / Providers → Email**: desligue **Confirm email**. Sem isso, quem cria conta no site não consegue entrar.
7. Espere a Vercel terminar o novo deploy (ela publica sozinha quando o código muda; acompanhe na aba Deployments).

## Instalação do zero (projeto Supabase novo)
1. Crie um projeto em https://supabase.com.
2. **SQL Editor**: rode `supabase/schema.sql` inteiro (ele já tem tudo; as migrações antigas não são necessárias).
3. Rode `supabase/teste.sql` uma vez (tem que terminar sem erro).
4. **Authentication → Sign In / Providers → Email**: desligue **Confirm email**.
5. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.
6. Na Vercel (https://vercel.com), importe o repositório `LuisRivalta/RifaArq-Urb` e, em **Environment Variables**, coloque `VITE_SUPABASE_URL` (a Project URL) e `VITE_SUPABASE_ANON_KEY` (a chave anon public). Clique em **Deploy**.
7. Abra `/#/entrar`, crie sua conta e crie a primeira rifa.

## Como usar

**Criar uma rifa:** entre em `/#/painel`, clique para criar, escolha o nome e a quantidade de números. O link público é gerado na hora.

**Configurar (só o dono):** na administração da rifa, aba de configurações:
- nome e quantidade de números;
- prêmios do sorteio, na ordem em que serão sorteados (pode adicionar, trocar e tirar; prêmio já sorteado não sai da lista);
- prêmios do ranking de vendedores (1º lugar, 2º lugar...); lista vazia = sem premiação.

**Convidar colaboradores (só o dono):** digite o e-mail da pessoa. Dica: **peça para ela criar a conta primeiro** e só depois convide, assim ela entra na hora. Com o convite pendente (pessoa ainda sem conta), qualquer um que criar conta com aquele e-mail fica com o convite, porque o site não confirma e-mail. Cancele convites que não forem mais necessários.

**Registrar vendas:** na administração, cadastre os vendedores e registre cada venda (números, comprador, forma de pagamento e comprovante quando houver). Dono e colaboradores podem vender e desfazer vendas.

**Divulgar:** mande o link público da rifa (`/#/r/<código>`). Ele mostra números vendidos, ranking e resultado, sem mostrar nome de comprador nem comprovante.

**Sortear:** os prêmios saem **um por vez, na ordem**, pelo botão de sortear. **O primeiro sorteio encerra as vendas** daquela rifa; depois dele não dá mais para vender nem desfazer venda. O ganhador aparece na página pública.

**Excluir uma rifa (só o dono):** botão de excluir na administração; é preciso digitar o nome da rifa para confirmar. Apaga tudo dela: vendas, vendedores, sorteios e comprovantes. Não tem volta.

## Superadmin
O superadmin vê **todas** as rifas no painel (com o selo "Superadmin") e pode fazer tudo o que o dono faz em qualquer uma.
- **Ligar:** abra `supabase/migracao-2026-11-28-superadmin.sql`, troque `COLOQUE_SEU_EMAIL` pelo e-mail da sua conta e rode o arquivo inteiro no **SQL Editor**. Pode rodar de novo (ex.: para outro e-mail). Depois rode `supabase/teste.sql` uma vez.
- **Desligar:** no SQL Editor, `delete from public.superadmins where user_id = (select id from auth.users where lower(email) = lower('seu@email'));`

## Convite por link
Na aba **Colaboradores**, o dono gera um **link de convite** (copiar, compartilhar, trocar ou desativar; trocar invalida o anterior). Quem abre o link entra ou cria conta e clica em **Pedir para entrar**: vira um **pedido pendente**, não entra direto. O dono aprova ou recusa; cada colaborador tem a chave **Pode aprovar novos membros** (só o dono liga), e quem a tem também vê os pedidos. O convite por e-mail continua igual.
- **Ligar no banco atual:** rode `supabase/migracao-2026-11-28-convite-link.sql` inteiro no **SQL Editor** (depois das migrações multi-rifas e superadmin; pode rodar de novo). Depois rode `supabase/teste.sql` uma vez.

## Segurança dos comprovantes
- Só são aceitos foto (JPG, PNG, WEBP, HEIC/HEIF do iPhone) ou PDF, até 5 MB. O app confere os primeiros bytes do arquivo, não só o nome: arquivo renomeado ou SVG é recusado.
- O nome salvo é sorteado e o banco só aceita esse formato. Arquivo enviado não pode ser alterado, só apagado.
- O bucket é privado: o botão de ver gera um link que vale 60 segundos. Só os membros da rifa veem os comprovantes dela.

## Histórico
As migrações antigas (`migracao-2026-11-27-comprovantes.sql` e `migracao-2026-11-28-320-numeros.sql`) já foram aplicadas no banco atual e **não são necessárias** em instalação nova, pois o `schema.sql` já é o estado completo. Ficam na pasta só como registro.

## Rodar no computador (só para quem for mexer no código)
1. Copie `.env.example` para `.env` e preencha as duas variáveis.
2. `npm install` e depois `npm run dev`. Testes: `npm test`.
