# Servidor de conexão Open Finance

O app guarda os dados só no celular, mas a API de um agregador de Open Finance exige uma **chave secreta**, que não pode ficar dentro do app. Este servidor mínimo (Cloudflare Worker, plano gratuito) guarda a chave e só repassa as chamadas. Ele não armazena extratos.

## Pré-requisitos
1. Contrato com a Pluggy (https://pluggy.ai): há teste gratuito; o preço de produção é sob consulta e cobrado por conexão. Exige CNPJ.
2. Conta gratuita na Cloudflare.

## Passo a passo
1. Cloudflare › Workers & Pages › Create › Worker → cole `worker.js` → Deploy.
2. Settings › Variables, todas como **Secret**:
   - `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` (painel da Pluggy)
   - `APP_KEY`: uma senha longa aleatória (ex.: 40 caracteres)
   - `ALLOWED_ORIGINS`: o endereço onde o app está publicado (ex.: `https://seu-usuario.github.io`)
3. No app: **Mais › Open Finance** → informe o endereço do worker e a mesma `APP_KEY` → **Conectar um banco**.
4. Teste primeiro com o **sandbox** da Pluggy antes de conectar bancos reais.

## Limites desta versão
- **Não testado contra a API real.** Confirme na documentação atual da Pluggy os caminhos `/auth`, `/connect_token`, `/accounts`, `/transactions` e a URL/versão do widget (`PLUGGY_WIDGET` em `app.js`).
- A `APP_KEY` é uma chave única: serve para uso pessoal. Para oferecer a outros clientes, cada usuário precisa de autenticação própria (login) e o servidor deve checar que o `itemId` pertence a ele — isso muda o projeto para "nuvem com login".
