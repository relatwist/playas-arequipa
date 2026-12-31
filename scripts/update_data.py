"""Fetch public weather and recent news; never infer official safety status."""
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from pathlib import Path
import json, time, re, unicodedata, math, xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError

SECTORS = {"Camaná":(-16.62,-72.71),"Mollendo":(-17.02,-72.01),"Ilo":(-17.64,-71.34),"Arequipa":(-16.409,-71.537)}
ROAD_POINTS = {"El Pedregal":(-16.36261,-72.19126),"La Joya":(-16.4238,-71.81834),"El Fiscal":(-17.03111,-71.70724),"Moquegua":(-17.19417,-70.93333)}
NOW = datetime.now(timezone.utc)
# Last successful forecast from the published 28 Dec 2026 snapshot.
WEATHER_SEED = json.loads('{"Camaná":{"items":[{"date":"2026-12-28","max":25.5,"min":22.8,"chance":100,"rain":4.7,"code":53},{"date":"2026-12-29","max":26.0,"min":23.0,"chance":100,"rain":3.8,"code":53},{"date":"2026-12-30","max":25.6,"min":23.4,"chance":100,"rain":7.3,"code":53},{"date":"2026-12-31","max":26.1,"min":23.5,"chance":94,"rain":5.7,"code":53},{"date":"2027-01-01","max":27.4,"min":23.7,"chance":61,"rain":0.9,"code":51},{"date":"2027-01-02","max":27.0,"min":23.6,"chance":78,"rain":2.7,"code":53},{"date":"2027-01-03","max":26.3,"min":22.7,"chance":18,"rain":1.2,"code":51}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Mollendo":{"items":[{"date":"2026-12-28","max":24.2,"min":22.5,"chance":100,"rain":10.4,"code":55},{"date":"2026-12-29","max":25.0,"min":22.5,"chance":100,"rain":12.1,"code":80},{"date":"2026-12-30","max":25.7,"min":22.7,"chance":100,"rain":6.4,"code":55},{"date":"2026-12-31","max":25.5,"min":23.3,"chance":94,"rain":6.6,"code":53},{"date":"2027-01-01","max":26.3,"min":23.5,"chance":76,"rain":1.8,"code":51},{"date":"2027-01-02","max":26.3,"min":22.6,"chance":82,"rain":3.0,"code":51},{"date":"2027-01-03","max":26.3,"min":22.1,"chance":39,"rain":1.2,"code":51}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Ilo":{"items":[{"date":"2026-12-28","max":25.7,"min":23.8,"chance":80,"rain":2.4,"code":53},{"date":"2026-12-29","max":26.0,"min":23.9,"chance":46,"rain":3.6,"code":53},{"date":"2026-12-30","max":26.8,"min":24.1,"chance":49,"rain":0.2,"code":51},{"date":"2026-12-31","max":26.8,"min":24.3,"chance":22,"rain":0.6,"code":51},{"date":"2027-01-01","max":27.2,"min":24.4,"chance":10,"rain":0.0,"code":45},{"date":"2027-01-02","max":27.5,"min":24.1,"chance":8,"rain":0.0,"code":45},{"date":"2027-01-03","max":28.0,"min":23.7,"chance":6,"rain":0.0,"code":3}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"},"Arequipa":{"items":[{"date":"2026-12-28","max":22.9,"min":12.9,"chance":14,"rain":0.0,"code":3},{"date":"2026-12-29","max":24.4,"min":13.7,"chance":91,"rain":1.1,"code":51},{"date":"2026-12-30","max":24.0,"min":12.7,"chance":55,"rain":3.4,"code":55},{"date":"2026-12-31","max":23.6,"min":10.6,"chance":55,"rain":2.6,"code":53},{"date":"2027-01-01","max":23.9,"min":12.7,"chance":37,"rain":0.6,"code":51},{"date":"2027-01-02","max":25.1,"min":13.4,"chance":20,"rain":0.0,"code":3},{"date":"2027-01-03","max":25.3,"min":13.7,"chance":20,"rain":0.0,"code":3}],"fetched_at":"2026-12-28T23:06:19.476829+00:00"}}')
def get(url):
    with urlopen(Request(url,headers={"User-Agent":"PlayasArequipa/1.0 (public information)"}),timeout=20) as r:
        return r.read(4_000_000)
def finite(value):
    return isinstance(value,(int,float)) and not isinstance(value,bool) and math.isfinite(value)

