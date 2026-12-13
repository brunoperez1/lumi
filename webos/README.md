# LUMI para webOS TV

O pacote reúne a interface e um serviço JavaScript executado na TV. Ele não utiliza o servidor do computador durante o uso. Os perfis são guardados no armazenamento local do aplicativo; a lista é carregada do fornecedor e organizada em memória quando o perfil é aberto. O app começa a exibir filmes enquanto o restante da lista continua sendo processado.

Para atualizar o pacote depois de alterar o serviço, gere novamente o arquivo compatível com o Node da TV e empacote a interface e o serviço:

```powershell
npm install
npm install --prefix webos/service
node webos/build-service.cjs
npx ares-package --no-minify -o webos webos/app webos/service
npx ares-install -d lumi-tv webos/com.lumi.tv_0.1.0_all.ipk
```

O modo de desenvolvimento da LG precisa continuar ativo. O pacote é uma versão de teste e deve ser validado com o controle e os canais da instalação. A integração ao TMDB utiliza a chave incorporada pelo responsável pelo aplicativo; a distribuição do pacote também distribui essa chave.

Antes de executar o script de compilação, crie `tmdb-key.local` na raiz do projeto contendo a chave da API do TMDB. A chave fica incorporada no pacote instalado na TV, mas esse arquivo e o serviço gerado não são enviados ao Git.
