# Phase 5 verification

Baseline: private `main` at `a606dea`. Verification uses the loopback PostgreSQL cluster and synthetic data. Communications are simulations.

## Verification scope

- Apply migrations, run unit and pooled PostgreSQL integration tests, typecheck, build, and run one pass of the synthetic mail worker.
- Exercise the staff workflows and scan desktop, tablet, and mobile layouts in both themes. Include Email queue, Annual campaigns, and Reports.
- Open a synthetic checklist in a browser context with no staff session. Verify minimum checklist content, no caching or referrer, and denial after revocation.

## Findings addressed

- The revocation check must wait for the server action response before reloading the guest page.
- Next.js development request logging skips guest checklist URLs. Server Function logging is disabled to avoid recording action inputs. Review hosting and proxy logs separately before using real links.

## Gates outside this local run

UI polish follow-up: the staff navigation now visually distinguishes the current page, multiline fields match other controls, and checklist creation exposes a short atomic status message with the resulting link outside the live region. The browser regression checks the success message. Spoken verification still requires a human listener: in the synthetic browser workspace, use Narrator or NVDA to sign in, navigate to Document Requests, generate a synthetic link, and confirm hearing “Checklist link ready” before tabbing to “Open synthetic checklist.”

Native Windows Chrome spot check: the browser toolbar confirmed 200% zoom. The synthetic sign-in screen remained readable, Northline Accounting opened the overview, and the Document Requests heading, engagement selector, and draft creation button remained exposed. Chrome zoom was reset after the check. The browser accessibility tree was inspected, but spoken screen-reader output remains unverified.

Follow-up verification used Chromium with 200% CSS zoom at 1440, 834, and 640 CSS pixel viewport widths. Both staff themes passed the automated accessibility and horizontal reflow checks. Checklist-link generation now exposes a status region for pending, success, and unavailable results. Native browser zoom and spoken screen-reader output were not established by the CSS zoom and axe runs.

## Synthetic retention and export

The local demo Reports screen lets active firm owners download a versioned JSON file with client, engagement, request, and checklist metadata. The field allowlist excludes contact email, file contents, and checklist credentials. PostgreSQL records the actor, firm, operation, time, and record count. The download is marked no-store and is generated on request.

The local retention control removes only checklist links that expired at least 24 hours ago. This cutoff is for the synthetic exercise. The database preserves active links, recently expired links, and request history. Repeated runs safely return zero when there are no eligible links. Pooled PostgreSQL tests cover both firms, non-owner and inactive membership denials, the cutoff boundary, repeated runs, and audit counts.

## Hosted synthetic preview

- Auth0 MFA landed directly on Northline Accounting's redesigned Overview on Vercel.
- The Northline Owner downloaded a versioned JSON export containing the expected synthetic fixture. The export identified Northline and excluded contact emails and checklist token hashes.
- The owner confirmed that Windows Narrator announced “Checklist link ready.” This verifies the spoken link-creation confirmation.
- On December 11, 2026 at 10:07:11 a.m. Central, Vercel recorded the scheduled synthetic mail cycle returning HTTP 200 on deployment `dpl_87A2Xsfg5AEw3qGyX2Tw1EPECMdo`. The invocation identified itself as `vercel-cron/1.0`. This verifies the scheduled invocation, with delivery simulation only.

Production provider callbacks, real-client identity verification and submission, production retention, deletion, exports and backups, qualified security and legal review, and an approved pilot remain open. The [synthetic link incident exercise](SYNTHETIC_INCIDENT_EXERCISE.md) covers local containment.