def multi_weather(locations, model=None):
    q={"latitude":",".join(str(coords[0]) for coords in locations.values()),
       "longitude":",".join(str(coords[1]) for coords in locations.values()),
       "daily":"temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code",
       "hourly":"precipitation,weather_code,is_day,cloud_cover,temperature_2m",
       "current":"temperature_2m,weather_code,is_day,cloud_cover,precipitation",
       "timezone":"America/Lima","forecast_days":7,"cell_selection":"land"}
    if model:
        q["models"]=model
    else:
        q["daily"]+=",precipitation_probability_max"
        q["hourly"]+=",precipitation_probability"
    result=json.loads(get("https://api.open-meteo.com/v1/forecast?"+urlencode(q)))
    if not isinstance(result,list) or len(result)!=len(locations):
        raise ValueError("Unexpected multi-location forecast")
    forecasts={}
    for city,response in zip(locations,result):
        try:
            d=response["daily"]; h=response.get("hourly",{})
            def at(series, name, i):
                vals=series.get(name,[])
                return vals[i] if i<len(vals) else None
            hourly=[{"time":stamp,"chance":at(h,"precipitation_probability",i),"rain":at(h,"precipitation",i),"code":at(h,"weather_code",i),"day":at(h,"is_day",i),"cloud":at(h,"cloud_cover",i),"temp":at(h,"temperature_2m",i)} for i,stamp in enumerate(h.get("time",[])) if isinstance(stamp,str)]
            daily=[]
            for i,day in enumerate(d["time"]):
                daylight=[row for row in hourly if row["time"].startswith(day+"T") and row["day"]==1 and finite(row["code"])]
                codes=Counter(row["code"] for row in daylight)
                dry=Counter({k:v for k,v in codes.items() if k in (0,1,2,3)})
                code=(dry.most_common(1)[0][0] if dry and sum(dry.values())>len(daylight)/2 else codes.most_common(1)[0][0]) if codes else at(d,"weather_code",i)
                wet_hours=sum(1 for row in daylight if finite(row["rain"]) and row["rain"]>=.1)
                daily.append({"date":day,"max":at(d,"temperature_2m_max",i),"min":at(d,"temperature_2m_min",i),"chance":at(d,"precipitation_probability_max",i),"rain":at(d,"precipitation_sum",i),"code":at(d,"weather_code",i),"day_code":code,"wet_hours":wet_hours if daylight else None,"day_hours":len(daylight)})
            c=response.get("current",{})
            current={"time":c.get("time"),"temp":c.get("temperature_2m"),"code":c.get("weather_code"),"day":c.get("is_day"),"cloud":c.get("cloud_cover"),"rain":c.get("precipitation")}
            if not isinstance(current["time"],str) or not finite(current["code"]):current=None
            forecasts[city]={"items":daily,"hourly":hourly,"current":current}
        except (KeyError,TypeError,IndexError,AttributeError,ValueError):
            continue
    return forecasts

def fetch_model(model):
    try:
        return multi_weather(SECTORS,model)
    except Exception as e:
        print(model,type(e).__name__,str(e)[:200])
        return {}

def metar_observations():
    stations={"SPQU":"Arequipa","SPLO":"Ilo"}
    try:
        rows=json.loads(get("https://aviationweather.gov/api/data/metar?"+urlencode({"ids":",".join(stations),"format":"json","hours":3})))
    except Exception as e:
        print("METAR",type(e).__name__,str(e)[:200]);return {}
    output={}
    if not isinstance(rows,list):return output
    for row in rows:
        try:
            city=stations.get(row.get("icaoId"))
            if not city:continue
            stamp=row.get("obsTime")
            if finite(stamp): observed=datetime.fromtimestamp(stamp,timezone.utc)
            else: observed=datetime.fromisoformat(str(row.get("reportTime","")).replace("Z","+00:00"))
            if observed.tzinfo is None:observed=observed.replace(tzinfo=timezone.utc)
            if not NOW-timedelta(hours=2)<=observed<=NOW+timedelta(minutes=10):continue
            if city in output and output[city]["time"]>=observed.isoformat():continue
            wx=str(row.get("wxString") or "").upper()
            cloud=row.get("clouds") or []
            covers={str(layer.get("cover","")).upper() for layer in cloud if isinstance(layer,dict)}
            raw=str(row.get("rawOb",""))
            if "TS" in wx: condition="Tormenta";code=95
            elif "RA" in wx: condition="Lluvia";code=61
            elif "DZ" in wx: condition="Llovizna";code=51
            elif "FG" in wx or "BR" in wx:condition="Neblina";code=45
            elif "OVC" in covers: condition="Cubierto";code=3
            elif "BKN" in covers: condition="Mayormente nublado";code=3
            elif covers.intersection({"SCT","FEW"}):condition="Parcialmente nublado";code=2
            elif covers.intersection({"CLR","SKC","NSC","NCD"}) or " CAVOK" in raw:condition="Sin nubosidad significativa reportada";code=0
            else:condition="Condición del cielo no especificada";code=None
            output[city]={"station":row["icaoId"],"time":observed.isoformat(),"temp":row.get("temp") if finite(row.get("temp")) else None,"code":code,"condition":condition}
        except (ValueError,TypeError,OverflowError,AttributeError,KeyError):
            continue
    return output


