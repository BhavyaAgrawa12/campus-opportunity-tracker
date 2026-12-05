# December security review follow-up

The supplied review covered a snapshot with 48 passing tests. This follow-up checks the review branch, including earlier fixes to session revocation, ownership checks and public scraper responses.

| Report cases | Implementation and verification |
| --- | --- |
| A1–A2 | Login counts the server-resolved peer and normalized account in persistent database windows. The auth suite changes forwarded headers while checking the limit and its expiry. The deployment must keep a trusted reverse-proxy configuration. |
| A3–A4 | Login performs a bcrypt comparison for known and unknown accounts. Tests count hash checks rather than asserting identical network timings. Production registration checks mailbox proof before looking up account existence. An owner with a valid code can learn their own registration status. |
| A5–A8 | Sessions require expiry, subject and token ID. Logout revokes the session, password changes invalidate previous credentials, and browser responses carry the session in an HttpOnly cookie. Tests cover missing claims, reset-code replay, staging defaults and the login response. |
| A9–A10, Z3–Z6 | The server chooses the registration role, restricts protected writes and checks CSRF on cookie-authenticated mutations. Existing authorization and application-owner tests remain in the suite. |
| Z1–Z2 | Only admins can import email into the shared feed. Students can only list their own mailbox accounts. Tests enable the mailbox feature explicitly and exercise denied and authorized requests. |
| D1–D7 | Search bounds apply to repeated filters and individual terms. Literal substring searches escape wildcard characters. SQL aggregates compute the metrics. The suite times the metrics endpoint on 50,000 local SQLite rows. Request bodies are capped at 1 MiB and mailbox/profile schemas enforce tighter field limits. |
| I1–I3 | Matching drafts are counted as duplicates. Ingestion preserves existing content, deadlines and moderation status. Public source responses filter historical mailbox identifiers, and notifications use a generic mailbox label. |
| S1–S6 | IMAP requires port 993, validates resolved addresses and connects to a checked numeric destination. TLS still verifies the original hostname. DNS failures stop the operation. Folder and sender validation also applies before using stored settings. Tests use controlled DNS and socket doubles. |
| H1–H3 | Production responses include HSTS. The frontend policies omit localhost connections, and CORS omits the stale preview origin. Tests check production header behavior and denied preflights. |

The source catalog now seeds during startup. The public read limiter is per application worker. Authentication limits are database-backed. Test dependencies have a separate requirements file. Personal sample addresses were replaced, and the academic binaries were removed from the branch tip. Historical commits retain their original contents.

## Deployment checks still required

Configure a backend-only Resend sending key and verified sender before enabling production registration and recovery. Verify delivery to a controlled inbox, complete registration and reset through the Vercel frontend, and confirm that a previous session is rejected. The automated suite mocks delivery. Existing accounts retain their stored passwords and must sign in again after the deployment. Their original email ownership has not been retroactively verified.

The local SQLite timing covers the fixture and machine used for the test. Production latency, PostgreSQL concurrency under load, reverse-proxy client addresses, and real IMAP connections require environment-specific checks.

## December re-check

Hosted authentication uses separate per-account and per-operation budgets and a larger 300-attempt/minute peer budget. On Render public ingress the application reads the last forwarded IP, falling back to the socket peer for missing or invalid values. Vercel egress can still aggregate multiple browsers. Test coverage simulates shared egress; production client attribution across multiple networks has not been measured.

Code delivery enforces a 90-second per-recipient and purpose cooldown, three attempts per recipient per 15 minutes, and shared provider budgets of 30/hour and 150/day. Gmail address aliases count toward the same recipient quota. These limits bound email volume; reaching a shared quota temporarily pauses delivery.

Registration omits role from its input schema and assigns student privileges on the server. The tracked tree contains no academic PDF or DOCX; historical commits still contain the previously published material. GET /scrapers performs a read-only query. Imported duplicates remain read-only; authorized editors can correct existing listings through the update route. This preserves manual corrections when an upstream source changes.
