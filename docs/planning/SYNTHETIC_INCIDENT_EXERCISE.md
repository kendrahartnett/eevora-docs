# Synthetic client-link incident exercise

Run against the local demo workspace with synthetic clients and email disabled. Record timestamps, observed status codes, and redacted event identifiers. Keep checklist URLs, fixture contents, session cookies, and credentials out of the exercise record.

| Step | Expected evidence |
| --- | --- |
| Issue a request and open its checklist in a browser without a staff session. | The checklist contains only the request items and has `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. |
| Simulate disclosure by opening the same link in a second guest session. | The bearer link opens in both sessions. Record this as the exposure window. |
| Revoke checklist links from the original firm’s request and retry both guest sessions. | Both return 404. A direct submission with the revoked link also returns 404. |
| Inspect the original firm’s verification queue and request history. | An upload completed before revocation remains Received. Revocation does not create another receipt. |
| Verify the email controls. | Live email remains disabled throughout the exercise. |

Document who handled containment, time to revocation, unexpected access or delivery, and any follow-up fixes. Production contacts, escalation rules, evidence retention, and notification procedures require separate approval before the pilot.
