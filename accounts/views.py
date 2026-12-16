from datetime import datetime, timedelta, timezone

from django.contrib.auth import get_user_model, login
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LogoutView
from django.db import IntegrityError, transaction
from django.db.models import F
from django.shortcuts import redirect, render
from django.utils.crypto import salted_hmac
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods

from .forms import LoginForm, SignupForm
from .models import AuthAttempt


@transaction.atomic
def allow_attempt(request, action):
    # Shared across workers; only keyed digests and short-lived counts are stored.
    now = datetime.now(timezone.utc)
    interval = 600
    window = int(now.timestamp()) // interval
    until = datetime.fromtimestamp((window + 1) * interval, timezone.utc)
    email = request.POST.get("email", "")[:254].strip().lower()
    # A site-wide ceiling bounds new counter rows even if identifiers rotate.
    buckets = [("site", 600 if action == "login" else 120), ("email:" + email, 12 if action == "login" else 6)]
    for target, limit in buckets:
        key = salted_hmac("stylemorph.auth.rate", f"{action}:{window}:{target}", algorithm="sha256").hexdigest()
        AuthAttempt.objects.get_or_create(key=key, defaults={"expires_at": until + timedelta(minutes=10)})
        if not AuthAttempt.objects.filter(key=key, hits__lt=limit).update(hits=F("hits") + 1):
            return False
    AuthAttempt.objects.filter(expires_at__lt=now).delete()
    return True


def auth_form(request, signup=False):
    if request.user.is_authenticated:
        return redirect("account")
    form_class = SignupForm if signup else LoginForm
    extra = {} if signup else {"request": request}
    if request.method == "POST" and not allow_attempt(request, "signup" if signup else "login"):
        response = render(request, "account.html", {"signup": signup, "form": form_class(**extra), "limited": True}, status=429)
        response["Retry-After"] = "600"
        return response
    form = form_class(request.POST if request.method == "POST" else None, **extra)
    if request.method == "POST" and form.is_valid():
        if signup:
            User = get_user_model()
            try:
                with transaction.atomic():
                    user = User.objects.create_user(form.cleaned_data["email"], form.cleaned_data["password1"])
            except IntegrityError:
                if not User.objects.filter(email=form.cleaned_data["email"]).exists():
                    raise
                form.add_error(None, "Could not create an account with those details. If you already registered, sign in.")
            else:
                login(request, user)
                return redirect("account")
        else:
            login(request, form.user)
            return redirect("account")
    return render(request, "account.html", {"signup": signup, "form": form})


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def sign_in(request):
    return auth_form(request)


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def sign_up(request):
    return auth_form(request, signup=True)


@never_cache
@login_required
@require_http_methods(["GET"])
def account(request):
    return render(request, "account.html", {"member": request.user})


class SignOut(LogoutView):
    next_page = "login"
