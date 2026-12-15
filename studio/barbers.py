from math import asin, cos, isfinite, radians, sin, sqrt
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import URLError
import json
import os
from django.core.cache import cache
from django.http import JsonResponse
from django.views.decorators.http import require_POST

def distance(a,b,c,d):
    lat,lng,dlat,dlng=map(radians,(a,b,c,d))
    h=sin((dlat-lat)/2)**2+cos(lat)*cos(dlat)*sin((dlng-lng)/2)**2
    return round(12742*asin(sqrt(min(1,max(0,h)))),1)

def map_url(query,place_id=None):
    args={"api":1,"query":query}
    if place_id: args["query_place_id"]=place_id
    return "https://www.google.com/maps/search/?"+urlencode(args)

def rank(rows,lat,lng):
    out=[]
    for p in rows:
        try:
            loc=p["location"]; name=p["displayName"]["text"]; rating=p.get("rating"); count=p.get("userRatingCount",0)
            if p.get("businessStatus")=="CLOSED_PERMANENTLY":continue
            km=distance(lat,lng,loc["latitude"],loc["longitude"])
            score=((rating*count+4.0*20)/(count+20)) if rating is not None else 0
            out.append((score,{"name":name,"address":p.get("formattedAddress",""),"rating":rating,"reviews":count,
                "km":km,"map_url":map_url(name+" "+p.get("formattedAddress",""),p["id"])}))
        except (KeyError,TypeError,ValueError):continue
    return [p for score,p in sorted(out,key=lambda item:(-item[0],item[1]["km"]))[:5]]

@require_POST
def nearby(request):
    if request.content_type!="application/json" or len(request.body)>512:
        return JsonResponse({"error":"Invalid location."},status=400)
    try:
        obj=json.loads(request.body); lat=obj["lat"]; lng=obj["lng"]
        if (type(lat) not in (int,float) or type(lng) not in (int,float) or
                not isfinite(lat) or not isfinite(lng) or not -90<=lat<=90 or not -180<=lng<=180):
            raise ValueError
    except (TypeError,ValueError,OverflowError,KeyError,UnicodeError):
        return JsonResponse({"error":"Invalid location."},status=400)
    # Round coordinates to roughly 100 m. Never save them.
    lat,lng=round(lat,3),round(lng,3)
    link=map_url(f"barber shops near {lat},{lng}")
    token=os.environ.get("GOOGLE_PLACES_API_KEY")
    if not token:
        return JsonResponse({"mode":"maps","map_url":link})
    # Conservatively limit calls per worker. Also set a real project quota in Google Cloud.
    key="barbers-quota"
    cache.add(key,0,60)
    try: permitted=cache.incr(key)<=5
    except ValueError: permitted=False
    if not permitted:
        return JsonResponse({"mode":"maps","map_url":link,"note":"Live ratings are busy. Open Google Maps instead."})
    query={"includedTypes":["barber_shop"],"maxResultCount":15,"rankPreference":"DISTANCE",
        "locationRestriction":{"circle":{"center":{"latitude":lat,"longitude":lng},"radius":5000.0}}}
    fields="places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.businessStatus"
    req=Request("https://places.googleapis.com/v1/places:searchNearby",data=json.dumps(query).encode(),headers={
        "X-Goog-Api-Key":token,"X-Goog-FieldMask":fields,"Content-Type":"application/json"},method="POST")
    try:
        with urlopen(req,timeout=6) as result:
            rows=json.load(result).get("places",[])
        places=rank(rows,lat,lng)
    except (URLError,OSError,ValueError,TypeError):
        return JsonResponse({"mode":"maps","map_url":link,"note":"Live ratings are unavailable. Open Google Maps instead."})
    response=JsonResponse({"mode":"ranked","map_url":link,"places":places})
    response["Cache-Control"]="no-store"
    return response
