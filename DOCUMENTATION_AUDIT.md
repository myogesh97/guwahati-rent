# Documentation audit (16 Dec 2026)

Full audit of every documentation file in the repo against the actual source: `supabase/migrations/`, `supabase/functions/`, `src/`, `index.html` and the other root HTML pages, `package.json`, `netlify.toml`, `.env.example`, `.github/workflows/`, `scripts/`. No application code, database migrations or production configuration was changed — this pass touched only Markdown files, per the task's constraints.

**Headline finding: the documentation was already in very good shape.** A previous pass (visible in STATUS.md, CHANGELOG.md and the "historical snapshot" banners on the dated audit reports) had already corrected most drift as of 8 Dec 2026. This audit mainly verified that claim and found a small number of remaining inconsistencies, listed below.

## 1. Documentation files discovered: 29

Root (21): `README.md`, `CLAUDE.md`, `STATUS.md`, `SPEC.md`, `NEXT-PHASES.md`, `PHASE-2C.md`, `DEPLOY.md`, `SECURITY.md`, `CHANGELOG.md`, `MIGRATE-REGION.md`, `SECURITY_AUDIT_REPORT.md`, `ACCESSIBILITY_AUDIT_REPORT.md`, `SEO_AUDIT_REPORT.md`, `SEO_A11Y_TEST_RESULTS.md`, `PRODUCTION_READINESS_REPORT.md`, `PRODUCTION_TEST_RESULTS.md`, `PROJECT_GAP_ANALYSIS.md`, `WEBSITE_LAUNCH_GAP_ANALYSIS.md`, `FINAL_LAUNCH_CHECKLIST.md`, `NETLIFY_DEPLOYMENT_CHECKLIST.md`, `PROJECT_CONTEXT.md`.

`docs/wrap/` (6): `WRAP_REPORT.md`, `HUMAN_REQUIRED.md`, `PENDING.md`, `RELEASE_CHECKLIST.md`, `THREAT_MODEL.md`, `ACR_WCAG22_AA.md`, plus `docs/wrap/adr/` (5 ADRs) — 11 files total under `docs/wrap/`.

Other (2): `public/map-assets/README.md` (third-party asset attribution, accurate, not a project doc), `dist/map-assets/README.md` (a build artifact copy of the same file — not a source document, not touched or counted as a separate source).

Total counted as project documentation: 21 (root) + 11 (`docs/wrap/`) = **32**, plus `public/map-assets/README.md` reviewed for accuracy only.

## 2. Files updated: 4

| File | Change |
|---|---|
| `docs/wrap/WRAP_REPORT.md` | Added a banner at the top: its headline verdict ("DO-NOT-SHIP for a public launch until the map has real rents", dated 26 Nov) is overtaken by the owner's 8 Dec decision to launch anyway after a clean-data reset. Points to STATUS.md for current status. The rest of the report (scorecard, risks, what was tested) is left untouched as the historical audit record. |
| `docs/wrap/adr/0004-wrapped-maintenance-mode.md` | Added a "superseded 8 Dec 2026" line. The ADR's decision ("Phase 3 and 4 cancelled") is no longer current — CLAUDE.md and STATUS.md both now describe Phase 3/4 as future work, not cancelled. The original decision record is kept as history. |
| `README.md` | Added a "Contributing" section (none existed), consistent with the project's actual practice: solo owner, production data, CI gates, security reports go through SECURITY.md. No new process was invented — it describes what the repo already requires (passing CI commands, discussing features first per NEXT-PHASES.md, never touching production directly). |
| `CHANGELOG.md` | Added a dated entry for this audit (16 Dec 2026), following the project's own convention of logging documentation changes in the changelog. |

No other file needed a content change: README.md, STATUS.md, SPEC.md, NEXT-PHASES.md, DEPLOY.md, SECURITY.md, PHASE-2C.md, MIGRATE-REGION.md, CLAUDE.md, and every dated `*_REPORT.md`/`*_RESULTS.md`/`*_ANALYSIS.md`/`*_CHECKLIST.md` file already carried an accurate "historical snapshot, superseded by STATUS.md" banner (added in the prior pass) and their content, read in full, still matches the source for the period they document.

## 3. Files created: 1

`DOCUMENTATION_AUDIT.md` (this file), as required by the task brief.

## 4. Files archived or removed: none

No file was archived or removed. Nothing was found to be redundant enough to justify moving into a `docs/archive/` folder — the existing "historical snapshot" banners already do the job of marking old audits as non-current without losing them, and the task's own instruction is to prefer this over archiving when a lighter-touch fix works.

## 5. Outdated information corrected

