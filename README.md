# LUMI

Aplicativo experimental de IPTV para LG webOS, com protótipo para testes no computador. Permite cadastrar perfis e listas M3U, navegar por filmes, séries e canais ao vivo, consultar metadados do TMDB e salvar favoritos e histórico.

A versão webOS executa a interface e o serviço na própria TV; um computador não precisa permanecer ligado durante o uso. A disponibilidade de vídeos, áudio, legendas, EPG e metadados depende da lista e da compatibilidade do dispositivo.

## Desenvolvimento

Instale o Node.js e execute `npm install`. Para usar a integração TMDB, crie na raiz um arquivo `tmdb-key.local` contendo somente sua chave de API. Esse arquivo, perfis, listas e pacotes gerados ficam fora do Git.

Para experimentar a versão de computador, execute `npm start` e acesse `http://127.0.0.1:4178`. Os perfis locais ficam em `profiles.json`. A versão de computador pode ter diferenças em relação à versão da TV.

Para gerar e instalar o aplicativo da TV, consulte [webos/README.md](webos/README.md). A chave TMDB é incorporada ao pacote gerado, portanto quem receber esse pacote também poderá acessá-la.

## Problemas e sugestões

Use a aba **Issues** do GitHub para registrar um problema ou sugerir uma melhoria. Os modelos disponíveis orientam quais informações incluir. Não publique links de listas, senhas ou chaves de API nas issues.
