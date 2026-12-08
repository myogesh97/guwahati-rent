# Guwahati Rent: Project Status

**As of 8 Dec 2026: live in production** (public launch 8 Dec, after a clean-data reset and launch check). The 26 Nov audit is in [docs/wrap/](docs/wrap/WRAP_REPORT.md). This file is the single current source of truth. Where any other doc disagrees about *status*, this file wins.
SPEC.md, NEXT-PHASES.md and PHASE-2C.md describe *how* the system works. The dated audit reports are historical snapshots.

## Status: live

- The site is live on `https://guwahati-rent.netlify.app` (Netlify subdomain; a custom domain comes with Phase 3/4).
- Built: Phases 0, 1, 2a, 2b (importer), 2 and 2c. Released as `v0.5.2`.
- **Future work** (after launch, roughly once there are ~300 real pins):
  - **Phase 3:** owner listings, seekers, matching, email digests, unsubscribe. Needs a custom domain and Resend. Tables `seekers`, `matches`, `interests` already exist, unused.
  - **Phase 4 (remaining parts):** locality SEO pages and Rent Index, custom domain. Its To-Let, admin, legal pages and workflows were already built in Phase 2a.
  - Later: area stats, "watch this area" alerts, To-Let spotter leaderboard.

## What is live

| Part | State | Verified |
|---|---|---|
| Frontend | `main` on Netlify (Phases 0, 1, 2a, 2, 2c.1; robots.txt, sitemap.xml, branded 404, consent checkboxes, no cluster averages) | 26 Nov, live site |
| Database | Supabase `ngssgjuagrlyhsvtiwhk`, South Asia (Mumbai). Migrations 0001–0011 applied (0011 on 26 Nov: deleting a pin erases it) | 26 Nov: `public_pins` exposes the 0010 column `sqft_band` |
| Edge Functions | All 8 active. The 2c.2 versions are deployed | 26 Nov: `submit-pin`, `submit-tolet`, `report-pin` return 400 `consent` without consent. `submit-pin` rejects a phone number and a flat number in `society_name` before Turnstile. No rows were written by these probes. |
| Old project | Frankfurt `apgdczuofczobxaggsfy` paused or deleted | Owner-reported |
| Backups | GitHub Actions secrets point to Mumbai; `weekly-backup` green | Owner-reported |
| Secrets | CRON_SECRET rotated in Edge Function secrets and Vault | Owner-reported |
| Demo showcase | Built, opt-in (`VITE_DEMO_SHOWCASE`), **off** in production | 26 Nov: no DEMO banner on the live site |
| Release tag | `v0.5.0` (26 Nov) covers 2c and the showcase. The 8 Dec fixes are on `main`, untagged | `git tag` |
| 8 Dec maintenance | Photo metadata stripped before upload (`src/ui/strip-metadata.ts`); iOS Safari dialog body no longer collapses; "reported gone" kept in localStorage (`gr.reportedTolet`); temporary To-Let boost (`_shared/boost.ts`, secrets `TOLET_BOOST_HASH`/`TOLET_BOOST_UNTIL`, ends 14 Dec 00:00 IST); To-Let timing code added then removed | 8 Dec: live JS/CSS contain the fixes and no timing code. Function deploy not verifiable from outside: check logs for `[tolet-timing]` |

## Launch checklist

| ID | Item | State |
|---|---|---|
| P0-1 | DB backups | Done. Encrypted with age; the 5 earlier unencrypted artifacts were deleted 26 Nov. **8 Dec: the 26 Nov private key was lost, so a new key pair was made** (`BACKUP_AGE_RECIPIENT` updated 08:26 UTC; key held offline by the owner). Artifacts from before run 48019741324 (8 Dec 08:27 UTC) cannot be decrypted; they expire after 90 days. Run 48019741324 was decrypted and lists all 12 tables |
| P0-2 | Phone smoke test of every write path | Done (owner-reported 26 Nov) |
| P0-3 | Client-IP header | Done (12 Nov) |
| P0-4 | Cron + Vault: `tolet-maintenance` runs and gets HTTP 200 | **Done (8 Dec).** `flag-outliers`, `cleanup`, `tolet-maintenance` succeeded nightly 4–7 Dec; `net._http_response` 200 at 7 Dec 21:45 UTC |
| P0-5 | Privacy contact + DPDP review | Contact live 26 Nov (m.yogesh0197@gmail.com); policy states region, processors, retention. Legal review not done (accepted by the owner for launch) |
| P0-6 | 30 locality centres checked against real places | **Open.** 8 Dec automated pass against OpenStreetMap: every centre that OSM resolves to a suburb/neighbourhood is within 0.9 km; 8 names not found (kahilipara, ganeshguri, rukminigaon, gs-road, lalganesh, lokhra, bhetapara, jorabat) and 9 resolved only to a single building or amenity 1.4–5.7 km away (six-mile, khanapara, zoo-road, dispur, hatigaon, narengi, adabari, garchuk, basistha). Needs a look by someone who knows Guwahati |
| P0-7 | 150+ real pins in 15+ localities | **Open.** 8 Dec: owner decided a clean-data launch (all user data emptied, then real pins collected). Owner reported done, but later on 26 Nov `public_pins` returned **0** rows (the 15 Nov Basistha test pin was deleted). Tracked as P0 PW-02 in [docs/wrap/PENDING.md](docs/wrap/PENDING.md). |
| P0-8 | Lighthouse mobile + budget Android over 4G | **Partly done.** Lighthouse mobile on the live URL, 8 Dec (empty map): Performance 54 (LCP 4.4 s, TBT 1,950 ms, CLS 0.025), Accessibility 100, Best practices 92, SEO 100. The one console error is Netlify's injected HUD badge (an inline script in a `srcdoc` iframe blocked by our CSP), not app code. Re-run 8 Dec afternoon (2 runs each): live 90 and 95 (LCP 1.8–2.5 s, TBT 95–128 ms); PR #14 preview 83 and 98. The morning's 54 was an outlier. Budget Android: open |
| P1-2 | Analytics | Won't do |
| P1-7 | Screen-reader pass | Open (optional) |
| P1-8 | Custom domain | Decided: stay on the Netlify subdomain |
| P1-9 | Rollback drill | Open (optional) |
| P3 | zod 4, dependency bumps, drop `unsafe-inline` styles | Won't do unless a security fix needs it |