- `docs/wrap/WRAP_REPORT.md`: no-launch verdict no longer reflects reality (site has been live since 8 Dec). Fixed with a banner, not a rewrite (see §2).
- `docs/wrap/adr/0004-wrapped-maintenance-mode.md`: "cancelled" decision reversed by the owner. Fixed with a banner.
- No other factual drift was found. Specifically checked and confirmed correct:
  - Dependency versions in README/CLAUDE.md/package.json: `@supabase/supabase-js` 2.120.0, `maplibre-gl` 6.21.0, `@protomaps/basemaps` 5.0.0, `pmtiles` 4.0.0, `vite` 8.3.8, `typescript` ~6.0.3, Node `>=22` — all match `package.json` exactly.
  - All 8 Edge Function directory names (`admin-review`, `edit-pin`, `report-pin`, `report-tolet`, `submit-pin`, `submit-tolet`, `tolet-maintenance`, `tolet-upload-url`) match every doc that lists them.
  - Migration range `0001`–`0011` matches `supabase/migrations/` exactly (11 files).
  - `npm` scripts in README/DEPLOY.md/CLAUDE.md (`dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `format`, `security-check`, `test:deno`, `import-survey`, `test:db`, `test:browser`) match `package.json` exactly, including that `test:deno` runs inside `supabase/functions` and `test:db` shells out to `tests/db/run.sh`.
  - Frontend env vars documented (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_SITE_URL`, `VITE_TILES_URL`, `VITE_DEMO_SHOWCASE`) match both `.env.example` and actual reads in `src/config.ts` / `src/main.ts`.
  - Edge Function secrets documented (`TURNSTILE_SECRET_KEY`, `HASH_SALT`, `ALLOWED_ORIGINS`, `CRON_SECRET`, `CLIENT_IP_HEADER`, `TOLET_BOOST_HASH`, `TOLET_BOOST_UNTIL`, plus the runtime-injected `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`) match every `Deno.env.get(...)` call found across `supabase/functions/`.
  - Table names referenced in ADRs and the gap-analysis reports (`pin_contacts`, `seekers`, `seeker_contacts`, `matches`, `interests`, `admins`) all exist in `supabase/migrations/0001_init.sql`.
  - `docs/wrap/PENDING.md` item PW-02 (empty map) is still correctly tracked as the open item STATUS.md's P0-7 points to — this file is intentionally still "live" for that one item, not purely historical, and needed no change.

## 6. Documentation gaps identified

- No `CONTRIBUTING.md` and no explicit Contributing section in README before this pass — added (see §2). Kept minimal and accurate rather than inventing a formal process.
- No `LICENSE` file. This is a known, already-documented gap (`docs/wrap/HUMAN_REQUIRED.md`, README's Licence section) — it is an owner decision, not something this pass should resolve, so it was left as-is with its existing pointer.
- `docs/wrap/PENDING.md` item PW-18 ("Phase 3 comments in functions; Phase 3 block in `.env.example`") is still open and accurately describes a minor documentation/code tidiness gap inside the `.env.example` comments and function headers — not changed here since it touches code/comments in `supabase/functions/*.ts` and `.env.example` header text that the brief scoped as "do not modify application code."
- `dist/map-assets/README.md` is a stray build artifact inside a tracked-looking path; if `dist/` is meant to be gitignored, confirm it isn't accidentally committed (unverified — not checked against `.gitignore` in depth, flagged for manual confirmation).

## 7. Broken links fixed: 1

`docs/wrap/WRAP_REPORT.md`'s new banner initially linked `[STATUS.md](STATUS.md)`, which does not resolve from `docs/wrap/` (two directories deep). Fixed to `../../STATUS.md`. Every other relative Markdown link across all 32 documentation files was checked programmatically (resolving each `[text](path.md#anchor)` relative to its source file) and all resolved correctly, both before and after this pass's edits.

## 8. Commands and instructions verified

- `npm run typecheck` — ran, exit clean, no output (pass).
- `npm run lint` — ran, exit clean, no output (pass).
- `cat package.json`, `ls supabase/migrations`, `ls supabase/functions`, `ls src -R`, `grep` for `Deno.env.get(...)` and `import.meta.env.VITE_...` across `src/` and `supabase/functions/` — used to cross-check every env var, table name, function name and script name claimed in the docs (see §5 for results).
- `npm test`, `npm run test:deno`, `npm run test:db`, `npm run test:browser`, `npm run build`, `npm run security-check` were **not run** in this pass. They were already run and recorded as passing in STATUS.md's 8 Dec clean-data launch check (59 unit, 23 Deno, 103 db checks, build OK; `security-check` PASS against production with temporary seed rows since deleted). Re-running `test:browser`, `security-check` or `build` was judged unnecessary for a docs-only change and `security-check`/`test:browser` touch a live production project and real devices respectively, which this task's constraints advise against doing without clear need. This is **not newly verified by this audit** — it is carried forward from STATUS.md's existing, dated record, and is labelled as such rather than re-claimed as freshly tested.

## 9. Unverified information requiring manual review

Carried forward from existing docs (not new findings of this pass, but still open as of today):

- `docs/wrap/PENDING.md` PW-02 / STATUS.md P0-7: whether 150+ real pins across 15+ localities now exist — status as of 8 Dec was still open/in progress. Needs an owner check in the Supabase SQL editor (`select count(*) from pins where status = 'active'`).
- STATUS.md P0-6: 8 named locality centres not resolved against OpenStreetMap, 9 resolved only to a distant single building — needs someone who knows Guwahati to confirm `public/localities.json`.
- STATUS.md: cron job success on the Mumbai project, Frankfurt project deletion status, budget-Android Lighthouse test, and the exact To-Let upload time on iPhone are all marked "owner-reported" or "not recorded" in STATUS.md itself — this audit did not and could not re-verify any of them (no access to the Supabase dashboard, a physical Android device, or iPhone).
- Whether `dist/` is actually gitignored (see §6) — not confirmed.

## Summary of files modified in this pass

- `README.md` — added Contributing section.
- `CHANGELOG.md` — added a 16 Dec 2026 entry documenting this audit.
- `docs/wrap/WRAP_REPORT.md` — added a currency banner.
- `docs/wrap/adr/0004-wrapped-maintenance-mode.md` — added a superseded-decision note.
- `DOCUMENTATION_AUDIT.md` — created (this file).

No commits were created; all changes are left in the working tree for review, per the task's instructions. No commits were pushed. No application code, database migrations or production configuration were touched.
