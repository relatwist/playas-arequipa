"""Fetch public weather and recent news; never infer official safety status."""
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from pathlib import Path
import json, time, re, unicodedata, xml.etree.ElementTree as ET
from urllib.error import HTTPError, URLError

SECTORS = {"Camaná":(-16.62,-72.71),"Mollendo":(-17.02,-72.01),"Ilo":(-17.64,-71.34),"Arequipa":(-16.409,-71.537)}
NOW = datetime.now(timezone.utc)
# Last successful forecast from the published 28 Dec 2026 snapshot.
WEATHER_SEED = json.loads('{"Camaná":{"items":[{"date":"2026-12-28","max":25.5,"min":22.8,"chance":100,"rain":4.7,"code":53},{"date":"2026-12-29","max":26.0,"min":23.0,"chance":100,"rain":3.8,"code":53},{"date":"2026-12-30","max":25.6,"min":23.4,"chance":100,"rain":7.3,"code":53},{"date":"2026-12-31","max":26.1,"min":23.5,"chance":94,"rain":5.7,"code":53},{"date":"2027-01-01","max":27.4,"min":23.7,"chance":61,"rain":0.9,"code":51},{"date":"2027-01-02","max":27.0,"min":23.6,"chance":78,"rain":2.7,"code":53},{"date":"2027-01-03","max":26.3,"min":22.7,"chance":18,"rain":1.2,"code":51}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Mollendo":{"items":[{"date":"2026-12-28","max":24.2,"min":22.5,"chance":100,"rain":10.4,"code":55},{"date":"2026-12-29","max":25.0,"min":22.5,"chance":100,"rain":12.1,"code":80},{"date":"2026-12-30","max":25.7,"min":22.7,"chance":100,"rain":6.4,"code":55},{"date":"2026-12-31","max":25.5,"min":23.3,"chance":94,"rain":6.6,"code":53},{"date":"2027-01-01","max":26.3,"min":23.5,"chance":76,"rain":1.8,"code":51},{"date":"2027-01-02","max":26.3,"min":22.6,"chance":82,"rain":3.0,"code":51},{"date":"2027-01-03","max":26.3,"min":22.1,"chance":39,"rain":1.2,"code":51}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Ilo":{"items":[{"date":"2026-12-28","max":25.7,"min":23.8,"chance":80,"rain":2.4,"code":53},{"date":"2026-12-29","max":26.0,"min":23.9,"chance":46,"rain":3.6,"code":53},{"date":"2026-12-30","max":26.8,"min":24.1,"chance":49,"rain":0.2,"code":51},{"date":"2026-12-31","max":26.8,"min":24.3,"chance":22,"rain":0.6,"code":51},{"date":"2027-01-01","max":27.2,"min":24.4,"chance":10,"rain":0.0,"code":45},{"date":"2027-01-02","max":27.5,"min":24.1,"chance":8,"rain":0.0,"code":45},{"date":"2027-01-03","max":28.0,"min":23.7,"chance":6,"rain":0.0,"code":3}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Arequipa":{"items":[{"date":"2026-12-28","max":22.9,"min":12.9,"chance":14,"rain":0.0,"code":3},{"date":"2026-12-29","max":24.4,"min":13.7,"chance":91,"rain":1.1,"code":51},{"date":"2026-12-30","max":24.0,"min":12.7,"chance":55,"rain":3.4,"code":55},{"date":"2026-12-31","max":23.6,"min":10.6,"chance":55,"rain":2.6,"code":53},{"date":"2027-01-01","max":23.9,"min":12.7,"chance":37,"rain":0.6,"code":51},{"date":"2027-01-02","max":25.1,"min":13.4,"chance":20,"rain":0.0,"code":3},{"date":"2027-01-03","max":25.3,"min":13.7,"chance":20,"rain":0.0,"code":3}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"}}')
def get(url):
    with urlopen(Request(url,headers={"User-Agent":"PlayasArequipa/1.0 (public information)"}),timeout=20) as r:
        return r.read(4_000_000)
def weather_all():
    q=urlencode({"latitude":",".join(str(coords[0]) for coords in SECTORS.values()),"longitude":",".join(str(coords[1]) for coords in SECTORS.values()),"daily":"temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code","hourly":"precipitation_probability,precipitation,weather_code,is_day","timezone":"America/Lima","forecast_days":7})
    result=json.loads(get("https://api.open-meteo.com/v1/forecast?"+q))
    if not isinstance(result,list) or len(result)!=len(SECTORS):
        raise ValueError("Unexpected multi-location forecast")
    forecasts={}
    for city, response in zip(SECTORS,result):
        try:
            d=response["daily"]
            daily=[{"date":date,"max":d["temperature_2m_max"][i],"min":d["temperature_2m_min"][i],"chance":d["precipitation_probability_max"][i],"rain":d["precipitation_sum"][i],"code":d["weather_code"][i]} for i,date in enumerate(d["time"])]
        except (KeyError,TypeError,IndexError):
            continue
        hourly=[]
        try:
            h=response["hourly"]
            hourly=[{"time":stamp,"chance":h["precipitation_probability"][i],"rain":h["precipitation"][i],"code":h["weather_code"][i],"day":h["is_day"][i]} for i,stamp in enumerate(h["time"]) if isinstance(stamp,str)]
        except (KeyError,TypeError,IndexError):
            pass
        forecasts[city]={"items":daily,"hourly":hourly}
    return forecasts