## Final checks (owner)

1. **Pins.** In the Supabase SQL editor:
   ```sql
   select status, source, count(*) from pins group by 1,2 order by 1,2;
   select count(distinct locality_slug) from pins where status = 'active';
   ```
   - The public map shows only `status = 'active'`.
   - If imported pins are not `active`, or were imported into a different project, they are not visible.
   - If the 15 Nov Basistha pin (₹12,333) is a test pin, delete it.
2. **Cron.**
   ```sql
   select j.jobname, d.status, d.return_message, d.start_time
   from cron.job_run_details d join cron.job j on j.jobid = d.jobid
   order by d.start_time desc limit 10;
   select status_code, created from net._http_response order by created desc limit 5;
   ```
   Expect `succeeded` and `200`. A `401` means the CRON_SECRET in Vault and in the function secrets differ.
3. **Locality centres:** see `public/localities.json` (30 entries). Must stay identical to `supabase/functions/_shared/localities.ts`; a test enforces this.
4. **Lighthouse:** Chrome DevTools → Lighthouse → Mobile → Performance, Accessibility, Best practices, SEO on the live URL. Plus one real low-cost Android phone on mobile data.

## Clean-data launch check (8 Dec 2026)

The owner decided to empty every user-data table (pins incl. survey pins, contacts, seekers, matches, interests, reports, To-Let boards incl. approved ones, To-Let reports, moderation log, rate limits) and delete the To-Let photos, keeping admins, auth users, schema, functions, secrets, Vault, cron jobs and buckets. **Done 8 Dec** by the owner, after backup run 48019741324 (decrypted and checked). Before: 1 archived pin, 1 report, 10 boards (3 approved, 2 pending, 5 uploading), 2 board reports, 5 moderation log rows, 16 rate-limit rows, 20 photos. After: every user-data table 0, admins 1, auth.users 1, `tolet-public` 0 objects, `tolet` 1 object left (likely a folder placeholder). An unrelated empty bucket `bike-images` (another app) was deleted by the owner.

| Check | Result (8 Dec) | Evidence |
|---|---|---|
| typecheck, lint, test, test:deno, test:db, build | PASS | 59 unit, 23 Deno, 103 db checks; build OK |
| GitHub CI on `main` | PASS | run 48013063817 (`8ad07a7`) green |
| `npm run security-check` (production, anon key) | PASS | After the reset, with a temporary test pin, contact and report: ALL CHECKS PASSED. Test row deleted by the owner; `public_pins` and `public_tolet` return `[]` again |
| `npm run test:browser` (local build, writes blocked) | 125 PASS, 18 FAIL, expected | All 18 failures are the 3 checks that need a live pin, on 6 viewports |
| Weekly backup | PASS | last scheduled run 7 Dec 02:57 UTC green |
| Live frontend is current `main`, no debug output | PASS | live JS has no timing code; contains the 8 Dec fixes |
| Live console errors | FAIL (not app code) | Netlify HUD badge inline script blocked by CSP |
| Privacy and Terms vs what is collected | PASS (document review) | Nothing writes `phone_text`, `spotter_name` or seekers; photos re-encoded and metadata stripped; retention numbers come from `POLICY` and match the live page |
| Cron returns 200 | PASS | see P0-4 |
| Write paths on a real iPhone (pin submit/delete, To-Let upload, approve, on map, "Board is gone" stays disabled after refresh) | PASS (owner-reported) | 8 Dec, after the reset |
| Dialogs at full size on real iOS Safari | PASS (owner-reported) | 8 Dec |
| `tolet-upload-url` deployed without timing code | PASS | 8 Dec 08:50 UTC log: boot + POST 200 with no `[tolet-timing]` lines (version 11). `submit-tolet` log not checked |
| To-Let upload time on iPhone | NOT RECORDED | Getting the upload URL took ~1.1 s; total time not reported |
| Budget Android | NOT TESTED | Owner only (writes to production / real devices / SQL editor) |

Admin gap fixed (8 Dec): the admin page only listed boards with 3+ "gone" reports, so an approved board could not be taken down earlier without SQL. `admin-review` now has `list_live`, and `remove_board` accepts any approved board; the boards tab shows an "On the map" list with Remove. **Deploy `admin-review` before the frontend** (DEPLOY.md order). The 8 Dec iPhone test board (`e78b2ba7…`) was removed with SQL.
