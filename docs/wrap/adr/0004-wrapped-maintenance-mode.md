# ADR 0004: Project wrapped; Phase 3 and 4 cancelled

- Status: accepted by the owner on 26 Nov 2026 (STATUS.md) · Recorded: 26 Nov 2026
- **Superseded 8 Dec 2026:** the owner reversed the cancellation and went to public launch instead of staying in maintenance mode. Phase 3 and Phase 4 are **future work**, not cancelled — see STATUS.md and CLAUDE.md. This record is kept for history; do not treat "cancelled" below as current.

## Decision
No new features. Listings, seeker matching and email (Phase 3) and SEO locality pages (Phase 4) are cancelled. The site stays on the Netlify subdomain in maintenance mode: security fixes, bug fixes, dependency updates.

## Consequences
- The Phase 3 tables (`pin_contacts`, `seekers`, `seeker_contacts`, `matches`, `interests`), the `run_matching` function, `/unsubscribe.html` and the Phase 3 secrets in `.env.example` are now dead. Dropping them needs a migration (PW-17); until then they must stay empty and private.
- Weekly backups, keepalive and nightly rebuild must keep running, or the free project pauses.
