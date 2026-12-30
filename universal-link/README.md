# Universal Link / App Link domain content

Content this repo produces for `UNIVERSAL_LINK_DOMAIN` (`packages/domain/src/auth.ts`,
`field.faufil.org`) — the fixed, Faufil-project-owned domain that App
Terrain's magic-link email links to, so tapping it opens the app directly if
installed and falls back to a web page otherwise. This domain is deliberately **not**
any self-hosted Organization's own instance domain (`FAUFIL_API_BASE_URL`/`FAUFIL_WEB_ORIGIN`):
its only job is opening the app or showing this fallback page, never
resolving business data, so it stays fixed across every deployment. It also serves
a second path (`/join`) on the same domain for Operation Join Link's QR code/poster —
same association files, same "opens the app or shows a fallback page" job, no new domain.
`/reset-password` serves the password-reset email, which used to end on the
`faufil://reset-password` scheme that any app on the phone can declare. Its page never
reads the token: it says to open the link on the phone with the app, or to ask again from
App Coordination. Unlike the two links above, it has no `faufil://` fallback: App
Terrain ignores a reset token arriving through that scheme.
A third path is unrelated to deep-linking: `/install`, the one URL sent
to a beta tester — it is never opened by the OS as an app/universal link (absent from
both association files below on purpose), only by a human tapping it.

`/s` is the link App Terrain puts in an SMS (`https://field.faufil.org/s#…`). Its
records sit after `#`, so no request carries them; `s.html` reads them in the browser, without
any network call, and offers « Ouvrir dans Faufil » (`faufil://sms#…`) and « Ouvrir l'App
Coordination » (`https://faufil.app/sms#…`), where they are confirmed. Its decoder is a copy of
`packages/domain/src/sms`, checked against the real encoder by
`packages/domain/src/sms/universal-link-page.test.ts`.

**Hosting:** these files are served on the k8s cluster by
`infra/k8s/universal-link.yaml` (a small static nginx behind the `field.faufil.org`
ingress rule). They are the single source of truth — the deploy workflow pushes them
into the `universal-link-content` ConfigMap on each deploy, so this directory is what
you edit; nothing is copied elsewhere. Layout, at the paths each platform expects:

```
universal-link/
  .well-known/
    apple-app-site-association   → served at https://<domain>/.well-known/apple-app-site-association
    assetlinks.json               → served at https://<domain>/.well-known/assetlinks.json
  verify.html                     → served at https://<domain>/verify (the fallback page)
  join.html                       → served at https://<domain>/join (the fallback page)
  reset-password.html             → served at https://<domain>/reset-password (the fallback page)
  s.html                          → served at https://<domain>/s (a link sent by SMS)
  install.html                    → served at https://<domain>/install (tester install page)
                                    https://<domain>/ redirects there
```

## Association files — filled in

Both association files now carry real, provisioned values:

- **`apple-app-site-association`**: `appID` is `V579KQX9C2.com.navisfield` (real Apple
  Developer Team ID + real `PRODUCT_BUNDLE_IDENTIFIER`, no longer the React Native
  template default). Debug builds use `com.navisfield.debug`; to verify a debug build
  against a live domain you'd add that appID to the AASA too (or use
  `applinks:field.faufil.org?mode=developer`).
