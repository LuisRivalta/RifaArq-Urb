# Lote da Sorte: passo a passo para publicar

O código está em https://github.com/LuisRivalta/RifaArq-Urb. Siga os passos na ordem.

## 1. Criar o banco (Supabase)
1. Crie uma conta em https://supabase.com e um projeto novo (guarde a senha do banco).
2. No menu **SQL Editor**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Ainda no SQL Editor, cole e rode `supabase/teste.sql` **uma vez, agora, antes de qualquer venda real**. Ele usa números de exemplo e desfaz tudo no final. Se der erro, não publique: avise quem fez o sistema.

## 2. Fechar o cadastro e criar as contas da comissão
1. **Authentication → Sign In / Providers → Email**: desligue **Allow new users to sign up** (cadastro aberto). Assim só entra quem a comissão criar.
2. **Authentication → Users → Add user → Create new user**: crie uma conta (e-mail e senha) para cada pessoa da comissão. Marque **Auto Confirm User**.

## 3. Copiar as chaves
Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**. Você vai usar as duas no passo seguinte.

## 4. Publicar na Vercel
1. Crie conta em https://vercel.com (pode entrar com o GitHub).
2. **Add New → Project** e importe o repositório `LuisRivalta/RifaArq-Urb`.
3. Em **Environment Variables**, adicione:
   - `VITE_SUPABASE_URL` = a Project URL
   - `VITE_SUPABASE_ANON_KEY` = a chave anon public
4. Clique em **Deploy**. Ao terminar, a Vercel mostra o endereço do site.

## 5. Os links
- Para o grupo (ver números e ranking): `https://SEU-SITE.vercel.app/`
- Para a comissão (entrar, vender, sortear): `https://SEU-SITE.vercel.app/#/comissao`

## 6. Último passo antes de divulgar o link: apagar os dados de teste
Se você fez qualquer venda ou sorteio de teste, limpe tudo antes de compartilhar:
1. No **SQL Editor**, rode:
   ```sql
   truncate sorteios, vendas, vendedores restart identity;
   ```
2. Em **Storage → comprovantes**, selecione todos os arquivos e apague.

Depois disso, compartilhe o link com o grupo.

## Segurança dos comprovantes
- Só são aceitos foto (JPG, PNG, WEBP, HEIC/HEIF do iPhone) ou PDF, até 5 MB. O app confere os primeiros bytes do arquivo (a "assinatura"), não só o nome: um arquivo renomeado ou um SVG é recusado.
- O nome salvo é sorteado (`<código>.jpg|png|webp|heic|pdf`) e o banco só aceita esse formato. Arquivo enviado não pode ser alterado, só apagado pela comissão.
- O bucket é privado: o botão de ver gera um link que vale 60 segundos.

**Banco criado antes de 27/11/2026? Rode a migração uma vez:** no **SQL Editor**, cole o conteúdo de `supabase/migracao-2026-11-27-comprovantes.sql` e clique em **Run**. Pode rodar de novo sem problema. Quem criou o banco depois disso já está com tudo pelo `schema.sql`.

**Banco criado antes de 28/11/2026 (rifa de 270 números)? Rode a migração dos 320 números uma vez:** no **SQL Editor**, cole o conteúdo de `supabase/migracao-2026-11-28-320-numeros.sql` e clique em **Run**. Pode rodar de novo sem problema. Sem ela, o banco recusa os números de 271 a 320.

## Rodar no computador (só para quem for mexer no código)
1. Copie `.env.example` para `.env` e preencha as duas variáveis (as mesmas do passo 4).
2. `npm install` e depois `npm run dev`.

> Nota: o Security Advisor do Supabase vai alertar as 3 views (`numeros_vendidos`, `ranking`, `resultado`) como "security definer view". É intencional: elas não expõem comprador nem comprovante. Não altere.
