# Third-party notices

Aim for 100's source archive contains original application code and build instructions. The build resolves external packages and does not bundle binary installers in this archive. Those packages retain their own licenses and attribution.

| Component | How it is used | Version and original notices |
| --- | --- | --- |
| Blender | Background animation, composition, caption overlay and MP4 encoding. | Upstream 4.5.9 for the original x86 worker. The alternative worker installs the Blender package provided by Debian Trixie. [Blender license and dependencies](https://www.blender.org/about/license/) · [4.5 release files](https://download.blender.org/release/Blender4.5/) · [Debian source and copyright](https://packages.debian.org/source/trixie/blender) |
| eSpeak NG | Generates narration WAV files. Bundled upstream language dictionaries and voice definitions are installed with the synthesizer. | Upstream 1.52.0 or the selected Debian Trixie package. The engine is GPL-3.0-or-later. Retain the individual notices and provenance for language data. [Upstream 1.52.0 source](https://github.com/espeak-ng/espeak-ng/tree/1.52.0) · [Debian source and copyright](https://packages.debian.org/trixie/source/espeak-ng) |
| Pillow | Creates static glyph textures for Blender. | The built image resolves Debian's `python3-pil`; preserve its applicable license and bundled-library notices. [Pillow licensing](https://pillow.readthedocs.io/en/stable/about.html#license) · [Debian source and copyright](https://packages.debian.org/source/trixie/pillow) |
| RAQM and its text-shaping dependencies | Arabic/Hebrew shaping, bidirectional text and font layout. | The build uses Debian's `libraqm0`. Preserve the notices for RAQM, HarfBuzz, FriBidi and FreeType as resolved in the image. [RAQM source](https://github.com/HOST-Oman/libraqm) · [Debian source and copyright](https://packages.debian.org/source/trixie/raqm) |
| DejaVu fonts | Renders titles, labels and captions. | Installed via Debian's `fonts-dejavu-core`. DejaVu changes are public domain. Retain the upstream notices including the Bitstream Vera and Arev terms that apply to the files shipped. [Font license](https://github.com/dejavu-fonts/dejavu-fonts/blob/master/LICENSE) · [Debian source and copyright](https://packages.debian.org/source/trixie/fonts-dejavu) |
| Node.js and SQLite | Runs the web service and the built-in `node:sqlite` interface. | The web Dockerfile uses the official Node.js 24 Debian image. Node.js includes components with separate notices. SQLite's deliverable source is dedicated to the public domain. [Node.js 24 license and notices](https://github.com/nodejs/node/blob/v24.x/LICENSE) · [SQLite copyright](https://sqlite.org/copyright.html) |
| Debian, BusyBox and Caddy | Used by the Docker environments and the optional HTTPS pilot. | Record the actual base image digests and package versions for each binary release. Preserve the installed distribution notices. [Debian copyright policy](https://www.debian.org/doc/debian-policy/ch-docs.html#copyright-information) · [BusyBox license](https://busybox.net/license.html) · [Caddy licenses](https://github.com/caddyserver/caddy/blob/master/LICENSE) |
| FFmpeg and codecs | Blender uses its bundled or linked codec libraries to export MP4. | Review the license for the exact Blender build and actual enabled components. Codec licensing and any applicable patent rights depend on the build and intended distribution. [FFmpeg legal notes](https://ffmpeg.org/legal.html) |

Ollama, Cloudflare Workers AI and Stripe are optional integrations. A separately installed model or provider remains subject to its own terms. No model weights or payment credentials ship in this source archive. Consult the current provider terms before enabling them.

## Distributing built images or installers

1. Record the source commit, actual base image digests, package versions and compiler configuration for the release.
2. Preserve package copyright and license files, including the records under `/usr/share/doc` in Debian-based images and the notices accompanying upstream Blender and Node.js.
3. Provide the corresponding source for GPL-covered binaries under the applicable GPL terms, including applicable patches and build scripts for the same build. Publish release-specific source access instructions next to the binary downloads. Links above identify the projects and package records. They do not serve as a blanket source offer for a future assembled release.
4. Verify notices for any newly added model, third-party code, font, asset, or package before publishing it.

[GPL distribution guidance](https://www.gnu.org/licenses/gpl-faq.html)
