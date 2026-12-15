'use strict';
const Service=require('webos-service');
const fetch=require('node-fetch');
const AbortController=require('abort-controller');
const readline=require('readline');
const {parseEpisode}=require('./series-catalog');
const crypto=require('crypto');
global.fetch=fetch;
global.AbortController=AbortController;
global.AbortSignal=AbortController.AbortSignal;
if(!global.AbortSignal.timeout)global.AbortSignal.timeout=function(ms){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);if(timer.unref)timer.unref();return controller.signal};
const provider=require('./provider');
const tmdb=require('./tmdb');
const catalogs=new Map(),pending=new Map();
const svc=new Service('com.lumi.tv.service');
const subscriptions={};
const heartbeat=svc.register('keepAlive');
heartbeat.on('request',message=>{message.respond({returnValue:true,ready:true});if(message.isSubscription)subscriptions[message.uniqueToken]=message});
heartbeat.on('cancel',message=>{delete subscriptions[message.uniqueToken]});

async function catalog(profile){
 if(catalogs.has(profile.id))return catalogs.get(profile.id);
 if(pending.has(profile.id))return pending.get(profile.id);
 let resolveReady,rejectReady,ready=false;const job=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});pending.set(profile.id,job);
 (async()=>{
  const response=await fetch(profile.url,{timeout:120000});if(!response.ok)throw Error('Não foi possível carregar a lista.');
  const lines=readline.createInterface({input:response.body,crlfDelay:Infinity});const entries=[],groups=new Map(),groupList=[],series=new Map(),episodesByKey=new Map(),posterOwners=new Map(),result={entries,groups:groupList,episodesByKey,complete:false,failed:false};let current=null,filmCount=0;
  for await(const line of lines){
   if(line.startsWith('#EXTINF:')){const attrs={};for(const m of line.matchAll(/([\w-]+)="([^"]*)"/g))attrs[m[1]]=m[2];current={name:line.slice(line.lastIndexOf(',')+1).trim()||attrs['tvg-name']||'Sem título',group:attrs['group-title']||'Outros',logo:attrs['tvg-logo']||'',tvgId:attrs['tvg-id']||''}}
   else if(current&&line.trim()&&!line.startsWith('#')){
    const url=line.trim(),urlMatch=url.match(/^https?:\/\/[^/]+(\/[^?#]*)/i),pathname=urlMatch?urlMatch[1].toLowerCase():'';
    const category=pathname.startsWith('/series/')?'series':pathname.startsWith('/movie/')?'filmes':pathname.startsWith('/live/')?'tv':/\.(mp4|mkv|avi|m4v)$/i.test(pathname)?(/s[e\u00e9]ries/i.test(current.group)?'series':'filmes'):'tv';
    let item={...current,url,category},include=true;
    const episode=category==='series'?parseEpisode(item.name):null;
    if(episode){
     const identity=JSON.stringify([item.group,episode.title.toLocaleLowerCase('pt-BR')]);let record=series.get(identity);
     if(!record){const seriesKey=crypto.createHash('sha256').update(identity).digest('hex').slice(0,24);const parent={...item,name:episode.title,seriesKey};if(parent.logo){const name=tmdb.normalize(parent.name),owner=posterOwners.get(parent.logo);if(!owner)posterOwners.set(parent.logo,{name,items:[parent],shared:false});else if(owner.shared||owner.name!==name){if(!owner.shared){owner.items.forEach(x=>{x.logo='';x.needsPoster=true});owner.items=[];owner.shared=true}parent.logo='';parent.needsPoster=true}else owner.items.push(parent)}else parent.needsPoster=true;record={parent,base:url.slice(0,url.lastIndexOf('/')+1),episodes:[],seen:new Set()};series.set(identity,record);episodesByKey.set(seriesKey,record);item=parent}
     else include=false;
     const compactUrl=url.startsWith(record.base)?url.slice(record.base.length):url;
     const episodeId=episode.season+':'+episode.episode;if(!record.seen.has(episodeId)){record.seen.add(episodeId);record.episodes.push([episode.season,episode.episode,episode.episodeTitle,compactUrl,current.logo!==record.parent.logo?current.logo:''])}
    }
    if(include){entries.push(item);const key=item.category+'|'+item.group;if(!groups.has(key)){const row={name:item.group,category:item.category,count:0,items:[]};groups.set(key,row);groupList.push(row)}const row=groups.get(key);row.count++;if(row.items.length<20)row.items.push(item);if(category==='filmes')filmCount++}
    if(!ready&&filmCount>=100){ready=true;catalogs.set(profile.id,result);resolveReady(result)}
    current=null;
   }
  }
  if(!entries.length)throw Error('A lista não contém títulos reconhecíveis.');
  for(const record of series.values())record.seen=null;
  result.complete=true;result.titleIndex=null;
  if(!ready){ready=true;catalogs.set(profile.id,result);resolveReady(result)}
 })().catch(error=>{const result=catalogs.get(profile.id);if(result){result.complete=true;result.failed=true}else rejectReady(error)}).finally(()=>pending.delete(profile.id));
 return job;
}
function key(x){return JSON.stringify([x.category,x.group,x.seriesKey||x.id||x.name])}
function itemId(x){try{return (new URL(x.url).pathname.split('/').pop().match(/^(\d+)(?:\.[^/]*)?$/)||[])[1]||''}catch{return ''}}
async function invoke(payload){
 const profile=payload.profile,route=payload.route,query=payload.query||{},body=payload.body||{};
 if(!profile||!profile.id||!profile.url)throw Error('Perfil não encontrado.');
 if(route==='tmdb-movies'){const [c]=await Promise.all([catalog(profile),tmdb.movieList(query.kind,[])]);const items=await tmdb.movieList(query.kind,c.entries);return {items,complete:c.complete}}
 if(route==='latest'){const [c]=await Promise.all([catalog(profile),provider.warmLatestMovies(profile)]);return {items:await provider.latestMovies(profile,c.entries),complete:c.complete}}
 if(route==='groups'){const c=await catalog(profile);return {total:c.entries.length,groups:c.groups.map(({items,...g})=>g),complete:c.complete,failed:c.failed}}
 if(route==='rows'){const c=await catalog(profile);return {rows:c.groups.filter(g=>g.category===query.category),complete:c.complete}}
 if(route==='episodes'){const c=await catalog(profile),record=c.episodesByKey.get(query.key);if(!record)return {episodes:[]};return {episodes:record.episodes.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(e=>({...record.parent,name:record.parent.name+' S'+String(e[0]).padStart(2,'0')+'E'+String(e[1]).padStart(2,'0')+(e[2]?' '+e[2]:''),url:/^https?:\/\//i.test(e[3])?e[3]:record.base+e[3],logo:e[4]||record.parent.logo,seriesKey:undefined,season:e[0],episode:e[1],episodeTitle:e[2]}))}}
 if(route==='items'){const c=await catalog(profile);const q=String(query.q||'').toLocaleLowerCase('pt-BR');const filtered=c.entries.filter(x=>(!query.category||x.category===query.category)&&(!query.group||x.group===query.group)&&(!q||x.name.toLocaleLowerCase('pt-BR').includes(q)));const offset=Math.max(0,Number(query.offset)||0);return {total:filtered.length,items:filtered.slice(offset,offset+60)}}
 if(route==='resolve'){const c=await catalog(profile),requested=Array.isArray(body.items)?body.items.slice(0,1000):[],wanted=new Set(requested.map(key)),found=new Map();for(const item of c.entries){const k=key({...item,id:itemId(item)});if(wanted.has(k)&&!found.has(k))found.set(k,item)}return {items:requested.map(x=>found.get(key(x))||null)}}
 if(route==='details')return {details:await provider.details(profile,query.type,query.id,query.name||'')};
 if(route==='epg')return {events:await provider.epg(profile,query.id)};
 if(route==='person')return {person:await tmdb.person(query.person||'')};
 if(route==='rating')return {rating:/xxx|adult[oa]/i.test((query.group||'')+' '+(query.name||''))?null:await tmdb.rating(query.type,query.name||'')};
 if(route==='poster')return {poster:await tmdb.poster(query.type,query.name||'')};
 if(route==='season'){if(/xxx|adult[oa]/i.test((query.group||'')+' '+(query.name||'')))return {episodes:[]};const info=await provider.details(profile,'series',query.id,query.name||'').catch(()=>null);return {episodes:await tmdb.seasonDetails(query.name,info,Number(query.season))||[]}}
 if(route==='cast'||route==='full'){
  if(/xxx|adult[oa]/i.test((query.group||'')+' '+(query.name||'')))return route==='cast'?{cast:null}:{details:null,related:[]};
  const info=await provider.details(profile,query.type,query.id,query.name||'').catch(()=>null);
  if(route==='cast')return {cast:await tmdb.cast(query.type,query.name,info)};
  const data=await tmdb.full(query.type,query.name,info,query.season===undefined?null:Number(query.season),query.episode===undefined?null:Number(query.episode));if(!data)return {details:null,related:[]};
  const c=await catalog(profile);if(!c.titleIndex){c.titleIndex=new Map();for(const item of c.entries){if(item.category==='tv')continue;const k=item.category+'|'+tmdb.normalize(item.name);if(!c.titleIndex.has(k))c.titleIndex.set(k,[]);c.titleIndex.get(k).push(item)}}
  const related=[];for(const rec of data.related){const matches=(c.titleIndex.get(query.type+'|'+tmdb.normalize(rec.name))||[]).filter(x=>{const y=x.name.match(/\b(?:19|20)\d{2}\b/);return !y||!rec.year||y[0]===rec.year});const unique=[...new Map(matches.map(x=>[x.seriesKey||x.url,x])).values()];if(unique.length===1)related.push(unique[0])}return {details:data,related};
 }
 throw Error('Operação não encontrada.');
}
svc.register('invoke',message=>{invoke(message.payload).then(data=>message.respond({returnValue:true,data})).catch(error=>{console.error('Falha no serviço:',error.name,String(error.message||'').replace(/https?:\/\/\S+/g,'[endereço]'));message.respond({returnValue:false,errorText:'Não foi possível carregar as informações. Verifique a conexão.'})})});
