from django import forms
from django.contrib.auth import authenticate, get_user_model, password_validation
from django.core.exceptions import ValidationError

User = get_user_model()


class LoginForm(forms.Form):
    email = forms.EmailField(max_length=254, widget=forms.EmailInput(attrs={"autocomplete": "username", "placeholder": "you@example.com"}))
    password = forms.CharField(max_length=128, strip=False, widget=forms.PasswordInput(attrs={"autocomplete": "current-password"}))

    def __init__(self, *args, request, **kwargs):
        super().__init__(*args, **kwargs)
        self.request = request
        self.user = None

    def clean(self):
        values = super().clean()
        if "email" in values and "password" in values:
            self.user = authenticate(self.request, email=User.objects.normalize_email(values["email"]), password=values["password"])
            if not self.user:
                raise ValidationError("That email and password didn’t match.")
        return values


class SignupForm(forms.Form):
    email = forms.EmailField(max_length=254, widget=forms.EmailInput(attrs={"autocomplete": "username", "placeholder": "you@example.com"}))
    password1 = forms.CharField(label="Password", max_length=128, strip=False, widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}))
    password2 = forms.CharField(label="Confirm password", max_length=128, strip=False, widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}))

    def clean_email(self):
        return User.objects.normalize_email(self.cleaned_data["email"])

    def clean(self):
        values = super().clean()
        if "password1" in values:
            if "password2" in values and values["password1"] != values["password2"]:
                self.add_error("password2", "The passwords don’t match.")
            try:
                password_validation.validate_password(values["password1"], User(email=values.get("email", "")))
            except ValidationError as error:
                self.add_error("password1", error)
        return values
