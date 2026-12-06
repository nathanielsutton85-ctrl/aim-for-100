# Zero-cost cloud pilot

The repository is prepared for one invited teacher on an eligible Oracle Cloud Always Free Arm VM. The app, Ollama inference service, private SQLite volume, and offline Blender/eSpeak worker can run on the VM. Teachers and students use a browser. The account must stay unupgraded, and every resource must be verified as included in Always Free before provisioning. Oracle may reclaim idle machines or lack capacity in the chosen region. No uptime guarantee is implied.

## Provisioning gates

1. Use an existing unupgraded Always Free tenancy owned by an eligible account holder. Oracle may require a credit or debit card for new accounts and place a temporary authorization hold. Skip signup if the account holder does not accept that verification. Never share passwords, payment details, or one-time codes. [Oracle Free Tier FAQs](https://www.oracle.com/cloud/free/faq/)
2. Confirm that the home region has an **Always Free eligible VM.Standard.A1.Flex** instance and that aggregate use fits the published monthly limits. A single 2-OCPU, 12-GB host fits 1,500 OCPU-hours and 9,000 GB-hours even in a 31-day month. Review all existing resources before launching anything. Confirm the boot volume and any snapshots fit the free storage allowance. Do not provision paid trial shapes, a load balancer, paid inference, or a paid DNS or certificate service. If the provider requires an upgrade or the estimate is above $0, stop. [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
3. Use a supported Arm Linux VM with Docker and Docker Compose. Assign an existing or free public DNS name whose A or AAAA record points to the VM. Confirm the provider marks networking and outbound data within the free allowance. Open 80 and 443 for Caddy, restrict SSH to operator access, and leave database, spool, inference and worker ports unpublished. [Caddy HTTPS setup](https://caddyserver.com/docs/quick-starts/https)
4. Use fictional test material and configure a support email. Do not onboard students or use the pilot for school records.

## Deploy on the authorized VM

Copy the app project to the VM through authorized SSH. Copy the environment example and set secrets locally with restrictive permissions. Keep the Stripe key and webhook secret blank. Set `PILOT_DOMAIN` to the DNS hostname, `PILOT_TEACHER_EMAIL` to the invited teacher, `PILOT_END_DATE` to a UTC date within 31 days, `REGISTRATION_CODE` to a random secret of at least 24 characters, and `MEDIA_SECRET` to an independent secret of at least 32 characters. The pilot creates an Explore-sized test allowance for that invited teacher without a payment. It ends at the configured date and does not alter commercial pricing or plan quotas.

Choose a reviewed Ollama image version and a multilingual model that fits the host alongside Blender. Set `OLLAMA_TAG` and `AI_MODEL`. The VM hosts inference. No external paid model API is needed. Pull the reviewed model from its official registry before inviting users.

```sh
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.ai.yaml config --quiet
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.ai.yaml up -d inference
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.ai.yaml exec inference ollama pull MODEL
docker compose -f compose.yaml -f compose.pilot.yaml -f compose.ai.yaml up --build -d
```

Replace `MODEL` with the exact configured tag. Verify the TLS certificate, live origin, allowlisted registration, no Stripe checkout, one prompt-to-video render, closed-tab completion, video playback, captions, and access revocation. Inspect actual memory and latency on Arm before treating the English and multilingual flows as verified. Inspect disk usage and Oracle billing daily during pilot and preserve an off-host backup within the free allowance. The Arm worker uses the Debian Blender and eSpeak NG packages and checks text shaping and four voice IDs during build. [Debian Blender for Arm](https://packages.debian.org/trixie/arm64/blender) · [Debian eSpeak NG for Arm](https://packages.debian.org/trixie/arm64/espeak-ng)

## Current status

No cloud account or VM has been connected to this workspace. No DNS record, provider resource, or live website has been created. The Arm image build and the first cloud video still require authorized access to the selected VM. If a free host is unavailable, leave deployment paused.
