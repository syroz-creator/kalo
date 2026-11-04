# Kalo on iPhone

The Capacitor project is `ios/App/App.xcodeproj`, scheme `App`, bundle identifier
`com.ahmaduwaida.kalo`. Meals, water, workouts and progress photos stay on the device.
Shared estimates go through the hosted Kalo server to OpenAI. Testers do not
need an API key. Personal Gemini keys remain an optional alternative in Settings.

## Build and Install

1. Install full Xcode and iOS platform support.
2. Run `npm ci`, `npm run lint`, `npm test` and `npm run ios:sync`.
3. Run `npm run ios:open`.
4. In App target > Signing & Capabilities, select your own team and automatic signing.
   Keep signing credentials and personal team changes private.
5. Connect an unlocked iPhone, trust the Mac, enable Developer Mode if requested,
   select the phone as the run destination and press Run.
6. If a macOS codesign prompt appears, authorize it in that dialog using the
   login keychain password. Never share the password in chat.
7. If iOS asks for developer trust, use Settings > General > VPN & Device Management
   and trust only your own development account.

When the Mac still selects Command Line Tools, a single build can use:
`DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild ...`
without changing the system-wide selection.

## Meal Estimates

Configure `OPENAI_API_KEY` privately on the hosted server and deploy it first.
The native app sends shared estimates to `https://kalo-klfs.onrender.com` by
default. See `DEPLOYMENT.md` for beta limits and persistent usage storage.

The camera button opens without an invitation or API key. After selecting a
photo, review and enable meal processing once, then request the estimate. The
same consent applies to described meals. Consent stays on that device and is
excluded from backups. Turn it off in Settings > Meal estimates at any time.

A saved personal Gemini key takes precedence and sends estimates directly to
Google. Remove it in Settings > Meal estimates > Personal Gemini key to use
shared scans. Camera cancellation, permissions and gallery selection must also
be tested on physical hardware.

## Device Checks

- Cold start, sharp vector opening and toaster animations, and reduced-motion alternatives.
- Camera permission grant/denial, cancel, retry, photo library and app resume.
- Successful food estimate, unclear photo, quota/network error and cancellation.
- Portion correction, water beside food, logging once, recipe save and repeat logging.
- Backup/restore, private progress photos, EN/AR/HE layout and light/dark themes.

Safari and native app storage are separate. Transfer records using backup/restore,
not by deleting website data. Never uninstall the app merely to update its assets.

## Distribution Later

Kalo Pro uses RevenueCat with Apple monthly/yearly subscriptions. See [PRO.md](PRO.md)
for RevenueCat entitlement/offering setup, the public SDK key, product IDs and
sandbox testing. Production prices must be configured in App Store Connect.

Personal-device testing does not publish the app. TestFlight and App Store release
are separate signing, membership and review workflows. Review provider terms,
privacy disclosures, shared scan limits and access controls before public distribution.
