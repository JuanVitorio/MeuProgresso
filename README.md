# Meu progresso

App pessoal para acompanhar **peso, medidas, fotos e vídeos e um diário**, semana a semana.

- **Front-end:** HTML, CSS e JavaScript puros. Não tem build, não tem `npm install`.
- **Login, banco e arquivos:** [Supabase](https://supabase.com) (e-mail e senha, Google, Postgres e Storage).
- **Hospedagem:** [Vercel](https://vercel.com), como site estático.

## Como funciona a segurança

| O quê | Como |
| --- | --- |
| Quem pode criar conta | Só e-mails da tabela `allowed_emails`. Um gatilho no banco recusa qualquer outro, tanto por e-mail e senha quanto pelo Google. |
| Quem lê os dados | Cada tabela tem RLS: você só vê e altera as linhas com o seu `user_id`. O acesso anônimo é negado. |
| Fotos e vídeos | Bucket `progresso` **privado**. Cada arquivo fica na pasta do dono, e o app mostra links assinados que expiram em 1 hora. |
| Chaves | O `config.js` leva só a **URL** e a chave **publishable** (feita para ser pública). Segredos nunca entram no repositório. |

> A lista de e-mails liberados **não** está no repositório. Ela é criada à mão no Supabase (passo 1.4).

## Estrutura

```
index.html          tela de login + app
config.js           URL e chave publishable do Supabase (só isso)
css/style.css       visual
js/main.js          login, cadastro, recuperar senha, Google
js/app.js           telas do app
js/store.js         leitura e gravação no Supabase
supabase/schema.sql tabelas, RLS, bloqueio de e-mails e bucket privado
vercel.json         cabeçalhos de segurança
```

---

# Passo a passo

Faça na ordem. Cada passo termina com uma conferência: só siga quando ela passar.

## Passo 1. Supabase

### 1.1 Criar o projeto
1. Entre em <https://supabase.com/dashboard> e clique em **New project**.
2. Escolha um nome (ex.: `meu-progresso`) e uma região próxima (ex.: South America, São Paulo).
3. Crie uma **senha do banco** e guarde-a no seu gerenciador de senhas. Ela **não** vai em nenhum arquivo do projeto.
4. Espere o projeto terminar de ser criado.

### 1.2 Criar as tabelas, as regras de acesso e o bucket
1. No menu, abra **SQL Editor** e clique em **New query**.
2. Cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Deve aparecer `Success. No rows returned`.

### 1.3 Conferir
- **Table Editor:** devem existir `allowed_emails`, `checkins`, `diary` e `goals`, com o cadeado de RLS ligado.
- **Storage:** o bucket `progresso` deve existir e **não** ter a etiqueta *Public*.

### 1.4 Liberar o seu e-mail
No **SQL Editor**, rode (troque pelo seu e-mail; use minúsculas):

```sql
insert into public.allowed_emails (email) values ('seu-email@exemplo.com');
```

Para liberar mais gente, repita o comando. Para remover alguém: `delete from public.allowed_emails where email = '...';`.
**Não salve esse comando com o e-mail real em nenhum arquivo do repositório.**

### 1.5 Configurar o login por e-mail
Em **Authentication > Sign In / Providers**, deixe **Email** ligado e **Confirm email** ligado.
Em **Authentication > Sign In / Providers > Email**, defina o tamanho mínimo da senha em 8.

### 1.6 Copiar a URL e a chave publishable
Em **Project Settings > API Keys**, copie:
- a **Project URL** (`https://xxxx.supabase.co`);
- a **Publishable key** (começa com `sb_publishable_`).

Cole as duas no [`config.js`](config.js). **Não use** a chave `secret`, a `service_role` nem a senha do banco.

## Passo 2. Vercel

1. Em <https://vercel.com/new>, importe o repositório `JuanVitorio/MeuProgresso`.
2. Em **Framework Preset** escolha **Other**. Deixe **Build Command** e **Output Directory** vazios.
3. Clique em **Deploy**. Anote o endereço (ex.: `https://meu-progresso.vercel.app`).
4. Volte ao Supabase, em **Authentication > URL Configuration**:
   - **Site URL:** o endereço da Vercel;
   - **Redirect URLs:** adicione o mesmo endereço (com `/**` no final) e `http://localhost:3000/**` para testes locais.

Sem esse passo, o link do e-mail de confirmação e o de recuperar senha não voltam para o app.

## Passo 3. Login com o Google (por último)

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e configure a **tela de consentimento OAuth**.
2. Em **APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth**, tipo **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, coloque `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
4. Copie o **Client ID** e o **Client secret**.
5. No Supabase, em **Authentication > Sign In / Providers > Google**, ligue o provedor e cole os dois. **O secret fica só no Supabase.**
6. Entrar com o Google também passa pelo bloqueio: o e-mail do Google precisa estar em `allowed_emails`.

---

## Rodar localmente

```powershell
npx serve -l 3000 .
```

Abra <http://localhost:3000>. (Não abra o `index.html` com duplo clique: os módulos JavaScript precisam de um servidor.)

## Limites e observações

- Fotos são reduzidas no navegador (1600 px, JPEG). Vídeos: MP4 ou WebM, até 32 MB cada.
- O e-mail padrão do Supabase tem limite de envios por hora. Se for usar muito, configure um SMTP próprio em **Authentication > SMTP Settings**.
- O link de confirmação funciona melhor se for aberto no mesmo navegador em que a conta foi criada. Se abrir em outro, o e-mail já está confirmado: é só entrar.
- O cliente do Supabase é carregado do jsDelivr com a versão fixada (`@supabase/supabase-js@2.121.0`). Ao atualizar, mude a versão em `js/main.js`.
