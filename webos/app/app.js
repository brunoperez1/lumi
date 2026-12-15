const app=document.querySelector('#app');
const avatars=['🦊','🐼','🦁','🐨','🐸','🐙','🚀','🌙'];
let profiles=[],profile=null,category='filmes',group='',query='',offset=0,items=[],total=0,groups=[],rows=[],avatar=0,selectedLive=null,catalogComplete=false;
let livePlayer=null,liveFavorites=false,catalogRefreshRun=0,homeLoadTasks=[];
let movieHomePreload=null;
const startupLaunch=window.PalmSystem?new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;document.removeEventListener('webOSLaunch',finish);resolve()};document.addEventListener('webOSLaunch',finish);setTimeout(finish,3000)}):Promise.resolve();
let areaTab='favoritos',areaType='',areaItems=[],areaLoad=0;
function stopLive(){if(livePlayer){livePlayer.destroy();livePlayer=null}}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const POSTER_FALLBACK='poster-fallback.svg';
document.addEventListener('error',event=>{const img=event.target;if(img instanceof HTMLImageElement&&(img.classList.contains('poster')||img.classList.contains('latest-poster')||img.closest('.vod-related-card'))&&img.getAttribute('src')!==POSTER_FALLBACK)img.src=POSTER_FALLBACK},true);
async function api(url,options){let r=await fetch(url,options);let j=await r.json();if(!r.ok)throw Error(j.error||'Ocorreu um erro.');return j}
function descriptor(item){return {category:item.category,group:item.group,seriesKey:item.seriesKey||'',id:item.id||streamId(item),name:item.name}}
function itemKey(item){const x=descriptor(item);return JSON.stringify([x.category,x.group,x.seriesKey||x.id||x.name])}
function stored(kind){try{const value=JSON.parse(localStorage.getItem('lumi:'+profile.id+':'+kind)||'[]');return Array.isArray(value)?value:[]}catch{return []}}
function saveList(kind,list){localStorage.setItem('lumi:'+profile.id+':'+kind,JSON.stringify(list.slice(0,1000)))}
function isFavorite(item){return stored('favoritos').some(x=>itemKey(x)===itemKey(item))}
function toggleFavorite(item){const all=stored('favoritos'),key=itemKey(item),present=all.some(x=>itemKey(x)===key);saveList('favoritos',present?all.filter(x=>itemKey(x)!==key):[descriptor(item),...all]);return !present}
function addHistory(item){const entry=descriptor(item),key=itemKey(entry);saveList('historico',[entry,...stored('historico').filter(x=>itemKey(x)!==key)].slice(0,300))}
function saveContinueProgress(item,selected,position,duration){const key=itemKey(item),others=stored('continuar').filter(x=>itemKey(x)!==key);if(!Number.isFinite(position)||position<=5){saveList('continuar',others);return}const entry={...descriptor(item),position,duration:Number.isFinite(duration)&&duration>0?duration:null,episodeId:item.seriesKey?streamId(selected):'',updated:Date.now()};saveList('continuar',[entry,...others].slice(0,300))}
function removeContinueProgress(item){const key=itemKey(item);saveList('continuar',stored('continuar').filter(x=>itemKey(x)!==key))}
function bindFavorite(button,item){if(!button)return;const update=()=>{const active=isFavorite(item);button.textContent=active?'♥ Favoritado':'♡ Favoritar';button.setAttribute('aria-pressed',String(active))};update();button.onclick=()=>{toggleFavorite(item);update();if(category==='area'&&areaTab==='favoritos')loadArea();if(category==='tv')updateLiveFavorites()}}
function configureTmdb(){modal('<div class="modal"><h2>Créditos</h2><div class="tmdb-credit"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p></div><div class="actions"><button class="primary" data-close>Fechar</button></div></div>')}
async function loadCast(item,container){
 if(!container||/xxx|adult[oa]/i.test(item.group+' '+item.name))return;
 try{const params=new URLSearchParams({id:streamId(item),type:item.category,name:item.name,group:item.group});const {cast}=await api('/api/provider/'+profile.id+'/cast?'+params);if(!container.isConnected||!cast?.length)return;
  container.innerHTML='<h3>Elenco</h3><div class="cast-carousel"><button class="cast-arrow cast-prev" type="button" aria-label="Ver atores anteriores">&#8249;</button><div class="cast-row" tabindex="0" aria-label="Elenco">'+cast.map(actor=>'<div class="cast-card">'+(actor.photo?'<img src="'+esc(actor.photo)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'<div class="cast-placeholder">&#9786;</div>')+'<strong>'+esc(actor.name)+'</strong>'+(actor.character?'<small>'+esc(actor.character)+'</small>':'')+'</div>').join('')+'</div><button class="cast-arrow cast-next" type="button" aria-label="Ver próximos atores">&#8250;</button></div><div class="tmdb-credit"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></div>';
  const row=container.querySelector('.cast-row'),prev=container.querySelector('.cast-prev'),next=container.querySelector('.cast-next');
  const update=()=>{prev.disabled=row.scrollLeft<=1;next.disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-1};
  prev.onclick=()=>row.scrollBy({left:-Math.max(200,row.clientWidth*.8),behavior:'smooth'});
  next.onclick=()=>row.scrollBy({left:Math.max(200,row.clientWidth*.8),behavior:'smooth'});
  row.addEventListener('scroll',update,{passive:true});requestAnimationFrame(update);
 }catch{}
}
function modal(html){const el=document.createElement('div');el.className='overlay';el.innerHTML=html;document.body.appendChild(el);el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-close]'))el.remove()});return el}
async function playStartupAnimation(){
 const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(document.readyState!=='complete')await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
 await startupLaunch;
 if(document.visibilityState==='hidden')await new Promise(resolve=>{const visible=()=>{if(document.visibilityState!=='hidden'){document.removeEventListener('visibilitychange',visible);resolve()}};document.addEventListener('visibilitychange',visible)});
 if(window.PalmSystem&&document.hasFocus&&!document.hasFocus())await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;window.removeEventListener('focus',finish);resolve()};window.addEventListener('focus',finish);setTimeout(finish,4000)});
 const splash=app.querySelector('.startup-screen');if(!splash)return;
 if(reduced){splash.classList.add('is-playing');return}
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 splash.classList.add('is-playing');await new Promise(resolve=>setTimeout(resolve,window.PalmSystem?7000:3000));
}
async function showProfiles(options={}){stopLive();profile=null;const animation=options.startup?playStartupAnimation():Promise.resolve();profiles=await api('/api/profiles');await animation;if(options.startup){const splash=app.querySelector('.startup-screen'),reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(splash&&!reduced){splash.classList.add('is-exiting');await new Promise(resolve=>setTimeout(resolve,400))}}app.innerHTML=`<main class="profiles"><div class="logo">LUMI<span style="color:white">.</span></div><div class="eyebrow">Sua tela. Sua escolha.</div><h1>Quem está assistindo?</h1><p class="muted">Escolha um perfil para explorar seu universo.</p><div class="profile-grid">${profiles.map(p=>`<button class="profile" data-profile="${esc(p.id)}"><span class="avatar">${avatars[p.avatar]||avatars[0]}</span><span>${esc(p.name)}</span></button>`).join('')}<button class="profile add" id="new-profile"><span class="avatar">+</span><span>Adicionar perfil</span></button></div><p class="muted">Seu conteúdo, do seu jeito.</p><button class="ghost" id="tmdb-settings">Créditos</button></main>`;document.querySelector('#new-profile').onclick=editProfile;document.querySelector('#tmdb-settings').onclick=configureTmdb;document.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>openProfile(b.dataset.profile));}
function editProfile(){avatar=0;let m=modal(`<div class="modal"><span class="eyebrow">Um espaço só seu</span><h2>Criar perfil</h2><p class="muted">Escolha um avatar e adicione sua lista para começar.</p><form><label>Nome<input name="name" maxlength="32" placeholder="Seu nome" required></label><label>Escolha seu avatar</label><div class="avatars">${avatars.map((a,i)=>`<button type="button" data-avatar="${i}" class="${i===0?'selected':''}">${a}</button>`).join('')}</div><label>Link da lista M3U<input name="url" type="url" placeholder="http://..." required></label><p class="notice">O link fica salvo neste computador para este perfil.</p><p class="error" role="alert"></p><div class="actions"><button type="button" class="ghost" data-close>Cancelar</button><button class="primary">Criar perfil</button></div></form></div>`);m.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{avatar=Number(b.dataset.avatar);m.querySelectorAll('[data-avatar]').forEach(x=>x.classList.toggle('selected',x===b))});m.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/api/profiles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.get('name'),url:f.get('url'),avatar})});m.remove();showProfiles()}catch(e){m.querySelector('.error').textContent=e.message}}}

