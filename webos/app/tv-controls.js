(function(){
 'use strict';
 function prepareInputs(){
  document.querySelectorAll('input:not([data-tv-input]),textarea:not([data-tv-input])').forEach(function(input){
   if(['checkbox','radio','button','submit','range','file','hidden'].includes(input.type)||input.readOnly)return;
   input.dataset.tvInput='ready';input.readOnly=true;
   function edit(){if(!input.readOnly)return;input.blur();input.readOnly=false;input.focus()}
   input.addEventListener('click',edit);
   input.addEventListener('keydown',function(event){if(input.readOnly&&(event.key==='Enter'||event.keyCode===13)){event.preventDefault();event.stopPropagation();edit()}});
   input.addEventListener('blur',function(){input.readOnly=true});
  });
 }
 const inputObserver=new MutationObserver(prepareInputs);inputObserver.observe(document.getElementById('app'),{childList:true,subtree:true});inputObserver.observe(document.body,{childList:true});prepareInputs();
 function openSelect(select){
  if(document.querySelector('.tv-select-overlay'))return;
  const overlay=document.createElement('div');overlay.className='overlay tv-select-overlay';overlay.returnFocus=select;
  const dialog=document.createElement('div');dialog.className='modal tv-select-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label',select.id==='group'?'Escolher categoria':'Escolher opção');
  const title=document.createElement('h2');title.textContent=select.id==='group'?'Categorias':'Escolha uma opção';dialog.appendChild(title);
  const list=document.createElement('div');list.className='tv-select-list';
  Array.from(select.options).forEach(function(option){if(option.disabled)return;const button=document.createElement('button');button.type='button';button.textContent=option.textContent;button.className=option.selected?'selected':'';button.onclick=function(){const changed=select.value!==option.value;select.value=option.value;overlay.remove();if(changed)select.dispatchEvent(new Event('change',{bubbles:true}));if(select.isConnected)select.focus()};list.appendChild(button)});
  dialog.appendChild(list);const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary tv-select-cancel';cancel.textContent='Cancelar';cancel.onclick=function(){overlay.remove();if(select.isConnected)select.focus()};dialog.appendChild(cancel);overlay.appendChild(dialog);document.body.appendChild(overlay);const selected=list.querySelector('.selected')||list.querySelector('button');if(selected)selected.focus();
 }
 document.addEventListener('click',function(event){const select=event.target.closest('select');if(select&&!select.disabled){event.preventDefault();event.stopPropagation();openSelect(select)}},true);
 document.addEventListener('keydown',function(event){const select=event.target.closest('select');if(!select||select.disabled)return;if(event.key==='Enter'||event.key===' '||event.keyCode===13){event.preventDefault();event.stopPropagation();openSelect(select)}},true);
 let lastInteraction=Date.now(),catalogRun=0;
 ['keydown','pointerdown','wheel'].forEach(function(type){document.addEventListener(type,function(){lastInteraction=Date.now()},{passive:true})});
 const originalShowProfiles=showProfiles;
 showProfiles=async function(){catalogRun++;const banner=document.querySelector('.tv-import-status');if(banner)banner.remove();return originalShowProfiles()};
 const originalOpenProfile=openProfile;
 openProfile=async function(id){
  const run=++catalogRun;await originalOpenProfile(id);if(run!==catalogRun||!profile||profile.id!==id)return;
  let lastSignature=groups.map(g=>g.category+'|'+g.name+'|'+g.count).join(';'),lastComplete=catalogComplete,pendingUpdate=false,firstCheck=true;
  async function check(){
   if(run!==catalogRun||!profile||profile.id!==id)return;
   try{
    const data=await api('/api/catalog/'+id+'/groups');if(run!==catalogRun||!profile||profile.id!==id)return;
    const signature=data.groups.map(g=>g.category+'|'+g.name+'|'+g.count).join(';');
    const changed=signature!==lastSignature||!!data.complete!==lastComplete;
    if(changed){groups=data.groups;pendingUpdate=true;lastSignature=signature;lastComplete=!!data.complete;catalogComplete=lastComplete}
    if((changed||firstCheck)&&data.groups.some(g=>g.category==='series')&&category!=='series'&&posterWarmed.size<12){api('/api/catalog/'+id+'/rows?category=series').then(function(result){if(run===catalogRun&&profile&&profile.id===id)warmSeriesPosters(result.rows)}).catch(function(){})}firstCheck=false;
    const banner=document.querySelector('.tv-import-status');if(banner)banner.remove();
    const waitingForRows=category!=='tv'&&category!=='area'&&!group&&!query&&!rows.length;
    const browsingShelf=document.activeElement&&document.activeElement.closest('.content .shelf, .latest-hero');
    const canUpdate=(waitingForRows||Date.now()-lastInteraction>8000)&&!browsingShelf&&!document.querySelector('.overlay')&&!(typeof vodState!=='undefined'&&vodState)&&!(typeof vodReturning!=='undefined'&&vodReturning)&&category!=='area'&&!(category==='tv'&&selectedLive!==null);
    if(pendingUpdate&&canUpdate){const y=window.scrollY,focus=document.activeElement,card=focus&&focus.getAttribute('data-card'),live=focus&&focus.getAttribute('data-live');await refresh();window.scrollTo(0,y);const restore=card!==null?'[data-card="'+card+'"]':live!==null?'[data-live="'+live+'"]':null;if(restore){const el=document.querySelector(restore);if(el)el.focus({preventScroll:true})}pendingUpdate=false}
    if(!data.complete||pendingUpdate)setTimeout(check,waitingForRows?1500:4000);
   }catch(e){setTimeout(check,12000)}
  }
  check();
 };
 playLive=function(item,video){
  stopLive();video.pause();video.removeAttribute('src');video.load();
  const message=document.querySelector('#live-placeholder');message.hidden=false;message.textContent='Carregando canal...';
  video.onplaying=function(){message.hidden=true;addHistory(item)};
  video.onerror=function(){message.hidden=false;message.textContent='Não foi possível reproduzir este canal.'};
  try{const url=new URL(item.url);if(!/\.m3u8$/i.test(url.pathname))url.pathname=url.pathname.replace(/\.(ts|m3u8)$/i,'')+'.m3u8';video.src=url.href;video.play().catch(function(){message.hidden=false;message.textContent='Não foi possível iniciar o canal.'})}catch(e){message.textContent='Endereço do canal inválido.'}
 };
 openTrailer=function(trailer){
  if(!trailer||!/^[\w-]{11}$/.test(trailer.key))return;
  const box=document.createElement('div');box.className='overlay trailer-overlay';
  const embed='https://lumi-trailers.vercel.app/?video='+encodeURIComponent(trailer.key);
  box.innerHTML='<div class="modal trailer-modal"><div class="actions"><button class="ghost" data-trailer-close>✕ Fechar</button></div><h2>'+esc(trailer.name)+'</h2><div class="trailer-frame"><iframe title="'+esc(trailer.name)+'" src="'+esc(embed)+'" tabindex="-1" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><button class="trailer-surface" type="button" aria-label="Abrir trailer em tela cheia"></button></div><div class="trailer-actions"><button type="button" data-trailer-seek="-10" aria-label="Retroceder 10 segundos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 10V4L2 10l6 6v-5c4-4 11-3 14 1a10 10 0 0 1-1 13"/><text x="11" y="22">10</text></svg></button><button type="button" data-trailer-toggle aria-label="Pausar"><svg viewBox="0 0 32 32" aria-hidden="true"><path class="trailer-pause" d="M7 5h6v22H7zm12 0h6v22h-6z"/></svg></button><button type="button" data-trailer-seek="10" aria-label="Avançar 10 segundos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M24 10V4l6 6-6 6v-5c-4-4-11-3-14 1a10 10 0 0 0 1 13"/><text x="11" y="22">10</text></svg></button><button class="secondary trailer-youtube" data-trailer-youtube>Abrir no YouTube</button></div><p class="notice trailer-feedback">Se este trailer não abrir aqui, você pode assisti-lo no YouTube da TV.</p></div>';
  document.body.appendChild(box);const close=()=>box.remove();box.addEventListener('click',event=>{if(event.target===box||event.target.closest('[data-trailer-close]'))close()});
  box.querySelector('[data-trailer-toggle]').onclick=function(){const frame=box.querySelector('iframe');if(frame&&frame.contentWindow)frame.contentWindow.postMessage({type:'lumi-trailer-toggle'},'https://lumi-trailers.vercel.app')};
  box.querySelector('.trailer-surface').onclick=function(){const modal=box.querySelector('.trailer-modal'),full=modal.classList.toggle('trailer-fullscreen');this.setAttribute('aria-label',full?'Sair da tela cheia':'Abrir trailer em tela cheia')};
  box.querySelectorAll('[data-trailer-seek]').forEach(function(button){button.onclick=function(){const frame=box.querySelector('iframe');if(frame&&frame.contentWindow)frame.contentWindow.postMessage({type:'lumi-trailer-seek',seconds:Number(button.dataset.trailerSeek)},'https://lumi-trailers.vercel.app')}});
  box.querySelector('[data-trailer-youtube]').onclick=function(){if(!window.webOS||!webOS.service)return;webOS.service.request('luna://com.webos.applicationManager',{method:'launch',parameters:{id:'youtube.leanback.v4',params:{contentTarget:'v='+trailer.key}},onFailure:function(){box.querySelector('.trailer-feedback').textContent='Não foi possível abrir o YouTube nesta TV.'}})};
  box.querySelector('[data-trailer-toggle]').focus({preventScroll:true});
 };
 window.addEventListener('message',function(event){
  if(event.origin!=='https://lumi-trailers.vercel.app')return;
  const box=document.querySelector('.trailer-overlay');if(!box)return;
  const frame=box.querySelector('iframe');if(!frame||event.source!==frame.contentWindow||!event.data)return;
  if(event.data.type==='lumi-trailer-close'){box.remove();return}
  if(event.data.type==='lumi-trailer-ready')return;
  if(event.data.type==='lumi-trailer-state'){const button=box.querySelector('[data-trailer-toggle]');if(button){button.setAttribute('aria-label',event.data.playing?'Pausar':'Reproduzir');button.querySelector('path').setAttribute('d',event.data.playing?'M7 5h6v22H7zm12 0h6v22h-6z':'M8 4v24l19-12z')}return}
  if(event.data.type==='lumi-trailer-error'){const feedback=box.querySelector('.trailer-feedback');if(feedback)feedback.textContent='Este trailer não pôde ser reproduzido aqui. Você pode tentar no YouTube da TV.'}
 });
 window.addEventListener('blur',function(){setTimeout(function(){const box=document.querySelector('.trailer-overlay');if(!box)return;const frame=box.querySelector('iframe');if(document.activeElement===frame){const button=box.querySelector('[data-trailer-toggle]');if(button)button.focus({preventScroll:true})}},0)});
 function revealShelfHeading(element){
  const shelf=element.closest('.shelf'),heading=shelf&&shelf.querySelector('.shelf-head');if(!heading)return;
  const header=document.querySelector('.shell > header'),headerBottom=header?header.getBoundingClientRect().bottom:0;
  const top=heading.getBoundingClientRect().top,limit=Math.max(0,headerBottom)+12;
  if(top<limit)window.scrollBy(0,top-limit);
 }
 function revealCarouselItem(element){
  const row=element.closest('.carousel, .vod-row');if(!row)return;
  const bounds=row.getBoundingClientRect(),item=element.getBoundingClientRect(),edge=50;let delta=0;
  if(item.right>bounds.right-edge)delta=item.right-(bounds.right-edge)+16;else if(item.left<bounds.left+edge)delta=item.left-(bounds.left+edge)-16;
  if(delta)row.scrollLeft+=delta;
  const header=document.querySelector('.shell>header'),top=header?Math.max(0,header.getBoundingClientRect().bottom)+18:18,bottom=innerHeight-24;
  if(item.bottom>bottom)window.scrollBy(0,item.bottom-bottom+12);
  else if(item.top<top)window.scrollBy(0,item.top-top-12);
 }
 function isVisible(el){const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!el.disabled}
 function revealLiveChannel(channel){
  const scroll=document.querySelector('.live-guide-scroll'),header=scroll&&scroll.querySelector('.live-guide-header');if(!scroll)return;
  const bounds=scroll.getBoundingClientRect(),row=channel.getBoundingClientRect(),top=header?Math.max(bounds.top,header.getBoundingClientRect().bottom):bounds.top;
  if(row.top<top)scroll.scrollTop-=top-row.top;
  else if(row.bottom>bounds.bottom)scroll.scrollTop+=row.bottom-bounds.bottom;
 }
 document.addEventListener('keydown',function(event){
  if(document.querySelector('.vod-player.is-tv-fullscreen')&&typeof window.lumiPlayerReveal==='function'){window.lumiPlayerReveal(event);if(event.defaultPrevented)return}
  const back=event.keyCode===461||event.keyCode===10009||event.key==='BrowserBack'||event.key==='Escape';
  if(back){
   event.preventDefault();event.stopPropagation();
   const current=document.activeElement;if(current&&/INPUT|TEXTAREA/.test(current.tagName)&&current.type!=='range'&&!current.readOnly){current.blur();return}
   const fullscreen=document.querySelector('.vod-player.is-tv-fullscreen');if(fullscreen){fullscreen.classList.remove('is-tv-fullscreen');const button=fullscreen.querySelector('.tv-player-surface');if(button){button.hidden=false;button.focus()}return}
   const liveFullscreen=document.querySelector('.preview-box.is-tv-fullscreen');if(liveFullscreen){hideLiveControls(liveFullscreen);liveFullscreen.classList.remove('is-tv-fullscreen');const button=liveFullscreen.querySelector('#fullscreen');if(button){button.title='Tela cheia';button.focus()}return}
   const trailerFullscreen=document.querySelector('.trailer-modal.trailer-fullscreen');if(trailerFullscreen){trailerFullscreen.classList.remove('trailer-fullscreen');const surface=trailerFullscreen.querySelector('.trailer-surface');surface.setAttribute('aria-label','Abrir trailer em tela cheia');surface.focus({preventScroll:true});return}
   const overlay=document.querySelector('.overlay');if(overlay){const target=overlay.returnFocus;overlay.remove();if(target&&target.isConnected)target.focus();return}
   if(typeof vodState!=='undefined'&&vodState){leaveVod();return}
   if(category==='area'&&areaType){areaType='';renderArea();return}
   const header=profile&&['filmes','series','tv'].includes(category)?document.querySelector('.shell>header'):null;if(header&&header.contains(current)){window.close();return}
   if(profile&&(group||query)){group='';query='';liveFavorites=category==='tv';refresh();return}
   if(header){const menu=header.querySelector('[data-category="'+category+'"]');if(menu){menu.focus({preventScroll:true});window.scrollTo({top:0,behavior:'auto'});return}}
   if(profile){showProfiles();return}
   if(window.webOS&&webOS.platformBack)webOS.platformBack();return;
  }
  const liveFullscreen=document.querySelector('.preview-box.is-tv-fullscreen');
  if(liveFullscreen){const arrow=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||[37,38,39,40].includes(event.keyCode),ok=event.key==='Enter'||event.key===' '||event.keyCode===13,hidden=liveFullscreen.querySelector('.live-fullscreen-controls')?.classList.contains('controls-hidden');if(arrow||(ok&&hidden)){event.preventDefault();event.stopPropagation();revealLiveControls(liveFullscreen);return}if(ok&&!hidden&&document.activeElement!==liveFullscreen.querySelector('.live-reload')){event.preventDefault();revealLiveControls(liveFullscreen);return}}
  const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},codes={37:[-1,0],39:[1,0],38:[0,-1],40:[0,1]};const dir=dirs[event.key]||codes[event.keyCode];if(!dir)return;
  const current=document.activeElement;
  const trailerOverlay=document.querySelector('.trailer-overlay');
  if(trailerOverlay&&current){const surface=trailerOverlay.querySelector('.trailer-surface'),close=trailerOverlay.querySelector('[data-trailer-close]'),toggle=trailerOverlay.querySelector('[data-trailer-toggle]');let target=null;if(current===close&&dir[1]>0)target=surface;else if(current===surface&&dir[1]<0)target=close;else if(current===surface&&dir[1]>0)target=toggle;else if(current.closest('.trailer-actions')&&dir[1]<0)target=surface;if(target){event.preventDefault();target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});return}}
  if(current&&!trailerOverlay){
   const row=current.closest('.carousel, .vod-row');
   if(row&&dir[0]&&(current.classList.contains('card')||current.matches('.vod-row>button'))){const cards=[...row.children].filter(item=>item.matches('button:not([disabled])')),index=cards.indexOf(current),next=cards[index+dir[0]],more=dir[0]>0&&!next?current.closest('.shelf')?.querySelector('[data-see], [data-area-see]'):null;event.preventDefault();if(next){next.focus({preventScroll:true});revealCarouselItem(next)}else if(more){more.focus({preventScroll:true});more.scrollIntoView({block:'nearest'});revealShelfHeading(more)}return}
   if(current.matches('[data-see], [data-area-see]')){if(dir[0]){event.preventDefault();return}if(dir[1]>0){const shelf=current.closest('.shelf'),cards=shelf?[...shelf.querySelectorAll('.carousel .card')]:[],target=cards[cards.length-1];if(target){event.preventDefault();target.focus({preventScroll:true});revealCarouselItem(target);return}}}
   if(current.classList.contains('cast-row')&&dir[0]){event.preventDefault();current.scrollBy({left:dir[0]*Math.max(160,current.clientWidth*.6),behavior:'smooth'});return}
   if(row&&row.classList.contains('vod-row')&&dir[1]){const sections=[...document.querySelectorAll('.vod-section')].filter(section=>section.querySelector('.vod-row>button')),section=current.closest('.vod-section'),index=sections.indexOf(section),neighbor=index>=0?sections[index+dir[1]]:null;if(neighbor){const center=current.getBoundingClientRect().left+current.getBoundingClientRect().width/2,cards=[...neighbor.querySelectorAll('.vod-row>button')];const target=cards.reduce((best,card)=>{const r=card.getBoundingClientRect(),distance=Math.abs(r.left+r.width/2-center);return !best||distance<best.distance?{card,distance}:best},null)?.card;if(target){event.preventDefault();target.focus({preventScroll:true});revealCarouselItem(target);return}}}
  }
  if(category==='area'&&current&&current.classList.contains('card')&&current.closest('.grid')&&dir[1]){const grid=current.closest('.grid'),top=current.offsetTop,rect=current.getBoundingClientRect(),center=rect.left+rect.width/2,candidates=[...grid.querySelectorAll('.card')].map(card=>({card,top:card.offsetTop,rect:card.getBoundingClientRect()})).filter(x=>(x.top-top)*dir[1]>1);if(candidates.length){const nearest=Math.min(...candidates.map(x=>Math.abs(x.top-top))),target=candidates.filter(x=>Math.abs(Math.abs(x.top-top)-nearest)<2).reduce((best,x)=>Math.abs(x.rect.left+x.rect.width/2-center)<Math.abs(best.rect.left+best.rect.width/2-center)?x:best).card;event.preventDefault();target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});return}if(dir[1]>0){event.preventDefault();return}}
  if(category==='tv'&&current&&!document.querySelector('.overlay')&&!document.querySelector('.preview-box.is-tv-fullscreen')){
   const categories=[...document.querySelectorAll('[data-live-group]')],channels=[...document.querySelectorAll('[data-live]')],categoryIndex=categories.indexOf(current),channelIndex=channels.indexOf(current);
   const selectedCategory=categories.find(x=>x.classList.contains('selected'))||categories[0],selectedChannel=channels.find(x=>x.classList.contains('selected'))||channels[0],favorite=document.querySelector('#live-favorite:not([hidden])'),player=document.querySelector('#fullscreen'),search=document.querySelector('.live-categories #search');
   let target=null,handled=false;
   if(current===search&&current.readOnly&&dir[1]>0){target=categories[0];handled=true}
   else if(categoryIndex>=0){handled=true;if(dir[1])target=categories[categoryIndex+dir[1]]||(dir[1]<0?search:null);else if(dir[0]>0)target=selectedChannel}
   else if(channelIndex>=0){handled=true;if(dir[1])target=channels[channelIndex+dir[1]]||(dir[1]<0?(favorite||player):document.querySelector('#more'));else if(dir[0]<0)target=selectedCategory}
   else if(current===favorite){handled=true;if(dir[0]<0)target=selectedCategory;else if(dir[0]>0)target=player;else if(dir[1]>0)target=selectedChannel;else if(dir[1]<0)target=document.querySelector('[data-category="tv"]')}
   else if(current===player){handled=true;if(dir[0]<0)target=favorite||selectedCategory;else if(dir[1]>0)target=selectedChannel}
   if(target){event.preventDefault();target.focus({preventScroll:true});if(target.hasAttribute('data-live'))revealLiveChannel(target);else target.scrollIntoView({block:'nearest',inline:'nearest'});return}
   if(handled){event.preventDefault();return}
  }
  const latest=document.querySelector('.latest-hero'), latestOpen=latest&&latest.querySelector('.latest-open');
  if(current&&current.id==='search'&&!current.readOnly)return;
  if((category==='filmes'||category==='series')&&current&&document.querySelector('.shell>.hero')&&!document.querySelector('.overlay')){
   const search=document.querySelector('.hero #search'),select=document.querySelector('.hero #group');
   const shelves=[...document.querySelectorAll('.content .shelf')].filter(shelf=>isVisible(shelf)&&shelf.querySelector('.card'));
   const firstShelf=shelves[0];
   const firstCard=firstShelf?firstShelf.querySelector('.card'):document.querySelector('.content .grid .card');
   const inFirstShelf=firstShelf&&current.closest('.shelf')===firstShelf;
   const inFirstGrid=!firstShelf&&firstCard&&current.closest('.grid')&&current.offsetTop<=firstCard.offsetTop+1;
   let target=null,revealFilters=false;
   if(current.matches('[data-category="'+category+'"].active')&&dir[1]>0){target=search;revealFilters=true}
   else if((inFirstShelf||inFirstGrid)&&dir[1]<0){target=latestOpen||search;revealFilters=!latestOpen}
   else if(dir[1]&&current.closest('.shelf')){
    const index=shelves.indexOf(current.closest('.shelf')),neighbor=index>=0?shelves[index+dir[1]]:null;
    if(neighbor){const currentRect=current.getBoundingClientRect(),center=currentRect.left+currentRect.width/2;const cards=[...neighbor.querySelectorAll('.card')];target=cards.reduce((best,card)=>{const r=card.getBoundingClientRect(),distance=Math.abs(r.left+r.width/2-center);return !best||distance<best.distance?{card,distance}:best},null)?.card}
    else if(index>=0){event.preventDefault();return}
   }
   else if(dir[1]&&current.closest('.grid')&&current.classList.contains('card')){
    const rect=current.getBoundingClientRect(),center=rect.left+rect.width/2,top=current.offsetTop;
    const candidates=[...current.closest('.grid').querySelectorAll('.card')].map(card=>({card,rect:card.getBoundingClientRect(),top:card.offsetTop})).filter(x=>(x.top-top)*dir[1]>1);
    if(candidates.length){const nearest=Math.min(...candidates.map(x=>Math.abs(x.top-top)));target=candidates.filter(x=>Math.abs(Math.abs(x.top-top)-nearest)<2).reduce((best,x)=>Math.abs(x.rect.left+x.rect.width/2-center)<Math.abs(best.rect.left+best.rect.width/2-center)?x:best).card}
    else {event.preventDefault();return}
   }
   else if(current===search&&dir[0]>0)target=select;
   else if(current===select&&dir[0]<0)target=search;
   else if(current===select&&dir[1]<0)target=document.querySelector('[data-category="'+category+'"]');
   else if((current===search||current===select)&&dir[1]>0)target=latestOpen||firstCard;
   if(target){event.preventDefault();target.focus({preventScroll:true});if(revealFilters)window.scrollTo({top:0,behavior:'auto'});else if(target.classList.contains('card')){target.scrollIntoView({block:'nearest',inline:'nearest'});revealCarouselItem(target)}else target.scrollIntoView({block:'nearest',inline:'nearest'});return}
  }
  if(latestOpen&&current&&(current.id==='search'||current.id==='group')&&dir[1]===1){event.preventDefault();latestOpen.focus();latestOpen.scrollIntoView({block:'nearest'});return}
  if(latestOpen&&current&&current.id==='search'&&dir[0]===1){const group=document.querySelector('#group');if(group){event.preventDefault();group.focus();return}}
  if(latestOpen&&current&&current.id==='group'&&dir[0]===-1){const search=document.querySelector('#search');if(search){event.preventDefault();search.focus();return}}
  if(latestOpen&&current===latestOpen){
   if(dir[0]){event.preventDefault();latest.querySelector(dir[0]<0?'.latest-prev':'.latest-next').click();return}
   if(dir[1]<0){const search=document.querySelector('#search');if(search){event.preventDefault();search.focus({preventScroll:true});window.scrollTo({top:0,behavior:'auto'});return}}
   if(dir[1]>0){const next=document.querySelector('.content .shelf button, .content .grid button');if(next){event.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});revealShelfHeading(next);return}}
  }
  const seasonSelect=document.querySelector('.vod-episodes .season-select');
  if(seasonSelect&&current&&!document.querySelector('.overlay')){
   let target=null;
   if(current.classList.contains('vod-start')&&dir[1]===1)target=seasonSelect;
   else if(current===seasonSelect&&dir[1]===1)target=document.querySelector('.vod-episodes .episode-item:not([disabled])');
   else if(current===seasonSelect&&dir[1]===-1)target=document.querySelector('.vod-start:not([disabled])');
   else if(current===document.querySelector('.vod-episodes .episode-item:not([disabled])')&&dir[1]===-1)target=seasonSelect;
   if(target){event.preventDefault();target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});return}
  }
  if(current&&current.tagName==='SELECT')event.preventDefault();
  const fullPlayer=document.querySelector('.vod-player.is-tv-fullscreen');
  if(fullPlayer){
   const bar=fullPlayer.querySelector('.tv-progress'),exit=fullPlayer.querySelector('.tv-fullscreen-exit'),buttons=[...fullPlayer.querySelectorAll('.tv-video-back,.tv-video-toggle,.tv-video-forward')];
   if(current===bar){if(dir[0]){event.preventDefault();bar.value=String(Math.max(Number(bar.min),Math.min(Number(bar.max),Number(bar.value)+dir[0]*10)));bar.dispatchEvent(new Event('input',{bubbles:true}));return}event.preventDefault();(dir[1]>0?buttons[1]:exit).focus();return}
   const index=buttons.indexOf(current);if(index>=0){event.preventDefault();if(dir[0])buttons[Math.max(0,Math.min(buttons.length-1,index+dir[0]))].focus();else if(dir[1]<0)(bar.disabled?exit:bar).focus();return}
   if(current===exit){event.preventDefault();if(dir[1]>0)(bar.disabled?buttons[1]:bar).focus();return}
   event.preventDefault();buttons[1].focus();return;
  }
  if(current&&current.classList.contains('tv-progress')){if(dir[0]){event.preventDefault();current.value=String(Math.max(Number(current.min),Math.min(Number(current.max),Number(current.value)+dir[0]*10)));current.dispatchEvent(new Event('input',{bubbles:true}));return}if(dir[1]===1){event.preventDefault();const toggle=document.querySelector('.tv-video-toggle');if(toggle)toggle.focus();return}}
  if(current&&current.closest('.tv-player-actions')&&dir[1]===-1){const progress=document.querySelector('.tv-progress:not([disabled])');if(progress){event.preventDefault();progress.focus();return}}
  if(current&&(/INPUT|TEXTAREA/.test(current.tagName)&&!current.readOnly))return;
  if(current&&(current.classList.contains('tv-player-play')||current.classList.contains('tv-player-surface'))&&dir[1]===1){const target=document.querySelector('.vod-start');if(target&&!target.disabled){event.preventDefault();target.focus();target.scrollIntoView({block:'nearest'});return}}
  if(current&&current.closest('.vod-buttons')&&dir[1]===-1){const target=document.querySelector('.tv-player-play:not([hidden])')||document.querySelector('.tv-player-surface:not([hidden])');if(target){event.preventDefault();target.focus();target.scrollIntoView({block:'nearest'});return}}
  if(current&&current.classList.contains('vod-back')&&dir[1]===1){const target=document.querySelector('.tv-player-play:not([hidden])')||document.querySelector('.tv-player-surface:not([hidden])');if(target){event.preventDefault();target.focus();target.scrollIntoView({block:'nearest'});return}}
  if(current&&(current.classList.contains('tv-player-play')||current.classList.contains('tv-player-surface'))&&dir[1]===-1){const target=document.querySelector('.vod-back');if(target){event.preventDefault();target.focus();target.scrollIntoView({block:'nearest'});return}}
  const scope=document.querySelector('.overlay')||document.querySelector('.trailer-overlay')||app;
  const candidates=[...scope.querySelectorAll('button:not([disabled]):not([tabindex="-1"]),input:not([disabled]),select:not([disabled]),video[controls],[tabindex="0"]')].filter(isVisible);
  if(!candidates.length)return;const r=current&&current!==document.body?current.getBoundingClientRect():null;
  if(!r||!r.width){event.preventDefault();const near=candidates.find(x=>{const a=x.getBoundingClientRect();return a.top>=0&&a.top<innerHeight})||candidates[0];near.focus();return}
  const cx=r.left+r.width/2,cy=r.top+r.height/2;let best=null,bestScore=Infinity;
  for(const candidate of candidates){if(candidate===current)continue;const b=candidate.getBoundingClientRect(),dx=b.left+b.width/2-cx,dy=b.top+b.height/2-cy;const primary=dir[0]?dx*dir[0]:dy*dir[1],secondary=Math.abs(dir[0]?dy:dx);if(primary<=2)continue;const score=primary+secondary*2.4;if(score<bestScore){bestScore=score;best=candidate}}
  if(best){event.preventDefault();best.focus({preventScroll:true});best.scrollIntoView({block:'nearest',inline:'nearest'});if(dir[1])revealShelfHeading(best)}
 },true);
})();
function enterTVLiveFullscreen(video){const box=video.closest('.preview-box'),button=box.querySelector('#fullscreen');hideLiveControls(box);box.classList.add('is-tv-fullscreen');button.title='Sair da tela cheia';button.focus({preventScroll:true})}
