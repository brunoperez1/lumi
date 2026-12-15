const cache = new Map();
const resolutionCache = new Map();
const BUILT_IN_KEY = (() => { try { return require('fs').readFileSync(require('path').join(__dirname, 'tmdb-key.local'), 'utf8').trim(); } catch { return ''; } })();
const key = () => BUILT_IN_KEY;
async function request(endpoint, params = {}, credential = key()) {
  if (!credential) return null;
  const url = new URL('https://api.themoviedb.org/3/' + endpoint);
  url.searchParams.set('language', 'pt-BR');
  const headers = { accept: 'application/json' };
  if (credential.startsWith('eyJ')) headers.Authorization = 'Bearer ' + credential;
  else url.searchParams.set('api_key', credential);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for(let attempt=0;attempt<2;attempt++){
    try{const response=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});if(!response.ok){const error=new Error('Não foi possível consultar o TMDB.');error.retryable=response.status===429||response.status>=500;throw error}return await response.json()}
    catch(error){if(attempt||error.retryable===false)throw error;await new Promise(resolve=>setTimeout(resolve,400))}
  }
}
function normalize(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\[[^\]]*\]/g, ' ').replace(/\bS\d{1,3}\s*E\d{1,4}\b.*$/i, '')
    .replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\b(?:4k|uhd|fhd|hd|hdr|dublado|legendado)\b/gi, ' ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
