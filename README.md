# Controle Finanças

App de finanças pessoais e empresariais (PWA). Funciona offline, guarda os dados só no aparelho (IndexedDB) e não depende de framework, build nem servidor de dados.

- Decisões de produto e benchmark: [docs/reanalise.md](docs/reanalise.md)
- Servidor opcional de Open Finance: [servidor-openfinance/](servidor-openfinance/)

## Arquivos
| Arquivo | Papel |
|---|---|
| `index.html`, `styles.css`, `app.js` | o app inteiro |
| `manifest.webmanifest`, `icons/` | instalação (nome, ícones, cores) |
| `sw.js` | funcionamento offline. **Ao publicar uma versão nova, mude `CACHE` e `VERSION` (em `app.js`).** |
| `privacidade.html` | política de privacidade (obrigatória na Play Store) — preencha os campos `[ ]` |

## Testar no computador
```powershell
python -m http.server 8765 --bind 127.0.0.1   # dentro da pasta do projeto
```
Abra http://127.0.0.1:8765 e use "Explorar com dados de exemplo".

## 1. Instalar no seu celular (Android)
O celular precisa abrir o app por **HTTPS**. O jeito mais simples e gratuito:
1. Publique a pasta num site estático: GitHub Pages, Cloudflare Pages ou Netlify (arraste a pasta no painel do Netlify Drop).
2. No celular, abra o endereço no **Chrome** → menu ⋮ → **Instalar app**.
3. Pronto: ícone na tela inicial, abre em tela cheia e funciona offline.

Os dados ficam no celular. Faça backup em **Mais › Fazer backup** de tempos em tempos.

## 2. Publicar na Play Store
1. Conta de desenvolvedor no Google Play Console (taxa única de US$ 25).
2. Site publicado em HTTPS (passo 1) com a `privacidade.html` preenchida.
3. Em https://www.pwabuilder.com informe o endereço → **Package for stores › Android** → gera o pacote `.aab` assinado (Trusted Web Activity) e o arquivo `assetlinks.json`.
4. Publique o `assetlinks.json` em `https://SEU-SITE/.well-known/assetlinks.json` (sem ele aparece a barra do navegador).
5. No Play Console: crie o app, envie o `.aab`, preencha ficha da loja (ícone 512, capturas de tela — use os dados de exemplo), classificação de conteúdo, **Segurança dos dados** (declarar: dados financeiros ficam no aparelho, não são coletados nem compartilhados) e a URL da política de privacidade.
6. Contas pessoais novas no Play Console precisam de **teste fechado com 12 testadores por 14 dias** antes da produção.

**Guarde a chave de assinatura** que o PWABuilder gerar: sem ela não é possível publicar atualizações.

## 3. Open Finance (opcional)
Exige contrato com um agregador (ex.: Pluggy) e o servidor em `servidor-openfinance/`. Sem isso, o app funciona com importação de OFX.