# RSS search results can match article bodies rather than headlines, or the
# city name only in a related link. Require both a local reference and a
# travel-relevant topic in the headline itself (not the publisher suffix).
def normalize_title(text):
    text=unicodedata.normalize("NFKD", text.casefold())
    return " ".join(re.findall(r"[a-z0-9]+", "".join(ch for ch in text if not unicodedata.combining(ch))))

TOPIC = re.compile(r"\b(?:hua[yi]cos?|lluv\w*|llovizn\w*|precipitacion\w*|neblin\w*|inund\w*|anieg\w*|desliz\w*|derrumb\w*|socav\w*|quebrad\w*|desbord\w*|oleaj\w*|maretaz\w*|sism\w*|tsunami\w*|el nino|senamhi|sutran|provias|transit\w*|carreter\w*|panamericana|costanera|bloque\w*|restriccion\w*|vial\w*|puent\w*|playas?|balneari\w*|dengue|fumig\w*|salubr\w*|sanitari\w*|aguas residuales|contaminacion|pasajes?|transporte terrestre|aislam\w*|alerta meteorologica)\b")
LOCAL = {
    "Camaná": re.compile(r"\b(?:camana|ocona|atico|chala|caraveli|quilca|samuel pastor|jose maria quimper|mariscal caceres|la planchada|cerrillos|panamito|pozo colorado|el pedregal|majes)\b"),
    "Mollendo": re.compile(r"\b(?:mollendo|matarani|islay|mejia|catarindo|guerreros|cocachacra|punta de bombon|el fiscal|valle de tambo|dean valdivia)\b"),
    "Ilo": re.compile(r"\b(?:ilo|moquegua|pacocha|el algarrobal|zaparo|costanera norte|pozo de lizas|puerto ingles|boca del rio)\b"),
}
REGIONAL_COAST = re.compile(r"\b(?:costa|litoral|panamericana sur)\b")
def relevant_news(city, title, source=""):
    headline = title.strip()
    if source and headline.casefold().endswith((" - "+source).casefold()):
        headline = headline[:-(len(source)+3)]
    else:
        headline = headline.rsplit(" - ",1)[0]
    headline=normalize_title(headline)
    if not TOPIC.search(headline) or city not in LOCAL:
        return False
    if LOCAL[city].search(headline):
        return True
    # Shared alerts on the Arequipa coast are relevant for both local
    # destinations when the headline does not name a specific other sector.
    return (city in ("Camaná","Mollendo") and
            bool(re.search(r"\barequipa\b",headline)) and
            bool(REGIONAL_COAST.search(headline)) and
            not any(pattern.search(headline) for pattern in LOCAL.values()))

def filter_news(city, items):
    return [item for item in items if relevant_news(city,item.get("title",""),item.get("source",""))]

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
        if len(title)>240 or not relevant_news(city,title,source): continue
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
    weather_state={**WEATHER_SEED, **state.get("_weather", {})}
    local_date=(NOW-timedelta(hours=5)).date().isoformat()
    try:
        fresh_weather=weather_all()
    except Exception as e:
        print("Open-Meteo",type(e).__name__,str(e)[:200])
        fresh_weather={}
    for city in SECTORS:
        entry={}
        try:
            fresh=fresh_weather.get(city,{})
            items=fresh.get("items",[])
            if not items:
                raise ValueError("Empty forecast")
            prior=weather_state.get(city,{})
            hourly=fresh.get("hourly",[])
            hourly_at=NOW.isoformat() if hourly else prior.get("hourly_fetched_at")
            if not hourly:
                hourly=[h for h in prior.get("hourly",[]) if h.get("time","")[:10]>=local_date]
            weather_state[city]={"items":items,"fetched_at":NOW.isoformat(),"hourly":hourly,"hourly_fetched_at":hourly_at,"hourly_cached":bool(hourly and not fresh.get("hourly"))}
            entry["weather"]={"ok":True,"cached":False,**weather_state[city]}
        except Exception as e:
            print(city,"weather",type(e).__name__,str(e)[:200])
            cached=weather_state.get(city,{})
            items=[item for item in cached.get("items",[]) if item.get("date","")>=local_date]
            hourly=[h for h in cached.get("hourly",[]) if h.get("time","")[:10]>=local_date]
            entry["weather"]={"ok":bool(items),"cached":bool(items),"items":items,"fetched_at":cached.get("fetched_at"),"hourly":hourly,"hourly_fetched_at":cached.get("hourly_fetched_at"),"hourly_cached":bool(hourly)}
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
            items=filter_news(city,cached.get("items",[]))
            entry["news"]={"ok":False,"cached":bool(items),"items":items,"fetched_at":cached.get("fetched_at")}
            if cached:
                state[city]={**cached,"items":items}
        data["sectors"][city]=entry
    state["_weather"]=weather_state
    Path(".state").mkdir(exist_ok=True)
    Path(".state/last-good.json").write_text(json.dumps(state,ensure_ascii=False,indent=2))
    return data

if __name__=="__main__":
    Path("public/data.json").write_text(json.dumps(fetch(),ensure_ascii=False,indent=2))
