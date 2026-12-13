const app=document.querySelector('#app');
const avatars=['🦊','🐼','🦁','🐨','🐸','🐙','🚀','🌙'];
let profiles=[],profile=null,category='filmes',group='',query='',offset=0,items=[],total=0,groups=[],rows=[],avatar=0,selectedLive=null,catalogComplete=false;
let livePlayer=null;
let areaTab='favoritos',areaType='',areaItems=[],areaLoad=0;
function stopLive(){if(livePlayer){livePlayer.destroy();livePlayer=null}}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,options){let r=await fetch(url,options);let j=await r.json();if(!r.ok)throw Error(j.error||'Ocorreu um erro.');return j}
function descriptor(item){return {category:item.category,group:item.group,seriesKey:item.seriesKey||'',id:item.id||streamId(item),name:item.name}}
function itemKey(item){const x=descriptor(item);return JSON.stringify([x.category,x.group,x.seriesKey||x.id||x.name])}
function stored(kind){try{const value=JSON.parse(localStorage.getItem('lumi:'+profile.id+':'+kind)||'[]');return Array.isArray(value)?value:[]}catch{return []}}
function saveList(kind,list){localStorage.setItem('lumi:'+profile.id+':'+kind,JSON.stringify(list.slice(0,1000)))}
function isFavorite(item){return stored('favoritos').some(x=>itemKey(x)===itemKey(item))}
function toggleFavorite(item){const all=stored('favoritos'),key=itemKey(item),present=all.some(x=>itemKey(x)===key);saveList('favoritos',present?all.filter(x=>itemKey(x)!==key):[descriptor(item),...all]);return !present}
function addHistory(item){const entry=descriptor(item),key=itemKey(entry);saveList('historico',[entry,...stored('historico').filter(x=>itemKey(x)!==key)].slice(0,300))}
function bindFavorite(button,item){if(!button)return;const update=()=>{const active=isFavorite(item);button.textContent=active?'♥ Favoritado':'♡ Favoritar';button.setAttribute('aria-pressed',String(active))};update();button.onclick=()=>{toggleFavorite(item);update();if(category==='area'&&areaTab==='favoritos')loadArea()}}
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
async function showProfiles(){stopLive();profile=null;profiles=await api('/api/profiles');app.innerHTML=`<main class="profiles"><div class="logo">LUMI<span style="color:white">.</span></div><div class="eyebrow">Sua tela. Sua escolha.</div><h1>Quem está assistindo?</h1><p class="muted">Escolha um perfil para explorar seu universo.</p><div class="profile-grid">${profiles.map(p=>`<button class="profile" data-profile="${esc(p.id)}"><span class="avatar">${avatars[p.avatar]||avatars[0]}</span><span>${esc(p.name)}</span></button>`).join('')}<button class="profile add" id="new-profile"><span class="avatar">+</span><span>Adicionar perfil</span></button></div><p class="muted">Seu conteúdo, do seu jeito.</p><button class="ghost" id="tmdb-settings">Créditos</button></main>`;document.querySelector('#new-profile').onclick=editProfile;document.querySelector('#tmdb-settings').onclick=configureTmdb;document.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>openProfile(b.dataset.profile));}
function editProfile(){avatar=0;let m=modal(`<div class="modal"><span class="eyebrow">Um espaço só seu</span><h2>Criar perfil</h2><p class="muted">Escolha um avatar e adicione sua lista para começar.</p><form><label>Nome<input name="name" maxlength="32" placeholder="Seu nome" required></label><label>Escolha seu avatar</label><div class="avatars">${avatars.map((a,i)=>`<button type="button" data-avatar="${i}" class="${i===0?'selected':''}">${a}</button>`).join('')}</div><label>Link da lista M3U<input name="url" type="url" placeholder="http://..." required></label><p class="notice">O link fica salvo neste computador para este perfil.</p><p class="error" role="alert"></p><div class="actions"><button type="button" class="ghost" data-close>Cancelar</button><button class="primary">Criar perfil</button></div></form></div>`);m.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{avatar=Number(b.dataset.avatar);m.querySelectorAll('[data-avatar]').forEach(x=>x.classList.toggle('selected',x===b))});m.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/api/profiles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.get('name'),url:f.get('url'),avatar})});m.remove();showProfiles()}catch(e){m.querySelector('.error').textContent=e.message}}}

