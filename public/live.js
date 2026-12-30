(() => {
 const $=id=>document.getElementById(id);
 const elt=(tag,txt)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;return node};
 const date=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'});
 const statusDate=s=>{const d=new Date(s);return d.toLocaleDateString('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'2-digit'})+' · '+d.toLocaleTimeString('es-PE',{timeZone:'America/Lima',hour:'2-digit',minute:'2-digit',hour12:false})};
 let selected='Todas', limit=12, lastData=null, loading=false, lastCheck=0;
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
   $('news-source-note').textContent=failures.length?'La fuente automática no respondió en: '+failures.join(', ')+'. Los titulares guardados mantienen su fecha de publicación.':'';
   applyFilter();
 }
 const status=$('live-status');
 const refresh=elt('button','↻');refresh.type='button';refresh.className='news-refresh';refresh.title='Actualizar noticias';refresh.setAttribute('aria-label','Actualizar noticias');status.after(refresh);
 async function load(force=false){
   if(loading||(!force&&Date.now()-lastCheck<20000))return;
   loading=true;lastCheck=Date.now();refresh.disabled=true;refresh.textContent='↻';refresh.setAttribute('aria-label','Consultando actualizaciones');
   try{
     const res=await fetch('data.json?t='+Math.floor(Date.now()/60000)+(force?'&r='+Date.now():''),{cache:'no-store'});if(!res.ok)throw Error('Sin datos');
     const d=await res.json();if(!d?.sectors||!Number.isFinite(Date.parse(d.attempted_at)))throw Error('Datos inválidos');
     lastData=d;const stale=Date.now()-Date.parse(d.attempted_at)>60*60000;
     status.textContent=(stale?'Demorado · ':'Actualizado: ')+statusDate(d.attempted_at);
     setLiveForecasts(d);renderNews(d);document.dispatchEvent(new CustomEvent('coast-data',{detail:d}));
   }catch(e){
     status.textContent=lastData?'Sin conexión · '+statusDate(lastData.attempted_at):'Datos automáticos no disponibles';
     if(!lastData){setLiveForecasts(null);renderNews(null)}
   }finally{loading=false;refresh.disabled=false;refresh.textContent='↻';refresh.setAttribute('aria-label','Actualizar noticias')}
 }
 refresh.addEventListener('click',()=>load(true));
 applyFilter();load();setInterval(()=>{if(!document.hidden)load()},5*60*1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
 window.addEventListener('pageshow',()=>load());window.addEventListener('online',()=>load(true));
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
 {key:'camana809',town:'Camaná',kind:'restricted',title:'Activación de quebrada',where:'PE-1S · km 809 · Mariscal Cáceres',date:'26 dic 2026 · 4:17 p. m.',detail:'Registro SIGEA-261226-03: tránsito restringido en sentido sur–norte por activación de quebradas. SUTRAN también fue citado el 28 dic por un huaico entre los km 832 y 838, en José María Quimper. El estado actual de ambos sectores requiere confirmación.',url:official,source:'SUTRAN · registro mostrado en captura',secondaryUrl:'https://elbuho.pe/2026/12/panamericana-sur-en-arequipa-con-8-puntos-criticos-puentes-colapsados-derrumbes-y-huaicos-bloquean-la-via/',xy:[117,119]},
 {key:'guerreros',town:'Mollendo',kind:'restricted',title:'Tránsito restringido y alternado',where:'Bajada de Guerreros · Dv. Matarani–Matarani',date:'30 dic 2026 · aviso compartido',detail:'El aviso del MTC compartido el 30 de diciembre reporta cierre parcial y paso alternado para todos los vehículos por desprendimientos recurrentes de rocas, con maquinaria de limpieza y control de tránsito. Fuente: captura del aviso; enlace original no verificado. Consulta el estado vigente antes de salir.',url:'https://saecoe.mtc.gob.pe/visor',linkText:'Consultar mapa vial MTC',source:'MTC · captura compartida',xy:[329,189]},
 {key:'calaveritas',town:'Calaveritas',kind:'closed',title:'Cierre reportado de la Costanera',where:'Punta de Bombón · Calaveritas (ubicación aproximada)',date:'27 dic 2026 · reportado 29 dic',detail:'Cierre reportado el 27 dic. No se localizó confirmación de reapertura. La PNP recomienda evitar la Costanera Norte el 30 dic. y verificar la alternativa por Moquegua.',url:'https://diarioviral.pe/politica/provincias/lluvias-golpean-viviendas-y-playas-de-islay-64506',source:'Diario Viral',xy:[420,287]},
 {key:'ilo',town:'Ilo',kind:'restricted',title:'PNP recomienda evitar la Costanera Norte',where:'Costanera Norte · km 200 a 227',date:'30 dic 2026',detail:'Nuevas activaciones de quebradas el 29 dic. La PNP recomienda la alternativa por Moquegua y El Fiscal. No se confirma cierre total de toda la Costanera.',url:routes[2].src,source:'La Prensa Regional',xy:routes[2].pin}
 ];
 const style=document.createElement('style');
 style.textContent=`
 .incident-panel{background:white;border:1px solid #c5d4ce;border-radius:14px;margin:12px 0 16px;padding:16px}
 .incident-top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center}.incident-top h3{margin:0;font-size:18px}
 .incident-tools{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.incident-tools button{font-size:14px;padding:7px 11px}.incident-tools button[data-kind="closed"]{border-color:#b74b4a}.incident-tools button[data-kind="restricted"]{border-color:#bc781b}
 .incident-tools button[aria-pressed="true"]{background:#164b4e;color:#fff}.incident-list{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px}.incident-list button{flex:0 0 auto;text-align:left;border-radius:9px;font-size:14px;display:grid;gap:3px;border-left:5px solid #c17923}.incident-list button[data-kind="closed"]{border-left-color:#b73137}.incident-list button small{font-size:12px;color:inherit;font-weight:500}
 .incident-info{margin-top:8px;background:#f1f6f4;border-radius:9px;padding:12px 15px}.incident-info .incident-source{font-size:13px;font-weight:500;color:#48636a}.incident-info strong{display:block}.incident-info p{margin:5px 0 8px}
 .regional-map-tools{display:flex;justify-content:flex-end;gap:5px;padding:8px;background:#eaf2ef}.regional-map-tools button{padding:5px 12px;border-radius:7px;font-size:14px}
 .regional-layout figure svg{touch-action:pan-y;cursor:default;user-select:none}.regional-layout figure svg.is-zoomed{touch-action:none;cursor:grab}.regional-layout figure svg.is-zoomed:active{cursor:grabbing}
 @media(max-width:720px){.incident-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));overflow:visible}.incident-list button{min-width:0;white-space:normal;padding:8px 9px}.incident-list button small{line-height:1.2}.incident-panel{padding:12px}.regional-layout figure svg{display:block;width:100%;height:auto;aspect-ratio:696/486}}
 .road-alert-pin{cursor:pointer}.road-alert-pin text{stroke:none;fill:white;font-size:14px;font-weight:800;text-anchor:middle;pointer-events:none}.road-alert-pin circle[fill="#F07800"] + text{fill:#442a11}
 #regional figure svg :is([tabindex],[role="button"],a),#regional figure svg :is([tabindex],[role="button"],a):is(:focus,:focus-visible){outline:none!important}
 #regional figure svg .warntext{pointer-events:none}
 #regional figure svg .road-alert-pin>circle{pointer-events:all}
 #regional svg .road-alert-pin[data-route-tip]:is(:hover,:focus,:focus-visible){filter:none!important;stroke-width:initial}
 #regional svg .road-alert-pin:is(:hover,:focus,:focus-visible)>circle,#regional svg .place:is(:hover,:focus,:focus-visible)>circle,#regional svg :is(a,#aticoMap):focus-visible .road-cut-symbol,#regional svg .road-cut-symbol[data-route-tip]:is(:hover,:focus,:focus-visible){stroke:white!important;stroke-width:3!important;filter:drop-shadow(0 0 2px #315f64)!important}
 #regional svg .road-alert-pin.is-tip-pinned>circle{stroke:white!important;stroke-width:3!important;filter:drop-shadow(0 0 2px #315f64)!important}
 #peruMap :is([tabindex],[role="button"],a):is(:focus,:focus-visible){outline:none!important;filter:drop-shadow(0 0 2px white)}
 `;
 document.head.append(style);
 const panel=document.createElement('section');panel.className='incident-panel';
 panel.setAttribute('aria-label','Reportes viales');
 panel.innerHTML='<div class="incident-top"><h3>Alertas viales registradas</h3><a href="'+official+'" target="_blank" rel="noopener">Mapa oficial SUTRAN ↗</a></div><small>Reportes fechados · No sincronizados con SUTRAN. Confirma el estado vigente en el mapa oficial antes de viajar.</small><div class="incident-tools" aria-label="Filtrar alertas"></div><div class="incident-list"></div><div class="incident-info" hidden aria-live="polite"></div>';
 region.querySelector('#localities').after(panel);
 const buttons=panel.querySelector('.incident-tools'),list=panel.querySelector('.incident-list'),info=panel.querySelector('.incident-info');
 let filter='all',active=null;
 const routeFor={atico:1,chala:1,camana809:1,guerreros:0,calaveritas:2,ilo:2};
 const originalSelectRoute=selectRoute;
 selectRoute=function(i){
  if(active&&(routeFor[active]!==i||((active==='ilo'||active==='calaveritas')&&iloWay.startsWith('Moquegua')))){active=null;info.hidden=true;list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'))}
  originalSelectRoute(i);map.querySelectorAll('[data-route-tip]').forEach(p=>p.classList.add('route-tip-target'));
 };
 function show(r){
  if((r.key==='ilo'||r.key==='calaveritas')&&iloWay.startsWith('Moquegua'))iloWay=routes[2].way;
  selectRoute(routeFor[r.key]);
  active=r.key;info.hidden=false;info.replaceChildren();
  const head=document.createElement('strong');head.textContent=r.town+' · '+r.title;
  const state=document.createElement('small');state.textContent=(r.kind==='closed'?'Interrupción reportada':'Restricción reportada')+' · '+r.where+' · '+r.date;
  const p=document.createElement('p');p.textContent=r.detail;
  const a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener';a.textContent=r.linkText||'Ver reporte';a.title=r.source;a.setAttribute('aria-label','Ver reporte de '+r.source);a.className='incident-source';info.append(head,state,p,a);if(r.secondaryUrl){const b=document.createElement('a');b.href=r.secondaryUrl;b.target='_blank';b.rel='noopener';b.className='incident-source';b.textContent='Actualización 28 dic.';b.style.marginLeft='12px';info.append(b)}
  list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===active)));
 }
 const svgNs='http://www.w3.org/2000/svg';
 const markers=new Map();
 for(const r of records){
  if(r.target){const node=document.getElementById(r.target);if(node){markers.set(r.key,node);node.addEventListener('click',()=>show(r));node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')show(r)})}}
  if(!r.xy)continue;
  const [x,y]=r.xy,g=document.createElementNS(svgNs,'g');g.setAttribute('class','road-alert-pin');g.dataset.incident=r.key;g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',r.town+': '+r.title+' (ubicación aproximada)');
  for(const [tag,attributes] of [['circle',{cx:x,cy:y,r:12,fill:r.kind==='closed'?'#D62828':'#F07800',stroke:'#fff','stroke-width':2}],['text',{x:x,y:y+5}]]){
   const n=document.createElementNS(svgNs,tag);Object.entries(attributes).forEach(([k,v])=>n.setAttribute(k,v));if(tag==='text')n.textContent='!';g.append(n)
  }
  map.append(g);markers.set(r.key,g)
 }
 // Replace redundant pre-existing warning icons, keeping the original route selection.
 map.querySelectorAll('#spots > g').forEach(g=>g.style.display='none');
 const chala=map.querySelector('a[href="#noticia-chala"]');
 if(chala){markers.set('chala',chala);chala.addEventListener('click',e=>{e.preventDefault();show(records[1])})}
 function render(){
  list.replaceChildren();for(const r of records){const visible=filter==='all'||r.kind===filter;const m=markers.get(r.key);if(m){if(m.classList.contains('road-alert-pin')){m.style.display=visible?'':'none';if(!visible&&m.classList.contains('is-tip-pinned'))hideTip()}else m.style.opacity=visible?'1':'.42';}if(!visible)continue;
   const b=document.createElement('button');b.type='button';b.dataset.key=r.key;b.dataset.kind=r.kind;b.setAttribute('aria-pressed',String(active===r.key));b.textContent=r.town;
   const small=document.createElement('small');small.textContent=r.kind==='closed'?'Interrumpido · reporte':'Restringido · reporte';b.append(small);b.onclick=()=>show(r);list.append(b)
  }
  buttons.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===filter)));
  if(active&&!records.some(r=>r.key===active&&(filter==='all'||r.kind===filter))){active=null;info.hidden=true}
 }
 for(const [key,label] of [['all','Todos'],['closed','Interrupciones'],['restricted','Precaución']]){const b=document.createElement('button');b.type='button';b.dataset.kind=key;b.textContent=label+' · '+records.filter(r=>key==='all'||r.kind===key).length;b.onclick=()=>{filter=key;render()};buttons.append(b)}
 render();
 // Pan and zoom on the local map, without changing geographic accuracy.
 const figure=map.parentElement,bar=document.createElement('div');bar.className='regional-map-tools';bar.setAttribute('aria-label','Controles del mapa local');figure.insertBefore(bar,map);
 // Small route explanations; these are dated editorial assessments, not live status.
 map.querySelector('#aticoMap path[stroke=transparent]')?.setAttribute('pointer-events','none');
 const tips=[
  ['#trunk','Arequipa – KM 48','Conducir con precaución. No se localizaron incidencias específicas en la revisión del 30 dic. Consulta SUTRAN antes de salir.','unknown'],
  ['#r1','Arequipa – Camaná','Lluvias y huaico reportado en km 832–838 (José María Quimper). Paso hasta las playas sin confirmar.','caution'],
  ['#r0','Arequipa – Mollendo','MTC · aviso compartido el 30 dic.: cierre parcial y tránsito alternado en la bajada de Guerreros por caída recurrente de rocas. Maquinaria de limpieza en la zona. Confirma el paso vigente.','caution'],
  ['#inland','KM 48 – El Fiscal','Conducir con precaución. No se localizaron incidencias específicas en la revisión del 30 dic. Consulta SUTRAN antes de salir.','unknown'],
  ['#fiscal','El Fiscal – Cocachacra – Punta de Bombón','Acceso al valle de Tambo, Cocachacra, Mejía y Punta de Bombón desde El Fiscal. Precaución por las lluvias recientes en Islay; confirma el paso. Para Ilo, usa la alternativa interior por Moquegua previa verificación.','caution'],
  ['#iloCoast','Punta de Bombón – Ilo','Evitar por alerta PNP del 30 dic.: afectaciones km 200–227 y cierre reportado el 27 dic. en Calaveritas. No implica cierre total de toda la ruta.','closed'],
  ['#aticoMap path[d^="M142 128 L125"]','Camaná – Ocoña','Precaución: quebrada activada en el km 809. Restricción reportada por SUTRAN.','caution'],
  ['#aticoMap path[d^="M87 98 L71"]','Ocoña – Ático','Interrupción reportada por huaicos y daños en la carretera.','closed'],
  ['a[href="#noticia-chala"] path','Ático – Chala','Corte reportado en Las Muñequitas, km 620. Sin reapertura confirmada.','closed']
 ];
 // An alert icon opens the same local tooltip as a route, without moving
 // the map by expanding the separate incident panel above it.
 for(const r of records){
  const selector=r.xy?'[data-incident="'+r.key+'"]':r.key==='atico'?'#aticoMap .road-cut-symbol':r.key==='chala'?'a[href="#noticia-chala"] .road-cut-symbol':null;
  if(!selector)continue;
  const short=r.key==='guerreros'?'Tránsito alternado y cierre parcial en la bajada de Guerreros (Dv. Matarani–Matarani). Caída de rocas y limpieza en curso. Aviso del MTC compartido el 30 dic.':r.detail;
  tips.push([selector,r.town+' · '+r.title,short,r.kind==='closed'?'closed':'caution',true]);
 }
 for(const path of map.querySelectorAll('.secondary-hit'))tips.push(['#'+path.id,path.dataset.secondaryName,path.dataset.secondaryKind?path.dataset.secondaryInfo:path.dataset.secondaryInfo+' Estado vial sin verificar; consulta SUTRAN antes de usarla.',path.dataset.secondaryKind||'secondary']);
 const tip=document.createElement('div');tip.className='route-hover-tip';tip.id='route-hover-tip';tip.setAttribute('role','tooltip');tip.hidden=true;
 figure.style.position='relative';figure.append(tip);
 const tipCss=document.createElement('style');tipCss.textContent='.route-hover-tip{position:absolute;z-index:4;pointer-events:none;width:max-content;max-width:min(245px,calc(100% - 12px));padding:9px 11px;border-radius:8px;background:#fff;box-shadow:0 5px 18px #243f4040;border:1px solid #c5d4ce;border-left:4px solid #F07800;color:#173e43;font-size:12px;line-height:1.35}.route-hover-tip[data-kind=closed]{border-left-color:#D62828}.route-hover-tip[data-kind=secondary]{border-left-color:#929e9a}.route-hover-tip[data-kind=unknown]{border-left-color:#65a56b}.route-hover-tip strong{display:block;font-size:13px;margin-bottom:3px}.route-tip-target{cursor:pointer!important}.route-tip-target:focus-visible{outline:none;filter:drop-shadow(0 0 3px #174d50)}';document.head.append(tipCss);
 let pinned=null,shown=null;
 function hideTip(){tip.hidden=true;shown=null;pinned=null;map.querySelectorAll('.is-tip-pinned').forEach(g=>g.classList.remove('is-tip-pinned'));map.querySelectorAll('.secondary-link.is-pinned').forEach(g=>g.classList.remove('is-pinned'))}
 function showTip(path,record,e){
  map.querySelectorAll('.is-tip-pinned').forEach(g=>g.classList.remove('is-tip-pinned'));map.querySelectorAll('.secondary-link.is-pinned').forEach(g=>g.classList.remove('is-pinned'));if(pinned===path){path.classList.add('is-tip-pinned');path.closest('.secondary-link')?.classList.add('is-pinned')}shown=path;tip.dataset.kind=record[3];tip.replaceChildren();
  const name=document.createElement('strong');name.textContent=record[1];const msg=document.createElement('span');msg.textContent=record[2];tip.append(name,msg);tip.hidden=false;
  const frame=figure.getBoundingClientRect(),bounds=map.getBoundingClientRect();
  let x,y;
  if(!record[4]&&e&&Number.isFinite(e.clientX)&&e.clientX!==0){x=e.clientX;y=e.clientY}
  else{
   let point;
   if(!record[4]&&typeof path.getTotalLength==='function')point=path.getPointAtLength(path.getTotalLength()/2);
   else{const anchor=path.matches('circle')?path:path.querySelector(':scope > circle')||path;const bounds=anchor.getBBox();point=map.createSVGPoint();point.x=bounds.x+bounds.width/2;point.y=bounds.y+bounds.height/2;point=point.matrixTransform(anchor.getScreenCTM());x=point.x;y=point.y;}
   if(x===undefined){point=point.matrixTransform(path.getScreenCTM());x=point.x;y=point.y}
  }
  const left=Math.max(6,Math.min(frame.width-tip.offsetWidth-6,x-frame.left+12));
  let top=y-frame.top-tip.offsetHeight-12;
  if(top<bounds.top-frame.top+5)top=y-frame.top+15;
  top=Math.max(bounds.top-frame.top+5,Math.min(bounds.bottom-frame.top-tip.offsetHeight-5,top));
  tip.style.left=left+'px';tip.style.top=top+'px';
 }
 for(const record of tips){
  const path=map.querySelector(record[0]);if(!path)continue;
  path.classList.add('route-tip-target');path.setAttribute('data-route-tip','');path.setAttribute('role','button');path.setAttribute('tabindex','0');path.setAttribute('aria-label',record[1]+': '+record[2]);
  path.addEventListener('pointerenter',e=>{if(!pinned&&e.pointerType!=='touch')showTip(path,record,e)});
  path.addEventListener('pointerleave',()=>{if(!pinned&&shown===path)hideTip()});
  path.addEventListener('focus',()=>{if(!pinned)showTip(path,record)});
  path.addEventListener('blur',()=>{if(shown===path)hideTip()});
  path.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(pinned===path){hideTip();return}pinned=path;showTip(path,record,e)});
  path.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(pinned===path)hideTip();else{pinned=path;showTip(path,record)}}else if(e.key==='Escape')hideTip()});
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.route-tip-target'))hideTip()});
 // Keep the selected route highlighted without removing its interaction class.
 const initial=map.getAttribute('viewBox').split(/\s+/).map(Number);let view=initial.slice(),drag=null;
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const draw=()=>{hideTip();view[0]=clamp(view[0],initial[0],initial[0]+initial[2]-view[2]);view[1]=clamp(view[1],initial[1],initial[1]+initial[3]-view[3]);map.setAttribute('viewBox',view.join(' '));map.classList.toggle('is-zoomed',view[2]<initial[2]-0.01)};
 function zoom(f){const [x,y,w,h]=view,next=Math.max(initial[2]/4,Math.min(initial[2],w*f)),nh=next*initial[3]/initial[2];view=next>=initial[2]-0.01?initial.slice():[x+(w-next)/2,y+(h-nh)/2,next,nh];draw()}
 for(const [label,fn] of [['＋',()=>zoom(.7)],['−',()=>zoom(1/.7)],['Restablecer',()=>{view=initial.slice();draw()}]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',label==='＋'?'Acercar mapa':label==='−'?'Alejar mapa':'Restablecer mapa');b.onclick=fn;bar.append(b)}
 map.addEventListener('pointerdown',e=>{if(e.button!==0||!map.classList.contains('is-zoomed')||e.target.closest('a,[role="button"]'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,view:view.slice()};map.setPointerCapture(e.pointerId)});
 map.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const scale=map.getScreenCTM()?.a||1;view[0]=drag.view[0]-(e.clientX-drag.x)/scale;view[1]=drag.view[1]-(e.clientY-drag.y)/scale;draw()});
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(evt,()=>{drag=null});
 // Road-related headlines update independently of the manually reviewed road statuses.
 const recent=document.createElement('details');recent.style.cssText='margin-top:12px;border-top:1px solid #d5dfda;padding-top:9px';
 const heading=document.createElement('summary');heading.textContent='Noticias viales recientes';recent.append(heading);
 const recentBody=document.createElement('div');recentBody.style.cssText='display:grid;gap:8px;margin-top:8px;font-size:14px';recentBody.textContent='Esperando la consulta automática…';recent.append(recentBody);panel.append(recent);
 document.addEventListener('coast-data',e=>{
   const data=e.detail;const items=[];
   for(const city of ['Camaná','Mollendo','Ilo'])for(const item of data.sectors?.[city]?.news?.items||[]){
     if(!/huaico|huayco|carretera|tr[aá]nsito|v[ií]a|derrumbe|bloqueo|quebrada|panamericana|reapertura|deslizamiento/i.test(item.title))continue;
     if(!items.some(x=>x.url===item.url))items.push({...item,city});
   }
   recentBody.replaceChildren();const note=document.createElement('small');note.textContent='Titulares automáticos; no confirman por sí solos el estado actual de la carretera.';recentBody.append(note);
   for(const item of items.sort((a,b)=>String(b.published).localeCompare(String(a.published))).slice(0,6)){
     let url;try{url=new URL(item.url);if(url.protocol!=='https:')continue}catch{continue}
     const line=document.createElement('div'),a=document.createElement('a'),meta=document.createElement('small');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.title;meta.textContent=item.city+' · '+new Date(item.published).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'});meta.style.display='block';line.append(meta,a);recentBody.append(line)
   }
   if(recentBody.children.length===1){const msg=document.createElement('small');msg.textContent='No hay titulares viales disponibles en la última consulta.';recentBody.append(msg)}
 });
})();
