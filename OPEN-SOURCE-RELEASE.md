# Open-source release checklist

The source package includes the approved licenses, branding terms and third-party notices. Confirm who owns and may license the code and artwork before public distribution, including any upstream code or assets added later. If the maintainer is under 18, have a parent or guardian review the license and host agreement.

## What the source package includes

- [MIT](LICENSE) covers the original web app, tests, build instructions and self-contained tools. [GPL-3.0-or-later](LICENSES/GPL-3.0-or-later.txt) covers `renderer/video.py` and its imported `renderer/layout.py`. The rest of the original renderer uses MIT. Review the boundary if other renderer code begins importing the Blender Python API or linking to GPL components.
- [Third-party notices](THIRD-PARTY-NOTICES.md) list the runtime packages and upstream sources. Follow the binary release checklist there before distributing an assembled image or installer. This release is source-only.
- [Branding terms](BRAND.md) reserve the name and original logo. The copyright notice uses the collective attribution “Aim for 100 contributors.” Confirm that it identifies the actual rights holders, and add any individual or organizational notices those rights holders require before publication.
- Keep the hosted-service privacy, use, AI, accessibility and takedown policies. A software license sets terms for copying the code. The website policies describe how accounts, lessons and videos are handled. Update the policies when the operator, host, AI endpoint, privacy contact and actual retention commitments are known.

## Leave out of the public source package

- Publish from the reviewed `app/` source. Exclude environment files with real values, production configuration, access tokens, SSH private keys, database files, backups, logs and teacher or student data. The repository ignore file is a guardrail, and the final archive and any Git history still need review. Rotate leaked keys if any have been shared. [GitHub guidance on sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- Exclude uploaded media, rendered private videos, transcripts, copied class materials, and personal screenshots. Keep fictional examples and original assets with clear reuse terms.
- Leave licenses from Blender, eSpeak NG and any bundled dependencies in place. Preserve original authorship and notices.

## Simafri application

Use the [application draft and deployment guide](SIMAFRI-PILOT.md) once the repository is public and its licenses and exclusions are clear. Confirm the render workload and provisioning requirements with Simafri before activation. Add the required hosting credit if the grant is accepted. [Simafri programme requirements](https://www.simafri.com/uk/free-vps-for-open-source-projects/)
