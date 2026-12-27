# Getting the game on Google Play

Checked on 23 December 2026. Items marked (check) are from memory: confirm them in Play Console.

**How:** wrap the web game with Capacitor. The game's files go inside the app, so it opens without
internet, and we keep one codebase for web and Android.

## 1. Make the phone version good enough (no account needed)
- [ ] Play on 2 or 3 real phones, one of them cheap: steering, speed, heat, sound
- [ ] A full online Eliminación between two phones
- [x] Licences: music is CC BY 4.0 (allowed in a store app, keep the credits screen); sounds and models are CC0
- [x] The app leaves out files the game never loads (16 MB): `models/rally-wheel.glb`, `pixel-bunny*`, `textures/`,
      `geometries/`, `fonts/`. Nobody knows their licence, so they must not ship. They are still on the website

## 2. Build the app
Test app: `npm run android` makes `android/app/build/outputs/apk/debug/app-debug.apk`.
It needs Java 21 in `C:\Users\<you>\.jdks`, and `.env.android` in this folder (not in git) with
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the same two public values as in `docs/DATABASE.md`.
The version comes from `package.json`: raise it before every upload to Google.

- [x] Capacitor 8 and the Android project, for Android 16 (API 36); works from Android 7. API 36 is required
      since 31 August 2026; API 37 is expected from August 2027
- [x] Full screen, back button, share menu, vibration, app icon and start screen
- [x] Challenge and room links always point to the public website (`client/src/lib/site.ts`)
- [ ] Later: invite links (`#sala=ABCD`) open the website. To open the app instead, Android needs a small proof
      file (`assetlinks.json`) at the root of the website's domain, and the final signing key
- [x] Fonts inside the app, so it works offline
- [x] Full screen confirmed on a real phone (23 December, 2.3.0)
- [ ] Still to try on a real phone: back,
      sharing, music stopping when you leave the app, online room
- [x] App ID: `dreamnexus.rally`. It can never change after the first upload
- [x] Signing key: in `Documents\Dream Nexus Rally - secret key` on the build computer, never in git. `npm run android release` uses it
- [ ] Keep a backup of that folder outside this computer

## 3. Rules to be ready for
- [x] Privacy page written: `client/public/privacy.html`, linked from Credits. Online since v2.4.0
- [ ] Confirm what it promises: contact through dreamnexus.digital, scores deleted within 30 days, ages 13+
- [ ] Deleting data: the profile already has "Borrar mi perfil en línea". The web page Google
      may want for this is `privacy.html#delete`. Leaderboard scores and achievements are stored
      by name and are not deleted by that button yet
- [x] Word filter, report and block for names and phrases (v2.5.0)
- [ ] Look at the reports now and then: `docs/DATABASE.md`, "Player reports"
- [ ] Age group: choose 13+ unless you want the stricter rules for children (check)
- [ ] Data safety form and content rating questionnaire: draft answers in `docs/store/answers.md`

## 4. Google account and testing
- [ ] Open a Play Console account: one-time fee, about $25, and an identity check (check)
- [ ] Personal account: at least 12 testers, opted in for 14 days in a row, before you can publish.
      Invite 15 to 18, because someone always drops out
- [ ] Business account: should skip that test but needs a D-U-N-S number (check)
- [x] Store page: name, texts, screenshots and wide picture are ready in `docs/store/` (`listing.md`)

## 5. Publish
- [ ] Ask for production access (Google usually answers within 7 days), then release

Sources: [testing rule](https://support.google.com/googleplay/android-developer/answer/14151465),
[Android version rule](https://developer.android.com/google/play/requirements/target-sdk),
[deleting accounts](https://support.google.com/googleplay/android-developer/answer/13327111)
