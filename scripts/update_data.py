"""Fetch public weather and recent news; never infer official safety status."""
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from pathlib import Path
import json, time, xml.etree.ElementTree as ET
from urllib.error import HTTPError, URLError

SECTORS = {"Camaná":(-16.62,-72.71),"Mollendo":(-17.02,-72.01),"Ilo":(-17.64,-71.34),"Arequipa":(-16.409,-71.537)}
NOW = datetime.now(timezone.utc)
def get(url):
    with urlopen(Request(url,headers={"User-Agent":"PlayasArequipa/1.0 (public information)"}),timeout=20) as r:
        return r.read(4_000_000)
def weather(lat, lon):
    q=urlencode({"latitude":lat,"longitude":lon,"daily":"temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code","timezone":"America/Lima","forecast_days":7})
    d=json.loads(get("https://api.open-meteo.com/v1/forecast?"+q))["daily"]
    return [{"date":date,"max":d["temperature_2m_max"][i],"min":d["temperature_2m_min"][i],"chance":d["precipitation_probability_max"][i],"rain":d["precipitation_sum"][i],"code":d["weather_code"][i]} for i,date in enumerate(d["time"])]
def news(city):
    query=f'{city} Perú (huaicos OR lluvia OR carretera OR playas OR dengue) when:7d'
    q=urlencode({"q":query,"hl":"es-419","gl":"PE","ceid":"PE:es-419"})
    root=ET.fromstring(get("https://news.google.com/rss/search?"+q))
    result=[]; seen=set()
    for item in root.findall("./channel/item"):
        title=(item.findtext("title") or "").strip()
        link=(item.findtext("link") or "").strip()
        source=(item.findtext("source") or "").strip()
        try: published=parsedate_to_datetime(item.findtext("pubDate"))
        except (ValueError,TypeError): continue
        if published.tzinfo is None: published=published.replace(tzinfo=timezone.utc)
        if not NOW-timedelta(days=7)<=published<=NOW+timedelta(hours=1): continue
        if not title or urlparse(link).scheme!="https" or title.casefold() in seen: continue
        if source.casefold() in {"facebook","instagram","tiktok","youtube","x","twitter"}: continue
        if len(title)>240: continue
        seen.add(title.casefold()); result.append({"title":title,"url":link,"source":source,"published":published.isoformat()})
    return sorted(result,key=lambda x:x["published"],reverse=True)[:8]
def load_state():
    for path in (Path(".state/last-good.json"), Path("scripts/news-seed.json")):
        try:
            return json.loads(path.read_text())
        except (OSError, ValueError):
            continue
    return {}

def fetch():
    state=load_state()
    data={"attempted_at":NOW.isoformat(),"sectors":{}}
    for city,(lat,lon) in SECTORS.items():
        entry={}
        try:
            entry["weather"]={"ok":True,"items":weather(lat,lon)}
        except Exception as e:
            print(city,"weather",type(e).__name__,str(e)[:200])
            entry["weather"]={"ok":False,"items":[]}
        if city == "Arequipa":
            data["sectors"][city]=entry
            continue
        try:
            try:
                items=news(city)
            except (HTTPError, URLError, TimeoutError) as e:
                if isinstance(e, HTTPError) and e.code not in (429,500,502,503,504): raise
                time.sleep(3)
                items=news(city)
            fetched=NOW.isoformat()
            state[city]={"items":items,"fetched_at":fetched}
            entry["news"]={"ok":True,"cached":False,"items":items,"fetched_at":fetched}
        except Exception as e:
            cached=state.get(city,{})
            print(city,"news",type(e).__name__,str(e)[:200])
            entry["news"]={"ok":False,"cached":bool(cached.get("items")),"items":cached.get("items",[]),"fetched_at":cached.get("fetched_at")}
        data["sectors"][city]=entry
    Path(".state").mkdir(exist_ok=True)
    Path(".state/last-good.json").write_text(json.dumps(state,ensure_ascii=False,indent=2))
    return data

if __name__=="__main__":
    Path("public/data.json").write_text(json.dumps(fetch(),ensure_ascii=False,indent=2))
