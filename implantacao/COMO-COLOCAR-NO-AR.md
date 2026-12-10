# Como colocar o Renata Recruta no ar (Fase 1)

Guia passo a passo, sem precisar programar. Leva cerca de 30 minutos.

> **Regra de ouro:** chaves secretas (a "secret key" do Supabase e a frase secreta do passo 6) **nunca** devem ser enviadas no chat, por e-mail ou WhatsApp. Elas só são coladas nos campos indicados do Supabase e da Vercel.

Você vai precisar de:
- O projeto Supabase já criado (`pkznrovnddsohuxbgbgh`, região São Paulo).
- Os dois arquivos desta pasta: `1-instalar-banco.sql` e `2-criar-administrador.sql`.
- Uma conta na [Vercel](https://vercel.com), que hospeda o site. Para uso da empresa, o plano indicado é o **Pro** (o gratuito é só para uso pessoal).

---

## Parte A — Preparar o banco de dados (Supabase)

### 1. Instalar as tabelas
1. Entre em [supabase.com/dashboard](https://supabase.com/dashboard) e abra o projeto.
2. No menu da esquerda, clique em **SQL Editor** e depois em **+ New query**.
3. Abra o arquivo `1-instalar-banco.sql` (no GitHub: pasta `implantacao`, botão **Raw**), copie **todo** o conteúdo e cole no editor.
4. Clique em **Run**. Deve aparecer **"Success. No rows returned"**.
   - Se aparecer erro, não rode de novo: copie a mensagem de erro e me envie.

### 2. Fechar o cadastro aberto
1. Menu **Authentication** → **Sign In / Providers**.
2. Desligue **"Allow new users to sign up"** e salve. (Só o administrador cria contas, pelo painel.)

### 3. Conferir a verificação em duas etapas
1. Menu **Authentication** → **Multi-Factor**.
2. Deixe **"TOTP (App Authenticator)"** como **Enabled** e salve.

### 4. Criar o seu usuário administrador
1. Menu **Authentication** → **Users** → **Add user** → **Create new user**.
2. Digite seu e-mail e uma senha forte (mínimo 10 caracteres, com letras e números) e marque **"Auto Confirm User"**. Clique em **Create user**.
3. Volte ao **SQL Editor** → **+ New query**, cole o conteúdo de `2-criar-administrador.sql`.
4. Troque `SEU NOME COMPLETO` pelo seu nome e `seu.email@exemplo.com.br` pelo e-mail que acabou de cadastrar. Clique em **Run**.
5. Deve aparecer uma linha com seu nome e papel **admin**.

### 5. Pegar a chave secreta (sem enviar a ninguém)
1. Menu **Project Settings** (engrenagem) → **API Keys**.
2. Na parte **Secret keys**, clique para revelar e copie a chave que começa com `sb_secret_`. Você vai colar no passo 7, na Vercel.

---

## Parte B — Publicar o site (Vercel)

### 6. Inventar a frase secreta
Invente uma frase longa (pelo menos 40 caracteres, misturando letras e números, sem espaços), que não use em nenhum outro lugar. Ela serve para proteger os registros de IP dos candidatos. Anote num local seguro.

### 7. Importar o projeto
1. Entre na [Vercel](https://vercel.com) com **Continue with GitHub**.
2. Clique em **Add New…** → **Project**. Se o repositório `renata-recruta` não aparecer, clique em **Adjust GitHub App Permissions** e libere a organização **RenataSupermercados**.
3. Clique em **Import** ao lado de `renata-recruta`.
4. Abra **Environment Variables** e cadastre estas 5 (nome à esquerda, valor à direita):

| Nome | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://pkznrovnddsohuxbgbgh.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_j4nlHJ5yn9ZbsriVw24CHg_33ikP895` |
| `SUPABASE_SECRET_KEY` | a chave `sb_secret_…` do passo 5 |
| `SEGREDO_HASH` | a frase do passo 6 |
| `APP_URL` | `https://renata-recruta.vercel.app` (provisório, ajustamos no passo 9) |

5. Clique em **Deploy** e aguarde uns 2 minutos até aparecer **"Congratulations"**.

### 8. Anotar o endereço do site
Clique em **Continue to Dashboard**. Em **Domains** aparece o endereço do site (algo como `renata-recruta-xxxx.vercel.app`). Anote.

### 9. Ajustar o endereço nos dois lugares
1. **Vercel** → seu projeto → **Settings** → **Environment Variables**: edite `APP_URL` com o endereço do passo 8 (com `https://` e sem barra no final). Depois, em **Deployments**, nos três pontinhos do último deploy, clique em **Redeploy**.
2. **Supabase** → **Authentication** → **URL Configuration**:
   - **Site URL**: o endereço do passo 8.
   - **Redirect URLs** → **Add URL**: o endereço do passo 8 seguido de `/auth/confirmar` (ex.: `https://renata-recruta-xxxx.vercel.app/auth/confirmar`).

---

## Parte C — Primeiro acesso

1. Abra `ENDEREÇO-DO-SITE/rh/entrar` e entre com o e-mail e a senha do passo 4.
2. Instale no celular o **Google Authenticator** ou o **Microsoft Authenticator**, leia o QR Code da tela e digite o código de 6 números.
3. Pronto: cadastre unidades, departamentos e cargos, crie a primeira vaga e publique.
4. Em **Configurações**, preencha o contato do encarregado de dados e, quando o jurídico aprovar, marque o aviso de privacidade como validado.

## Avisos importantes

- **E-mails (convites e recuperação de senha):** o envio de e-mails que já vem no Supabase é muito limitado (poucos por hora e só para endereços da equipe do projeto Supabase). Para convidar outras pessoas, é preciso configurar um serviço de e-mail próprio (ex.: Resend). Posso orientar quando você quiser. Até lá, crie os usuários como no passo 4 (pelo Supabase) e defina o perfil deles no painel.
- **Plano do Supabase:** no plano gratuito o projeto é pausado após 7 dias sem uso e não há backup diário recuperável. Para uso real com dados de candidatos, o indicado é o **Pro**.
- **Domínio próprio** (ex.: `renatarecruta.com.br`): na Vercel, **Settings → Domains → Add**, e siga as instruções de DNS. Depois repita o passo 9 com o novo endereço.
