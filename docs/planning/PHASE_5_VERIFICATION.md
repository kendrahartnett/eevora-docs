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

Production provider callbacks, real-client identity verification and submission, retention and export validation, an incident exercise, qualified security and legal review, and an approved pilot are outstanding. Automated accessibility checks do not replace a manual screen-reader and zoom review. This run establishes a synthetic regression baseline.
