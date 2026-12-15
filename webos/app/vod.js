let vodState=null;
let vodStack=[];
let vodRequest=0;
let vodOriginScroll=0;
let vodOriginKey='';
let vodOriginShelf='',vodReturning=false;

function showDetails(item,originShelf=''){
 if(vodState)vodStack.push(vodState.item);else {vodStack=[];vodOriginScroll=window.scrollY;vodOriginKey=itemKey(item);vodOriginShelf=originShelf;++catalogRefreshRun}
 openVod(item);
}
async function leaveVod(){
 const overlay=document.querySelector('.overlay');if(overlay){overlay.remove();return}
 if(document.querySelector('.trailer-overlay')){document.querySelector('.trailer-overlay').remove();return}
 if(!vodState)return;
 if(vodStack.length){openVod(vodStack.pop());return}
 const originCategory=category,originProfile=profile?.id,originScroll=vodOriginScroll,originKey=vodOriginKey,originShelf=vodOriginShelf;
 vodReturning=true;vodState=null;vodRequest++;++catalogRefreshRun;let interacted=false;const onInteraction=()=>{interacted=true};window.addEventListener('keydown',onInteraction,{once:true});window.addEventListener('pointerdown',onInteraction,{once:true});
 try{
  if(originCategory!=='area'&&originProfile){try{const data=await api('/api/catalog/'+encodeURIComponent(originProfile)+'/groups');if(profile?.id===originProfile&&category===originCategory){groups=data.groups;catalogComplete=!!data.complete}}catch{}}
  if(profile?.id!==originProfile||category!==originCategory||vodState)return;
  homeLoadTasks=[];const loaded=await refresh();if(loaded===false)return;const tasks=homeLoadTasks.slice();if(tasks.length)await Promise.race([Promise.allSettled(tasks),new Promise(resolve=>setTimeout(resolve,4000))]);
  if(interacted||profile?.id!==originProfile||category!==originCategory||vodState)return;
  window.scrollTo(0,originScroll);const source=originShelf==='continue'?document.querySelector('#continue-watching'):document;const matches=source?[...source.querySelectorAll('[data-item-key]')].filter(x=>x.dataset.itemKey===originKey):[];const target=matches.sort((a,b)=>Math.abs(a.getBoundingClientRect().top)-Math.abs(b.getBoundingClientRect().top))[0];if(target){target.focus({preventScroll:true});const rect=target.getBoundingClientRect();if(rect.top<90||rect.bottom>innerHeight-20)target.scrollIntoView({block:'nearest',inline:'nearest'})}
 }finally{vodReturning=false;window.removeEventListener('keydown',onInteraction);window.removeEventListener('pointerdown',onInteraction)}
}
document.addEventListener('keydown',event=>{
 if(!vodState)return;
 if(!['Escape','Backspace','BrowserBack'].includes(event.key)&&![461,10009].includes(event.keyCode))return;
 if(event.key==='Backspace'&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;
 event.preventDefault();leaveVod();
});
function vodCarousel(title,items,renderItem,kind){
 if(!items.length)return '';
 return '<section class="vod-section"><h2>'+esc(title)+'</h2><div class="vod-carousel"><button class="vod-arrow vod-prev" type="button" data-vod-scroll="'+kind+'" data-dir="-1" aria-label="Ver itens anteriores">&#8249;</button><div class="vod-row" data-vod-row="'+kind+'">'+items.map(renderItem).join('')+'</div><button class="vod-arrow vod-next" type="button" data-vod-scroll="'+kind+'" data-dir="1" aria-label="Ver próximos itens">&#8250;</button></div></section>';
}
function bindVodRows(root){root.querySelectorAll('[data-vod-scroll]').forEach(button=>button.onclick=()=>{const row=root.querySelector('[data-vod-row="'+button.dataset.vodScroll+'"]');row.scrollBy({left:Number(button.dataset.dir)*Math.max(250,row.clientWidth*.8),behavior:'smooth'})})}
function openVod(item){
 stopLive();const id=++vodRequest;vodState={item,selected:item,episodes:[],info:null};
 app.innerHTML='<main class="vod-page"><div class="vod-background"></div><div class="vod-shell"><div class="vod-top"><button class="vod-back" id="vod-back">&#8249; Voltar</button><span class="logo">LUMI<span>.</span></span></div><section class="vod-player"><video controls playsinline preload="metadata"></video><div class="vod-player-placeholder">Escolha iniciar para assistir</div></section><section class="vod-summary"><span class="eyebrow">'+(item.category==='series'?'SÉRIE':'FILME')+'</span><h1>'+esc(item.name)+'</h1><p class="vod-episode-label"></p><div class="vod-meta"></div><p class="vod-plot notice">Carregando informações...</p><div class="vod-buttons"><button class="primary vod-start">&#9654; Iniciar</button><button class="secondary vod-restart" hidden>Assistir desde o início</button><button class="secondary vod-favorite"></button></div><p class="vod-error error" role="alert"></p></section><div class="vod-episodes"></div><div class="vod-cast"></div><div class="vod-videos"></div><div class="vod-related"></div><div class="tmdb-credit"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></div></div></main>';
 window.scrollTo(0,0);document.querySelector('#vod-back').onclick=leaveVod;bindFavorite(document.querySelector('.vod-favorite'),item);
 const playerBox=document.querySelector('.vod-player');
 const playIcon='<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M8 4v24l19-12z"/></svg>',pauseIcon='<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M7 5h6v22H7zm12 0h6v22h-6z"/></svg>';
 const backIcon='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 10V4L2 10l6 6v-5c4-4 11-3 14 1a10 10 0 0 1-1 13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><text x="11" y="22" fill="currentColor" font-size="9" font-family="Arial" font-weight="bold">10</text></svg>';
 const forwardIcon='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M24 10V4l6 6-6 6v-5c-4-4-11-3-14 1a10 10 0 0 0 1 13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><text x="11" y="22" fill="currentColor" font-size="9" font-family="Arial" font-weight="bold">10</text></svg>';
 playerBox.insertAdjacentHTML('beforeend','<button type="button" class="tv-player-play" aria-label="Reproduzir em tela cheia"><span>'+playIcon+'</span><strong>Reproduzir em tela cheia</strong></button><button type="button" class="tv-player-surface" aria-label="Abrir player em tela cheia" hidden></button><div class="tv-fullscreen-controls"><div class="tv-player-heading"><button type="button" class="tv-fullscreen-exit" aria-label="Sair da tela cheia"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Voltar</span></button></div><div class="tv-progress-row"><input class="tv-progress" type="range" min="0" max="0" value="0" step="10" aria-label="Progresso do vídeo" disabled><span class="tv-time-current">0:00</span><span class="tv-time-divider"> / </span><span class="tv-time-duration">--:--</span></div><div class="tv-player-actions"><button type="button" class="tv-video-back" aria-label="Retroceder 10 segundos">'+backIcon+'</button><button type="button" class="tv-video-toggle" aria-label="Pausar">'+pauseIcon+'</button><button type="button" class="tv-video-forward" aria-label="Avançar 10 segundos">'+forwardIcon+'</button><div class="tv-player-title">'+esc(item.name)+'</div></div><p class="tv-player-error" role="alert"></p></div>');
 const video=document.querySelector('.vod-player video');
 video.removeAttribute('controls');video.tabIndex=-1;
 function updateButtons(){const selected=vodState.selected,saved=Number(localStorage.getItem(progressKey(selected)))||0;document.querySelector('.vod-start').innerHTML='&#9654; '+(saved>5?'Continuar assistindo':'Iniciar');document.querySelector('.vod-restart').hidden=!(saved>5)}
 function play(reset){const selected=vodState.selected,storageKey=progressKey(selected),at=reset?0:Number(localStorage.getItem(storageKey))||0;let lastSave=0;if(reset){localStorage.removeItem(storageKey);removeContinueProgress(item)}document.querySelector('.vod-error').textContent='';playerBox.querySelector('.tv-player-error').textContent='';document.querySelector('.vod-player-placeholder').hidden=true;playerBox.querySelector('.tv-player-play').hidden=true;video.src=selected.url;video.onloadedmetadata=()=>{if(at&&Number.isFinite(video.duration)&&at<video.duration-5)video.currentTime=at};video.onplaying=()=>{addHistory(item);if(item.seriesKey)localStorage.setItem('lumi:last:'+profile.id+':'+item.seriesKey,streamId(selected))};video.ontimeupdate=()=>{if(video.currentTime>0&&Date.now()-lastSave>2000){lastSave=Date.now();localStorage.setItem(storageKey,String(video.currentTime));saveContinueProgress(item,selected,video.currentTime,video.duration)}};video.onended=()=>{localStorage.removeItem(storageKey);removeContinueProgress(item)};video.onerror=()=>{document.querySelector('.vod-error').textContent='Não foi possível reproduzir este vídeo.';playerBox.querySelector('.tv-player-error').textContent='Não foi possível reproduzir este vídeo.';showControls()};video.play().catch(()=>{document.querySelector('.vod-error').textContent='Não foi possível iniciar a reprodução.';playerBox.querySelector('.tv-player-error').textContent='Não foi possível iniciar a reprodução.';showControls()});video.scrollIntoView({behavior:'smooth',block:'start'})}
 const playerSurface=playerBox.querySelector('.tv-player-surface'),exitButton=playerBox.querySelector('.tv-fullscreen-exit'),playCover=playerBox.querySelector('.tv-player-play');
 const controls=playerBox.querySelector('.tv-fullscreen-controls'),progress=playerBox.querySelector('.tv-progress'),toggle=playerBox.querySelector('.tv-video-toggle');let controlsTimer;
 function showControls(){controls.classList.remove('controls-hidden');clearTimeout(controlsTimer);if(!video.paused)controlsTimer=setTimeout(()=>{if(playerBox.isConnected&&!video.paused)controls.classList.add('controls-hidden')},5000)}
 window.lumiPlayerReveal=function(){if(playerBox.isConnected&&playerBox.classList.contains('is-tv-fullscreen'))showControls()};
 function formatTime(value){if(!Number.isFinite(value)||value<0)return '--:--';const n=Math.floor(value),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=String(n%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+s:m+':'+s}
 function syncPlayer(){const duration=Number.isFinite(video.duration)&&video.duration>0?video.duration:0;progress.disabled=!duration;progress.max=String(duration);progress.value=String(Math.min(video.currentTime||0,duration));progress.style.setProperty('--progress',duration?(video.currentTime/duration*100)+'%':'0%');progress.setAttribute('aria-valuetext',formatTime(video.currentTime)+' de '+formatTime(duration));playerBox.querySelector('.tv-time-current').textContent=formatTime(video.currentTime||0);playerBox.querySelector('.tv-time-duration').textContent=formatTime(duration||NaN);toggle.innerHTML=video.paused?playIcon:pauseIcon;toggle.setAttribute('aria-label',video.paused?'Reproduzir':'Pausar')}
 ['timeupdate','durationchange','loadedmetadata','play','pause','ended'].forEach(event=>video.addEventListener(event,()=>{syncPlayer();if(event==='play'||event==='pause'||event==='ended')showControls()}));
 progress.addEventListener('input',()=>{if(Number.isFinite(video.duration))video.currentTime=Number(progress.value);syncPlayer();showControls()});
 function enterFullscreen(){playerSurface.hidden=true;playerBox.classList.add('is-tv-fullscreen');syncPlayer();showControls();toggle.focus({preventScroll:true})}
 document.querySelector('.vod-start').onclick=()=>{play(false);enterFullscreen()};document.querySelector('.vod-restart').onclick=()=>{play(true);enterFullscreen()};
 playerSurface.onclick=()=>enterFullscreen();
 playCover.onclick=()=>{if(document.querySelector('.vod-start').disabled)return;play(false);enterFullscreen()};
 video.onclick=()=>{if(!playerBox.classList.contains('is-tv-fullscreen'))playerSurface.click()};
 video.addEventListener('keydown',event=>{if((event.key==='Enter'||event.keyCode===13)&&!playerBox.classList.contains('is-tv-fullscreen')){event.preventDefault();playerSurface.click()}});
 exitButton.onclick=()=>{playerBox.classList.remove('is-tv-fullscreen');playerSurface.hidden=false;playerSurface.focus()};
 toggle.onclick=()=>{if(video.paused)video.play().catch(()=>{});else video.pause();showControls()};
 playerBox.querySelector('.tv-video-back').onclick=()=>{video.currentTime=Math.max(0,video.currentTime-10);showControls()};
 playerBox.querySelector('.tv-video-forward').onclick=()=>{if(Number.isFinite(video.duration))video.currentTime=Math.min(video.duration,video.currentTime+10);showControls()};
 playerBox.addEventListener('pointermove',()=>{if(playerBox.classList.contains('is-tv-fullscreen'))showControls()});
 playCover.focus({preventScroll:true});
 if(item.category==='series'&&item.seriesKey){
  const target=document.querySelector('.vod-episodes');target.innerHTML='<p class="notice">Carregando episódios...</p>';document.querySelector('.vod-start').disabled=true;
  api('/api/catalog/'+profile.id+'/episodes?'+new URLSearchParams({key:item.seriesKey})).then(({episodes})=>{if(id!==vodRequest)return;vodState.episodes=episodes;if(!episodes.length){target.innerHTML='<p class="notice">Episódios indisponíveis.</p>';return}const last=localStorage.getItem('lumi:last:'+profile.id+':'+item.seriesKey);vodState.selected=episodes.find(e=>streamId(e)===last)||episodes[0];document.querySelector('.vod-start').disabled=false;updateButtons();drawEpisodes();loadVodInfo(id)}).catch(()=>{if(id===vodRequest)target.innerHTML='<p class="notice">Não foi possível carregar os episódios.</p>'});
 }else {updateButtons();loadVodInfo(id)}
}
function drawEpisodes(){
 const target=document.querySelector('.vod-episodes'),episodes=vodState.episodes,current=vodState.selected;
 const seasons=[...new Set(episodes.map(e=>e.season))].sort((a,b)=>a-b);
 target.innerHTML='<div class="season-heading"><h2>Temporadas e episódios</h2><label><span class="sr-only">Temporada</span><select class="season-select">'+seasons.map(n=>'<option value="'+n+'" '+(n===current.season?'selected':'')+'>Temporada '+n+'</option>').join('')+'</select></label></div><div class="episode-list"></div>';
 const select=target.querySelector('select'),list=target.querySelector('.episode-list');
 const state=vodState;state.seasonMetadata=state.seasonMetadata||new Map();state.seasonPending=state.seasonPending||new Set();
 const draw=()=>{const season=Number(select.value),metadata=state.seasonMetadata.get(season);
  list.innerHTML=episodes.map((e,i)=>{if(e.season!==season)return '';const details=metadata?.find(x=>x.episode===e.episode);const title=details?.name||e.episodeTitle;const summary=details?.overview||(metadata?'Sinopse indisponível.':'Carregando sinopse...');return '<button class="episode-item '+(e===state.selected?'selected':'')+'" data-episode="'+i+'"><span class="episode-number">'+e.episode+'</span>'+(details?.still?'<img class="episode-still" src="'+esc(details.still)+'" alt="" loading="lazy">':'')+'<span class="episode-info"><strong>Episódio '+e.episode+(title?' · '+esc(title):'')+'</strong><small>Temporada '+e.season+(details?.overviewLanguage==='en-US'?' · Sinopse em inglês':'')+'</small><span class="episode-summary">'+esc(summary)+'</span></span><span class="episode-play">&#9654;</span></button>'}).join('');
  list.querySelectorAll('[data-episode]').forEach(button=>button.onclick=()=>{const video=document.querySelector('.vod-player video');video.pause();video.removeAttribute('src');video.load();document.querySelector('.vod-player-placeholder').hidden=false;document.querySelector('.tv-player-play').hidden=false;document.querySelector('.tv-player-surface').hidden=true;state.selected=episodes[Number(button.dataset.episode)];document.querySelector('.vod-start').innerHTML='&#9654; '+((Number(localStorage.getItem(progressKey(state.selected)))||0)>5?'Continuar assistindo':'Iniciar');document.querySelector('.vod-restart').hidden=!((Number(localStorage.getItem(progressKey(state.selected)))||0)>5);draw();loadVodInfo(vodRequest)});
  if(!metadata&&!state.seasonPending.has(season)){state.seasonPending.add(season);const item=state.item,params=new URLSearchParams({id:streamId(item),name:item.name,group:item.group,season:String(season)});api('/api/provider/'+profile.id+'/season?'+params).then(data=>{state.seasonMetadata.set(season,data.episodes||[]);if(vodState===state&&list.isConnected&&Number(select.value)===season)draw()}).catch(()=>{state.seasonMetadata.set(season,[]);if(vodState===state&&list.isConnected&&Number(select.value)===season)draw()}).finally(()=>state.seasonPending.delete(season))}
 };select.onchange=draw;draw();
}
function vodMetadataKey(item,selected){return JSON.stringify([item.category,streamId(item),item.seriesKey||'',item.name,selected.season??null,selected.episode??null])}
function readVodMetadata(key){try{const all=JSON.parse(localStorage.getItem('lumi:'+profile.id+':tmdb-metadata')||'[]'),entry=Array.isArray(all)&&all.find(x=>x.key===key&&Date.now()-x.time<7*86400000);return entry?.details||null}catch{return null}}
function saveVodMetadata(key,details){try{const storage='lumi:'+profile.id+':tmdb-metadata',old=JSON.parse(localStorage.getItem(storage)||'[]'),all=Array.isArray(old)?old:[];localStorage.setItem(storage,JSON.stringify([{key,time:Date.now(),details},...all.filter(x=>x.key!==key)].slice(0,30)))}catch{}}
function applyVodMetadata(pageId,state,selected,source,result){
 if(pageId!==vodRequest||vodState!==state||state.selected!==selected)return;
 const d=result?.details||{};state.info=d;
 const label=document.querySelector('.vod-episode-label'),ep=d.episode;if(ep?.name&&Number.isInteger(selected.episode))label.textContent='Temporada '+selected.season+' · Episódio '+selected.episode+' — '+ep.name;
 const plot=ep?.overview||source?.plot||d.overview||'Sinopse indisponível.',english=ep?.overview?ep.overviewLanguage==='en-US':!source?.plot&&d.overviewLanguage==='en-US';
 document.querySelector('.vod-plot').textContent=(english?'Sinopse em inglês: ':'')+plot;
 const meta=[d.year||source?.year?.slice(0,4),d.runtime?d.runtime+' min':'',d.rating?'\u2b50 '+Number(d.rating).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+(d.voteCount!=null?' \u00b7 '+Number(d.voteCount).toLocaleString('pt-BR')+' '+(d.voteCount===1?'avaliação':'avaliações'):''):''].filter(Boolean).join('  ·  ');
 document.querySelector('.vod-meta').innerHTML='<span>'+esc(meta)+'</span>'+(d.genre||source?.genre?'<p><strong>Gênero:</strong> '+esc(d.genre||source.genre)+'</p>':'')+(d.directors||source?.director?'<p><strong>Direção:</strong> '+esc(d.directors||source.director)+'</p>':'');
 if(d.backdrop)document.querySelector('.vod-background').style.backgroundImage='linear-gradient(180deg,rgba(9,10,14,.58),#090a0e 90%),url("'+d.backdrop+'")';
 const focus=document.activeElement,attr=focus?.hasAttribute('data-person')?'data-person':focus?.hasAttribute('data-trailer')?'data-trailer':focus?.hasAttribute('data-related')?'data-related':'',value=attr?focus.getAttribute(attr):'';
 drawVodExtras(d,result?.related||[]);if(attr)document.querySelector('['+attr+'="'+value+'"]')?.focus({preventScroll:true});
}
async function loadVodInfo(pageId){
 const state=vodState,item=state.item,selected=state.selected;const params=new URLSearchParams({id:streamId(item),type:item.category,name:item.name,group:item.group});
 if(Number.isInteger(selected.season)&&Number.isInteger(selected.episode)){params.set('season',selected.season);params.set('episode',selected.episode)}
 const label=document.querySelector('.vod-episode-label');label.textContent=Number.isInteger(selected.season)?'Temporada '+selected.season+' · Episódio '+selected.episode+(selected.episodeTitle?' — '+selected.episodeTitle:''):'';
 const metadataKey=vodMetadataKey(item,selected),cached=readVodMetadata(metadataKey);if(cached)applyVodMetadata(pageId,state,selected,null,{details:cached,related:[]});
 try{
  const nativeParams=new URLSearchParams({id:streamId(item),type:item.category,name:item.name});
  const nativePromise=api('/api/provider/'+profile.id+'/details?'+nativeParams);
  nativePromise.then(({details})=>{if(pageId!==vodRequest||vodState!==state||state.selected!==selected||!details||cached)return;if(details.plot)document.querySelector('.vod-plot').textContent=details.plot;document.querySelector('.vod-meta').innerHTML=(details.year?'<span>'+esc(details.year.slice(0,4))+'</span>':'')+(details.genre?'<p><strong>Gênero:</strong> '+esc(details.genre)+'</p>':'')+(details.director?'<p><strong>Direção:</strong> '+esc(details.director)+'</p>':'')}).catch(()=>{});
  const getFull=async()=>{let lastError,partial=null;for(let attempt=0;attempt<3;attempt++){if(pageId!==vodRequest||vodState!==state||state.selected!==selected)return null;try{const value=await api('/api/provider/'+profile.id+'/full?'+params);if(value?.details&&!value.details.incomplete)return value;if(value?.details)partial=value;lastError=null}catch(error){lastError=error}if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))}if(partial)return partial;if(lastError)throw lastError;return null};
  const [native,full]=await Promise.allSettled([nativePromise,getFull()]);
  if(pageId!==vodRequest||vodState!==state||state.selected!==selected)return;
  const source=native.status==='fulfilled'?native.value.details:null,result=full.status==='fulfilled'?full.value:null;
  if(result?.details){if(result.details.incomplete&&cached){const partial=result.details;result.details={...cached,...partial,overview:partial.overview||cached.overview,backdrop:partial.backdrop||cached.backdrop,cast:partial.cast?.length?partial.cast:cached.cast,videos:partial.videos?.length?partial.videos:cached.videos}}else if(!result.details.incomplete)saveVodMetadata(metadataKey,result.details);applyVodMetadata(pageId,state,selected,source,result)}else if(!cached)applyVodMetadata(pageId,state,selected,source,null);
 }catch{if(pageId===vodRequest&&vodState===state)document.querySelector('.vod-plot').textContent='Informações indisponíveis.'}
}
function drawVodExtras(info,related){
 const cast=info.cast||[],videos=info.videos||[];
 const castRoot=document.querySelector('.vod-cast');castRoot.innerHTML=vodCarousel('Elenco',cast,(a,i)=>'<button class="vod-actor" data-person="'+i+'">'+(a.photo?'<img src="'+esc(a.photo)+'" alt="" loading="lazy">':'<span class="cast-placeholder">&#9786;</span>')+'<strong>'+esc(a.name)+'</strong><small>'+esc(a.character)+'</small></button>','cast');
 castRoot.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>openPerson(cast[Number(b.dataset.person)]));bindVodRows(castRoot);
 const videoRoot=document.querySelector('.vod-videos');videoRoot.innerHTML=vodCarousel('Trailers e conteúdos adicionais',videos,(v,i)=>'<button class="vod-trailer" data-trailer="'+i+'"><img src="https://i.ytimg.com/vi/'+esc(v.key)+'/mqdefault.jpg" alt="" loading="lazy"><span>&#9654;</span><strong>'+esc(v.name)+'</strong><small>'+esc(v.type)+'</small></button>','trailers');
 videoRoot.querySelectorAll('[data-trailer]').forEach(b=>b.onclick=()=>openTrailer(videos[Number(b.dataset.trailer)]));bindVodRows(videoRoot);
 const relatedRoot=document.querySelector('.vod-related');relatedRoot.innerHTML=vodCarousel('Conteúdos relacionados',related,(x,i)=>'<button class="vod-related-card" data-related="'+i+'"><img src="'+esc(x.logo||POSTER_FALLBACK)+'" alt="" loading="lazy" referrerpolicy="no-referrer"><strong>'+esc(x.name)+'</strong></button>','related');
 relatedRoot.querySelectorAll('[data-related]').forEach(b=>b.onclick=()=>showDetails(related[Number(b.dataset.related)]));bindVodRows(relatedRoot);
}
async function openPerson(actor){
 const m=modal('<div class="modal person-modal"><div class="actions"><button class="ghost" data-close>✕ Fechar</button></div><div class="person-header">'+(actor.photo?'<img src="'+esc(actor.photo)+'" alt="">':'')+'<div><span class="eyebrow">ELENCO</span><h2>'+esc(actor.name)+'</h2><p class="person-meta notice">Carregando informações...</p></div></div><p class="person-bio notice"></p></div>');
 try{const data=await api('/api/provider/'+profile.id+'/person?'+new URLSearchParams({person:actor.id}));if(!m.isConnected)return;const p=data.person;m.querySelector('.person-meta').textContent=[p?.birthday,p?.birthplace,p?.biography&&p.biographyLanguage==='en-US'?'Biografia em inglês':''].filter(Boolean).join(' · ');m.querySelector('.person-bio').textContent=p?.biography||'Biografia indisponível.'}catch{if(m.isConnected)m.querySelector('.person-meta').textContent='Informações indisponíveis.'}
}
function openTrailer(trailer){const box=document.createElement('div');box.className='overlay trailer-overlay';box.innerHTML='<div class="modal trailer-modal"><div class="actions"><button class="ghost" data-trailer-close>✕ Fechar</button></div><h2>'+esc(trailer.name)+'</h2><iframe title="'+esc(trailer.name)+'" src="https://www.youtube-nocookie.com/embed/'+esc(trailer.key)+'?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>';document.body.appendChild(box);box.onclick=e=>{if(e.target===box||e.target.closest('[data-trailer-close]'))box.remove()}}
