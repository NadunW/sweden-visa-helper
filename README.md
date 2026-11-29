# Sweden Visa Helper

A single-page web app that guides a family through a **Schengen visit visa for Sweden from Sri Lanka**: it collects the host's and travellers' details once, then generates personalised checklists, cover letters, an itinerary, a document index for each applicant, a timeline and the fees.

**Live site:** https://nadunw.github.io/sweden-visa-helper/ (after the one-time setup below)

Since 1 June 2026, applications from Sri Lanka are submitted at **VFS Global Sweden, Colombo** and decided by the **Embassy of Sweden in New Delhi** (Norway no longer handles Swedish visas there).

## Features

- **Trip & host:** dates, flights, who pays, the host's details for form 241011
- **Travellers:** one card per applicant (passport, NIC, work status, ties to Sri Lanka)
- **Checklists:** the host's list plus one per traveller, built from the Embassy's official Visiting Family/Friends checklist, with progress tracking
- **Official forms:** direct links on each item (form 241011, form 119031, Embassy checklist, Skatteverket personbevis, VFS booking, photo rules)
- **Uploads:** attach scans (PDF or images) to any checklist item
- **Google sign-in (optional):** saves details and uploads in a `Sweden Visa Helper` folder in the user's own Google Drive, so they can continue on any device
- **Complete package:** one ZIP with every upload in Embassy order, one folder per person, all letters as Word (.docx), and a README index of what's missing
- **Pre-filled official forms:** invitation form **241011** (one per traveller, signed by the host) and the Schengen application form **119031**, filled in the browser with [pdf-lib](https://pdf-lib.js.org/) from the entered details; the PDFs stay editable
- **Letters:** host invitation cover letter, applicant cover letters, travel itinerary and document index, with Copy and Download as Word (.docx)
- **Money to show:** the header and the bank-statement checklist item show how much the host (or the travellers, if they pay) should have: SEK 700 per traveller for each day of the stay, worked out from the trip dates (Migrationsverket's amount since 15 April 2026)
- **Checks:** warns about stays over 90 days, passports expiring too soon or older than 10 years, and late applications

## Pre-filled official forms

The **Letters** tab has a download button for each traveller's pre-filled forms, and the ZIP package includes them (241011 in the host's folder, 119031 in each traveller's folder). The "Still empty" note lists details the forms need that haven't been entered yet.

- The official PDFs are downloaded at build time by `scripts/fetch-forms.sh` into `app/forms/` (not committed). If that fails, the app tries the official URL directly.
- Filling happens entirely in the browser; nothing is sent anywhere.
- `test/form-fields.js` records every field name in both PDFs. CI fills the real downloaded forms and checks the values; locally, tests use stand-in PDFs with the same fields.
- If Migrationsverket or VFS publish a new version of a form, run `npm run fetch-forms` and the tests. A renamed field shows up as a test failure.

Always check the filled forms before signing. You are responsible for what you submit.

## Where data is stored

| Mode | Details | Uploads |
| --- | --- | --- |
| Not signed in | Browser `localStorage` | Browser IndexedDB |
| Signed in with Google | Your Google Drive (`Sweden Visa Helper/visa-helper-data.json`) plus a copy in the browser | Your Google Drive (`Sweden Visa Helper/`) |

There is no server. The app uses the `drive.file` scope, so it can only see files it created itself, never the rest of your Drive. When you sign in, uploads stored in the browser are moved into Drive. Removing an upload moves it to the Drive trash.

## One-time setup

### 1. Turn on GitHub Pages

Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then re-run the *CI and Pages* workflow (Actions tab), or push to `main`, to publish `app/` to the live site.

GitHub Pages is free for public repositories. A private repository needs GitHub Pro, Team or Enterprise, and the published site is public either way. No personal data is in the repo: the sample family in the app is fictional.

### 2. Create a Google OAuth client (for "Sign in with Google")

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, e.g. *Sweden Visa Helper*.
2. **APIs & Services → Library:** enable **Google Drive API**.
3. **Google Auth Platform** (OAuth consent screen):
   - Branding: app name and support email.
   - Audience: **External**, leave the publishing status as **Testing**, and add **test users**: your Google account and any family members who will use it.
   - Data access: add the scopes `.../auth/drive.file`, `openid` and `email`.
4. **Clients → Create client → Web application:**
   - Authorized JavaScript origins: `https://nadunw.github.io` (add `http://localhost:8080` too for local testing).
   - No redirect URI is needed.
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`).

While the app is in Testing mode, only the test users you added can sign in, and Google shows an "app isn't verified" screen they can continue past.

#### Publishing to everyone (brand verification)

All three scopes are non-sensitive, so only brand verification is needed (typically 2–3 business days). Enter these on the **Branding** page:

| Field | Value |
| --- | --- |
| App name | `Sweden Visa Helper` (matches the home page title) |
| User support email | your Google account's email |
| App logo | `app/logo.png` (120×120 PNG; source `app/logo.svg`) |
| Application home page | `https://nadunw.github.io/sweden-visa-helper/` |
| Privacy policy | `https://nadunw.github.io/sweden-visa-helper/privacy.html` |
| Terms of service | `https://nadunw.github.io/sweden-visa-helper/terms.html` |
| Authorized domain | `nadunw.github.io` |
| Developer contact | your email |

Then:

1. Verify `nadunw.github.io` in [Google Search Console](https://search.google.com/search-console) with a Google account that is Owner or Editor on the Cloud project. Use a **URL prefix** property for `https://nadunw.github.io/` with the **HTML file** method; the file has to be served at the domain root, so put it in a `NadunW.github.io` user-site repository.
2. **Audience → Publish app** (Testing → In production).
3. **Branding → Verify branding**, and answer any follow-up email from Google.

If you change the scopes, update `app/privacy.html` too; `test/branding.test.js` checks that every requested scope is described there.

### 3. Give the Client ID to the deploy

Repository **Settings → Secrets and variables → Actions → Variables → New repository variable**:

- Name: `GOOGLE_CLIENT_ID`
- Value: the Client ID from step 2

Then re-run the *CI and Pages* workflow. The deploy writes it into `app/config.js`; an OAuth client ID is public by design, so a variable (not a secret) is fine. Without it, the app works in browser-only mode and the Google button is hidden.

## Run locally

```bash
npx serve app -l 8080   # or any static server
```

Open http://localhost:8080. To test Google sign-in locally, put your Client ID in `app/config.js` (don't commit it) and add `http://localhost:8080` as an authorized origin.

## Development

```bash
npm ci
npm run lint   # html-validate
npm test       # jsdom tests with node:test (includes a simulated Google Drive)
```

### Code layout

There is no build step: GitHub Pages serves `app/` as it is. The JavaScript files are plain scripts (not ES modules) that share one global scope, so each file can use what the files before it declare. They load in this order at the end of `index.html`:

| File | What it holds |
| --- | --- |
| `app/styles.css` | All styles |
| `app/config.js` | Google client ID and version, written by the deploy |
| `js/util.js` | Shared helpers: escaping, dates, number formatting, toast, copy, download |
| `js/data.js` | Official links, fees, the sample family, form field definitions, the saved `state` |
| `js/checklists.js` | Host and traveller checklist items, check keys, progress |
| `js/uploads.js` | Scans stored in the browser (IndexedDB) |
| `js/drive.js` | Google sign-in and Drive sync |
| `js/letters.js` | Cover letters, itinerary and document index (HTML) |
| `js/docx.js` | Letter HTML → Word `.docx` |
| `js/pdf-forms.js` | Pre-filling forms 241011 and 119031 |
| `js/package.js` | The complete ZIP package |
| `js/render.js` | Drawing each section from `state` |
| `js/main.js` | Event handlers and start-up |

Functions in earlier files may call functions in later ones at run time (for example, `saveState()` queues a Drive save), but code that runs while a file loads must only use earlier files. The tests inline these scripts into the page, so a new file only needs a `<script src="js/…">` tag in `index.html`.

## Versioning and releases

The app uses semantic versions (`X.Y.Z`) from `package.json`, shown in the app's footer.

1. Work on a branch and open a pull request to `main`. Direct pushes to `main` are blocked.
2. In the PR, bump the version:
   - `npm run bump:patch` for fixes (1.0.0 → 1.0.1)
   - `npm run bump:minor` for new features (1.0.0 → 1.1.0)
   - `npm run bump:major` for breaking changes (1.0.0 → 2.0.0)
3. The PR must pass two checks: **test** (lint and tests) and **version** (valid X.Y.Z, not lower than `main`, not already released).
4. Merging runs **CI and Release** on `main`: tests, then a `vX.Y.Z` tag and GitHub release (notes generated from merged PRs, app ZIP attached), then deployment of that version to GitHub Pages.

### Branch protection on `main`

A repository ruleset named **Protect main** ([`.github/rulesets/protect-main.json`](.github/rulesets/protect-main.json)) enforces:

- a pull request for every change (no direct pushes, including admins)
- the **test** and **version** checks passing, with the branch up to date with `main`
- all review conversations resolved
- no force pushes and no branch deletion

To apply it: **Settings → Rules → Rulesets → New ruleset → Import a ruleset**, choose `protect-main.json`, then **Create**.

No approving review is required, so a single maintainer can merge their own PRs. Raise `required_approving_review_count` in the ruleset once others contribute.

## Official sources (checked 27 Nov 2026)

- [VFS Global – Sweden in Sri Lanka](https://visa.vfsglobal.com/lka/en/swe)
- [Embassy of Sweden – Visiting Family/Friends checklist (PDF)](https://assets.ctfassets.net/xxg4p8gt3sg6/4t6pINDUK6VbiEThiQgoTJ/1388464ec236abd28beea855a18f7212/Visiting_Relatives_And_Friends_Visa.pdf)
- [Migrationsverket – Visiting Sweden for up to 90 days](https://www.migrationsverket.se/en/you-want-to-apply/visiting-sweden/visiting-sweden-for-up-to-90-days-entry-visa/flikar/important-to-know.html)
- [Migrationsverket – Visiting Sweden for up to 90 days (SEK 700 a day)](https://www.migrationsverket.se/en/you-want-to-apply/visiting-sweden/visiting-sweden-for-up-to-90-days-entry-visa.html) and [SFS 2026:92](https://xn--svenskfrfattningssamling-roc.se/sites/default/files/sfs/2026-02/SFS2026-92.pdf) (checked 29 Nov 2026)
- [Migrationsverket – Invite family, friends or partners](https://www.migrationsverket.se/en/you-want-to-apply/visiting-sweden/invite-family-friends-or-partners.html)
- [Skatteverket – Personbevis "Inbjudan"](https://www.skatteverket.se/privat/folkbokforing/personbevis/personbevisen/invitationinbjudan.5.361dc8c15312eff6fd15ea3.html)
- [Google – Choose Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

Fees and rules change; always confirm on the official pages before applying. This tool organises documents and does not guarantee a visa.
