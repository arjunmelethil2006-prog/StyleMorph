from django.urls import path
from studio import views
urlpatterns = [
    path("",views.home,name="home"),
    path("api/recommend/",views.recommend,name="recommend"),
    path("healthz/",views.health,name="health"),
    path("manifest.webmanifest",views.manifest,name="manifest"),
    path("sw.js",views.service_worker,name="sw"),
]
