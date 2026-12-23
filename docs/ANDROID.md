# Getting the game on Google Play

Checked on 23 December 2026. Items marked (check) are from memory: confirm them in Play Console.

**How:** wrap the web game with Capacitor. The game's files go inside the app, so it opens without
internet, and we keep one codebase for web and Android.

## 1. Make the phone version good enough (no account needed)
- [ ] Play on 2 or 3 real phones, one of them cheap: steering, speed, heat, sound
- [ ] A full online Eliminación between two phones
- [ ] Check the licence of every song, sound and 3D model in `client/public`

## 2. Build the app
- [ ] Add Capacitor and an Android project, target Android 16 (API 36). Required since 31 August 2026;
      API 37 is expected from August 2027
- [ ] Full screen, back button, pause when the app goes to the background
- [ ] Challenge and room links must still point to the public website
- [ ] App icon and splash screen from the Dream Nexus logo
- [ ] Signing key: make one and keep a backup outside this computer

## 3. Rules to be ready for
- [ ] Privacy policy page: nickname, scores, player code; no email, no location, no ads
- [ ] Deleting data: the profile already has "Borrar mi perfil en línea". Google also wants a web page
      for this if the player code counts as an account. Leaderboard scores and achievements are stored
      by name and are not deleted by that button yet
- [ ] Names and podium phrases are seen by strangers: probably needs report/block and a word filter (check)
- [ ] Age group: choose 13+ unless you want the stricter rules for children (check)
- [ ] Data safety form and content rating questionnaire

## 4. Google account and testing
- [ ] Open a Play Console account: one-time fee, about $25, and an identity check (check)
- [ ] Personal account: at least 12 testers, opted in for 14 days in a row, before you can publish.
      Invite 15 to 18, because someone always drops out
- [ ] Business account: should skip that test but needs a D-U-N-S number (check)
- [ ] Store page: name, short text, screenshots, one wide picture

## 5. Publish
- [ ] Ask for production access (Google usually answers within 7 days), then release

Sources: [testing rule](https://support.google.com/googleplay/android-developer/answer/14151465),
[Android version rule](https://developer.android.com/google/play/requirements/target-sdk),
[deleting accounts](https://support.google.com/googleplay/android-developer/answer/13327111)
