# Aim for 100

Turn your lessons into videos that help students prepare for their next test.

## License

Original source and project documentation use the [MIT License](LICENSE), with two exceptions. The Blender Python script `renderer/video.py` and the layout module it imports, `renderer/layout.py`, use [GPL-3.0-or-later](LICENSES/GPL-3.0-or-later.txt). The logo artwork follows the separate [branding terms](BRAND.md). Build dependencies and services are listed in [third-party notices](THIRD-PARTY-NOTICES.md).

Aim for 100 presents an editable storyboard and queues a narrated video. With the AI planner connected, a model writes the scenes and narration and chooses what to animate. Each scene contains a template, an optional formula or takeaway, and on-screen labels that Blender builds and reveals as part of the video. The app can also draft from notes and includes a percentages example in four languages when no inference service is configured.

Enter a lesson prompt and choose **Create video** to have AI generate the complete storyboard and queue a private render in one step. The job uses the same subscription allowance as other renders, and sharing stays off. Choose **Generate storyboard** to review and edit before rendering, or open the generated storyboard from the library afterward.

## Enable the AI scene planner

Set both `AI_ORIGIN` and `AI_MODEL` on the web service. Use an operator-controlled private [Ollama endpoint](https://docs.ollama.com/api/chat) supporting JSON-schema structured output, with a multilingual instruction model already available on that server. From Docker, use an address reachable from the web container. Keep the inference service on a private network and size its CPU/GPU, memory and timeouts on the cloud host. Teachers' computers require no runtime or model. The planner gets lesson content and the requested locale, level and duration, while the offline rendering worker receives only validated scenes. Configure the proxy and inference timeouts for up to 90 seconds of inference.

For a single private cloud host, the optional `compose.ai.yaml` override adds an Ollama container without an externally published port. Set a reviewed `OLLAMA_TAG` and `AI_MODEL` on that host. An operator can run `docker compose -f compose.yaml -f compose.ai.yaml up -d inference`, then `docker compose -f compose.yaml -f compose.ai.yaml exec inference ollama pull MODEL` with the selected model name and approved network access. Start the combined stack with `docker compose -f compose.yaml -f compose.ai.yaml up --build -d`. Allocate memory for the chosen model on top of the existing render worker, confirm private network access, and test all four languages before inviting teachers.

The editor identifies AI plans and notes-based plans separately. AI validation rejects unsupported layouts, extra labels and scripts over the draft word budget. The teacher can correct the scene title, narration, label, layout and on-screen items before rendering. A configured planner failure is visible and preserves notes. Deployment and real-model multilingual accuracy must be verified separately. The rendering and narration engines remain Blender and eSpeak NG.

## Run in a private test environment

An operator needs Docker with Compose on a Linux x86-64 host. Teachers and students use a browser.

1. Copy `.env.example` to `.env`. Keep `PUBLIC_ORIGIN=http://localhost:3100` and set `DEMO_ENABLED=1` for a fictional-data demo. Configure `SUPPORT_EMAIL` to show the contact link.
2. From this folder run `docker compose up --build -d`.
3. Open [http://localhost:3100](http://localhost:3100). Choose **Open local demo**, load the sample for the selected video language and generate the storyboard. Review, edit, confirm and render.
4. Open **My library**. Watch the video, download the MP4 or VTT, or create and revoke a student link. Revocation blocks new requests even if a media token has yet to expire. Bytes already delivered to a viewer remain with that viewer.
5. Use `docker compose logs web worker` for test diagnostics. Use `docker compose down` to stop the services while preserving volumes.

The build downloads Blender 4.5.9 and compiles eSpeak NG 1.52.0. Pillow with RAQM provides shaped static glyph textures. Blender animates templates, composites the titles and captions, mixes the WAVs from eSpeak NG, and exports H.264/AAC MP4. Caption timing within long scenes is estimated. The worker reports a failure when the selected voice is missing or the narration will exceed the selected mode.

### Standalone developer setup

Use Node.js 24 or newer. The web application has no npm dependencies.

```sh
node --test
PUBLIC_ORIGIN=http://127.0.0.1:3100 DEMO_ENABLED=1 node server.mjs
```

Start `python3 renderer/worker.py` in a second terminal with Python 3.11+, Pillow with RAQM, Blender and eSpeak NG installed. Set `BLENDER_BIN`, `ESPEAK_BIN`, `FONT_FILE`, `FONT_BOLD_FILE` or `SPOOL_DIR` as needed. Both processes must share the same spool. This test method omits container isolation.

```sh
PUBLIC_ORIGIN=http://127.0.0.1:3100 node scripts/live-render.mjs proof
```

The smoke test requires ffprobe for inspection only, demo access and the real processes. It submits through the app and verifies the actual bytes served by the private playback route. Set `PROOF_FILTER=aes1,agrentum1` to limit the modes.

## Private cloud setup

A Linux x86-64 VM runs the web app, SQLite on a private volume, durable spool, and independent offline worker container. Web and worker restart automatically. Closing the browser does not stop renders. The worker sees the spool and temporary storage, and has no network, payment variables, or private data volume. This setup has one host failure domain. Multi-host operation requires a replicated database, queue and private object storage migration.

After hosting approval, place a firewall and TLS reverse proxy in front of the loopback port. Use a canonical HTTPS `PUBLIC_ORIGIN` and `DEMO_ENABLED=0`. Generate strong, separate `REGISTRATION_CODE` and `MEDIA_SECRET` values, secure the environment file, and configure a monitored support address. Disable request URL logging on sharing and media routes. Set `TRUST_PROXY=1` on the web service only after validating that the proxy overwrites the client-address header. Monitor uptime, queue wait, disk, memory and failure rate without logging lesson content or tokens.

Stop writes for a consistent DB and media backup. Mount the private volume read-only and an encrypted separate destination. Use `node backup.mjs create /private /backup/snapshot-YYYY-MM-DD`. Restore into a new path using `node backup.mjs restore /backup/snapshot-YYYY-MM-DD /backup/restored`. The restore checks database integrity and hashes, invalidates sessions and shared links, and releases in-flight jobs. Reconcile deletions and billing with the provider before reconnecting a restored service. Configure and test offsite backup, deletion and retention procedures before real users.

- [Sandbox billing instructions](SANDBOX-BILLING.md)
- [Test results](TEST-RESULTS.md)
- [Hosting economics](ECONOMICS.md)
- [Policy drafts](POLICIES.md)
- [Launch checklist](LAUNCH-CHECKLIST.md)
- [Zero-cost pilot deployment](ZERO-COST-PILOT.md)
- [No-card public pilot](NO-CARD-HOSTING.md)
- [Simafri grant application and deployment](SIMAFRI-PILOT.md)
- [Open-source release checklist](OPEN-SOURCE-RELEASE.md)