SENAMHI_WIS = "https://wis.senamhi.gob.pe/oapi/collections/urn%3Awmo%3Amd%3Ape-senamhi%3Asynop-hourly/items"
def senamhi_read(city, coords, payload):
    """Read recent nearby station GeoJSON observations; do not infer dry weather from missing rain."""
    lat, lon = coords
    reports={}
    for feature in payload.get("features",[]):
        try:
            p=feature["properties"]; xy=feature["geometry"]["coordinates"]
            station=p["wigos_station_identifier"]
            if not isinstance(station,str) or not re.fullmatch(r"[0-9A-Za-z-]{3,80}",station):continue
            if not all(finite(v) for v in xy[:2]):continue
            distance=111.2*math.hypot(xy[1]-lat,(xy[0]-lon)*math.cos(math.radians(lat)))
            if distance>15:continue
            # Do not use inland mountain stations as representative of coastal weather.
            if city!="Arequipa" and len(xy)>2 and finite(xy[2]) and xy[2]>250:continue
            stamp=datetime.fromisoformat(str(p["phenomenonTime"]).replace("Z","+00:00"))
            if stamp.tzinfo is None or not NOW-timedelta(hours=2)<=stamp<=NOW+timedelta(minutes=5):continue
            value=p.get("value")
            if not finite(value):continue
            units=str(p.get("units","")).strip().casefold()
            name=p.get("name")
            key=(station,stamp)
            obs=reports.setdefault(key,{"station":station,"time":stamp.isoformat(),"distance_km":round(distance,1)})
            if name=="air_temperature" and units in ("celsius","degree celsius","degrees celsius","°c","degc","c"):
                if -15<=value<=50:obs["temp"]=round(value,1)
            elif name=="air_temperature" and units in ("kelvin","k"):
                if 258<=value<=323:obs["temp"]=round(value-273.15,1)
            elif name in ("cloud_cover","total_cloud_cover","cloud_cover_total") and units in ("%","percent","percentage"):
                if 0<=value<=100:obs["cloud"]=round(value)
            # No interpretation of unqualified precipitation periods or weather-code tables.
        except (KeyError,TypeError,ValueError,IndexError,AttributeError,OverflowError):
            continue
    usable=[(k,v) for k,v in reports.items() if "temp" in v or "cloud" in v]
    if not usable:return {"ok":False,"reason":"no_recent"}
    _,best=min(usable,key=lambda kv:(-int("cloud" in kv[1]),kv[1]["distance_km"],-kv[0][1].timestamp()))
    return {"ok":True,**best}
def senamhi_city(city,coords):
    lat,lon=coords
    try:
        query={"f":"json","bbox":f"{lon-.15},{lat-.15},{lon+.15},{lat+.15}","datetime":(NOW-timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")+"/"+NOW.strftime("%Y-%m-%dT%H:%M:%SZ"),"limit":500}
        data=json.loads(get(SENAMHI_WIS+"?"+urlencode(query)))
        if not isinstance(data,dict) or not isinstance(data.get("features"),list):raise ValueError("Unexpected GeoJSON")
        result=senamhi_read(city,coords,data)
        print("SENAMHI",city,"rows",len(data["features"]),"status",result.get("reason","recent"))
        return result
    except Exception as e:
        print("SENAMHI",city,type(e).__name__,str(e)[:160])
        return {"ok":False,"reason":"unavailable"}
def senamhi_all():
    with ThreadPoolExecutor(max_workers=4) as pool:
        return dict(zip(SECTORS,pool.map(senamhi_city,SECTORS,SECTORS.values())))

def weather_all():
    with ThreadPoolExecutor(max_workers=4) as pool:
        primary=pool.submit(multi_weather,{**SECTORS,**ROAD_POINTS})
        ecmwf=pool.submit(fetch_model,"ecmwf_ifs025")
        gfs=pool.submit(fetch_model,"ncep_gfs_global")
        obs=pool.submit(metar_observations)
        try: forecasts=primary.result()
        except Exception as e:
            print("Open-Meteo",type(e).__name__,str(e)[:200]);forecasts={}
        model_results={"ECMWF":ecmwf.result(),"GFS":gfs.result()}
        observations=obs.result()
    for city in forecasts:
        if city in SECTORS:
            forecasts[city]["models"]={name:{"items":model[city]["items"],"current":model[city].get("current"),"fetched_at":NOW.isoformat()} for name,model in model_results.items() if city in model}
            forecasts[city]["observation"]=observations.get(city)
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
    senamhi=senamhi_all()
    for city in SECTORS:
        entry={"senamhi":senamhi.get(city,{"ok":False,"reason":"unavailable"})}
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
            weather_state[city]={"items":items,"fetched_at":NOW.isoformat(),"hourly":hourly,"hourly_fetched_at":hourly_at,"hourly_cached":bool(hourly and not fresh.get("hourly")),"current":fresh.get("current"),"models":fresh.get("models",{}),"observation":fresh.get("observation")}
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
    data["route_weather"]={name:{"items":fresh_weather[name]["items"],"current":fresh_weather[name].get("current"),"fetched_at":NOW.isoformat()} for name in ROAD_POINTS if name in fresh_weather}
    state["_weather"]=weather_state
    Path(".state").mkdir(exist_ok=True)
    Path(".state/last-good.json").write_text(json.dumps(state,ensure_ascii=False,indent=2))
    return data

if __name__=="__main__":
    Path("public/data.json").write_text(json.dumps(fetch(),ensure_ascii=False,indent=2))
