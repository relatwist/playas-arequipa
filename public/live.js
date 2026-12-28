(() => {
 const $=id=>document.getElementById(id);
 const elt=(tag,txt)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;return node};
 const date=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'});
 let selected='Todas', limit=12;
 const feed=$('live-news'), editorial=Array.from(feed.querySelectorAll('article[data-editorial]'));
 function applyFilter(){
   const cards=Array.from(feed.querySelectorAll('article')), matches=cards.filter(a=>selected==='Todas'||a.dataset.sector===selected);
   cards.forEach(a=>a.hidden=true); matches.slice(0,limit).forEach(a=>a.hidden=false);
   $('news-more').hidden=matches.length<=limit;
   $('news-empty').hidden=matches.length>0;
   $('news-filters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sector===selected)));
 }
 $('news-filters').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.sector;limit=12;applyFilter()}));
 $('news-more').addEventListener('click',()=>{limit+=12;applyFilter()});
 function article(a,city,info){
   let url;try{url=new URL(a.url);if(url.protocol!=='https:')return null}catch{return null}
   const card=elt('article');card.className='news-headline';card.dataset.sector=city;card.dataset.published=a.published;
   const meta=elt('div');meta.className='news-meta';
   const tag=elt('span',city.toUpperCase());tag.className='sector-tag';tag.dataset.sector=city;meta.append(tag);
   const type=elt('span',info.cached?'Titular guardado':'Titular automático');type.className='news-type';meta.append(type);
   const published=elt('time',date(a.published));published.className='news-date';published.dateTime=a.published;meta.append(published);
   const h=elt('h3'),link=elt('a',a.title);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';h.append(link);
   const source=elt('small',a.source);card.append(meta,h,source);
   if(info.cached&&info.fetched_at){const note=elt('small','Recuperado de la consulta del '+date(info.fetched_at));note.className='cache-note';card.append(note)}
   return card;
 }
 function renderNews(d){
   const cards=[...editorial], failures=[];
   for(const city of ['Camaná','Mollendo','Ilo']){
     const info=d?.sectors?.[city]?.news;
     if(!info?.ok)failures.push(city+(info?.cached?' (se muestran titulares guardados)':''));
     for(const a of info?.items||[]){const card=article(a,city,info);if(card)cards.push(card)}
   }
   cards.sort((a,b)=> (b.dataset.published||'').localeCompare(a.dataset.published||''));
   feed.replaceChildren(...cards);
   $('news-source-note').textContent=failures.length?'La fuente automática no respondió en: '+failures.join(', ')+'. Los titulares guardados mantienen su fecha de publicación.':'Titulares recopilados automáticamente y reportes editoriales. Consulta la fuente original.';
   applyFilter();
 }
 async function load(){
   try{
     const res=await fetch('data.json',{cache:'no-store'});if(!res.ok)throw Error('Sin datos');
     const d=await res.json(),stale=Date.now()-Date.parse(d.attempted_at)>2*3600000;
     $('live-status').textContent=(stale?'Datos posiblemente desactualizados. ':'')+'Última consulta automática: '+date(d.attempted_at)+' (Perú).';
     setLiveForecasts(d);renderNews(d);
   }catch(e){
     $('live-status').textContent='Datos automáticos no disponibles. Consulta los enlaces oficiales.';
     setLiveForecasts(null);renderNews(null);
   }
 }
 applyFilter();load();setInterval(load,30*60*1000);
})();

