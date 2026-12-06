# Simafri pilot application

Simafri's open-source grant is for active, publicly licensed projects with a named maintainer and a noncommercial service. Stock and application review affect availability. The provider lists a managed 2-vCPU, 4 GB RAM and 50 GB VPS with HTTPS and nightly backups. [Application form and conditions](https://www.simafri.com/uk/free-vps-for-open-source-projects/)

## Application draft

Publish the contents of the source package's `app/` folder at the root of a new public repository, so the README and licenses are visible on the repository homepage. Preserve `.gitignore`, `.dockerignore` and `.env.example`. Use the package contents only and check the rights-holder attribution in [the release checklist](OPEN-SOURCE-RELEASE.md) before publication.

| Field | Proposed entry |
| --- | --- |
| Project | Aim for 100 |
| Public repository | Paste the project repository URL after publishing the reviewed source |
| License | MIT for the original web app and documentation. GPL-3.0-or-later for the Blender script and its layout module. See `LICENSE`, `LICENSES/` and `BRAND.md`. |
| Maintainer | Enter the consenting maintainer's name and project contact directly in the form |

**What the server will run**

> Aim for 100 helps teachers turn lesson prompts into editable storyboards and narrated, captioned test-prep videos in English, Hebrew, French and Arabic. We are requesting a server for a free, noncommercial pilot using fictional lesson material. The server runs a Node.js web app, a private SQLite database, persistent queue and video storage, and one isolated Blender and eSpeak NG worker. An invited teacher can submit jobs and close the browser while rendering continues. Reviewers with a shared link can watch without an account. Payments and public teacher registration are off. A separate Free-plan text inference endpoint generates the storyboard.

**Questions for the provider**

> Can you confirm this workload is eligible, including Docker Compose and one CPU-limited Blender render at a time? Can you confirm activation and ongoing use require no charge, payment card, or identity documents, and that there is an HTTPS hostname we can use without buying a domain? Please confirm bandwidth and CPU limits, the hosting and backup locations, the restore process, and whether we should use your reverse proxy or run Caddy on ports 80 and 443.

## Activate after approval

1. Add the provider's required hosting credit to the repository README and pilot site once the grant is confirmed. Confirm the operator and monitored privacy contact and update the published draft policies to reflect the approved host, inference endpoint and retention practices. Use fictional lessons throughout the initial pilot.
2. Use the approved server's Linux and Docker Compose installation. Copy the reviewed app source to the server. Create an operator-only `.env` there with `PILOT_DOMAIN`, `PILOT_TEACHER_EMAIL`, `PILOT_END_DATE` (UTC midnight within 31 days), `REGISTRATION_CODE` (at least 24 characters), `MEDIA_SECRET` (at least 32 characters), and `SUPPORT_EMAIL`. Generate independent random secrets. Set `AI_CLOUDFLARE_ACCOUNT_ID` and `AI_CLOUDFLARE_TOKEN` for an authorized Workers AI Free account with a scoped token. Set `CLOUDFLARE_AI_MODEL` only to select a different reviewed Workers AI model. Keep credentials out of the repository and application form. [Workers AI Free plan limits](https://developers.cloudflare.com/workers-ai/platform/pricing/)
3. For an approved Caddy setup, validate and build the stack using the commands below. If the host manages HTTPS, have its proxy forward requests to `127.0.0.1:3100`, overwrite the client IP header used by the app, and use `up --build -d web worker` to omit Caddy. Keep the web port bound to loopback and avoid logging request URLs containing share or media tokens.

```sh
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.simafri.yaml config --quiet
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.simafri.yaml up --build -d
```

4. Verify the HTTPS link from another network. Test AI storyboards in all four languages, one real video in each mode, the four-language playback and captions, and revocable sharing without an account. Confirm jobs finish when the submitting browser is closed, videos persist after restart, and private data remains isolated. Measure CPU, memory, disk and bandwidth, verify charges stay at zero, and test restoring a fictional-data backup before inviting teachers.

The application is a draft. The provider's approval, container build and live inference tests are pending.
