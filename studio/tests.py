import json
from django.test import Client,TestCase
from django.urls import reverse
from .models import Hairstyle

class StudioTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        response=self.client.get("/")
        self.token=response.cookies["csrftoken"].value
        self.values={"shape":"oval","texture":"wavy","length":"medium","upkeep":"medium"}

    def request_match(self, values, csrf=True):
        headers={"HTTP_X_CSRFTOKEN":self.token} if csrf else {}
        return self.client.post(reverse("recommend"),json.dumps(values),content_type="application/json",**headers)

    def test_home_uses_database_catalogue(self):
        self.assertEqual(Hairstyle.objects.count(),8)
        r=self.client.get("/")
        self.assertContains(r,"StyleMorph")
        self.assertContains(r,"Textured Quiff")
        self.assertContains(r,"csrfmiddlewaretoken")
        self.assertContains(r,"manifest.webmanifest")

    def test_wavy_oval_quiff_is_ranked_first(self):
        r=self.request_match(self.values)
        self.assertEqual(r.status_code,200)
        top=r.json()["styles"][0]
        self.assertEqual((top["slug"],top["fit"]),("textured-quiff",100))
        self.assertEqual(len(top["reasons"]),4)

    def test_coily_hair_ranks_differently(self):
        change=dict(self.values,shape="square",texture="coily",length="short",upkeep="low")
        self.assertEqual(self.request_match(change).json()["styles"][0]["slug"],"low-taper")

    def test_no_fake_scores_when_no_preferences(self):
        r=self.request_match({"shape":"unsure","texture":"unsure","length":"any","upkeep":"any"})
        self.assertTrue(all(s["fit"] is None for s in r.json()["styles"]))

    def test_no_photo_or_unexpected_values_accepted(self):
        self.assertEqual(self.request_match(dict(self.values,photo="example")).status_code,400)
        self.assertEqual(self.request_match(dict(self.values,shape=["oval"])).status_code,400)
        self.assertEqual(self.request_match(dict(self.values,shape="invalid")).status_code,400)
        self.assertEqual(self.request_match(self.values,False).status_code,403)

    def test_pwa_endpoints(self):
        r=self.client.get(reverse("manifest"))
        self.assertEqual(r.headers["Content-Type"],"application/manifest+json")
        m=json.loads(r.content)
        self.assertEqual(m["display"],"standalone")
        self.assertEqual(len(m["icons"]),2)
        sw=self.client.get(reverse("sw"))
        self.assertContains(sw,"stylemorph-shell-")
        self.assertEqual(sw.headers["Cache-Control"],"no-cache")
        self.assertEqual(self.client.get(reverse("health")).json()["status"],"ok")
        Hairstyle.objects.all().delete()
        self.assertEqual(self.client.get(reverse("health")).status_code,503)
