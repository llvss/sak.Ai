# SakAi: An Accessible On-Device AI Travel Companion

**Team Key.py · Mindcraft: Human by Design Hackathon 2026**

SakAi is a free web app that helps blind, low-vision and residual-vision commuters, people
with mobility or memory needs, and seniors ride jeepneys and tricycles on their own. The phone
camera finds the vehicle, reads its route sign, tells the commuter whether it is approaching,
stopped nearby or leaving, and warns them before their drop-off. All AI runs on the phone:
no video leaves the device, no account, no API keys, no cost.

Live app: see the Vercel link in the repository's About section.

## Features

| Feature | Where in the code |
| --- | --- |
| Sign up and Log in kept on the phone (password stored only as a salted PBKDF2 hash); each account has its own routes and activity; guest mode | `src/lib/auth.js` |
| Dashboard: free OpenStreetMap map with saved drop-offs and the road route, "Saan ka papunta?" search with voice, saved routes, past activity | `src/screens/HomeScreen.jsx`, `src/lib/activity.js` |
| Responsive: side menu on wide screens, drawer and bottom tabs on phones | `src/components/Shell.jsx`, `src/styles.css` |
| Vehicle detection (COCO-SSD: bus/truck/car = jeepney candidate, motorcycle = tricycle candidate) | `src/lib/detector.js` |
| Approaching / stopped nearby / leaving, with direction (left, ahead, right) and rough distance | `src/lib/tracker.js` |
| Sign reading: finds text bands on the vehicle (route board, via plate, TODA name, body number) and reads them with Tesseract.js | `src/lib/ocr.js` |
| Fuzzy match to saved routes ("CUBA0" = "CUBAO"), via-street and body-number checks | `src/lib/matcher.js` |
| Speaks only when 3 of the last 5 readings agree; says "hindi sigurado" and suggests asking at the door otherwise | `src/lib/tracker.js`, `src/lib/scanner.js` |
| Output modes that combine: speech, a vibration rhythm per route, a sound per route, full-screen cards with colour + shape | `src/lib/feedback.js` |
| Low-vision design: Atkinson Hyperlegible type, colour-blind-safe palette (Okabe-Ito based) with every route also marked by a shape, large touch targets; follows the phone's text size, light/dark, increased contrast and reduced motion; TalkBack/VoiceOver mode | `src/styles.css`, `src/lib/feedback.js` |
| Tilt cues so the phone faces the road at any height ("Ibaba nang kaunti", tick when good) | `src/lib/tilt.js` |
| On board: says the drop-off, suggests sitting near the driver, GPS warning 1-2 stops before (strong vibration + voice), then "Para po" prompt | `src/lib/ride.js` |
| Backup loud "PARA PO" on a button, a double tap in pocket mode, or a shake | `src/lib/ride.js` |
| Dark screen while scanning, pocket mode on board (offered only to sighted commuters; blind and low-vision commuters use double-tap or shake), scans pause after 3 minutes, slower scanning below 20% battery, screen wake lock | `src/lib/scanner.js`, `src/lib/power.js` |
| "Naliligaw ako" sends location to family; one-tap SMS with route and body number | `src/lib/safety.js` |
| Voice commands (hanap, sakay, para, tulong, biyahe, ulitin) and voice input for routes | `src/lib/voice.js` |
| Demo mode: sample sign photos played as an approaching, stopping, leaving vehicle; or upload your own photo/video | `src/lib/sources.js`, `demo/` |
| English by default; Filipino in Settings (screens and spoken alerts) | `src/lib/i18n.js`, `src/lib/lang-en.js`, `src/lib/phrases.js` |
| Emergency contact asked at setup; automatic email to them on boarding, arrival and "I'm lost" with map link, vehicle (route + body number) and destination; queued while offline | `src/lib/notify.js` |
| Skeleton loading while the AI models and map load | `src/screens/ScanScreen.jsx`, `src/screens/HomeScreen.jsx` |
| Filipino jeepney theme (flag blue, red and sun yellow, jeepney stripes, route signboards) in light, dark or auto; eye logo | `src/styles.css`, `icons/` |
| Installable PWA that works offline after the first scan | `public/manifest.webmanifest`, `src/sw.template.js` |