async function openProfile(id){
 profile=profiles.find(p=>p.id===id);category='filmes';group='';query='';
 app.innerHTML='<main class="loading-screen" role="status"><div class="loading-logo">LUMI<span>.</span></div><div class="loading-orbit"><div class="loading-core">&#9654;</div></div><h1>Preparando sua experiência</h1><p>Estamos organizando seus filmes, séries e canais.</p><div class="loading-dots"><i></i><i></i><i></i></div><small>A primeira leitura pode levar alguns instantes.</small></main>';
 try{let c=await api('/api/catalog/'+id+'/groups');groups=c.groups;catalogComplete=!!c.complete;await refresh()}catch(e){app.innerHTML='<main class="profiles"><h1>Não foi possível abrir a lista</h1><p class="error">'+esc(e.message)+'</p><button class="primary" id="back">Voltar aos perfis</button></main>';document.querySelector('#back').onclick=showProfiles}
}
async function refresh(append=false){
 if(category==='area'){await loadArea();return}
 if(!append){offset=0;items=[];selectedLive=null}
 try{
  if(category!=='tv'&&!group&&!query){const data=await api('/api/catalog/'+profile.id+'/rows?category='+category);rows=data.rows;catalogComplete=!!data.complete;total=rows.reduce((sum,r)=>sum+r.count,0)}
  else {let params=new URLSearchParams({category,group,q:query,offset});const data=await api('/api/catalog/'+profile.id+'?'+params);items=items.concat(data.items);total=data.total}
  render();
 }catch(e){alert(e.message)}
}
const posterCache=new Map(),posterQueue=[],posterWarmed=new Set();let posterInFlight=0,posterObserver=null;
function pumpPosters(){while(posterInFlight<3&&posterQueue.length){const job=posterQueue.shift();if(!job.warm&&!job.image.isConnected)continue;posterInFlight++;api('/api/provider/'+job.profileId+'/poster?'+new URLSearchParams({type:'series',name:job.name})).then(data=>{posterCache.set(job.name,data.poster||'');if(data.poster&&(job.warm||job.image.isConnected))job.image.src=data.poster}).catch(()=>{if(job.warm)posterWarmed.delete(job.name)}).finally(()=>{posterInFlight--;pumpPosters()})}}
function warmSeriesPosters(list){for(const row of list.slice(0,2)){for(const item of row.items){if(posterWarmed.size>=12)break;if(!item.needsPoster||posterWarmed.has(item.name)||posterCache.has(item.name)||/xxx|adult[oa]/i.test(item.group+' '+item.name))continue;posterWarmed.add(item.name);posterQueue.push({image:new Image(),name:item.name,profileId:profile.id,warm:true})}if(posterWarmed.size>=12)break}pumpPosters()}
function preparePosters(){if(posterObserver)posterObserver.disconnect();const imgs=document.querySelectorAll('img[data-poster-name]');function load(img){if(img.dataset.posterRequested)return;img.dataset.posterRequested='1';const name=img.dataset.posterName;if(posterCache.has(name)){const src=posterCache.get(name);if(src)img.src=src;return}posterQueue.unshift({image:img,name,profileId:profile.id});pumpPosters()}if('IntersectionObserver' in window){posterObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){posterObserver.unobserve(entry.target);load(entry.target)}}),{rootMargin:'200px'});imgs.forEach(img=>posterObserver.observe(img))}else imgs.forEach(load)}
function card(x,key){return '<button class="card" data-card="'+key+'"><img class="poster" '+(x.logo?'src="'+esc(x.logo)+'" ':'')+(x.category==='series'&&x.needsPoster?'data-poster-name="'+esc(x.name)+'" ':'')+'alt="" loading="lazy" referrerpolicy="no-referrer"><div class="card-label"><div class="title-window"><span class="card-title">'+esc(x.name)+'</span></div><small>'+esc(x.group)+'</small></div></button>'}
function render(){
 stopLive();
 const labels={filmes:'Filmes',series:'Séries',tv:'TV ao vivo',area:'Minha área'};
 const titles={filmes:'Uma boa história começa aqui.',series:'Sua próxima maratona espera por você.',tv:'Seus canais, ao vivo.'};
 const available=groups.filter(g=>g.category===category);
 let content='';
 if(category==='tv'){
  content='<div class="live-layout"><aside class="live-categories"><h2>Categorias</h2><button data-live-group="" class="'+(!group?'selected':'')+'">Todos os canais</button>'+available.map(g=>'<button data-live-group="'+esc(g.name)+'" class="'+(group===g.name?'selected':'')+'">'+esc(g.name)+' <small>'+g.count+'</small></button>').join('')+'</aside><section class="live-channels"><h2>'+esc(group||'Todos os canais')+'</h2><p class="muted">'+total.toLocaleString('pt-BR')+' canais</p>'+items.map((x,i)=>'<button class="live-channel '+(selectedLive===i?'selected':'')+'" data-live="'+i+'"><img src="'+esc(x.logo)+'" alt="" loading="lazy" referrerpolicy="no-referrer"><span>'+esc(x.name)+'</span><b>&#9654;</b></button>').join('')+(items.length<total?'<button class="primary more" id="more">Mostrar mais canais</button>':'')+'</section><section class="live-preview"><div class="preview-box"><video id="live-video" autoplay></video><button id="fullscreen" title="Tela cheia">&#9974;</button><div id="live-placeholder">Selecione um canal para assistir</div></div><div class="live-title-row"><h2 id="live-title">Escolha um canal</h2><button id="live-favorite" class="secondary" hidden></button></div><div class="epg"><span class="eyebrow">PROGRAMAÇÃO</span><h3>Guia do canal</h3><div id="epg-content"><p class="muted">Selecione um canal para consultar a programação.</p></div></div></section></div>';
 }else if(!group&&!query){
  content=rows.length?rows.map((row,ri)=>'<section class="shelf"><div class="shelf-head"><h2>'+esc(row.name)+'</h2><button data-see="'+ri+'">Ver mais <span>&#8250;</span></button></div><div class="carousel-wrap"><button class="carousel-arrow prev" data-scroll="'+ri+'" data-dir="-1" aria-label="Rolar para a esquerda">&#8249;</button><div class="carousel" id="row-'+ri+'">'+row.items.map((x,i)=>card(x,ri+':'+i)).join('')+'</div><button class="carousel-arrow next" data-scroll="'+ri+'" data-dir="1" aria-label="Rolar para a direita">&#8250;</button></div></section>').join(''):(catalogComplete?'<p class="notice">Nenhum resultado encontrado.</p>':'<section class="catalog-loading" role="status" aria-live="polite"><div class="loading-orbit"><div class="loading-core">&#9654;</div></div><h2>Preparando seu catálogo</h2><p>Estamos organizando os conteúdos desta seção.</p><div class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></div><small>Isso pode levar alguns instantes.</small></section>');
 }else{
  content='<div class="section-heading"><h2>'+esc(group||labels[category])+'</h2><span class="muted">'+total.toLocaleString('pt-BR')+' resultados</span></div><div class="grid">'+items.map((x,i)=>card(x,String(i))).join('')+'</div>'+(items.length<total?'<button class="primary more" id="more">Mostrar mais</button>':'');
 }
 app.innerHTML='<div class="shell"><header><span class="logo">LUMI<span style="color:white">.</span></span><nav>'+Object.entries(labels).map(([k,v])=>'<button data-category="'+k+'" class="'+(category===k?'active':'')+'">'+v+'</button>').join('')+'</nav><button class="profile-pill" id="switch-profile">'+(avatars[profile.avatar]||avatars[0])+' &nbsp;'+esc(profile.name)+' &#9662;</button></header><section class="hero '+(category==='tv'?'hero-live':'')+'"><span class="eyebrow">'+(category==='tv'?'AO VIVO &#183; ESCOLHA UM CANAL':'ESCOLHA O QUE ASSISTIR')+'</span><h1>'+titles[category]+'</h1><p>'+(category==='tv'?'Navegue pelas categorias, escolha um canal e acompanhe a programação.':'Explore seu catálogo, descubra seus favoritos e dê o play quando quiser.')+'</p><div class="controls"><input id="search" type="search" placeholder="Buscar títulos ou canais" value="'+esc(query)+'">'+(category!=='tv'?'<select id="group"><option value="">Todas as categorias</option>'+available.map(g=>'<option value="'+esc(g.name)+'" '+(g.name===group?'selected':'')+'>'+esc(g.name)+' ('+g.count+')</option>').join('')+'</select>':'')+'</div></section><main class="content">'+content+'</main></div>';
 document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;group='';query='';refresh()});document.querySelector('#switch-profile').onclick=showProfiles;
 const select=document.querySelector('#group');if(select)select.onchange=e=>{group=e.target.value;refresh()};let timer;document.querySelector('#search').oninput=e=>{query=e.target.value;clearTimeout(timer);timer=setTimeout(()=>refresh(),500)};
 document.querySelectorAll('[data-live-group]').forEach(b=>b.onclick=()=>{group=b.dataset.liveGroup;query='';refresh()});
 document.querySelectorAll('[data-see]').forEach(b=>b.onclick=()=>{group=rows[Number(b.dataset.see)].name;refresh()});
 document.querySelectorAll('[data-scroll]').forEach(b=>b.onclick=()=>document.querySelector('#row-'+b.dataset.scroll).scrollBy({left:Number(b.dataset.dir)*700,behavior:'smooth'}));
 document.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{const parts=b.dataset.card.split(':').map(Number);showDetails(parts.length===2?rows[parts[0]].items[parts[1]]:items[parts[0]])});
 preparePosters();
 document.querySelectorAll('.card').forEach(b=>{const title=b.querySelector('.card-title'),box=b.querySelector('.title-window');const measure=()=>{const distance=Math.max(0,title.scrollWidth-box.clientWidth);title.style.setProperty('--scroll-distance', '-' + distance + 'px');b.classList.toggle('has-overflow',distance>0)};b.addEventListener('mouseenter',measure);b.addEventListener('focus',measure)});
 document.querySelectorAll('[data-live]').forEach(b=>b.onclick=()=>{selectedLive=Number(b.dataset.live);const item=items[selectedLive],video=document.querySelector('#live-video');document.querySelectorAll('[data-live]').forEach(x=>x.classList.toggle('selected',x===b));document.querySelector('#live-title').textContent=item.name;const favorite=document.querySelector('#live-favorite');favorite.hidden=false;bindFavorite(favorite,item);playLive(item,video);loadEpg(item);});
 const full=document.querySelector('#fullscreen'),liveVideo=document.querySelector('#live-video');if(full)full.onclick=()=>{if(liveVideo.src)enterTVLiveFullscreen(liveVideo)};if(liveVideo)liveVideo.onclick=()=>{if(liveVideo.src)enterTVLiveFullscreen(liveVideo)};
 if(document.querySelector('#more'))document.querySelector('#more').onclick=()=>{offset=items.length;refresh(true)};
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
 app.innerHTML='<div class="shell"><header><span class="logo">LUMI<span style="color:white">.</span></span><nav>'+Object.entries(nav).map(([k,v])=>'<button data-area-nav="'+k+'" class="'+(k==='area'?'active':'')+'">'+v+'</button>').join('')+'</nav><button class="profile-pill" id="switch-profile">'+(avatars[profile.avatar]||avatars[0])+' &nbsp;'+esc(profile.name)+' &#9662;</button></header><section class="hero area-hero"><span class="eyebrow">SEU ESPAÇO</span><h1>Minha área</h1><p>Seus favoritos e o que você assistiu, em um só lugar.</p><div class="area-tabs" role="tablist"><button role="tab" aria-selected="'+(areaTab==='favoritos')+'" data-area-tab="favoritos">Favoritos</button><button role="tab" aria-selected="'+(areaTab==='historico')+'" data-area-tab="historico">Histórico</button></div></section><main class="content">'+(error?'<p class="error">'+esc(error)+'</p>':content)+'</main></div>';
 preparePosters();
 document.querySelector('#switch-profile').onclick=showProfiles;
 document.querySelectorAll('[data-area-nav]').forEach(b=>b.onclick=()=>{category=b.dataset.areaNav;group='';query='';areaType='';refresh()});
 document.querySelectorAll('[data-area-tab]').forEach(b=>b.onclick=()=>{areaTab=b.dataset.areaTab;areaType='';loadArea()});
 document.querySelectorAll('[data-area-see]').forEach(b=>b.onclick=()=>{areaType=b.dataset.areaSee;renderArea()});
 document.querySelectorAll('[data-area-scroll]').forEach(b=>b.onclick=()=>document.querySelector('#area-row-'+b.dataset.areaScroll).scrollBy({left:Number(b.dataset.dir)*700,behavior:'smooth'}));
 const back=document.querySelector('#area-back');if(back)back.onclick=()=>{areaType='';renderArea()};
 document.querySelectorAll('[data-card]').forEach(b=>b.onclick=async()=>{const item=areaItems[Number(b.dataset.card)];if(item.category!=='tv'){showDetails(item);return}category='tv';group=item.group;query=item.name;await refresh();const index=items.findIndex(x=>itemKey(x)===itemKey(item));if(index>=0)document.querySelector('[data-live="'+index+'"]')?.click()});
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
async function loadEpg(item){
 const container=document.querySelector('#epg-content');if(!container)return;
 container.innerHTML='<p class="muted">Carregando programação...</p>';
 try{
  const params=new URLSearchParams({id:streamId(item)});
  const data=await api('/api/provider/'+profile.id+'/epg?'+params);
  if(!container.isConnected || items[selectedLive]!==item)return;
  if(!data.events.length){container.innerHTML='<p class="muted">Programação indisponível para este canal.</p>';return}
  const time=stamp=>stamp?new Date(stamp*1000).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'--:--';
  container.innerHTML=data.events.map(e=>'<div class="epg-event"><div class="epg-time">'+esc(time(e.start))+' – '+esc(time(e.end))+'</div><div><strong>'+esc(e.title||'Programa sem título')+'</strong>'+(e.now?' <span class="epg-now">AGORA</span>':'')+(e.description?'<p>'+esc(e.description)+'</p>':'')+'</div></div>').join('');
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
showProfiles().catch(e=>app.textContent=e.message);
