(() => {
 const $=id=>document.getElementById(id);
 const elt=(tag,txt)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;return node};
 const date=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'});
 function newsList(items){
   const ul=elt('ul');
   for(const a of items){
     const li=elt('li'),link=elt('a',a.title);
     try{if(new URL(a.url).protocol!=='https:')continue;}catch{continue;}
     link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';
     li.append(link,elt('small',a.source+' · '+date(a.published)));ul.append(li);
   }return ul;
 }
 async function load(){
  try{
   const res=await fetch('data.json',{cache:'no-store'});if(!res.ok)throw Error('Sin datos');
   const d=await res.json(), stale=Date.now()-Date.parse(d.attempted_at)>2*3600000;
   $('live-status').textContent=(stale?'Datos posiblemente desactualizados. ':'')+'Última consulta automática: '+date(d.attempted_at)+' (Perú).';
   setLiveForecasts(d);
   const news=$('live-news');news.replaceChildren();news.className='news-columns';
   for(const city of ['Camaná','Mollendo','Ilo']){
    const item=d.sectors[city],block=elt('section');block.className='news-sector';block.append(elt('h3',city));
    if(!item?.news?.ok)block.append(elt('p','Fuente de noticias no disponible.'));
    else if(!item.news.items.length)block.append(elt('p','No se encontraron titulares recientes.'));
    else{
     block.append(newsList(item.news.items.slice(0,3)));
     if(item.news.items.length>3){const details=elt('details');details.append(elt('summary','Ver más noticias'),newsList(item.news.items.slice(3)));block.append(details);}
    }news.append(block);
   }
  }catch(e){$('live-status').textContent='Datos automáticos no disponibles. Consulta los enlaces oficiales.';setLiveForecasts(null);}
 }
 load();setInterval(load,30*60*1000);
})();
