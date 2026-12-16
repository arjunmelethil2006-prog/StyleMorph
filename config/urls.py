from django.urls import path
from accounts import views as accounts
from studio import views
from studio.barbers import nearby
urlpatterns = [
    path("login/", accounts.sign_in, name="login"),
    path("signup/", accounts.sign_up, name="signup"),
    path("account/", accounts.account, name="account"),
    path("logout/", accounts.SignOut.as_view(), name="logout"),
    path("",views.home,name="home"),
    path("api/recommend/",views.recommend,name="recommend"),
    path("api/barbers/",nearby,name="nearby_barbers"),
    path("reference/<slug:slug>/", views.angle_sheet, name="angle_sheet"),
    path("multi-angle/",views.multi_angle_tryon,name="multi_angle_tryon"),
    path("healthz/",views.health,name="health"),
    path("manifest.webmanifest",views.manifest,name="manifest"),
    path("sw.js",views.service_worker,name="sw"),
]
