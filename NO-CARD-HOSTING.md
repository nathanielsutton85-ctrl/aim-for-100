# No-card public pilot

Use Hack Club Nest for the website, private app database, video storage, render queue, Blender and eSpeak NG. Use Cloudflare Workers AI on the Free plan for storyboard text. The latter is a server-side inference service, not a video or narration engine. Teachers can sign in using an invitation, while anyone with a shared student link can watch in a browser without an account or installation.

This is a candidate for a noncommercial pilot using fictional lesson material. Nest's currently documented standard container is 2 cores, 2 GB memory and 16 GB storage. Its HTTP(S) reverse proxy can give visitors a public link. The provided Compose override keeps the worker offline, uses persistent local volumes and limits the web and worker containers to 256 MB and 1300 MB respectively. Actual resource usage and longer renders must be verified on the allocated container. Nest does not guarantee uptime and requires explicit permission for using its resources for monetary gain. The pilot therefore disables Stripe. [Nest limits](https://guides.hackclub.app/index.php/Limitations) · [Nest acceptable use](https://guides.hackclub.app/index.php/Acceptable_Use_Policy)

## Activation

1. The eligible project owner applies to [Hack Club Nest](https://dashboard.hackclub.app/) through its official verification flow. This is the pending, account-holder step. Use only an SSH public key for access. Do not share ID, passwords, login codes, private keys or provider tokens in chat. [Nest quickstart](https://guides.hackclub.app/index.php/Quickstart)
2. On the approved Nest container, use the documented Docker installation and a Compose version that supports the override tags. Add an available Nest hostname to the platform's Domains proxy for port 3100. The public URL must use HTTPS. Test that the chosen route works from a different connection before inviting viewers. [Nest Docker guide](https://guides.hackclub.app/index.php/Docker) · [Nest domains](https://guides.hackclub.app/index.php/Dashboard)
3. Set `PILOT_DOMAIN`, `PILOT_TEACHER_EMAIL`, `PILOT_END_DATE` (UTC, within 31 days), `REGISTRATION_CODE`, and `MEDIA_SECRET` on the server. Keep the pilot limited to fictional lessons. Enable neither Stripe nor paid provider plans.
4. Configure `AI_CLOUDFLARE_ACCOUNT_ID` and a scoped `AI_CLOUDFLARE_TOKEN` only on the server. Use a Cloudflare Workers **Free** account and leave billing upgrades off. The default is the Qwen3 model shown in the model catalog. Verify continued free availability and multilingual output; when the free AI quota or capacity is exhausted, the app returns an error instead of switching to a paid service. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)

```sh
docker compose -f compose.yaml -f compose.nest.yaml config --quiet
docker compose -f compose.yaml -f compose.nest.yaml up --build -d
```

## Acceptance checks

- Verify one AI plan and completed MP4 per language, a successful Aurum 4, and overlong rejection. Check CPU, peak memory, disk use and queue time at the provider's limits.
- Submit and close the browser, then confirm the job completes. Restart the container and check that accounts, jobs and videos persist. Test backup restoration into a separate environment.
- Verify an adult teacher can sign in by invitation. Open a shared video on a separate network without an account and confirm revocation. Do not publicly release private lesson videos.
- Confirm actual $0 usage and no billing method on the provider accounts. Record the amount of storage left. Use a retention plan that fits the hosting quota.

No Nest container, inference credential, or public hostname was available for live testing. The app is prepared to deploy once the official access step is complete.
