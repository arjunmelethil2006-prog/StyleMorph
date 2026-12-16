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
        self.assertEqual(Hairstyle.objects.count(),101)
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

    def test_barber_link_without_key(self):
        from unittest.mock import patch
        with patch.dict("os.environ",{},clear=True):
            r=self.client.post("/api/barbers/",json.dumps({"lat":10.89238,"lng":76.01234}),
                content_type="application/json",HTTP_X_CSRFTOKEN=self.token)
        self.assertEqual(r.json()["mode"],"maps")
        self.assertIn("10.892%2C76.012",r.json()["map_url"])

    def test_barbers_reject_invalid_coords(self):
        r=self.client.post("/api/barbers/",json.dumps({"lat":91,"lng":76}),
            content_type="application/json",HTTP_X_CSRFTOKEN=self.token)
        self.assertEqual(r.status_code,400)
        self.assertEqual(self.client.get("/api/barbers/").status_code,405)

    def test_ranked_google_response_with_mocked_provider(self):
        from unittest.mock import patch
        from io import BytesIO
        from django.core.cache import cache
        cache.clear()
        answer={"places":[
            {"id":"x","displayName":{"text":"One review"},"location":{"latitude":10.9,"longitude":76},
             "rating":5,"userRatingCount":1},
            {"id":"y","displayName":{"text":"Many reviews"},"location":{"latitude":10.91,"longitude":76.01},
             "rating":4.8,"userRatingCount":80}
        ]}
        with patch.dict("os.environ",{"GOOGLE_PLACES_API_KEY":"fake-key-for-mock"}), patch(
          "studio.barbers.urlopen",return_value=BytesIO(json.dumps(answer).encode())) as fake:
            r=self.client.post("/api/barbers/",json.dumps({"lat":10.9,"lng":76}),
                content_type="application/json",HTTP_X_CSRFTOKEN=self.token)
            sent=json.loads(fake.call_args.args[0].data)
        self.assertEqual(r.json()["mode"],"ranked")
        self.assertEqual(r.json()["places"][0]["name"],"Many reviews")
        self.assertEqual(sent["includedTypes"],["barber_shop"])
        self.assertEqual(r.headers["Cache-Control"],"no-store")

    def test_spin_metadata_and_assets_are_paired(self):
        from django.contrib.staticfiles import finders
        from .views import SPIN_STYLES
        styles = self.request_match(self.values).json()["styles"]
        self.assertEqual({row["slug"] for row in styles if row["spin"]}, SPIN_STYLES)
        self.assertTrue(styles[0]["spin"])
        for slug in SPIN_STYLES:
            path = finders.find(f"spins/{slug}.webp")
            self.assertIsNotNone(path, slug)
            with open(path,"rb") as asset:
                self.assertEqual(asset.read(4), b"RIFF")
                asset.read(4)
                self.assertEqual(asset.read(4), b"WEBP")
        self.assertContains(self.client.get("/"), 'id="avatar-viewer"')

    def test_try_on_uses_no_upload_form(self):
        r=self.client.get("/")
        self.assertContains(r, 'id="try-viewer"')
        self.assertContains(r, 'id="try-photo"')
        self.assertContains(r, "Your photo stays in this tab.")
        self.assertContains(r, "Match lighting")
        self.assertContains(r, "Set hairline")
        from django.contrib.staticfiles import finders
        from .views import SPIN_STYLES
        for slug in SPIN_STYLES:
            self.assertIsNotNone(finders.find(f"try-cuts/{slug}.webp"),slug)
        self.assertContains(self.client.get(reverse("sw")), "/static/tryon.mjs?v=9")
        self.assertEqual(self.client.post("/", data={"photo":"example"}).status_code,403)

    def test_multi_angle_is_a_local_workflow(self):
        from django.contrib.staticfiles import finders
        from .views import SPIN_STYLES
        r=self.client.get(reverse("multi_angle_tryon"))
        self.assertContains(r,"Nothing is uploaded.")
        self.assertContains(r,"Cleanup brush")
        self.assertContains(r,'data-view=',count=6)
        self.assertContains(self.client.get("/"),"/multi-angle/")
        self.assertContains(self.client.get(reverse("sw")),"stylemorph-shell-v14")
        self.assertEqual(Client().post(reverse("multi_angle_tryon")).status_code,405)
        for slug in SPIN_STYLES:
            self.assertIsNotNone(finders.find(f"multi-cuts/{slug}.webp"),slug)


class AngleSheetTests(TestCase):
    def test_supported_styles_have_five_labelled_guest_views(self):
        from .views import SPIN_STYLES
        for slug in SPIN_STYLES:
            with self.subTest(slug=slug):
                page = self.client.get(reverse("angle_sheet", args=[slug]))
                self.assertContains(page, 'class="ref-tile"', count=5)
                self.assertContains(page, "/static/spins/" + slug + ".webp")
                self.assertContains(page, "Download JPG")
                self.assertContains(page, "AI-generated reference on a model")
                self.assertContains(page, "Sides &amp; neckline")
                self.assertEqual([row["index"] for row in page.context["frames"]], [0, 1, 5, 4, 3])

    def test_unavailable_sheet_does_not_misrepresent_another_style(self):
        from .views import SPIN_STYLES
        slug = Hairstyle.objects.exclude(slug__in=SPIN_STYLES).first().slug
        self.assertEqual(self.client.get(reverse("angle_sheet", args=[slug])).status_code, 404)
        self.assertEqual(self.client.get(reverse("angle_sheet", args=["not-a-real-cut"])).status_code, 404)

    def test_preview_and_barber_guide_link_controls(self):
        page = self.client.get(reverse("home"))
        self.assertContains(page, 'id="avatar-sheet"')
        self.assertContains(page, 'id="guide-sheet"')
        self.assertContains(page, 'id="open-avatar"')
        self.assertContains(page, 'id="open-real-face"')
        self.assertContains(page, 'id="try-clean"')
        self.assertContains(page, 'id="try-save"')
        self.assertContains(page, 'id="try-manual-start"')
        self.assertNotContains(page, 'id="spin-viewer"')
        self.assertNotContains(page, '360°')
