(function(){
 'use strict';
 const originFetch=window.fetch.bind(window),storageKey='lumi:webos:profiles';
 function profiles(){try{const result=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(result)?result:[]}catch{return []}}
 function importLaunchProfile(data){
  const seed=data&&data.lumiProfile;if(!seed||typeof seed.url!=='string'||!/^https?:\/\//i.test(seed.url))return;
  const all=profiles();if(all.some(p=>p.url===seed.url))return;
  all.push({id:'tv-'+Date.now()+'-'+Math.random().toString(36).slice(2),name:String(seed.name||'Meu perfil').slice(0,32),avatar:Number(seed.avatar)||0,url:seed.url});localStorage.setItem(storageKey,JSON.stringify(all));
  if(typeof showProfiles==='function')showProfiles();
 }
 document.addEventListener('webOSLaunch',event=>importLaunchProfile(event.detail));
 document.addEventListener('webOSRelaunch',event=>importLaunchProfile(event.detail));
 function reply(value,status){return {ok:status>=200&&status<300,status:status,json:()=>Promise.resolve(value)}}
 function request(route,profile,query,body){return new Promise((resolve,reject)=>{
  if(!window.webOS||!webOS.service){reject(new Error('Serviço webOS indisponível.'));return}
  webOS.service.request('luna://com.lumi.tv.service',{method:'invoke',parameters:{route:route,profile:profile,query:query,body:body},onSuccess:function(r){if(r.returnValue)resolve(reply(r.data,200));else reject(new Error(r.errorText||'Não foi possível carregar.'))},onFailure:function(){reject(new Error('Não foi possível acessar o serviço da TV.'))}});
 })}
 if(window.webOS&&webOS.service)window.lumiKeepAlive=webOS.service.request('luna://com.lumi.tv.service',{method:'keepAlive',parameters:{subscribe:true},subscribe:true,onFailure:function(){}});
 window.fetch=function(input,options){
  if(typeof input!=='string'||!input.startsWith('/api/'))return originFetch(input,options);
  const u=new URL(input,'http://localhost'),parts=u.pathname.split('/'),method=(options&&options.method)||'GET';let body={};try{if(options&&options.body)body=JSON.parse(options.body)}catch{}
  if(u.pathname==='/api/profiles'&&method==='GET')return Promise.resolve(reply(profiles().map(({id,name,avatar})=>({id,name,avatar})),200));
  if(u.pathname==='/api/profiles'&&method==='POST'){let url;try{url=new URL(body.url)}catch{}if(!body.name||!url||!['http:','https:'].includes(url.protocol))return Promise.resolve(reply({error:'Informe um nome e um endereço válido.'},400));const p={id:'tv-'+Date.now()+'-'+Math.random().toString(36).slice(2),name:String(body.name).trim().slice(0,32),avatar:Number(body.avatar)||0,url:body.url};const all=profiles();all.push(p);localStorage.setItem(storageKey,JSON.stringify(all));return Promise.resolve(reply({id:p.id,name:p.name,avatar:p.avatar},201))}
  if(parts[2]==='profiles'&&method==='DELETE'){localStorage.setItem(storageKey,JSON.stringify(profiles().filter(p=>p.id!==parts[3])));return Promise.resolve(reply({ok:true},200))}
  const profile=profiles().find(p=>p.id===parts[3]);if(!profile)return Promise.resolve(reply({error:'Perfil não encontrado.'},404));
  const query={};u.searchParams.forEach((v,k)=>{query[k]=v});let route=parts[4]||'items';if(parts[2]==='catalog'&&parts[4]==='resolve')route='resolve';
  return request(route,profile,query,body).catch(error=>reply({error:error.message},500));
 };
})();
