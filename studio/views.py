import json
import os
from django.conf import settings
from django.http import JsonResponse, HttpResponse
from django.db import connection, DatabaseError
from django.shortcuts import get_object_or_404, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from .models import Hairstyle

SHAPES={"oval","round","square","oblong","heart","diamond","unsure"}
TEXTURES={"straight","wavy","curly","coily","unsure"}
LENGTHS={"short","medium","long","any"}
UPKEEPS={"low","medium","high","any"}
SPIN_STYLES={"textured-quiff","french-crop","low-taper","side-part","crew-cut","curly-taper"}

def serial(style):
    return {"slug":style.slug,"name":style.name,"headline":style.headline,"top":style.top,
        "sides":style.sides,"finish":style.finish,"upkeep":style.upkeep,
        "category":style.category,"note":style.barber_note,"illustrated":style.position<8,"spin":style.slug in SPIN_STYLES}

@require_GET
@ensure_csrf_cookie
def home(request):
    styles=list(Hairstyle.objects.all())
    return render(request,"home.html",{"styles":[serial(s) for s in styles],
        "places_enabled":bool(os.environ.get("GOOGLE_PLACES_API_KEY")),
        "style_rules":{s.slug:{"shapes":s.shapes,"textures":s.textures,"lengths":s.lengths,"upkeep":s.upkeep}
                       for s in styles}})

@require_POST
def recommend(request):
    if request.content_type != "application/json" or len(request.body)>2048:
        return JsonResponse({"error":"Send a small JSON preferences object."},status=400)
    try:
        p=json.loads(request.body)
    except (UnicodeError,ValueError):
        return JsonResponse({"error":"Invalid preferences."},status=400)
    if (not isinstance(p,dict) or set(p)!={"shape","texture","length","upkeep"} or
        any(not isinstance(p[k],str) or p[k] not in valid for k,valid in (
            ("shape",SHAPES),("texture",TEXTURES),("length",LENGTHS),("upkeep",UPKEEPS)))):
        return JsonResponse({"error":"Choose valid face shape and preferences."},status=400)
    output=[]
    for style in Hairstyle.objects.all():
        criteria=[(p["shape"],"unsure",style.shapes,"Face shape",35),
                  (p["texture"],"unsure",style.textures,"Hair texture",35),
                  (p["length"],"any",style.lengths,"Hair length",20),
                  (p["upkeep"],"any",[style.upkeep],"Maintenance",10)]
        active=sum(w for v,blank,allowed,label,w in criteria if v!=blank)
        hit=[(label,w) for v,blank,allowed,label,w in criteria if v!=blank and v in allowed]
        points=sum(w for _,w in hit)
        output.append({**serial(style),"fit":round(100*points/active) if active else None,
                       "reasons":[label for label,_ in hit]})
    output.sort(key=lambda row: -(row["fit"] or 0))
    return JsonResponse({"styles":output})

@require_GET
def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        if not Hairstyle.objects.exists():
            return JsonResponse({"status":"catalogue unavailable"},status=503)
    except DatabaseError:
        return JsonResponse({"status":"database unavailable"},status=503)
    return JsonResponse({"status":"ok"})

@require_GET
def manifest(request):
    return HttpResponse((settings.BASE_DIR/"static"/"manifest.webmanifest").read_text(),
                        content_type="application/manifest+json")

@require_GET
def service_worker(request):
    response=HttpResponse((settings.BASE_DIR/"static"/"sw.js").read_text(),
                          content_type="application/javascript")
    response["Cache-Control"]="no-cache"
    return response


@require_GET
def multi_angle_tryon(request):
    angles = [
        ("front","Front"), ("left-front","Left front"), ("right-front","Right front"),
        ("back","Back"), ("left-rear","Left rear"), ("right-rear","Right rear"),
    ]
    return render(request,"multi_angle.html",{
        "angles": angles, "styles": Hairstyle.objects.filter(slug__in=SPIN_STYLES),
    })

# The five-picture sheet selects existing AI-generated reference poses.
# Keep actual side labels; never mirror a reference because some cuts are asymmetric.
REFERENCE_FRAMES = (
    (0, "Front"),
    (1, "Left front"),
    (5, "Right front"),
    (4, "Right rear"),
    (3, "Back"),
)


@require_GET
def angle_sheet(request, slug):
    style = get_object_or_404(Hairstyle, slug=slug, slug__in=SPIN_STYLES)
    frames = [
        {"index": i, "label": label, "x": (i % 3) * 50, "y": (i // 3) * 100}
        for i, label in REFERENCE_FRAMES
    ]
    return render(request, "angle_sheet.html", {"style": style, "frames": frames})