## Accounts and support (no server)

SakAi has no backend, so accounts live only on the commuter's phone. The team cannot see
anyone's account, password, trips or location. That is the privacy promise, and it means
support is built into the app (**Menu > Help & Support**):

| Issue | What the commuter does |
| --- | --- |
| Forgot password | At sign-up SakAi shows and reads aloud a 12-character **recovery code** (no look-alike letters). On Log in, "Nakalimutan ang password?" takes the email, the code and a new password, then gives a fresh code. |
| Lost the code | While still logged in: Help & Support > "Kumuha ng bagong recovery code". |
| Change password | Help & Support > "Palitan ang password". |
| New phone | "I-export ang account" saves one JSON file (hashes only, never the password). On the new phone: "Ilipat mula sa dating telepono" on the Log in screen. |
| Delete everything | Help & Support > "Burahin ang account" (asks for the password). |
| Anything else | The contact form opens the phone's email (or SMS) app with a pre-filled report: topic, message, app version, device and screen size. It never includes the password. |

Passwords and recovery codes are stored only as salted PBKDF2-SHA-256 hashes (150,000 rounds)
using the browser's Web Crypto API. The support email and SMS number are set in one place,
`src/lib/config.js` (`SUPPORT_EMAIL`, `SUPPORT_SMS`); replace the placeholder before going live.
If a commuter loses both the password and the recovery code and has no export, the account
cannot be opened by anyone, including the team; they create a new account.

## Run it locally

SakAi is a React app built with Vite. You need Node.js 20 or newer.

```bash
npm install        # once
npm run dev        # development server with live reload: http://localhost:5173
npm run build      # production build into dist/ (also writes the offline service worker)
npm run preview    # serve the production build: http://localhost:4173
```

Camera, GPS and motion sensors need HTTPS or `localhost`. To test on a phone on the same Wi-Fi run
`npm run dev -- --host` (camera will still need HTTPS), or use the deployed link.
Offline mode (the service worker) only runs in the built app, not in `npm run dev`.

### Optional keys (natural voice and automatic SMS)

Copy `.env.example` to `.env` and fill in what you want. On Vercel, add the same names under
Project → Settings → Environment Variables. The keys stay on the server (`api/`, `server/`), never in the page.
Without them the app still works: it uses the phone's own voice and opens the SMS app instead.

| Feature | Variables | Notes |
| --- | --- | --- |
| ElevenLabs voice | `ELEVENLABS_API_KEY` (optional `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`) | Free plan: about 10,000 characters a month, non-commercial, credit ElevenLabs. Each sentence is cached on the phone, so repeats cost nothing. Urgent alerts always use the phone's voice (instant, works offline). |
| Automatic SMS | `SEMAPHORE_API_KEY` (Philippine gateway, paid per SMS) **or** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Texts the emergency contact on board, arrive and "Naliligaw ako". Philippine mobile numbers only; offline messages are sent when the internet returns. |

Restart `npm run dev` / `npm run preview` after changing `.env`.

## Try the demo (no jeepney needed)

The demo routes are in Angeles City and Mabalacat City, Pampanga.

1. On first open, pick the commuter's needs and tap **Start**. Four sample routes are added:
   DAU via McArthur, SM CLARK via Main Gate, MABALACAT via Mabiga, and MABIGA TODA 127 (tricycle).
2. In **Find**, open **Demo mode** and tap a sample:
   - **DAU**: "Dau, papalapit…", then "nakahinto, sa harap, mga 3 metro", then "paalis na".
   - **MABIGA TODA 127**: reads the TODA name and the body number.
   - **HOLY ANGEL**: not a saved route. SakAi reads the sign, says so, and shows a card with the
     road route on a map (distance and minutes), plus **Board now** and **Save route**.
3. Point the camera at a sign on its own (a printed signboard or a phone screen showing one): with no
   vehicle in view, SakAi reads the whole frame and shows that sign's route the same way.
4. In **Ride**, tick **Demo GPS** and pick a drop-off. A dot moves along the real roads on a live map, with
   the boarding reminder, the early warning, the "Para po" prompt and the arrival. With real GPS more
   than 60 km away from the route, the ride switches to this demo by itself.
