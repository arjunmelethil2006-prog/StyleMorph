# StyleMorph AI
An installable, mobile-first men's hairstyle studio. The charcoal-and-gold design follows the supplied references; the illustrations are original visual references, not simulated photos of the user.

## What works
- **Scanner:** pick a JPG, PNG or WebP, or use a camera. A pretrained MediaPipe model runs in the browser. A separate geometric rule estimates one of six face shapes and overlays key landmarks. Correct the estimate or skip the scan entirely.
- **Recommendations:** Django serves the database catalogue. The browser ranks 101 cuts using your face shape, chosen hair texture, current hair length and maintenance preference. Fit estimates are compatibility scores, not model confidence or beauty scores. Hair type is selected manually, not inferred from a photo.
- **Barber cards:** read top length, sides/taper and styling instructions; copy, share through your device, or print/save as a PDF. Save favourite cut IDs on this device.
- **Installable PWA:** Chrome/Edge installation or Add to Home Screen on supported browsers. The shell, haircut catalogue and saved cards can open offline after one successful online visit. Load the scanner online. Once the catalogue is loaded, the browser can rank it offline.
- **Privacy:** photos and facial landmarks stay in browser memory. The app has no upload endpoint. Your photo and recommendation choices stay on the device when using the app. Google/JsDelivr serve model files, not analysis results. No accounts or server-side photo history. There is no virtual try-on, 3D/360° rendering or salon booking in this version.

## Run in PyCharm (Windows)
Open the extracted **StyleMorphAI** directory, then run in PowerShell:
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```
Open http://127.0.0.1:8000 in Chrome or Edge on that same computer. On macOS/Linux substitute `python3.12 -m venv .venv` and `.venv/bin/python`. Local development uses SQLite unless `DATABASE_URL` is set. Browser camera access needs HTTPS or localhost. If the scanner can't reach its model files, use the manual face-shape selector.

## Deploy to Render using GitHub and Neon
1. Create a dedicated GitHub repository named `StyleMorphAI` (private is fine). Put this folder's **contents** at its root alongside `render.yaml`, with no `local.sqlite3`, `.env`, or `static_collected` files. Connect only that repository to Render and, if using the ChatGPT GitHub connector, grant it access to that repository.
2. Create a separate Neon PostgreSQL project named **StyleMorph AI**. Do not reuse the EduPredict student database. Use a Neon connection string with TLS (keep `sslmode=require`; keep any channel-binding option Neon provides). Never paste it into chat, GitHub or build logs.
3. On Render, create a Blueprint linked to the repo. Enter the Neon connection string as the **secret** `DATABASE_URL` when Render prompts; the blueprint generates `SECRET_KEY`. It targets Singapore and requests the free compute plan. If building manually, copy the build and start commands from `render.yaml`.
4. After deployment, open `/healthz/` on the Render HTTPS hostname. The response `{"status":"ok"}` verifies connectivity and the seeded catalogue. Open the home page and test the scanner on a single forward-facing photo, choose a hair texture, get recommendations, and test Share/Copy/Print.

Neon is PostgreSQL, not MySQL. A standalone MySQL requirement would need a separate Django database configuration and MySQL service. This release is designed for SQLite locally and Neon PostgreSQL online.

## Test and maintain
```sh
python manage.py test
python manage.py makemigrations --check --dry-run
node --test tests/geometry.test.mjs
```
`studio/models.py` defines the catalogue; `studio/migrations/0002_catalog.py` seeds the initial data, and `0003_full_catalogue.py` brings in all 100 styles from the project CSV (`data/hairstyles.csv`), merging seven with their existing illustrated guides. The separate Soft Brush Back style is retained. Catalogue entries without art use a labelled placeholder. The catalogue is editorial data, not a model training set. To change deployed records, add a new data migration. `static/geometry.mjs` handles estimates and `static/studio.mjs` wires UI interactions. Increment the service worker cache version after changing cached assets. For accuracy, examine real landmark results under varied lighting and camera angles and keep the manual override; the geometry rules have not been validated on a representative labelled population.

Third-party software: Bootstrap 5.3.8 (MIT, included license). Google MediaPipe Tasks Vision 0.10.21 and the published Face Landmarker model are loaded at runtime. See https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js.

## Find a Barber
The default feature uses an opt-in browser location or an entered locality and opens a [Google Maps search](https://developers.google.com/maps/documentation/urls/get-started). It does not require a key. No location is sent to the Django server in this mode.
To enable ranked cards with Google Maps ratings/counts inside the app, configure **Places API (New)** in a Google Cloud project with billing enabled and add the API-restricted server key to Render as the secret `GOOGLE_PLACES_API_KEY`. Set a project quota and billing alerts before enabling it. The app sends approximate coordinates only on an explicit location search, requests at most 15 barbers within 5 km, and orders them by a rating adjusted for review count. It uses the Google Maps links for full reviews and directions. It does not store Places results.
The photo scanner uses a CPU landmark fallback on devices without working WebGL via the locally executing Face API browser bundle from JSDelivr. Estimates may vary between models.

### 360° reference previews

Selected hairstyles show a 360° preview in recommendations, the catalogue, and saved looks. A preview is a six-angle AI-generated reference of a model, not a personalised try-on or a continuous 3D render. The viewer supports mouse/touch dragging, the angle slider and accessible buttons. Images load on demand and can reopen offline once saved in the app cache.

To add another cut, save a WebP contact sheet in `static/spins/<hairstyle-slug>.webp` with six equal square tiles in a 3×2 layout: front, left front, left rear, back, right rear, right front in reading order. Register the slug in `SPIN_STYLES` in `studio/views.py`. Check the views before publishing; do not reuse another cut's images.

### Selfie try-on

The same six reference cuts offer a front-view selfie overlay. Choose a photo in the try-on or reuse the current scanner photo. Face landmarks suggest a starting fit; the manual position, size and tilt controls still work without the model. Photos are processed in browser memory only and are not uploaded, retained across reloads, or used to generate side or rear views.

The front previews use soft transparent hair mattes extracted from the generated catalogue references with [MediaPipe Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter). The app ships only the small WebP cutouts; the model is a dev-time asset tool, not a selfie upload service or browser dependency. Regenerate the assets with `scripts/build_tryon_assets.py` (tested with MediaPipe 0.10.21 and its SelfieMulticlass model).

### Free multi-angle editing

The **Multi-angle try-on** page accepts up to six real photos of the same person. It uses a separate hair-only asset for each angle, with hairline/neckline positioning, a feathered cleanup brush that copies nearby clean pixels, undo, original comparison, and an export sheet. Photos and results are only held in tab memory. The page has no photo upload endpoint, API key, billing requirement, or 3D reconstruction. Plain backgrounds and similarly framed photos give the best results.

`scripts/build_multi_angle_assets.py` generates the transparent sprites from approved catalogue reference sheets using the same SelfieMulticlass model as the front try-on build script.

### Accounts

Use **Account** in the homepage header to log in, or open `/signup/` to create an account with an email and password. The styling studio is still available without an account. Django stores users, password hashes and sessions in the configured database; production uses Neon PostgreSQL. Run `python manage.py migrate` to create the auth tables. Account pages require a network connection and are not cached by the PWA. Photos and favourites remain device-local; account creation does not verify email ownership, and email-based password reset is not configured.

### Five-angle barber sheets

Open **5-angle sheet** from a supported style in Explore, a recommendation, its 360° preview, or the barber guide. Each public reference sheet shows five labelled poses using the existing AI-generated model assets, plus the corresponding barber instructions. Open any view to enlarge it, share the page link, or download the labelled landscape JPG. This does not process or share the user's photo.
