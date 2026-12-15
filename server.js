const http = require('http');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const readline = require('readline');
const provider = require('./provider');
const tmdb = require('./tmdb');
const { organize } = require('./series-catalog');
const root = __dirname, data = path.join(root, 'profiles.json');
let profiles = fs.existsSync(data) ? JSON.parse(fs.readFileSync(data, 'utf8')) : [];
const catalogs = new Map();
const save = () => fs.writeFileSync(data, JSON.stringify(profiles, null, 2));
function json(res, code, obj) { res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(obj)); }
async function body(req) { let s=''; for await (const chunk of req) { s += chunk; if(s.length>100000) throw Error('Dados muito grandes.'); } return JSON.parse(s||'{}'); }
async function load(p) {
 let response = await fetch(p.url, {signal:AbortSignal.timeout(120000)});
 if (!response.ok || !response.body) throw Error('Não foi possível carregar a lista (HTTP '+response.status+').');
 const rl=readline.createInterface({input:Readable.fromWeb(response.body), crlfDelay:Infinity});
 let entries=[], groups=new Map(), pending=null;
 for await (const line of rl) {
  if(line.startsWith('#EXTINF:')) { const attrs={}; for(const m of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1]]=m[2]; pending={name:line.slice(line.lastIndexOf(',')+1).trim() || attrs['tvg-name'] || 'Sem título', group:attrs['group-title']||'Outros', logo:attrs['tvg-logo']||'', tvgId:attrs['tvg-id']||''}; }
  else if(pending && line.trim() && !line.startsWith('#')) { const group=pending.group; const url=line.trim(); let pathname=''; try { pathname=new URL(url).pathname.toLowerCase(); } catch {} const category=pathname.startsWith('/series/')?'series':pathname.startsWith('/movie/')?'filmes':pathname.startsWith('/live/')?'tv':/\.(mp4|mkv|avi|m4v)$/i.test(pathname)?(/s[e\u00e9]ries/i.test(group)?'series':'filmes'):'tv'; entries.push({...pending,url,category}); pending=null; }
 }
 if(!entries.length) throw Error('A lista não contém títulos reconhecíveis.');
 const organized=organize(entries); entries=organized.entries;
 for(const item of entries){const key=item.category+'|'+item.group; if(!groups.has(key))groups.set(key,{name:item.group,category:item.category,count:0,items:[]}); const row=groups.get(key); row.count++; if(row.items.length<20)row.items.push(item);}
 const result={entries,groups:[...groups.values()],episodesByKey:organized.episodesByKey}; catalogs.set(p.id,result); return result;
}
const safeProfile = p=>({id:p.id,name:p.name,avatar:p.avatar});
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');
 if(req.method==='GET' && u.pathname==='/api/profiles') return json(res,200,profiles.map(safeProfile));
 if(req.method==='POST' && u.pathname==='/api/profiles') {const v=await body(req); let parsed; try{parsed=new URL(v.url)}catch{} if(!v.name?.trim() || !parsed || !['http:','https:'].includes(parsed.protocol)) return json(res,400,{error:'Informe um nome e um endereço de lista válido.'}); const p={id:crypto.randomUUID(),name:v.name.trim().slice(0,32),avatar:Number(v.avatar)||0,url:v.url}; profiles.push(p); save(); return json(res,201,safeProfile(p));}
 if(req.method==='DELETE' && u.pathname.startsWith('/api/profiles/')) {const id=u.pathname.split('/')[3]; profiles=profiles.filter(x=>x.id!==id); catalogs.delete(id); save(); return json(res,200,{ok:true});}
 if(req.method==='GET' && u.pathname.startsWith('/api/live/')) {
  const [, , , profileId, streamId]=u.pathname.split('/');
  const profile=profiles.find(p=>p.id===profileId);
  if(!profile||!/^\d+$/.test(streamId)) return json(res,404,{error:'Canal não encontrado.'});
  const catalog=catalogs.get(profile.id)||await load(profile);
  const item=catalog.entries.find(x=>x.category==='tv' && (()=>{try{return new URL(x.url).pathname.split('/').pop().split('.')[0]===streamId}catch{return false}})());
  if(!item)return json(res,404,{error:'Canal não encontrado.'});
  const abort=new AbortController();
  res.on('close',()=>abort.abort());
  try {
   const upstream=await fetch(item.url,{signal:abort.signal});
   if(!upstream.ok||!upstream.body)return json(res,502,{error:'O canal não está disponível.'});
   res.writeHead(200,{'Content-Type':'video/mp2t','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   await pipeline(Readable.fromWeb(upstream.body),res);
  } catch {if(!res.headersSent&&!res.destroyed)json(res,502,{error:'Não foi possível carregar o canal.'});else if(!res.destroyed)res.destroy();}
  return;
 }
 if(req.method==='GET' && u.pathname.startsWith('/api/provider/')) {
  const [, , , id, action] = u.pathname.split('/');
  const profile = profiles.find(p => p.id === id);
  if (!profile) return json(res,404,{error:'Perfil não encontrado.'});
  const streamId = u.searchParams.get('id') || '';
  if (action === 'rating') {const name=u.searchParams.get('name')||'',group=u.searchParams.get('group')||'';return json(res,200,{rating:/xxx|adult[oa]/i.test(group+' '+name)?null:await tmdb.rating(u.searchParams.get('type'),name)});}
  if (action === 'poster') return json(res,200,{poster:await tmdb.poster(u.searchParams.get('type'),u.searchParams.get('name')||'')});
  if (action === 'details') return json(res,200,{details:await provider.details(profile,u.searchParams.get('type'),streamId,u.searchParams.get('name') || '')});
  if (action === 'person') return json(res,200,{person:await tmdb.person(u.searchParams.get('person')||'')});
  if (action === 'season') {
   const name=u.searchParams.get('name')||'',group=u.searchParams.get('group')||'',season=u.searchParams.get('season');
   if(/xxx|adult[oa]/i.test(group+' '+name)||!/^\d{1,3}$/.test(season||''))return json(res,200,{episodes:[]});
   const details=await provider.details(profile,'series',streamId,name).catch(()=>null);
   const episodes=await tmdb.seasonDetails(name,details,Number(season));
   return json(res,200,{episodes:episodes||[]});
  }
  if (action === 'full') {
   const type=u.searchParams.get('type'),name=u.searchParams.get('name')||'',group=u.searchParams.get('group')||'';
   if(/xxx|adult[oa]/i.test(group+' '+name))return json(res,200,{details:null,related:[]});
   const details=await provider.details(profile,type,streamId,name).catch(()=>null);
   const seasonRaw=u.searchParams.get('season'),episodeRaw=u.searchParams.get('episode');
   const data=await tmdb.full(type,name,details,seasonRaw!==null?Number(seasonRaw):null,episodeRaw!==null?Number(episodeRaw):null);
   if(!data)return json(res,200,{details:null,related:[]});
   const catalog=catalogs.get(profile.id)||await load(profile); const matches=[];
   if(!catalog.tmdbTitleIndex){catalog.tmdbTitleIndex=new Map();for(const item of catalog.entries){if(item.category==='tv')continue;const key=item.category+'|'+tmdb.normalize(item.name);if(!catalog.tmdbTitleIndex.has(key))catalog.tmdbTitleIndex.set(key,[]);catalog.tmdbTitleIndex.get(key).push(item)}}
   for(const recommendation of data.related){const normalized=tmdb.normalize(recommendation.name);if(!normalized)continue;
    const found=(catalog.tmdbTitleIndex.get(type+'|'+normalized)||[]).filter(x=>{const year=x.name.match(/\b(?:19|20)\d{2}\b/)?.[0];return !year||!recommendation.year||year===recommendation.year});
    const unique=[...new Map(found.map(x=>[x.seriesKey||x.url,x])).values()]; if(unique.length===1)matches.push(unique[0]);
   }
   return json(res,200,{details:data,related:matches});
  }
  if (action === 'cast') {const type=u.searchParams.get('type'),name=u.searchParams.get('name')||'',group=u.searchParams.get('group')||'';if(/xxx|adult[oa]/i.test(group+' '+name))return json(res,200,{cast:null}); const details=await provider.details(profile,type,streamId,name).catch(()=>null);return json(res,200,{cast:await tmdb.cast(type,name,details)});}
  if (action === 'epg') return json(res,200,{events:await provider.epg(profile,streamId)});
  return json(res,404,{error:'Não encontrado.'});
 }
 if(req.method==='POST' && /^\/api\/catalog\/[^/]+\/resolve$/.test(u.pathname)) {
  const profile=profiles.find(p=>p.id===u.pathname.split('/')[3]);
  if(!profile)return json(res,404,{error:'Perfil não encontrado.'});
  const request=await body(req);if(!Array.isArray(request.items)||request.items.length>1000)return json(res,400,{error:'Lista inválida.'});
  const catalog=catalogs.get(profile.id)||await load(profile);
  const key=x=>JSON.stringify([x.category,x.group,x.seriesKey||x.id||x.name]);
  const wanted=new Set(request.items.map(key)), found=new Map();
  for(const item of catalog.entries){let id='';try{id=(new URL(item.url).pathname.split('/').pop().match(/^(\d+)(?:\.[^/]*)?$/)||[])[1]||''}catch{} const k=key({...item,id});if(wanted.has(k)&&!found.has(k))found.set(k,item)}
  return json(res,200,{items:request.items.map(x=>found.get(key(x))||null)});
 }
 if(u.pathname.startsWith('/api/catalog/')) {const id=u.pathname.split('/')[3]; const p=profiles.find(x=>x.id===id); if(!p)return json(res,404,{error:'Perfil não encontrado.'}); const c=catalogs.get(id)||await load(p); if(u.pathname.endsWith('/tmdb-movies')) return json(res,200,{items:await tmdb.movieList(u.searchParams.get('kind'),c.entries),complete:true}); if(u.pathname.endsWith('/latest')) return json(res,200,{items:await provider.latestMovies(p,c.entries)}); if(u.pathname.endsWith('/groups')) return json(res,200,{complete:true,total:c.entries.length,groups:c.groups.map(({items,...g})=>g)}); if(u.pathname.endsWith('/episodes')) return json(res,200,{episodes:c.episodesByKey.get(u.searchParams.get('key'))||[]}); if(u.pathname.endsWith('/rows')) {const category=u.searchParams.get('category'); return json(res,200,{complete:true,rows:c.groups.filter(g=>g.category===category)});} const cat=u.searchParams.get('category')||'', group=u.searchParams.get('group')||'', q=(u.searchParams.get('q')||'').toLocaleLowerCase('pt-BR'); const filtered=c.entries.filter(x=>(!cat||x.category===cat)&&(!group||x.group===group)&&(!q||x.name.toLocaleLowerCase('pt-BR').includes(q))); const offset=Math.max(0,Number(u.searchParams.get('offset'))||0); return json(res,200,{total:filtered.length,items:filtered.slice(offset,offset+60)}); }
 if(req.method==='GET') {const file=u.pathname==='/'?'index.html':u.pathname.slice(1); if(file==='mpegts.min.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return fs.createReadStream(require.resolve('mpegts.js/dist/mpegts.js')).pipe(res)} if(!['index.html','app.js','vod.js','style.css','poster-fallback.svg'].includes(file))return json(res,404,{error:'Não encontrado.'}); const ext=path.extname(file); res.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'}[ext]+'; charset=utf-8'}); return fs.createReadStream(path.join(root,file==='index.html'?'public':'webos/app',file)).pipe(res);}
 json(res,404,{error:'Não encontrado.'});
 }catch(e){console.error('Falha:',e.message);json(res,500,{error:e.message||'Erro ao carregar.'});}}).listen(4178,'127.0.0.1',()=>console.log('Protótipo disponível em http://127.0.0.1:4178'));