async function openProfile(id){
 profile=profiles.find(p=>p.id===id);category='filmes';group='';query='';liveFavorites=false;
 movieHomePreload=null;
 if(typeof enterTVLiveFullscreen==='function'){
  const load=async path=>{try{let data;for(let attempt=0;attempt<4;attempt++){data=await api('/api/catalog/'+encodeURIComponent(id)+path);if(data.items?.length||data.complete)return data;await new Promise(resolve=>setTimeout(resolve,1000))}return data}catch{return null}};
  let cached=[];try{const value=JSON.parse(localStorage.getItem('lumi:'+id+':latest-movies-cache')||'null');if(value&&Date.now()-value.time<86400000&&Array.isArray(value.items))cached=value.items.slice(0,10)}catch{}
  const cachedLatest=cached.length?api('/api/catalog/'+encodeURIComponent(id)+'/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:cached})}).catch(()=>null):Promise.resolve(null);
  movieHomePreload={id,cachedLatest,latest:load('/latest'),popular:load('/tmdb-movies?kind=popular'),top_rated:load('/tmdb-movies?kind=top_rated')};
 }
 app.innerHTML='<main class="loading-screen" role="status"><div class="loading-logo">LUMI<span>.</span></div><div class="loading-orbit"><div class="loading-core">&#9654;</div></div><h1>Preparando sua experiência</h1><p>Estamos organizando seus filmes, séries e canais.</p><div class="loading-dots"><i></i><i></i><i></i></div><small>A primeira leitura pode levar alguns instantes.</small></main>';
 try{let c=await api('/api/catalog/'+id+'/groups');groups=c.groups;catalogComplete=!!c.complete;const preload=movieHomePreload;if(preload&&preload.id===id)await Promise.race([Promise.all([preload.cachedLatest,preload.latest,preload.popular,preload.top_rated]),new Promise(resolve=>setTimeout(resolve,5000))]);if(!profile||profile.id!==id)return;await refresh()}catch(e){app.innerHTML='<main class="profiles"><h1>Não foi possível abrir a lista</h1><p class="error">'+esc(e.message)+'</p><button class="primary" id="back">Voltar aos perfis</button></main>';document.querySelector('#back').onclick=showProfiles}
}
async function takeMovieHomePreload(profileId,key,path){const preload=movieHomePreload;if(preload&&preload.id===profileId&&preload[key]){const promise=preload[key];preload[key]=null;const result=await promise;if(result)return result}return api('/api/catalog/'+encodeURIComponent(profileId)+path)}
async function refresh(append=false){
 const run=++catalogRefreshRun,profileId=profile?.id,type=category,selectedGroup=group,selectedQuery=query,favorites=liveFavorites;
 const current=()=>run===catalogRefreshRun&&profile?.id===profileId&&category===type&&group===selectedGroup&&query===selectedQuery&&liveFavorites===favorites&&!(typeof vodState!=='undefined'&&vodState);
 if(type==='area'){await loadArea();return}
 const nextOffset=append?offset:0;
 try{
  if(type==='tv'&&favorites){const saved=stored('favoritos').filter(item=>item.category==='tv'),data=saved.length?await api('/api/catalog/'+profileId+'/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:saved})}):{items:[]};if(!current())return false;const q=selectedQuery.toLocaleLowerCase('pt-BR');items=data.items.filter(item=>item&&(!q||item.name.toLocaleLowerCase('pt-BR').includes(q)));total=items.length}
  else if(type!=='tv'&&!selectedGroup&&!selectedQuery){const data=await api('/api/catalog/'+profileId+'/rows?category='+type);if(!current())return false;rows=data.rows;catalogComplete=!!data.complete;total=rows.reduce((sum,r)=>sum+r.count,0);items=[]}
  else {const params=new URLSearchParams({category:type,group:selectedGroup,q:selectedQuery,offset:nextOffset}),data=await api('/api/catalog/'+profileId+'?'+params);if(!current())return false;items=(append?items:[]).concat(data.items);total=data.total}
  if(!append){offset=0;selectedLive=null}
  render();
  return true;
 }catch(e){if(current())alert(e.message);return false}
}
const posterCache=new Map(),posterQueue=[],posterWarmed=new Set();let posterInFlight=0,posterObserver=null;
function pumpPosters(){while(posterInFlight<3&&posterQueue.length){const job=posterQueue.shift();if(!job.warm&&!job.image.isConnected)continue;posterInFlight++;api('/api/provider/'+job.profileId+'/poster?'+new URLSearchParams({type:'series',name:job.name})).then(data=>{posterCache.set(job.name,data.poster||'');if(data.poster&&(job.warm||job.image.isConnected))job.image.src=data.poster}).catch(()=>{if(job.warm)posterWarmed.delete(job.name)}).finally(()=>{posterInFlight--;pumpPosters()})}}
function warmSeriesPosters(list){for(const row of list.slice(0,2)){for(const item of row.items){if(posterWarmed.size>=12)break;if(!item.needsPoster||posterWarmed.has(item.name)||posterCache.has(item.name)||/xxx|adult[oa]/i.test(item.group+' '+item.name))continue;posterWarmed.add(item.name);posterQueue.push({image:new Image(),name:item.name,profileId:profile.id,warm:true})}if(posterWarmed.size>=12)break}pumpPosters()}
function preparePosters(){if(posterObserver)posterObserver.disconnect();const imgs=document.querySelectorAll('img[data-poster-name]');function load(img){if(img.dataset.posterRequested)return;img.dataset.posterRequested='1';const name=img.dataset.posterName;if(posterCache.has(name)){const src=posterCache.get(name);if(src)img.src=src;return}posterQueue.unshift({image:img,name,profileId:profile.id});pumpPosters()}if('IntersectionObserver' in window){posterObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){posterObserver.unobserve(entry.target);load(entry.target)}}),{rootMargin:'200px'});imgs.forEach(img=>posterObserver.observe(img))}else imgs.forEach(load)}
const cardRatingCache=new Map(),cardRatingQueue=[];let cardRatingInFlight=0,cardRatingObserver=null;
function pumpCardRatings(){while(cardRatingInFlight<3&&cardRatingQueue.length){const job=cardRatingQueue.shift();if(!job.card.isConnected)continue;cardRatingInFlight++;api('/api/provider/'+job.profileId+'/rating?'+new URLSearchParams({type:job.type,name:job.name,group:job.group})).then(data=>{cardRatingCache.set(job.key,data.rating);if(data.rating)showCardRating(job.card,data.rating.rating)}).catch(()=>{}).finally(()=>{cardRatingInFlight--;pumpCardRatings()})}}
function showCardRating(card,rating){if(!card.isConnected||!Number.isFinite(Number(rating))||Number(rating)<=0)return;const badge=card.querySelector('.card-rating');if(badge){badge.textContent='\u2605 '+Number(rating).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});badge.hidden=false}}
function prepareCardRatings(root){
 function load(card){if(card.dataset.ratingRequested)return;card.dataset.ratingRequested='1';const type=card.dataset.ratingType,name=card.dataset.ratingName,group=card.dataset.ratingGroup,key=JSON.stringify([type,name]);if(!type||!name||/xxx|adult[oa]/i.test(group+' '+name))return;if(card.dataset.ratingValue){showCardRating(card,card.dataset.ratingValue);return}if(cardRatingCache.has(key)){const cached=cardRatingCache.get(key);if(cached)showCardRating(card,cached.rating);return}cardRatingQueue.push({card,profileId:profile.id,type,name,group,key});pumpCardRatings()}
 if(!cardRatingObserver&&'IntersectionObserver' in window)cardRatingObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){cardRatingObserver.unobserve(entry.target);load(entry.target)}}),{rootMargin:'100px'});
 root.querySelectorAll('.card[data-rating-name]').forEach(card=>{if(cardRatingObserver)cardRatingObserver.observe(card);else load(card)});
}
function card(x,key){const progress=Number.isFinite(x.progressRatio)?Math.max(0,Math.min(100,x.progressRatio*100)):null;return '<button class="card" data-card="'+key+'" data-item-key="'+esc(itemKey(x))+'" data-rating-type="'+esc(x.category||'')+'" data-rating-name="'+esc(x.name||'')+'" data-rating-group="'+esc(x.group||'')+'" data-rating-value="'+esc(x.tmdbRating||'')+'"><span class="card-rating" hidden></span><div class="poster-frame"><img class="poster" src="'+esc(x.logo||POSTER_FALLBACK)+'" '+(x.category==='series'&&x.needsPoster?'data-poster-name="'+esc(x.name)+'" ':'')+'alt="" loading="lazy" referrerpolicy="no-referrer">'+(progress!==null?'<span class="poster-progress" role="progressbar" aria-label="Progresso assistido" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(progress)+'"><span style="width:'+progress+'%"></span></span>':'')+'</div><div class="card-label"><div class="title-window"><span class="card-title">'+esc(x.name)+'</span></div><small>'+esc(x.group)+'</small></div></button>'}
function render(){
 stopLive();
 homeLoadTasks=[];
 const keepMovieHome=category==='filmes'&&!group&&!query;
 const keepContinueHome=(category==='filmes'||category==='series')&&!group&&!query;
 const previousLatest=keepMovieHome?document.querySelector('#latest-movies'):null,previousTmdb=keepMovieHome?document.querySelector('#tmdb-movie-shelves'):null;
 const previousContinue=keepContinueHome?document.querySelector('#continue-watching[data-type="'+category+'"]'):null;
 const previousFocus=previousLatest?.contains(document.activeElement)||previousTmdb?.contains(document.activeElement)||previousContinue?.contains(document.activeElement)?document.activeElement:null;
 const labels={filmes:'Filmes',series:'Séries',tv:'TV ao vivo',area:'Minha área'};
 const titles={filmes:'Uma boa história começa aqui.',series:'Sua próxima maratona espera por você.',tv:'Seus canais, ao vivo.'};
 const available=groups.filter(g=>g.category===category);
 let content='';
 if(category==='tv'){
  content='<div class="live-layout"><aside class="live-categories"><h2>Categorias</h2><input id="search" type="search" placeholder="Buscar canais" value="'+esc(query)+'"><button data-live-group="" data-live-favorites="true" class="'+(liveFavorites?'selected':'')+'">Favoritos <small id="live-favorites-count">'+stored('favoritos').filter(x=>x.category==='tv').length+'</small></button><button data-live-group="" class="'+(!liveFavorites&&!group?'selected':'')+'">Todos os canais</button>'+available.map(g=>'<button data-live-group="'+esc(g.name)+'" class="'+(!liveFavorites&&group===g.name?'selected':'')+'">'+esc(g.name)+' <small>'+g.count+'</small></button>').join('')+'</aside><section class="live-preview"><div class="preview-box"><video id="live-video" autoplay></video><button id="fullscreen" title="Tela cheia">&#9974;</button><div id="live-placeholder">Selecione um canal para assistir</div></div><div class="live-now"><span class="eyebrow">AO VIVO</span><div class="live-title-row"><h2 id="live-title">Escolha um canal</h2></div><div id="epg-content"><p class="muted">Selecione um canal para consultar a programação.</p></div><button id="live-favorite" class="secondary" hidden></button></div></section><section class="live-channels"><div class="live-guide-heading"><div><h2>'+esc(liveFavorites?'Favoritos':group||'Todos os canais')+'</h2><span class="muted">'+total.toLocaleString('pt-BR')+' canais</span></div><span class="live-clock"></span></div><div class="live-guide-scroll"><div class="live-guide"><div class="live-guide-header"><div class="live-guide-corner">CANAL</div><div class="live-guide-hours"></div></div><div class="live-guide-rows">'+items.map((x,i)=>liveGuideRow(x,i)).join('')+(liveFavorites&&!items.length?'<p class="live-favorites-empty muted">Nenhum canal favorito encontrado.</p>':'')+'</div></div></div>'+(items.length<total?'<button class="primary more" id="more">Mostrar mais canais</button>':'')+'</section></div>';
 }else if(!group&&!query){
  content=rows.length?rows.map((row,ri)=>'<section class="shelf"><div class="shelf-head"><h2>'+esc(row.name)+'</h2><button data-see="'+ri+'">Ver mais <span>&#8250;</span></button></div><div class="carousel-wrap"><button class="carousel-arrow prev" data-scroll="'+ri+'" data-dir="-1" aria-label="Rolar para a esquerda">&#8249;</button><div class="carousel" id="row-'+ri+'">'+row.items.map((x,i)=>card(x,ri+':'+i)).join('')+'</div><button class="carousel-arrow next" data-scroll="'+ri+'" data-dir="1" aria-label="Rolar para a direita">&#8250;</button></div></section>').join(''):(catalogComplete?'<p class="notice">Nenhum resultado encontrado.</p>':'<section class="catalog-loading" role="status" aria-live="polite"><div class="loading-orbit"><div class="loading-core">&#9654;</div></div><h2>Preparando seu catálogo</h2><p>Estamos organizando os conteúdos desta seção.</p><div class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></div><small>Isso pode levar alguns instantes.</small></section>');
 }else{
  content='<div class="section-heading"><h2>'+esc(group||labels[category])+'</h2><span class="muted">'+total.toLocaleString('pt-BR')+' resultados</span></div><div class="grid">'+items.map((x,i)=>card(x,String(i))).join('')+'</div>'+(items.length<total?'<button class="primary more" id="more">Mostrar mais</button>':'');
 }
 app.innerHTML='<div class="shell '+(category==='tv'?'live-shell':'')+'"><header><span class="logo">LUMI<span style="color:white">.</span></span><nav>'+Object.entries(labels).map(([k,v])=>'<button data-category="'+k+'" class="'+(category===k?'active':'')+'">'+v+'</button>').join('')+'</nav><button class="profile-pill" id="switch-profile">'+(avatars[profile.avatar]||avatars[0])+' &nbsp;'+esc(profile.name)+'</button></header>'+(category==='tv'?'':'<section class="hero"><span class="eyebrow">'+(category==='tv'?'AO VIVO &#183; ESCOLHA UM CANAL':'ESCOLHA O QUE ASSISTIR')+'</span><h1>'+titles[category]+'</h1><p>'+(category==='tv'?'Navegue pelas categorias, escolha um canal e acompanhe a programação.':'Explore seu catálogo, descubra seus favoritos e dê o play quando quiser.')+'</p><div class="controls"><input id="search" type="search" placeholder="Buscar títulos ou canais" value="'+esc(query)+'">'+(category!=='tv'?'<select id="group"><option value="">Todas as categorias</option>'+available.map(g=>'<option value="'+esc(g.name)+'" '+(g.name===group?'selected':'')+'>'+esc(g.name)+' ('+g.count+')</option>').join('')+'</select>':'')+'</div></section>')+(category==='filmes'&&!group&&!query?'<div id="latest-movies"></div>':'')+'<main class="content">'+(keepContinueHome?'<section id="continue-watching" class="shelf" data-type="'+category+'"><div class="shelf-head"><h2>Continuar assistindo</h2></div><p class="muted">Carregando conteúdos...</p></section>':'')+(category==='filmes'&&!group&&!query?'<div id="tmdb-movie-shelves"></div>':'')+content+'</main></div>';
 if(keepMovieHome){if(previousLatest)document.querySelector('#latest-movies').replaceWith(previousLatest);else homeLoadTasks.push(loadLatestMovies(profile.id));if(previousTmdb)document.querySelector('#tmdb-movie-shelves').replaceWith(previousTmdb);else homeLoadTasks.push(loadTmdbMovieShelves(profile.id))}
 if(keepContinueHome){if(previousContinue)document.querySelector('#continue-watching').replaceWith(previousContinue);homeLoadTasks.push(loadContinueWatching(profile.id,category))}
 if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
 document.querySelectorAll('[data-category]').forEach(b=>b.onclick=async()=>{category=b.dataset.category;group='';query='';liveFavorites=category==='tv';await refresh();focusInitialLiveCategory()});document.querySelector('#switch-profile').onclick=showProfiles;
 const select=document.querySelector('#group');if(select)select.onchange=e=>{group=e.target.value;refresh()};let timer;document.querySelector('#search').oninput=e=>{const input=e.target;query=input.value;clearTimeout(timer);timer=setTimeout(async()=>{const preserve=category==='tv'&&document.activeElement===input,position=input.selectionStart,editing=!input.readOnly;await refresh();const next=document.querySelector('#search');if(preserve&&category==='tv'&&next){if(editing)next.readOnly=false;next.focus({preventScroll:true});if(position!==null)next.setSelectionRange(position,position)}},500)};
 document.querySelectorAll('[data-live-group]').forEach(b=>b.onclick=async()=>{liveFavorites=b.dataset.liveFavorites==='true';group=liveFavorites?'':b.dataset.liveGroup;query='';const selected=group,favorites=liveFavorites;await refresh();const target=[...document.querySelectorAll('[data-live-group]')].find(x=>(x.dataset.liveFavorites==='true')===favorites&&x.dataset.liveGroup===selected);if(target)target.focus({preventScroll:true})});
 document.querySelectorAll('[data-see]').forEach(b=>b.onclick=async()=>{group=rows[Number(b.dataset.see)].name;window.scrollTo(0,0);await refresh();window.scrollTo(0,0);const first=document.querySelector('.content .grid .card');if(first)first.focus({preventScroll:true})});
 document.querySelectorAll('[data-scroll]').forEach(b=>b.onclick=()=>document.querySelector('#row-'+b.dataset.scroll).scrollBy({left:Number(b.dataset.dir)*700,behavior:'smooth'}));
 document.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{const parts=b.dataset.card.split(':').map(Number);showDetails(parts.length===2?rows[parts[0]].items[parts[1]]:items[parts[0]])});
 preparePosters();prepareCardRatings(app);
 document.querySelectorAll('.card').forEach(b=>{const title=b.querySelector('.card-title'),box=b.querySelector('.title-window');const measure=()=>{const distance=Math.max(0,title.scrollWidth-box.clientWidth);title.style.setProperty('--scroll-distance', '-' + distance + 'px');b.classList.toggle('has-overflow',distance>0)};b.addEventListener('mouseenter',measure);b.addEventListener('focus',measure)});
 document.querySelectorAll('[data-live]').forEach(bindLiveChannel);
 if(category==='tv')setupLiveGuide();
 const full=document.querySelector('#fullscreen'),liveVideo=document.querySelector('#live-video');if(full){setupLiveFullscreen();full.onclick=()=>{if(selectedLive!==null)openLiveFullscreen(liveVideo)}}if(liveVideo)liveVideo.onclick=()=>{if(selectedLive!==null){const box=liveVideo.closest('.preview-box');if(document.fullscreenElement===box||box.classList.contains('is-tv-fullscreen'))revealLiveControls(box);else openLiveFullscreen(liveVideo)}};
 if(document.querySelector('#more'))document.querySelector('#more').onclick=()=>{if(category==='tv')appendLiveChannels();else{offset=items.length;refresh(true)}};
}
function focusInitialLiveCategory(){if(category==='tv'&&typeof enterTVLiveFullscreen==='function'){const selected=document.querySelector('[data-live-group].selected');if(selected)selected.focus({preventScroll:true})}}
function bindLiveChannel(button){button.onclick=()=>{const index=Number(button.dataset.live),video=document.querySelector('#live-video');if(selectedLive===index&&video){openLiveFullscreen(video);return}selectedLive=index;const item=items[index];document.querySelectorAll('[data-live]').forEach(x=>x.classList.toggle('selected',x===button));document.querySelector('#live-title').textContent=item.name;const favorite=document.querySelector('#live-favorite');favorite.hidden=false;bindFavorite(favorite,item);playLive(item,video);loadEpg(item)}}
function liveIsFullscreen(box){return !!box&&(box.classList.contains('is-tv-fullscreen')||document.fullscreenElement===box)}
function hideLiveControls(box){clearTimeout(box._liveControlsTimer);const controls=box.querySelector('.live-fullscreen-controls');if(controls)controls.classList.add('controls-hidden')}
function revealLiveControls(box){if(!liveIsFullscreen(box))return;const controls=box.querySelector('.live-fullscreen-controls'),button=controls.querySelector('.live-reload');controls.classList.remove('controls-hidden');button.focus({preventScroll:true});clearTimeout(box._liveControlsTimer);box._liveControlsTimer=setTimeout(()=>{if(box.isConnected)controls.classList.add('controls-hidden')},5000)}
function openLiveFullscreen(video){if(typeof enterTVLiveFullscreen==='function'){enterTVLiveFullscreen(video);return}const box=video.closest('.preview-box');hideLiveControls(box);box.requestFullscreen?.().then(()=>box.focus({preventScroll:true})).catch(()=>{})}
function setupLiveFullscreen(){const box=document.querySelector('.preview-box');if(!box)return;box.tabIndex=-1;box.insertAdjacentHTML('beforeend','<div class="live-fullscreen-controls controls-hidden"><button type="button" class="live-reload" aria-label="Recarregar canal"><svg aria-hidden="true" viewBox="0 0 24 24" focusable="false"><path d="M20 7v5h-5M19 12a7 7 0 1 0-2 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Recarregar canal</button></div>');const button=box.querySelector('.live-reload');button.onclick=()=>{const item=items[selectedLive],video=box.querySelector('video');if(item&&video){playLive(item,video);revealLiveControls(box)}};box.addEventListener('pointermove',()=>{if(liveIsFullscreen(box))revealLiveControls(box)});box.addEventListener('keydown',event=>{if(typeof enterTVLiveFullscreen==='function'||!liveIsFullscreen(box))return;const hidden=box.querySelector('.live-fullscreen-controls').classList.contains('controls-hidden');if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||((event.key==='Enter'||event.key===' ')&&hidden)){event.preventDefault();revealLiveControls(box)}})}
function updateLiveFavorites(){const favorites=stored('favoritos').filter(x=>x.category==='tv'),count=document.querySelector('#live-favorites-count');if(count)count.textContent=String(favorites.length);if(!liveFavorites)return;const root=document.querySelector('.live-guide-rows');if(!root)return;const visible=items.map((item,index)=>({item,index})).filter(x=>isFavorite(x.item));root.innerHTML=visible.map(x=>liveGuideRow(x.item,x.index)).join('')||'<p class="live-favorites-empty muted">Nenhum canal favorito encontrado.</p>';root.querySelectorAll('[data-live]').forEach(button=>{bindLiveChannel(button);button.classList.toggle('selected',Number(button.dataset.live)===selectedLive)});const totalLabel=document.querySelector('.live-guide-heading .muted');if(totalLabel)totalLabel.textContent=visible.length.toLocaleString('pt-BR')+' canais';setupLiveGuide()}
async function appendLiveChannels(){const button=document.querySelector('#more'),root=document.querySelector('.live-guide-rows');if(!button||!root)return;button.disabled=true;const currentProfile=profile.id,currentGroup=group,currentQuery=query;try{const data=await api('/api/catalog/'+currentProfile+'?'+new URLSearchParams({category:'tv',group:currentGroup,q:currentQuery,offset:items.length}));if(!root.isConnected||category!=='tv'||profile.id!==currentProfile||group!==currentGroup||query!==currentQuery)return;const offset=items.length;items=items.concat(data.items);root.insertAdjacentHTML('beforeend',data.items.map((item,i)=>liveGuideRow(item,offset+i)).join(''));root.querySelectorAll('[data-live]').forEach(bindLiveChannel);if(items.length>=data.total)button.remove();else button.disabled=false;setupLiveGuide()}catch{if(button.isConnected)button.disabled=false}}
async function loadContinueWatching(profileId,type,migrate=true){
 const host=document.querySelector('#continue-watching[data-type="'+type+'"]');if(!host)return;
 const request=host._continueRequest=(host._continueRequest||0)+1;
 const records=stored('continuar').filter(x=>x.category===type&&Number(x.position)>5),signature=JSON.stringify(records);
 if(host._continueSignature===signature&&!host._continueIncomplete){if(migrate)migrateOldProgress(profileId,type,host).catch(()=>{});return}
 try{
  const data=records.length?await api('/api/catalog/'+encodeURIComponent(profileId)+'/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:records})}):{items:[]};
  if(!host.isConnected||!profile||profile.id!==profileId||host._continueRequest!==request)return;
  if(JSON.stringify(stored('continuar').filter(x=>x.category===type&&Number(x.position)>5))!==signature){loadContinueWatching(profileId,type,migrate);return}
  const found=data.items.map((item,index)=>item&&records[index]&&item.category===type&&itemKey(item)===itemKey(records[index])?{item,record:records[index]}:null).filter(Boolean),rendered=found.map(({item,record})=>({...item,progressRatio:record.duration>0?Math.max(0,Math.min(1,record.position/record.duration)):null})),incomplete=found.length<records.length&&!catalogComplete;
  if(incomplete&&host.querySelector('.carousel')){host._continueIncomplete=true;setTimeout(()=>{if(host.isConnected)loadContinueWatching(profileId,type,false)},2500);return}
  if(!host.contains(document.activeElement)){
   host._continueSignature=signature;host._continueIncomplete=incomplete;
   host.innerHTML='<div class="shelf-head"><h2>Continuar assistindo</h2></div>'+(rendered.length?'<div class="carousel-wrap"><button class="carousel-arrow prev" aria-label="Rolar para a esquerda">&#8249;</button><div class="carousel">'+rendered.map((item,index)=>card(item,String(index)).replace('data-card=','data-continue-card=')).join('')+'</div><button class="carousel-arrow next" aria-label="Rolar para a direita">&#8250;</button></div>':incomplete?'<p class="muted">Carregando conteúdos...</p>':'<p class="muted">Nenhum conteúdo em andamento.</p>');
   if(rendered.length){const row=host.querySelector('.carousel');host.querySelector('.prev').onclick=()=>row.scrollBy({left:-700,behavior:'smooth'});host.querySelector('.next').onclick=()=>row.scrollBy({left:700,behavior:'smooth'});host.querySelectorAll('[data-continue-card]').forEach(button=>{button.onclick=()=>showDetails(rendered[Number(button.dataset.continueCard)],'continue');const title=button.querySelector('.card-title'),box=button.querySelector('.title-window');const measure=()=>{const distance=Math.max(0,title.scrollWidth-box.clientWidth);title.style.setProperty('--scroll-distance','-'+distance+'px');button.classList.toggle('has-overflow',distance>0)};button.addEventListener('mouseenter',measure);button.addEventListener('focus',measure)});preparePosters();prepareCardRatings(host)}
  }else{setTimeout(()=>{if(host.isConnected)loadContinueWatching(profileId,type,false)},2500);return}
  if(incomplete)setTimeout(()=>{if(host.isConnected)loadContinueWatching(profileId,type,false)},2500);
  if(migrate)migrateOldProgress(profileId,type,host).catch(()=>{});
 }catch(error){if(host.isConnected&&host._continueRequest===request&&!host.querySelector('.carousel'))host.innerHTML='<div class="shelf-head"><h2>Continuar assistindo</h2></div><p class="muted">Não foi possível carregar os conteúdos.</p>'}
}
async function migrateOldProgress(profileId,type,host){
 if(!catalogComplete)return;const migrationKey='lumi:'+profileId+':continue-migrated:'+type;if(localStorage.getItem(migrationKey)==='1')return;
 const known=new Set(stored('continuar').map(itemKey)),history=stored('historico').filter(x=>x.category===type&&!known.has(itemKey(x)));if(!history.length){localStorage.setItem(migrationKey,'1');return}
 const response=await api('/api/catalog/'+encodeURIComponent(profileId)+'/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:history})});if(!host.isConnected||!profile||profile.id!==profileId)return;
 const found=[],series=[];
 response.items.forEach(item=>{if(!item)return;if(item.seriesKey){series.push(item);return}const position=Number(localStorage.getItem(progressKey(item)))||0;if(position>5)found.push({...descriptor(item),position,duration:null,episodeId:'',updated:0})});
 let cursor=0,failed=false;async function worker(){while(cursor<series.length){const item=series[cursor++],last=localStorage.getItem('lumi:last:'+profileId+':'+item.seriesKey);if(!last)continue;try{const data=await api('/api/catalog/'+encodeURIComponent(profileId)+'/episodes?'+new URLSearchParams({key:item.seriesKey})),episode=data.episodes.find(e=>streamId(e)===last);if(episode){const position=Number(localStorage.getItem(progressKey(episode)))||0;if(position>5)found.push({...descriptor(item),position,duration:null,episodeId:last,updated:0})}}catch{failed=true}}}
 await Promise.all([worker(),worker()]);if(!host.isConnected||!profile||profile.id!==profileId)return;
 if(!failed)localStorage.setItem(migrationKey,'1');if(!found.length)return;
 const current=stored('continuar'),keys=new Set(current.map(itemKey)),additions=found.filter(item=>!keys.has(itemKey(item)));if(additions.length){saveList('continuar',[...current,...additions].slice(0,300));loadContinueWatching(profileId,type,false)}
}
async function loadTmdbMovieShelves(profileId){
 const host=document.querySelector('#tmdb-movie-shelves');if(!host)return;
 const shelves=[{kind:'popular',title:'Filmes populares'},{kind:'top_rated',title:'Filmes mais bem avaliados'}];
 for(const shelf of shelves){const section=document.createElement('section');section.className='shelf';section.hidden=true;host.appendChild(section);shelf.section=section}
 await Promise.all(shelves.map(async shelf=>{async function load(){if(!host.isConnected)return;try{
  const data=await takeMovieHomePreload(profileId,shelf.kind,'/tmdb-movies?kind='+shelf.kind);if(!host.isConnected)return;
  const movies=data.items,section=shelf.section,signature=movies.map(item=>item.url).join('|');
  if(signature===shelf.signature){if(!data.complete)setTimeout(load,4000);return}
  if(section.contains(document.activeElement)){setTimeout(load,4000);return}
  shelf.signature=signature;if(!movies.length){section.hidden=true;if(!data.complete)setTimeout(load,4000);return}section.hidden=false;
  section.innerHTML='<div class="shelf-head"><h2>'+esc(shelf.title)+'</h2></div><div class="carousel-wrap"><button class="carousel-arrow prev" aria-label="Rolar para a esquerda">&#8249;</button><div class="carousel">'+movies.map((item,i)=>card(item,String(i)).replace('data-card=', 'data-tmdb-card=')).join('')+'</div><button class="carousel-arrow next" aria-label="Rolar para a direita">&#8250;</button></div>';
  prepareCardRatings(section);
  const row=section.querySelector('.carousel');section.querySelector('.prev').onclick=()=>row.scrollBy({left:-700,behavior:'smooth'});section.querySelector('.next').onclick=()=>row.scrollBy({left:700,behavior:'smooth'});
  section.querySelectorAll('[data-tmdb-card]').forEach(button=>{button.onclick=()=>showDetails(movies[Number(button.dataset.tmdbCard)]);const title=button.querySelector('.card-title'),box=button.querySelector('.title-window');const measure=()=>{const distance=Math.max(0,title.scrollWidth-box.clientWidth);title.style.setProperty('--scroll-distance','-'+distance+'px');button.classList.toggle('has-overflow',distance>0)};button.addEventListener('mouseenter',measure);button.addEventListener('focus',measure)});
  if(!data.complete)setTimeout(load,4000);
 }catch(error){console.warn('Falha ao carregar uma lista TMDB.');if(host.isConnected)setTimeout(load,5000)}}await load()}));
}
async function loadLatestMovies(profileId,attempt=0){
 const host=document.querySelector('#latest-movies');if(!host)return;
 try{
  const pending=takeMovieHomePreload(profileId,'latest','/latest'),preload=movieHomePreload;
  if(preload&&preload.id===profileId&&preload.cachedLatest){const cached=await preload.cachedLatest;preload.cachedLatest=null;if(host.isConnected&&cached?.items?.length)paintLatestMovies(host,cached.items.filter(Boolean))}
  const data=await pending;if(!host.isConnected)return;
  if(!data.items.length){if(data.complete===false)setTimeout(()=>{if(host.isConnected)loadLatestMovies(profileId)},1500);return}
  try{localStorage.setItem('lumi:'+profileId+':latest-movies-cache',JSON.stringify({time:Date.now(),items:data.items.map(descriptor)}))}catch{}
  paintLatestMovies(host,data.items);
  if(data.items.length<10&&data.complete===false)setTimeout(()=>{if(host.isConnected)loadLatestMovies(profileId)},2000);
 }catch(error){console.warn('Não foi possível carregar os filmes recentes.');setTimeout(()=>{if(host.isConnected)loadLatestMovies(profileId,attempt+1)},Math.min(30000,3000*Math.pow(2,Math.min(attempt,3))))}
}
function paintLatestMovies(host,movies){
  if(!movies.length)return;const signature=movies.map(item=>item.url).join('|');if(host._latestSignature===signature)return;
  const focus=host.contains(document.activeElement),oldTitle=host.querySelector('.latest-content h2')?.textContent;clearInterval(host._latestTimer);host._latestSignature=signature;
  let current=Math.max(0,movies.findIndex(item=>item.name===oldTitle)),timer;
  host.innerHTML='<section class="latest-hero" aria-label="Filmes adicionados recentemente"><div class="latest-backdrop"></div><div class="latest-shade"></div><div class="latest-content"><span class="eyebrow">ADICIONADOS RECENTEMENTE</span><h2></h2><p></p><button class="primary latest-open">&#9654; Ver filme</button></div><img class="latest-poster" alt=""><button class="carousel-arrow prev latest-prev" aria-label="Filme anterior">&#8249;</button><button class="carousel-arrow next latest-next" aria-label="Próximo filme">&#8250;</button><div class="latest-dots" aria-label="Escolher destaque"></div></section>';
  const title=host.querySelector('h2'),subtitle=host.querySelector('p'),image=host.querySelector('.latest-poster'),backdrop=host.querySelector('.latest-backdrop');
  const dots=host.querySelector('.latest-dots');movies.forEach((movie,index)=>{const button=document.createElement('button');button.type='button';button.tabIndex=-1;button.setAttribute('aria-label','Exibir filme '+(index+1)+': '+movie.name);button.onclick=()=>{current=index;draw();schedule()};dots.appendChild(button)});
  function draw(){const movie=movies[current];title.textContent=movie.name;subtitle.textContent=movie.group;image.src=movie.logo||POSTER_FALLBACK;image.hidden=false;backdrop.style.backgroundImage=movie.logo?'linear-gradient(90deg, #090a0e 3%, transparent 90%), url('+JSON.stringify(movie.logo)+')':'';dots.querySelectorAll('button').forEach((button,index)=>{button.classList.toggle('active',index===current);button.setAttribute('aria-current',index===current?'true':'false')})}
  function move(delta){current=(current+delta+movies.length)%movies.length;draw()}
  function schedule(){clearInterval(timer);if(movies.length>1)timer=setInterval(()=>{if(!host.isConnected){clearInterval(timer);return}if(!host.matches(':hover')&&!host.contains(document.activeElement))move(1)},8000);host._latestTimer=timer}
  host.querySelector('.latest-open').onclick=()=>{clearInterval(timer);showDetails(movies[current])};host.querySelector('.latest-prev').onclick=()=>{move(-1);schedule()};host.querySelector('.latest-next').onclick=()=>{move(1);schedule()};draw();schedule();
  if(focus)host.querySelector('.latest-open').focus({preventScroll:true});
}
async function loadArea(){
 stopLive();const request=++areaLoad;const list=stored(areaTab);
 if(!list.length){areaItems=[];renderArea();return}
 try{const data=await api('/api/catalog/'+profile.id+'/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:list})});if(request!==areaLoad||category!=='area')return;areaItems=data.items.filter(Boolean);renderArea()}
 catch{if(request===areaLoad&&category==='area'){areaItems=[];renderArea('Não foi possível carregar seus itens.')}}
}
function renderArea(error=''){
 const labels={filmes:'Filmes',series:'Séries',tv:'Canais ao vivo'}, nav={filmes:'Filmes',series:'Séries',tv:'TV ao vivo',area:'Minha área'};
 let content='';
 if(areaType){const selected=areaItems.filter(x=>x.category===areaType);content='<div class="section-heading"><button class="ghost area-back" id="area-back">‹ Voltar</button><h2>'+labels[areaType]+'</h2><span class="muted">'+selected.length+' itens</span></div><div class="grid">'+selected.map(x=>card(x,String(areaItems.indexOf(x)))).join('')+'</div>'}
 else content=Object.entries(labels).map(([type,label])=>{const selected=areaItems.filter(x=>x.category===type);return '<section class="shelf"><div class="shelf-head"><h2>'+label+'</h2>'+(selected.length?'<button data-area-see="'+type+'">Ver mais <span>&#8250;</span></button>':'')+'</div>'+(selected.length?'<div class="carousel-wrap"><button class="carousel-arrow prev" data-area-scroll="'+type+'" data-dir="-1" aria-label="Rolar para a esquerda">&#8249;</button><div class="carousel" id="area-row-'+type+'">'+selected.slice(0,20).map(x=>card(x,String(areaItems.indexOf(x)))).join('')+'</div><button class="carousel-arrow next" data-area-scroll="'+type+'" data-dir="1" aria-label="Rolar para a direita">&#8250;</button></div>':'<p class="muted area-empty">'+(areaTab==='favoritos'?'Nenhum favorito nesta categoria.':'Nenhum conteúdo assistido nesta categoria.')+'</p>')+'</section>'}).join('');
 app.innerHTML='<div class="shell"><header><span class="logo">LUMI<span style="color:white">.</span></span><nav>'+Object.entries(nav).map(([k,v])=>'<button data-area-nav="'+k+'" class="'+(k==='area'?'active':'')+'">'+v+'</button>').join('')+'</nav><button class="profile-pill" id="switch-profile">'+(avatars[profile.avatar]||avatars[0])+' &nbsp;'+esc(profile.name)+'</button></header><section class="hero area-hero"><span class="eyebrow">SEU ESPAÇO</span><h1>Minha área</h1><p>Seus favoritos e o que você assistiu, em um só lugar.</p><div class="area-tabs" role="tablist"><button role="tab" aria-selected="'+(areaTab==='favoritos')+'" data-area-tab="favoritos">Favoritos</button><button role="tab" aria-selected="'+(areaTab==='historico')+'" data-area-tab="historico">Histórico</button></div></section><main class="content">'+(error?'<p class="error">'+esc(error)+'</p>':content)+'</main></div>';
 preparePosters();prepareCardRatings(app);
 document.querySelector('#switch-profile').onclick=showProfiles;
 document.querySelectorAll('[data-area-nav]').forEach(b=>b.onclick=async()=>{category=b.dataset.areaNav;group='';query='';areaType='';liveFavorites=category==='tv';await refresh();focusInitialLiveCategory()});
 document.querySelectorAll('[data-area-tab]').forEach(b=>b.onclick=()=>{areaTab=b.dataset.areaTab;areaType='';loadArea()});
 document.querySelectorAll('[data-area-see]').forEach(b=>b.onclick=()=>{areaType=b.dataset.areaSee;window.scrollTo(0,0);renderArea();window.scrollTo(0,0);const first=document.querySelector('.content .grid .card');if(first)first.focus({preventScroll:true})});
 document.querySelectorAll('[data-area-scroll]').forEach(b=>b.onclick=()=>document.querySelector('#area-row-'+b.dataset.areaScroll).scrollBy({left:Number(b.dataset.dir)*700,behavior:'smooth'}));
 const back=document.querySelector('#area-back');if(back)back.onclick=()=>{areaType='';renderArea()};
 document.querySelectorAll('[data-card]').forEach(b=>b.onclick=async()=>{const item=areaItems[Number(b.dataset.card)];if(item.category!=='tv'){showDetails(item);return}category='tv';liveFavorites=false;group=item.group;query=item.name;await refresh();const index=items.findIndex(x=>itemKey(x)===itemKey(item));if(index>=0)document.querySelector('[data-live="'+index+'"]')?.click()});
 document.querySelectorAll('.card').forEach(b=>{const title=b.querySelector('.card-title'),box=b.querySelector('.title-window');const measure=()=>{const d=Math.max(0,title.scrollWidth-box.clientWidth);title.style.setProperty('--scroll-distance','-'+d+'px');b.classList.toggle('has-overflow',d>0)};b.addEventListener('mouseenter',measure);b.addEventListener('focus',measure)});
}
function progressKey(item){let h=2166136261;for(const c of item.url){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return 'lumi-progress:'+profile.id+':'+(h>>>0)}
function streamId(item){try{return (new URL(item.url).pathname.split('/').pop().match(/^(\d+)(?:\.[^/]*)?$/)||[])[1]||''}catch{return ''}}
function playLive(item,video){
 stopLive();video.pause();video.removeAttribute('src');video.load();
 const message=document.querySelector('#live-placeholder');message.hidden=false;message.textContent='Carregando canal...';
 const showError=()=>{if(video.isConnected){message.hidden=false;message.textContent='Não foi possível reproduzir este canal.'}};
 video.onplaying=()=>{message.hidden=true;addHistory(item)};video.onerror=showError;
 if(/\.m3u8(?:\?|$)/i.test(item.url)&&video.canPlayType('application/vnd.apple.mpegurl')){video.src=item.url;video.play().catch(showError);return}
 if(!window.mpegts||!mpegts.isSupported()||!streamId(item)){showError();return}
 livePlayer=mpegts.createPlayer({type:'mpegts',isLive:true,url:'/api/live/'+encodeURIComponent(profile.id)+'/'+streamId(item)},{enableWorker:false});
 livePlayer.on(mpegts.Events.ERROR,showError);livePlayer.attachMediaElement(video);livePlayer.load();livePlayer.play().catch(showError);
}
const liveEpgCache=new Map(),liveEpgQueue=[];let liveEpgActive=0,liveGuideObserver=null,liveGuideTimer=null;
function liveGuideRow(item,index){return '<div class="live-guide-row"><button class="live-channel" data-live="'+index+'"><img src="'+esc(item.logo)+'" alt="" loading="lazy" referrerpolicy="no-referrer"><span>'+esc(item.name)+'</span></button><div class="live-guide-track" data-guide-index="'+index+'"><span class="live-guide-empty">Carregando programação...</span></div></div>'}
function liveEpg(item){
 const id=streamId(item),profileId=profile.id,key=profileId+':'+id;if(!id)return Promise.resolve([]);
 const cached=liveEpgCache.get(key);if(cached&&Date.now()-cached.time<300000)return cached.promise;
 const promise=new Promise((resolve,reject)=>{liveEpgQueue.push({id,profileId,resolve,reject});pumpLiveEpg()});
 liveEpgCache.set(key,{time:Date.now(),promise});promise.catch(()=>liveEpgCache.delete(key));return promise;
}
function pumpLiveEpg(){while(liveEpgActive<4&&liveEpgQueue.length){const job=liveEpgQueue.shift();liveEpgActive++;api('/api/provider/'+encodeURIComponent(job.profileId)+'/epg?'+new URLSearchParams({id:job.id})).then(data=>job.resolve(Array.isArray(data.events)?data.events:[])).catch(job.reject).finally(()=>{liveEpgActive--;pumpLiveEpg()})}}
function guideTime(value){return new Date(value*1000).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
function drawGuideTrack(track,events,start){
 const duration=3*3600,end=start+duration,now=Date.now()/1000;
 const programs=events.filter(e=>Number.isFinite(e.start)&&Number.isFinite(e.end)&&e.end>e.start&&e.end>start&&e.start<end);
 track.innerHTML=programs.length?programs.map(e=>{const left=(Math.max(e.start,start)-start)/duration*100,width=(Math.min(e.end,end)-Math.max(e.start,start))/duration*100;return '<div class="live-guide-program" style="left:'+left+'%;width:'+width+'%"><strong>'+esc(e.title||'Programa sem título')+'</strong><small>'+esc(guideTime(e.start))+' – '+esc(guideTime(e.end))+'</small></div>'}).join(''):'<span class="live-guide-empty">Programação indisponível</span>';
 if(now>=start&&now<=end)track.insertAdjacentHTML('beforeend','<span class="live-now-line" style="left:'+((now-start)/duration*100)+'%"></span>');
}
function setupLiveGuide(){
 if(liveGuideObserver)liveGuideObserver.disconnect();clearInterval(liveGuideTimer);
 const guide=document.querySelector('.live-guide'),hours=document.querySelector('.live-guide-hours'),scroll=document.querySelector('.live-guide-scroll');if(!guide)return;
 let start=Math.floor(Date.now()/1800000)*1800-1800;
 function drawHours(){hours.innerHTML=Array.from({length:6},(_,i)=>'<span>'+esc(guideTime(start+i*1800))+'</span>').join('');const clock=document.querySelector('.live-clock');if(clock)clock.textContent='Agora · '+guideTime(Date.now()/1000)}
 function load(track){if(track.dataset.loading)return;track.dataset.loading='1';const item=items[Number(track.dataset.guideIndex)];if(!item)return;liveEpg(item).then(events=>{if(track.isConnected){track._events=events;drawGuideTrack(track,events,start)}}).catch(()=>{if(track.isConnected)track.innerHTML='<span class="live-guide-empty">Programação indisponível</span>'})}
 drawHours();const tracks=guide.querySelectorAll('.live-guide-track');
 if('IntersectionObserver' in window){liveGuideObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){liveGuideObserver.unobserve(entry.target);load(entry.target)}}),{root:scroll,rootMargin:'200px'});tracks.forEach(track=>liveGuideObserver.observe(track))}else tracks.forEach(load);
 liveGuideTimer=setInterval(()=>{if(!guide.isConnected){clearInterval(liveGuideTimer);return}start=Math.floor(Date.now()/1800000)*1800-1800;drawHours();tracks.forEach(track=>{if(track._events)drawGuideTrack(track,track._events,start)})},60000);
}
async function loadEpg(item){
 const container=document.querySelector('#epg-content');if(!container)return;container.innerHTML='<p class="muted">Carregando programação...</p>';
 try{const events=await liveEpg(item);if(!container.isConnected||items[selectedLive]!==item)return;const now=Date.now()/1000,current=events.find(e=>e.start&&e.end&&e.start<=now&&e.end>now)||events.find(e=>e.now);
  container.innerHTML=current?'<p class="live-now-time">'+esc(current.start?guideTime(current.start):'--:--')+' – '+esc(current.end?guideTime(current.end):'--:--')+' · AGORA</p><h3>'+esc(current.title||'Programa sem título')+'</h3>'+(current.description?'<p class="live-now-description">'+esc(current.description)+'</p>':'<p class="muted">Descrição indisponível.</p>'):'<p class="muted">Programação atual indisponível para este canal.</p>';
 }catch{if(container.isConnected&&items[selectedLive]===item)container.innerHTML='<p class="muted">Não foi possível carregar a programação.</p>'}
}
function showDetails(item){
 if(item.category==='series' && item.seriesKey){showSeries(item);return}
 const key=progressKey(item),saved=Number(localStorage.getItem(key))||0;
 const m=modal('<div class="modal detail-modal"><div class="detail-art" style="background-image:linear-gradient(0deg,#1b1c24,transparent),url(&quot;'+esc(item.logo)+'&quot;)"><button class="close-detail" data-close aria-label="Fechar">&#10005;</button></div><div class="detail-body"><span class="eyebrow">'+esc(item.group)+'</span><h2>'+esc(item.name)+'</h2><div class="detail-metadata"><p class="notice">Carregando informações...</p></div><div class="detail-cast"></div><div class="detail-actions"><button class="primary" id="start-video">&#9654; '+(saved>5?'Continuar assistindo':'Iniciar')+'</button><button class="secondary favorite-button" type="button"></button>'+(saved>5?'<button class="secondary" id="restart-video">Assistir desde o início</button>':'')+'</div><div class="detail-player" hidden><video controls playsinline></video><p class="notice">A reprodução depende do formato e da disponibilidade do servidor.</p></div></div></div>');
 bindFavorite(m.querySelector('.favorite-button'),item._series||item);
 loadCast(item._series||item,m.querySelector('.detail-cast'));
 const metadata=m.querySelector('.detail-metadata');
 const params=new URLSearchParams({id:streamId(item),type:item.category,name:item.name});
 api('/api/provider/'+profile.id+'/details?'+params).then(({details})=>{
  if(!metadata.isConnected)return;
  if(!details){metadata.innerHTML='<p class="notice">Informações não disponíveis para este título.</p>';return}
  metadata.innerHTML='<p class="notice">'+esc(details.plot||'Sinopse não disponível.')+'</p>'+(details.kind==='series'?'<p class="metadata-note">Informações da série</p>':'')+(details.cast?'<p class="metadata-line"><strong>Elenco:</strong> '+esc(details.cast)+'</p>':'')+(details.director?'<p class="metadata-line"><strong>Direção:</strong> '+esc(details.director)+'</p>':'')+(details.genre?'<p class="metadata-line"><strong>Gênero:</strong> '+esc(details.genre)+'</p>':'');
 }).catch(()=>{if(metadata.isConnected)metadata.innerHTML='<p class="notice">Não foi possível carregar as informações.</p>'});
 const video=m.querySelector('video');function start(at){m.querySelector('.detail-player').hidden=false;video.src=item.url;video.addEventListener('loadedmetadata',()=>{if(at>0&&Number.isFinite(video.duration)&&at<video.duration-5)video.currentTime=at},{once:true});video.play().catch(()=>{});}
 m.querySelector('#start-video').onclick=()=>start(saved);const restart=m.querySelector('#restart-video');if(restart)restart.onclick=()=>{localStorage.removeItem(key);start(0)};
 video.addEventListener('playing',()=>addHistory(item._series||item));video.addEventListener('timeupdate',()=>{if(video.currentTime>0)localStorage.setItem(key,String(video.currentTime))});video.addEventListener('ended',()=>localStorage.removeItem(key));
}
async function showSeries(item){
 const m=modal('<div class="modal detail-modal series-modal"><div class="detail-art" style="background-image:linear-gradient(0deg,#1b1c24,transparent),url(&quot;'+esc(item.logo)+'&quot;)"><button class="close-detail" data-close aria-label="Fechar">&#10005;</button></div><div class="detail-body"><span class="eyebrow">SÉRIE</span><h2>'+esc(item.name)+'</h2><button class="secondary favorite-button" type="button"></button><div class="series-metadata"><p class="notice">Carregando informações...</p></div><div class="series-cast"></div><div class="series-episodes"><p class="notice">Carregando episódios...</p></div></div></div>');
 bindFavorite(m.querySelector('.favorite-button'),item);
 loadCast(item,m.querySelector('.series-cast'));
 const info=m.querySelector('.series-metadata'), list=m.querySelector('.series-episodes');
 const params=new URLSearchParams({id:streamId(item),type:'series',name:item.name});
 api('/api/provider/'+profile.id+'/details?'+params).then(({details})=>{
  if(!info.isConnected)return;
  if(!details){info.innerHTML='<p class="notice">Informações da série indisponíveis.</p>';return}
  info.innerHTML='<p class="notice">'+esc(details.plot||'Sinopse não disponível.')+'</p>'+(details.cast?'<p class="metadata-line"><strong>Elenco:</strong> '+esc(details.cast)+'</p>':'')+(details.genre?'<p class="metadata-line"><strong>Gênero:</strong> '+esc(details.genre)+'</p>':'');
 }).catch(()=>{if(info.isConnected)info.innerHTML='<p class="notice">Não foi possível carregar as informações da série.</p>'});
 try{
  const {episodes}=await api('/api/catalog/'+profile.id+'/episodes?'+new URLSearchParams({key:item.seriesKey}));
  if(!list.isConnected)return;
  if(!episodes.length){list.innerHTML='<p class="notice">Nenhum episódio encontrado.</p>';return}
  const seasons=[...new Set(episodes.map(e=>e.season))].sort((a,b)=>a-b);
  list.innerHTML='<div class="season-heading"><h3>Episódios</h3><label><span class="sr-only">Temporada</span><select class="season-select">'+seasons.map(n=>'<option value="'+n+'">Temporada '+n+'</option>').join('')+'</select></label></div><div class="episode-list"></div>';
  const select=list.querySelector('select'), content=list.querySelector('.episode-list');
  function draw(){const selected=Number(select.value);content.innerHTML=episodes.map((e,i)=>e.season===selected?'<button class="episode-item" data-episode="'+i+'"><span class="episode-number">'+e.episode+'</span><span class="episode-info"><strong>Episódio '+e.episode+(e.episodeTitle?' · '+esc(e.episodeTitle):'')+'</strong><small>Temporada '+e.season+'</small></span><span class="episode-play">&#9654;</span></button>':'').join('');content.querySelectorAll('[data-episode]').forEach(button=>button.onclick=()=>{m.remove();showDetails({...episodes[Number(button.dataset.episode)],_series:item})})}
  select.onchange=draw;draw();
 }catch{if(list.isConnected)list.innerHTML='<p class="notice">Não foi possível carregar os episódios.</p>'}
}
showProfiles({startup:true}).catch(e=>app.textContent=e.message);
