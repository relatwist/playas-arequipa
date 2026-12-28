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