5. **Battery saver (black screen)** on Find turns the whole screen black and slows the scanner; alerts
   continue. Double-tap to return.

The sign reading in demo mode is real on-device OCR. Only the vehicle's movement is simulated,
and its box is drawn dashed and labelled "demo".

## Deploy (Vercel, free Hobby plan)

`vercel.json` sets the build (`npm run build`, output `dist`), long caching for the AI files and the WebAssembly MIME type.

- From GitHub: on https://vercel.com/new import this repository and press Deploy.
- From a computer: run `npx vercel --prod` in this folder.

## Project structure

```
index.html               page shell and splash screen (Vite entry)
src/main.jsx             starts React
src/startup.js           one-time start: splash, service worker, battery watch
src/App.jsx              navigation (hash routes), ride, voice commands, side menu
src/styles.css           Filipino jeepney theme; follows phone text size, dark mode, contrast, reduced motion
src/screens/             one component per screen (Auth, Setup, Home, Scan, Ride, Trips, Activity, Settings, Help, Terms)
src/components/          shared pieces: Icon, Brand (logo, jeepney stripe), ShapeMark, AlertCard, Shell, forms
src/hooks/useStores.js   React hooks for settings, activity and theme
src/lib/                 the app logic, framework-free: scanner, detector, ocr, tracker, matcher, places, routing,
                         feedback, ride, geo, safety, notify, voice, power, sources, storage, auth, i18n, lang-en, phrases
api/                     Vercel serverless functions: tts (ElevenLabs voice), sms (automatic SMS)
server/                  the code those functions share with the local dev server (vite.config.js)
src/sw.template.js       offline cache; the build fills in the file list
public/vendor/           TensorFlow.js, COCO-SSD model, Tesseract.js (served locally, loaded on first scan)
public/demo/             sample jeepney/tricycle photos (Canva AI-generated vehicles, route signs added by the team)
```

## External resources

| Resource | Use | License |
| --- | --- | --- |
| TensorFlow.js 4.22 | runs the detection model in the browser | Apache 2.0 |
| COCO-SSD 2.2.3, lite_mobilenet_v2 weights | pre-trained vehicle detection | Apache 2.0 |
| Tesseract.js 5.1.1 and tesseract.js-core | on-device sign reading (WebAssembly) | Apache 2.0 |
| Tesseract English trained data (4.0.0_best_int) | OCR language model | Apache 2.0 |
| Web Speech API (speechSynthesis, SpeechRecognition) | voice output, voice input | browser built-in |
| Vibration, Geolocation, Device Orientation/Motion, Media Capture (camera), Screen Wake Lock, Battery Status, Web Share APIs | phone features | browser built-in |
| Web Audio API, Web Crypto API | per-route sounds; password hashing | browser built-in |
| React 19 and Vite | user interface and build | MIT |
| Leaflet 1.9.4 | map display | BSD-2-Clause |
| Bungee font (David Jonathan Ross) | signboard lettering | SIL Open Font License |
| OpenStreetMap tiles (tile.openstreetmap.org) | map images, needs internet | ODbL, free with attribution |
| OSRM public demo server (router.project-osrm.org) | road route line on the map; falls back to a straight line | free, BSD-2-Clause software |
| Atkinson Hyperlegible font (Braille Institute) | low-vision-friendly type | SIL Open Font License |
| FormSubmit (formsubmit.co) | free form-to-email relay for emergency-contact emails; no account or API key; the contact confirms the first email once | free service |
| Canva AI image generation | realistic jeepney and tricycle photos for demo mode | Canva content license |
| Lucide icons | interface icons | ISC |
| Vercel (free Hobby plan) and GitHub | hosting and source code | free tier |
| NCDA PWD statistics via Inquirer (June 2025) | problem statement | cited |

Notes: the map tiles and route line need internet; everything else works offline. Speech recognition is only used for voice input; on Chrome the browser may process that
audio with its own speech service. Everything else, including all camera frames, stays on the phone.
No paid services or API keys are used anywhere.
#   s a k . A i  
 