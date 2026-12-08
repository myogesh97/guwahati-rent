# guwahati-rent

Read `SPEC.md` (v2) first, starting with section 0. It is the single source of truth for scope, stack, schema and build order.
**The site is live in production (public launch 8 Dec 2026). Phases 0, 1, 2a, 2b, 2 and 2c are built. Phase 3 (listings, seekers, matching, emails) and Phase 4 (locality SEO pages, custom domain) are future work: start them only when the owner asks, following SPEC.md §15 and NEXT-PHASES.md §5.** Current status is in STATUS.md, which wins over every other doc on status. Everything built is live: Phases 0, 1, 2a, 2 and 2c on `main` (Netlify, guwahati-rent.netlify.app; no custom domain), migrations 0001–0011 and all 8 Edge Functions on Supabase `ngssgjuagrlyhsvtiwhk` (South Asia, Mumbai), with the 2c.2 functions verified live on 26 Nov. The 8 Dec fixes and the admin "On the map" list are released as `v0.5.1`/`v0.5.2`; see STATUS.md. Production has real user data: bug fixes and new work go through a branch, PR and green CI, never straight to production data.
Production data: the owner runs every data change (reset, test rows, deletes) by hand in the Supabase SQL editor or Storage dashboard. Never run `supabase db reset`, `db push`, `migration repair`, or drop tables, buckets, functions, secrets or cron jobs. `TOLET_BOOST_HASH` / `TOLET_BOOST_UNTIL` (Edge Function secrets, `_shared/boost.ts`) give one browser a higher To-Let limit until 14 Dec 2026 00:00 IST and then switch off by themselves; leave them alone. Follow DEPLOY.md for order (db, functions, frontend). The demo showcase (VITE_DEMO_SHOWCASE) stays off in production. Before reporting, run: npm run typecheck && npm run lint && npm test && npm run test:deno && npm run test:db && npm run build (and npm run test:browser when the UI changed).
Follow section 5 ("Security rules") without exception, especially:

- anon key never reads email/phone; all writes go through Edge Functions
- Turnstile on every public form, verified server-side
- coordinates rounded to 3dp server-side
- no community/religion/caste/ethnicity fields, ever
- medians not averages; single GeoJSON source, never DOM markers per pin