- **`assetlinks.json`**: `sha256_cert_fingerprints` carries **four** entries. Android
  matches any listed fingerprint, so listing several costs nothing beyond "these keys may
  claim this domain's links". Verified against the real Play Console and a real signed
  APK on 2026-08-12:

  | Fingerprint (head) | Source | Why it's listed |
  | --- | --- | --- |
  | `16:66:CC:12…` | `deployment_cert.der` | Play App Signing, classical |
  | `72:8F:53:B2…` | `hybrid_classical_cert.der` | Play App Signing, hybrid classical — the one the Console displays |
  | `EC:04:CB:26…` | `hybrid_pqc_cert.der` | Play App Signing, hybrid post-quantum |
  | `08:CD:F2:1C…` | `upload_cert.der` | Upload key — **side-loaded beta builds only** |

  The first three come from `Play Console → Test and release → Setup → App integrity →
  App signing key certificate`. Play now exports **three** certificates for the same key
  (it has enabled hybrid PQC signing), and which one a device presents to the App Links
  verifier is not something this repo can determine — listing all three makes the question
  moot. The `16:66…` entry alone was correct in principle and was the only one served
  at first.

  The fourth is deliberate and temporary. Beta testers install a **side-loaded APK signed
  with the upload key**, which Play never re-signs — so without this entry, App Links
  auto-verification fails for every beta device, the magic link and the join QR both open
  the browser instead of the app, and the whole onboarding tunnel is dead. That is exactly
  the state found in production. **Remove this entry once signed store builds
  ship** and testers install Play-signed builds; keeping it authorizes a developer
  laptop's keystore to claim the domain's links for no remaining benefit.

  Google's Digital Asset Links API caches a domain's statement for up to an hour
  (`maxAge: 3599s` observed). After changing this file, `curl` on the domain shows the new
  content immediately, but `digitalassetlinks.googleapis.com` — and therefore on-device
  verification — can serve the old statement for that long. Do not read a failing
  `adb shell pm get-app-links com.navisfield` within the hour as a failed fix; wait, then
  `adb shell pm verify-app-links --re-verify com.navisfield`.

- **Serving requirements**: `apple-app-site-association` must be served with
  `Content-Type: application/json` (or `application/pkcs7-mime` if signed — unsigned is
  fine, no file extension) directly at `/.well-known/`, no redirect. `assetlinks.json`
  same path convention, standard JSON content type. Both must be reachable over HTTPS
  with a valid certificate — Universal Links/App Links don't fall back for TLS errors,
  they just silently fail to verify.

## Validating without the real domain live

- Apple's own AASA validator (`https://search.developer.apple.com/appsearch-validation-tool/`)
  accepts a pasted AASA file directly — no live domain needed to check the file's own
  shape is correct.
- Android's Statement List Generator / `assetlinks.json` schema tooling (bundled with
  Android Studio, or `google-safe-browsing`'s public schema docs) can validate the file
  shape offline the same way.
- Neither `.well-known` file nor the `AndroidManifest.xml`/`NavisField.entitlements`
  native config changes are unit-testable in this repo's existing test setup (no CI
  device farm, no iOS/Android build verification today) — this is an accepted,
  documented limitation, not an oversight.

## What already works without this domain being live

The custom `faufil://verify` scheme (iOS `CFBundleURLTypes`, Android's first
intent-filter) stays registered as an additive fallback/dev convenience — it was the
first mechanism and still works today, unaffected by whether this domain
exists yet. Only the **email itself** now points at the `https://` link; testing the
app-side token verification logic doesn't require this domain to be live at all (see
`apps/field/src/hooks/useMagicLinkDeepLink.test.tsx`). Same story for the
`faufil://join` scheme and `apps/field/src/hooks/useOperationJoinLinkDeepLink.test.tsx` —
only the QR code's payload (`buildOperationJoinLinkUrl`) uses the `https://` form.

## Operation Join Link has no deferred-deep-link step

Unlike a typical "install then resume" flow, `join.html` doesn't attempt to hand off
the pending id after install — an Operation Join Link is reusable and never expires,
so simply reopening the same link once the app is installed (open the
poster's URL again, or rescan the QR) reaches `JoinOperationScreen` exactly as if the
app had already been present, no deferred-deep-link machinery required.

Distribution is now decided (Play open testing, TestFlight), and
`install.html` exists for exactly this: `join.html` links to it rather than
leaving an app-less visitor with no way forward, which is what it once did.
This wasn't a shortfall specific to Join Link — `verify.html`'s own fallback page
 predated that decision the same way, until it got the same fix. The
two pages differ on what to do once installed, though: a Join Link is reusable and
never expires, so `join.html` says to reopen the same link; a magic-link
token expires 20 minutes after the email was sent (`packages/db/src/auth.ts`), a
window an app-store install can easily blow past, so `verify.html` instead says to
request a fresh link from the app.