/* Reported incidents: dated reference records, not a live SUTRAN feed. */
(() => {
 const region=document.getElementById('regional');
 const map=region?.querySelector('figure svg');
 if(!map)return;
 const official='https://alertasviales.sutran.gob.pe/';
 const records=[
 {key:'atico',town:'Ático – Ocoña',kind:'closed',title:'Interrupción en la Panamericana Sur',where:'PE-1S · tramo Ático–Ocoña',date:'28 dic 2026',detail:'El cierre sigue reportado por el ministro de Transportes. No se ha confirmado la reapertura.',url:'https://www.exitosanoticias.pe/exitosa-peru/huaico-bloquea-tramo-via-ocona-atico-arequipa-transito-vehicular-peatonal-esta-restringido-alerta-mtc-n191291',source:'Exitosa / MTC',target:'aticoMap'},
 {key:'chala',town:'Chala',kind:'closed',title:'Huaico en Las Muñequitas',where:'PE-1S · km 620',date:'28 dic 2026 · 8:35 a. m.',detail:'Corte de la carretera reportado. No se ha confirmado la reapertura.',url:'https://diariocorreo.pe/edicion/arequipa/otro-huaico-destruye-tramo-de-la-panamericana-sur-en-chala-en-arequipa-y-bloquea-transito-video-noticia/',source:'Diario Correo'},
 {key:'camana809',town:'Camaná',kind:'restricted',title:'Activación de quebrada',where:'PE-1S · km 809 · Mariscal Cáceres',date:'26 dic 2026 · 4:17 p. m.',detail:'Registro SIGEA-261226-03: tránsito restringido en sentido sur–norte por activación de quebradas. El estado corresponde a la captura compartida; no se ha verificado en directo.',url:official,source:'SUTRAN · registro mostrado en captura',xy:[117,119]},
 {key:'matarani',town:'Mollendo',kind:'restricted',title:'Derrumbes en el acceso a Matarani',where:'Bajada de Guerreros / vía Arequipa–Matarani',date:'28 dic 2026',detail:'Cierre preventivo de la bajada de Guerreros y restricciones en la vía a Matarani reportados. No se ha confirmado reapertura total.',url:routes[0].src,source:'Yo Soy Independiente',xy:routes[0].pin},
 {key:'ilo',town:'Ilo',kind:'restricted',title:'Restricciones en la Costanera Norte',where:'Pacocha · km 224 y 227',date:'27 dic 2026',detail:'Restricciones asociadas a las quebradas La Gallina y Záparo. No se ha confirmado la reapertura total.',url:routes[2].src,source:'La Prensa Regional',xy:routes[2].pin}
 ];
 const style=document.createElement('style');
 style.textContent=`
 .incident-panel{background:white;border:1px solid #c5d4ce;border-radius:14px;margin:12px 0 16px;padding:16px}
 .incident-top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center}.incident-top h3{margin:0;font-size:18px}
 .incident-tools{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.incident-tools button{font-size:14px;padding:7px 11px}.incident-tools button[data-kind="closed"]{border-color:#b74b4a}.incident-tools button[data-kind="restricted"]{border-color:#bc781b}
 .incident-tools button[aria-pressed="true"]{background:#164b4e;color:#fff}.incident-list{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px}.incident-list button{flex:0 0 auto;text-align:left;border-radius:9px;font-size:14px;display:grid;gap:3px;border-left:5px solid #c17923}.incident-list button[data-kind="closed"]{border-left-color:#b73137}.incident-list button small{font-size:12px;color:inherit;font-weight:500}
 .incident-info{margin-top:8px;background:#f1f6f4;border-radius:9px;padding:12px 15px}.incident-info .incident-source{font-size:13px;font-weight:500;color:#48636a}.incident-info strong{display:block}.incident-info p{margin:5px 0 8px}
 .regional-map-tools{display:flex;justify-content:flex-end;gap:5px;padding:8px;background:#eaf2ef}.regional-map-tools button{padding:5px 12px;border-radius:7px;font-size:14px}
 .regional-layout figure svg{touch-action:none;cursor:grab;user-select:none}.regional-layout figure svg:active{cursor:grabbing}
 .road-alert-pin{cursor:pointer}.road-alert-pin:focus-visible{outline:3px solid #18484b}.road-alert-pin text{stroke:none;fill:white;font-size:14px;font-weight:800;text-anchor:middle}
 `;
 document.head.append(style);
 const panel=document.createElement('section');panel.className='incident-panel';
 panel.setAttribute('aria-label','Reportes viales');
 panel.innerHTML='<div class="incident-top"><h3>Alertas viales registradas</h3><a href="'+official+'" target="_blank" rel="noopener">Mapa oficial SUTRAN ↗</a></div><small>Reportes fechados, no sincronizados con SUTRAN. Los filtros afectan las fichas y sus marcadores, no el trazado de vías. Ubicaciones aproximadas; confirma el paso antes de viajar.</small><div class="incident-tools" aria-label="Filtrar alertas"></div><div class="incident-list"></div><div class="incident-info" hidden aria-live="polite"></div>';
 region.querySelector('#localities').after(panel);
 const buttons=panel.querySelector('.incident-tools'),list=panel.querySelector('.incident-list'),info=panel.querySelector('.incident-info');
 let filter='all',active=null;
 function show(r){
  active=r.key;info.hidden=false;info.replaceChildren();
  const head=document.createElement('strong');head.textContent=r.town+' · '+r.title;
  const state=document.createElement('small');state.textContent=(r.kind==='closed'?'Interrupción reportada':'Restricción reportada')+' · '+r.where+' · '+r.date;
  const p=document.createElement('p');p.textContent=r.detail;
  const a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener';a.textContent='Ver reporte';a.title=r.source;a.setAttribute('aria-label','Ver reporte de '+r.source);a.className='incident-source';info.append(head,state,p,a);
  list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===active)));
 }
 const svgNs='http://www.w3.org/2000/svg';
 const markers=new Map();
 for(const r of records){
  if(r.target){const node=document.getElementById(r.target);if(node){markers.set(r.key,node);node.addEventListener('click',()=>show(r));node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')show(r)})}}
  if(!r.xy)continue;
  const [x,y]=r.xy,g=document.createElementNS(svgNs,'g');g.setAttribute('class','road-alert-pin');g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',r.town+': '+r.title+' (ubicación aproximada)');
  for(const [tag,attributes] of [['circle',{cx:x,cy:y,r:12,fill:'#bb7013',stroke:'#fff','stroke-width':2}],['text',{x:x,y:y+5}]]){
   const n=document.createElementNS(svgNs,tag);Object.entries(attributes).forEach(([k,v])=>n.setAttribute(k,v));if(tag==='text')n.textContent='!';g.append(n)
  }
  g.addEventListener('click',()=>show(r));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show(r)}});map.append(g);markers.set(r.key,g)
 }
 // Replace redundant pre-existing warning icons, keeping the original route selection.
 map.querySelectorAll('#spots > g').forEach(g=>g.style.display='none');
 const chala=map.querySelector('a[href="#noticia-chala"]');
 if(chala){markers.set('chala',chala);chala.addEventListener('click',e=>{e.preventDefault();show(records[1])})}
 function render(){
  list.replaceChildren();for(const r of records){const visible=filter==='all'||r.kind===filter;const m=markers.get(r.key);if(m){if(m.classList.contains('road-alert-pin'))m.style.display=visible?'':'none';else m.style.opacity=visible?'1':'.42';}if(!visible)continue;
   const b=document.createElement('button');b.type='button';b.dataset.key=r.key;b.dataset.kind=r.kind;b.setAttribute('aria-pressed',String(active===r.key));b.textContent=r.town;
   const small=document.createElement('small');small.textContent=r.kind==='closed'?'Interrumpido · reporte':'Restringido · reporte';b.append(small);b.onclick=()=>show(r);list.append(b)
  }
  buttons.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===filter)));
  if(active&&!records.some(r=>r.key===active&&(filter==='all'||r.kind===filter))){active=null;info.hidden=true}
 }
 for(const [key,label] of [['all','Todos'],['closed','Interrupciones'],['restricted','Restricciones']]){const b=document.createElement('button');b.type='button';b.dataset.kind=key;b.textContent=label+' · '+records.filter(r=>key==='all'||r.kind===key).length;b.onclick=()=>{filter=key;render()};buttons.append(b)}
 render();
 // Pan and zoom on the local map, without changing geographic accuracy.
 const figure=map.parentElement,bar=document.createElement('div');bar.className='regional-map-tools';bar.setAttribute('aria-label','Controles del mapa local');figure.insertBefore(bar,map);
 const initial=map.getAttribute('viewBox').split(/\s+/).map(Number);let view=initial.slice(),drag=null;
 const draw=()=>map.setAttribute('viewBox',view.join(' '));
 function zoom(f){const [x,y,w,h]=view,next=Math.max(initial[2]/4,Math.min(initial[2],w*f)),nh=next*initial[3]/initial[2];view=[x+(w-next)/2,y+(h-nh)/2,next,nh];draw()}
 for(const [label,fn] of [['＋',()=>zoom(.7)],['−',()=>zoom(1/.7)],['Restablecer',()=>{view=initial.slice();draw()}]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',label==='＋'?'Acercar mapa':label==='−'?'Alejar mapa':'Restablecer mapa');b.onclick=fn;bar.append(b)}
 map.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('a,[role="button"]'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,view:view.slice()};map.setPointerCapture(e.pointerId)});
 map.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const scale=map.getScreenCTM()?.a||1;view[0]=drag.view[0]-(e.clientX-drag.x)/scale;view[1]=drag.view[1]-(e.clientY-drag.y)/scale;draw()});
 for(const evt of ['pointerup','pointercancel'])map.addEventListener(evt,()=>{drag=null});
})();
