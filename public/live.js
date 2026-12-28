(() => {
  const $=id=>document.getElementById(id);
  const elt=(tag,txt)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;return node};
  const date=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'});
  const fmt=v=>v===null||v===undefined?'—':v;
  async function load(){
    try{
      const res=await fetch('data.json',{cache:'no-store'});if(!res.ok)throw Error('Sin datos');
      const d=await res.json();
      const stale=Date.now()-Date.parse(d.attempted_at)>2*3600000;
      $('live-status').textContent=(stale?'Datos posiblemente desactualizados. ':'')+'Último intento de consulta: '+date(d.attempted_at)+' (hora peruana).';
      $('live-weather').replaceChildren();$('live-news').replaceChildren();
      for(const [city,item] of Object.entries(d.sectors)){
        const card=elt('div');card.style.cssText='border:1px solid #c9d5d1;border-radius:8px;padding:12px';card.append(elt('strong',city));
        if(!item.weather.ok)card.append(elt('p','Pronóstico no disponible.'));
        else for(const w of item.weather.items.slice(0,5)){
          card.append(elt('p',w.date+' · '+fmt(w.max)+'° / '+fmt(w.min)+'° · lluvia '+fmt(w.chance)+'% · '+fmt(w.rain)+' mm'));
        }
        $('live-weather').append(card);
        const block=elt('section');block.append(elt('h4',city));
        if(!item.news.ok)block.append(elt('p','Fuente de noticias no disponible en esta consulta.'));
        else if(!item.news.items.length)block.append(elt('p','No se encontraron titulares recientes en esta búsqueda.'));
        else {const ul=elt('ul');for(const a of item.news.items){
          const li=elt('li'),link=elt('a',a.title);
          if(new URL(a.url).protocol!=='https:')continue;
          link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';
          li.append(link,elt('small',' · '+a.source+' · '+date(a.published)));ul.append(li);
        }block.append(ul)}
        $('live-news').append(block);
      }
    }catch(e){$('live-status').textContent='Datos automáticos todavía no disponibles. Consulta los enlaces oficiales.'}
  }
  load();
  setInterval(load,30*60*1000);
})();
