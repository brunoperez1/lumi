const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
let key;
try { key = fs.readFileSync(path.join(root, 'tmdb-key.local'), 'utf8').trim(); }
catch { console.error('Crie o arquivo tmdb-key.local na raiz com a chave da API TMDB.'); process.exit(1); }
if (!key) { console.error('A chave da API TMDB está vazia.'); process.exit(1); }
esbuild.build({ entryPoints: [path.join(__dirname, 'service/service.js')], bundle: true, platform: 'node', target: 'node12', keepNames: true, external: ['webos-service'], outfile: path.join(__dirname, 'service/main.js'), define: { __LUMI_TMDB_KEY__: JSON.stringify(key) } }).catch(() => process.exit(1));
