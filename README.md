# Nexo — PWA

## Publicar no GitHub Pages
1. Envie **todo o conteúdo desta pasta** para a raiz do repositório `nexo`.
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**.
4. Selecione a branch `main` e a pasta `/(root)`, depois salve.
5. Aguarde a publicação. O endereço esperado será `https://SEU-USUARIO.github.io/nexo/`.

## Importante
- Não mova apenas o `index.html`: mantenha `manifest.webmanifest`, `service-worker.js` e a pasta `icons/`.
- Abra o endereço publicado por HTTPS. O service worker não funciona em `file://`.
- Depois de atualizar arquivos, aumente `CACHE_NAME` em `service-worker.js` (por exemplo, `nexo-shell-v2`) para forçar a atualização do cache.
- Os dados do app continuam armazenados localmente no navegador (`localStorage`); limpar os dados do site pode apagá-los.
