from django.contrib.auth import get_user_model
from django.test import Client, TestCase

User = get_user_model()


class AccountTests(TestCase):
    email = "sample@example.com"
    password = "Practice-only_S3a-Lamp0"

    def signup(self, **overrides):
        return self.client.post("/signup/", {
            "email": self.email.upper(), "password1": self.password, "password2": self.password, **overrides,
        })

    def test_guest_and_signup_login_logout(self):
        self.assertContains(self.client.get("/"), 'href="/account/"')
        self.assertEqual(self.client.get("/multi-angle/").status_code, 200)
        self.assertRedirects(self.client.get("/account/"), "/login/?next=/account/", fetch_redirect_response=False)
        self.assertContains(self.client.get("/login/"), "Continue as a guest")
        self.assertRedirects(self.signup(), "/account/")
        user = User.objects.get(email=self.email)
        self.assertNotEqual(user.password, self.password)
        self.assertTrue(user.check_password(self.password))
        response = self.client.get("/account/")
        self.assertContains(response, self.email)
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotContains(self.client.get("/"), self.email)
        self.assertEqual(self.client.get("/logout/").status_code, 405)
        self.assertRedirects(self.client.post("/logout/"), "/login/")
        self.assertEqual(self.client.get("/account/").status_code, 302)
        bad = self.client.post("/login/", {"email": self.email, "password": "not-the-password"})
        self.assertContains(bad, "didn’t match")
        self.assertRedirects(self.client.post("/login/", {"email": self.email.upper(), "password": self.password}), "/account/")

    def test_signup_validation_and_case_insensitive_duplicates(self):
        self.assertContains(self.signup(password2="different"), "passwords don’t match")
        self.assertContains(self.signup(password1="123", password2="123"), "too short")
        self.assertEqual(User.objects.count(), 0)
        self.signup()
        self.client.post("/logout/")
        self.assertContains(self.signup(email=self.email), "Could not create an account")
        self.assertEqual(User.objects.count(), 1)

    def test_auth_routes_require_csrf(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post("/signup/", {"email": self.email}).status_code, 403)
        self.assertEqual(client.post("/login/", {"email": self.email}).status_code, 403)
        self.assertEqual(client.post("/logout/").status_code, 403)
        token = client.get("/signup/").cookies["csrftoken"].value
        self.assertEqual(client.post("/signup/", {
            "email": self.email, "password1": self.password, "password2": self.password,
            "csrfmiddlewaretoken": token,
        }).status_code, 302)

    def test_rate_limit_and_no_cache(self):
        for _ in range(6):
            self.assertEqual(self.signup(password2="not-a-match").status_code, 200)
        response = self.signup()
        self.assertContains(response, "Too many attempts", status_code=429)
        self.assertEqual(response.headers["Retry-After"], "600")
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertEqual(User.objects.count(), 0)