async function resolve(type, name, providerInfo) {
  if (!key()) return null;
  const media = type === 'filmes' ? 'movie' : type === 'series' ? 'tv' : '';
  if (!media) return null;
  const resolutionKey=JSON.stringify([media,name,providerInfo?.tmdbId||'',providerInfo?.year||'']);
  if(resolutionCache.has(resolutionKey))return resolutionCache.get(resolutionKey);
  let id = /^\d+$/.test(providerInfo?.tmdbId || '') && Number(providerInfo.tmdbId) > 0 ? providerInfo.tmdbId : '';
  if (!id) {
    const title = String(name || '').replace(/\[[^\]]*\]/g, ' ').replace(/\bS\d{1,3}\s*E\d{1,4}\b.*$/i, '').replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\b(?:4k|uhd|fhd|hd|hdr|dublado|legendado)\b/gi, ' ').replace(/[()]/g, ' ').trim();
    if (!title) return null;
    const data = await request('search/' + media, { query: title, include_adult: 'false' });
    const year = String(providerInfo?.year || name).match(/\b(?:19|20)\d{2}\b/)?.[0];
    const matches = (data.results || []).filter(x => [x.title,x.original_title,x.name,x.original_name].some(n => n && normalize(n) === normalize(title)) && (!year || String(x.release_date || x.first_air_date || '').startsWith(year)));
    if (matches.length !== 1) return null;
    id = matches[0].id;
  }
  const resolved={media,id};resolutionCache.set(resolutionKey,resolved);if(resolutionCache.size>500)resolutionCache.delete(resolutionCache.keys().next().value);return resolved;
}
async function cast(type, name, providerInfo) {
  const resolved = await resolve(type,name,providerInfo); if(!resolved)return null;
  const { media, id }=resolved;const lookup=media+':cast:'+id;
  if(cache.has(lookup))return cache.get(lookup);
  const credits = await request(media + '/' + id + '/credits');
  const result = (credits.cast || []).slice(0, 20).map(x => ({ id:x.id, name: x.name, character: x.character || '', photo: x.profile_path ? 'https://image.tmdb.org/t/p/w185' + x.profile_path : '' }));
  cache.set(lookup, result);
  return result;
}
async function poster(type,name){
 const media=type==='series'?'tv':type==='filmes'?'movie':'';if(!media)return '';
 const lookup='poster:'+media+':'+name;if(cache.has(lookup))return cache.get(lookup);
 const task=(async()=>{const title=String(name||'').replace(/\[[^\]]*\]/g,' ').replace(/\b(?:19|20)\d{2}\b/g,' ').replace(/[()]/g,' ').trim();if(!title)return '';const data=await request('search/'+media,{query:title,include_adult:'false'});const year=String(name).match(/\b(?:19|20)\d{2}\b/)?.[0];const matches=(data?.results||[]).filter(x=>[x.title,x.original_title,x.name,x.original_name].some(n=>n&&normalize(n)===normalize(title))&&(!year||String(x.release_date||x.first_air_date||'').startsWith(year)));return matches.length===1&&matches[0].poster_path?'https://image.tmdb.org/t/p/w342'+matches[0].poster_path:''})();
 cache.set(lookup,task);task.catch(()=>cache.delete(lookup));if(cache.size>500)cache.delete(cache.keys().next().value);return task;
}
async function full(type,name,providerInfo,season,episode){
 const resolved=await resolve(type,name,providerInfo);if(!resolved)return null;
 const {media,id}=resolved;
 const cacheKey=media+':full:'+id;let core=cache.get(cacheKey);
 if(!core){core=(async()=>{const values=await Promise.allSettled([request(media+'/'+id),request(media+'/'+id+'/videos'),request(media+'/'+id+'/recommendations'),request(media+'/'+id+'/credits')]);const get=i=>values[i]?.status==='fulfilled'?values[i].value:null;const d=get(0);if(!d)throw Error('Dados indisponíveis.');let videos=get(1)?.results||[],overviewLanguage='pt-BR';await Promise.all([!d.overview?request(media+'/'+id,{language:'en-US'}).then(en=>{if(en?.overview){d.overview=en.overview;overviewLanguage='en-US'}}).catch(()=>{}):null,!videos.length?request(media+'/'+id+'/videos',{language:'en-US'}).then(en=>{videos=en?.results||[]}).catch(()=>{}):null]);return {d,videos,related:get(2)?.results||[],credits:get(3)||{},overviewLanguage,incomplete:values.some(v=>v.status==='rejected')}})();cache.set(cacheKey,core);core.then(result=>{if(result.incomplete&&cache.get(cacheKey)===core)cache.delete(cacheKey)}).catch(()=>{if(cache.get(cacheKey)===core)cache.delete(cacheKey)});if(cache.size>100)cache.delete(cache.keys().next().value)}
 const episodeTask=media==='tv'&&Number.isInteger(season)&&Number.isInteger(episode)?(async()=>{let ep=await request('tv/'+id+'/season/'+season+'/episode/'+episode),language='pt-BR';if(ep&&!ep.overview){try{const en=await request('tv/'+id+'/season/'+season+'/episode/'+episode,{language:'en-US'});if(en?.overview){ep.overview=en.overview;language='en-US'}}catch{}}return {ep,language}})().catch(()=>({ep:null,language:'pt-BR'})):Promise.resolve({ep:null,language:'pt-BR'});
 const [base,epData]=await Promise.all([core,episodeTask]);const {d,videos,related,credits,overviewLanguage}=base,ep=epData.ep,episodeLanguage=epData.language;
 return {incomplete:!!base.incomplete,backdrop:d.backdrop_path?'https://image.tmdb.org/t/p/w1280'+d.backdrop_path:'',overview:d.overview||'',overviewLanguage,year:(d.release_date||d.first_air_date||'').slice(0,4),runtime:d.runtime||null,rating:d.vote_average||null,voteCount:Number.isFinite(d.vote_count)?d.vote_count:null,genre:(d.genres||[]).map(g=>g.name).join(', '),directors:(credits.crew||[]).filter(c=>c.job==='Director').map(c=>c.name).slice(0,5).join(', '),cast:(credits.cast||[]).slice(0,20).map(c=>({id:c.id,name:c.name,character:c.character||'',photo:c.profile_path?'https://image.tmdb.org/t/p/w185'+c.profile_path:''})),videos:videos.filter(v=>v.site==='YouTube'&&/^[\w-]{11}$/.test(v.key)).slice(0,20).map(v=>({key:v.key,name:v.name,type:v.type})),related:related.slice(0,20).map(x=>({name:x.title||x.name||'',year:(x.release_date||x.first_air_date||'').slice(0,4),id:x.id})),episode:ep?{name:ep.name||'',overview:ep.overview||'',overviewLanguage:episodeLanguage,still:ep.still_path?'https://image.tmdb.org/t/p/w500'+ep.still_path:''}:null};
}
async function person(id){if(!/^\d+$/.test(String(id)))return null;let p=await request('person/'+id),biographyLanguage='pt-BR';if(!p.biography){try{const en=await request('person/'+id,{language:'en-US'});if(en?.biography){p.biography=en.biography;biographyLanguage='en-US'}}catch{}}return {name:p.name,photo:p.profile_path?'https://image.tmdb.org/t/p/w185'+p.profile_path:'',biography:p.biography||'',biographyLanguage,birthday:p.birthday||'',birthplace:p.place_of_birth||''};}
async function seasonDetails(name,providerInfo,season){
 if(!Number.isInteger(season)||season<0||season>999)return null;
 const resolved=await resolve('series',name,providerInfo);if(!resolved)return null;
 const data=await request('tv/'+resolved.id+'/season/'+season);const episodes=data?.episodes||[];let english=[];
 if(episodes.some(e=>!e.overview)){try{english=(await request('tv/'+resolved.id+'/season/'+season,{language:'en-US'}))?.episodes||[]}catch{}}
 return episodes.map(e=>{const en=english.find(x=>x.episode_number===e.episode_number);return {episode:e.episode_number,name:e.name||en?.name||'',overview:e.overview||en?.overview||'',overviewLanguage:e.overview?'pt-BR':en?.overview?'en-US':'',still:e.still_path?'https://image.tmdb.org/t/p/w300'+e.still_path:''}});
}
const ratingCache=new Map();
async function rating(type,name){
 const media=type==='filmes'?'movie':type==='series'?'tv':'';if(!media||!key())return null;
 const cacheKey=media+'|'+name;if(ratingCache.has(cacheKey))return ratingCache.get(cacheKey);
 const task=(async()=>{const title=String(name||'').replace(/\[[^\]]*\]/g,' ').replace(/\b(?:19|20)\d{2}\b/g,' ').replace(/\b(?:4k|uhd|fhd|hd|hdr|dublado|legendado)\b/gi,' ').replace(/[()]/g,' ').trim();if(!title)return null;const data=await request('search/'+media,{query:title,include_adult:'false'});const year=String(name).match(/\b(?:19|20)\d{2}\b/)?.[0];const found=(data?.results||[]).filter(x=>[x.title,x.original_title,x.name,x.original_name].some(n=>n&&normalize(n)===normalize(title))&&(!year||String(x.release_date||x.first_air_date||'').startsWith(year)));if(found.length!==1||!found[0].vote_count||!Number.isFinite(found[0].vote_average))return null;return {rating:found[0].vote_average,voteCount:found[0].vote_count}})();
 ratingCache.set(cacheKey,task);task.catch(()=>ratingCache.delete(cacheKey));if(ratingCache.size>1500)ratingCache.delete(ratingCache.keys().next().value);return task;
}
const movieListCache = new Map();
const movieIndexes = new WeakMap();
async function movieList(kind, entries) {
 if (!['popular','top_rated'].includes(kind) || !key()) return [];
 let cached=movieListCache.get(kind);
 if(!cached||Date.now()-cached.time>900000){
  const promise=Promise.all([1,2,3,4,5].map(page=>request('movie/'+kind,{page:String(page)}))).then(pages=>pages.flatMap(p=>p?.results||[]));
  cached={time:Date.now(),promise};movieListCache.set(kind,cached);promise.catch(()=>{if(movieListCache.get(kind)===cached)movieListCache.delete(kind)});
 }
 const results=await cached.promise;let state=movieIndexes.get(entries);
 if(!state||state.length>entries.length){state={length:0,index:new Map()};movieIndexes.set(entries,state)}
 const index=state.index;
 for(let i=state.length;i<entries.length;i++){const item=entries[i];
  if(item.category!=='filmes'||/xxx|adult[oa]/i.test(item.group+' '+item.name))continue;
  const name=normalize(item.name);if(!name)continue;
  if(!index.has(name))index.set(name,[]);index.get(name).push(item);
 }
 state.length=entries.length;
 const matched=[],seen=new Set();
 for(const movie of results){
  const names=[movie.title,movie.original_title].map(normalize).filter(Boolean),candidates=[];
  for(const name of new Set(names))for(const item of index.get(name)||[])if(!candidates.includes(item))candidates.push(item);
  const year=String(movie.release_date||'').slice(0,4),compatible=candidates.filter(item=>{const y=String(item.name).match(/\b(?:19|20)\d{2}\b/)?.[0];return !year||!y||year===y});
  if(!compatible.length)continue;
  const labels=new Set(compatible.map(item=>normalize(item.name)));if(labels.size!==1)continue;
  const identity=normalize(movie.title||movie.original_title);if(seen.has(identity))continue;
  seen.add(identity);matched.push({...compatible[0],tmdbRating:movie.vote_count>0?movie.vote_average:null});if(matched.length===20)break;
 }
 return matched;
}
module.exports = { cast,full,person,normalize,seasonDetails,poster,movieList,rating };
