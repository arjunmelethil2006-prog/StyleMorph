from django.urls import path
from studio import views
from studio.barbers import nearby
urlpatterns = [
    path("",views.home,name="home"),
    path("api/recommend/",views.recommend,name="recommend"),
    path("api/barbers/",nearby,name="nearby_barbers"),
    path("multi-angle/",views.multi_angle_tryon,name="multi_angle_tryon"),
    path("healthz/",views.health,name="health"),
    path("manifest.webmanifest",views.manifest,name="manifest"),
    path("sw.js",views.service_worker,name="sw"),
]
