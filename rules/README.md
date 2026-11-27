# MasrGuide — Firebase Rules (deploy by the owner, from the console)

No agent deploys these. The owner (Mohamed) pastes them in the Firebase console.

## Files

- `firestore.rules` — MasrGuide block (404 lines: places, services, categories,
  ads, sponsored, photos, translations, ratings, devices, access codes,
  invites, roles, pages, settings, audit log). **This is an INSERTABLE BLOCK,
  not a full file.** It reuses the ERP helpers (`isSignedIn()` etc.) that
  already exist in the al-falaky-erp project's rules.
- `storage.rules` — COMPLETE file (60 lines). Paste the whole file.

## Deploy — Firestore

1. Firebase console → project **al-falaky-erp** → Firestore Database → Rules.
2. Open the existing rules file (do NOT replace it — the ERP rules must stay).
3. Paste the entire contents of `firestore.rules` **inside**
   `match /databases/{database}/documents {`, **right BEFORE** the
   `// Default deny` catch-all block at the end.
4. Publish.

## Deploy — Storage

1. Firebase console → project **al-falaky-erp** → Storage → Rules.
2. Paste the entire contents of `storage.rules` (replace the existing text).
3. Publish.

## Owner allowlist (root of trust, inside the rules)

- Owner: `mo.elfalaky7@gmail.com`, UID `rKUGHi6NZpRoKDBTPqeZamu8uWF2`,
  `email_verified`. Full access; the owner doc can never be deleted/demoted.
- Staff: ONLY via an owner-created invite (`mg_invites`). A bare Auth account
  with no invite gets zero permissions.
- Public: read-only on published content (`mg_places`, `mg_services`,
  `mg_categories`, active ads, published pages); no write.
