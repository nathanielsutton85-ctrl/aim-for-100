# SPDX-License-Identifier: MIT
"""Offline worker for validated lesson JSON."""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from pathlib import Path

FPS = 24
MAX_SECONDS = dict(aes1=20, agrentum1=40, aurum1=60, aurum2=120, aurum3=180, aurum4=240)
VOICES = {"en": ("en-us","en"), "he": ("he",), "fr": ("fr-fr","fr"), "ar": ("ar",)}
TEMPLATES = {"diagram", "timeline", "comparison", "worked"}
ID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}")
ROOT = Path(os.environ.get("SPOOL_DIR", "data/spool")).resolve()
INBOX, OUTBOX = ROOT / "inbox", ROOT / "outbox"
HERE = Path(__file__).resolve().parent
ENGINE = os.environ.get("ESPEAK_BIN", "espeak-ng")
BLENDER = os.environ.get("BLENDER_BIN", "blender")
FONT = os.environ.get("FONT_FILE", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
BOLD = os.environ.get("FONT_BOLD_FILE", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")


class RenderError(Exception):
    pass


def atomic(path, contents):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(contents, encoding="utf-8")
    temp.replace(path)


def heartbeat():
    (OUTBOX / "heartbeat").touch()


def run(command, deadline, cancel, code):
    with tempfile.TemporaryFile() as log:
        try:
            process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=log, stderr=log)
        except OSError:
            raise RenderError(code) from None
        try:
            while process.poll() is None:
                if cancel.exists():
                    raise RenderError("cancelled")
                if time.monotonic() > deadline:
                    raise RenderError("timeout")
                heartbeat()
                time.sleep(0.12)
            log.seek(0)
            message = log.read(12_000_000).decode("utf-8", errors="replace")
            if process.returncode:
                if os.environ.get("RENDER_DEBUG") == "1":
                    print(message[-2500:], file=sys.stderr, flush=True)
                raise RenderError(code)
            return message
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()


def timestamp(frame):
    hours, millis = divmod(round(frame * 1000 / FPS), 3600000)
    minutes, millis = divmod(millis, 60000)
    seconds, millis = divmod(millis, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}.{millis:03d}"


def vtt_text(value):
    return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def checked(path):
    project = json.loads(path.read_text(encoding="utf-8"))
    if project["lang"] not in VOICES or project["mode"] not in MAX_SECONDS or not 1 <= len(project["scenes"]) <= 12:
        raise RenderError("renderer")
    for scene in project["scenes"]:
        if scene["template"] not in TEMPLATES:
            raise RenderError("renderer")
        for field, max_chars in [("title", 100), ("narration", 560)]:
            if not isinstance(scene[field], str) or not 1 <= len(scene[field]) <= max_chars:
                raise RenderError("renderer")
        if not isinstance(scene.get("visual", ""), str) or len(scene.get("visual", "")) > 90:
            raise RenderError("renderer")
        items = scene.get("items", [])
        if (not isinstance(items, list) or len(items) > (2 if scene["template"] == "comparison" else 4)
                or any(not isinstance(item, str) or not 1 <= len(item.strip()) <= 34 for item in items)):
            raise RenderError("renderer")
    return project


def speak(work, project, cancel, deadline):
    lang = project["lang"]
    voice_error = {"ar": "voiceArabic", "he": "voiceHebrew"}.get(lang, "voice")
    listing = run([ENGINE, "--voices"], deadline, cancel, voice_error)
    installed = {parts[1] for line in listing.splitlines() if len(parts := line.split()) >= 3 and parts[0].isdigit()}
    voice = next((item for item in VOICES[lang] if item in installed), None)
    if not voice:
        raise RenderError(voice_error)
    total, result = 0, []
    for index, scene in enumerate(project["scenes"]):
        text, audio = work / f"voice-{index}.txt", work / f"voice-{index}.wav"
        text.write_text(scene["narration"], encoding="utf-8")
        run([ENGINE, "-b", "1", "-v", voice, "-s", "155", "-f", str(text), "-w", str(audio)], deadline, cancel, voice_error)
        try:
            with wave.open(str(audio), "rb") as sound:
                duration = sound.getnframes() / sound.getframerate()
                if duration < 0.15 or not any(sound.readframes(sound.getnframes())):
                    raise RenderError(voice_error)
        except (OSError, wave.Error, EOFError):
            raise RenderError(voice_error) from None
        length = math.ceil(duration * FPS) + 6
        result.append(dict(scene, wav=audio.name, start=total, end=total + length, speech=length - 6))
        total += length
        # AAC muxing can add encoder padding to the container duration.
        if total > MAX_SECONDS[project["mode"]] * FPS - 2:
            raise RenderError("duration")
    return result, total


def make_graphics(work, lang, scenes):
    from text_layers import TextLayers
    layer = TextLayers(lang, FONT, BOLD)
    cues = []
    for index, scene in enumerate(scenes):
        scene["titleImage"] = layer.title(work, index, scene["title"], scene["template"], scene.get("visual", ""))
        scene["itemImages"] = layer.items(work, index, scene["template"], scene.get("items", []))
        parts = layer.groups(scene["narration"])
        weights = [sum(len(word) for word in part.split()) for part in parts]
        scene["captions"] = []
        start = scene["start"]
        for part_index, text in enumerate(parts):
            end = scene["start"] + round(scene["speech"] * sum(weights[:part_index + 1]) / sum(weights))
            if part_index == len(parts) - 1:
                end = scene["end"]
            if end <= start:
                raise RenderError("caption")
            name = layer.caption(work, index, part_index, text)
            scene["captions"].append(dict(image=name, start=start, end=end))
            cues.append(f"{timestamp(start)} --> {timestamp(end)}\n{vtt_text(text)}")
            start = end
    (work / "video.vtt").write_text("WEBVTT\n\n" + "\n\n".join(cues) + "\n", encoding="utf-8")


def render(path, job):
    start = time.monotonic()
    deadline = start + 1500
    cancel, phase = INBOX / (job + ".stop"), OUTBOX / (job + ".phase")
    result = OUTBOX / (job + ".result")
    if cancel.exists():
        path.unlink(missing_ok=True)
        return
    try:
        atomic(phase, "narrating")
        project = checked(path)
        with tempfile.TemporaryDirectory(prefix="lesson-") as directory:
            work = Path(directory)
            scenes, frames = speak(work, project, cancel, deadline)
            try:
                make_graphics(work, project["lang"], scenes)
            except Exception as error:
                if os.environ.get("RENDER_DEBUG") == "1":
                    print(type(error).__name__, str(error), file=sys.stderr, flush=True)
                raise RenderError("caption") from None
            (work / "timeline.json").write_text(json.dumps(dict(scenes=scenes, frames=frames, fps=FPS,
                rtl=project["lang"] in ("ar", "he"))), encoding="utf-8")
            atomic(phase, "rendering")
            render_start = time.monotonic()
            log = run([BLENDER, "--background", "--factory-startup", "--disable-autoexec", "-t", "2",
                       "--python-exit-code", "5", "--python", str(HERE / "video.py"), "--", str(work)],
                      deadline, cancel, "renderer")
            mp4 = work / "video.mp4"
            if "AIM100_EXPORT_OK" not in log or not mp4.is_file() or mp4.stat().st_size < 1024:
                raise RenderError("renderer")
            with mp4.open("rb") as file:
                if file.read(8)[4:] != b"ftyp":
                    raise RenderError("renderer")
            if cancel.exists():
                raise RenderError("cancelled")
            for ext in ("mp4", "vtt"):
                partial = OUTBOX / f"{job}.{ext}.partial"
                shutil.copyfile(work / ("video." + ext), partial)
                partial.replace(OUTBOX / f"{job}.{ext}")
            atomic(result, json.dumps(dict(status="ready", metrics=dict(seconds=frames/FPS, frames=frames,
                bytes=mp4.stat().st_size, renderSeconds=round(time.monotonic()-render_start, 3),
                wallSeconds=round(time.monotonic()-start, 3)))))
    except Exception as error:
        code = str(error) if isinstance(error, RenderError) else "renderer"
        if not isinstance(error, RenderError) and os.environ.get("RENDER_DEBUG") == "1":
            print(type(error).__name__, str(error), file=sys.stderr, flush=True)
        if code != "cancelled":
            atomic(result, json.dumps(dict(status="failed", error=code)))
    finally:
        path.unlink(missing_ok=True)
        for ext in ("mp4", "vtt"):
            (OUTBOX / f"{job}.{ext}.partial").unlink(missing_ok=True)


def serve():
    INBOX.mkdir(parents=True, exist_ok=True)
    OUTBOX.mkdir(parents=True, exist_ok=True)
    print("Aim for 100 render worker is listening.", flush=True)
    while True:
        heartbeat()
        pending = []
        for item in INBOX.glob("*.json"):
            try:
                pending.append((item.stat().st_mtime, item))
            except FileNotFoundError:
                continue
        for _, path in sorted(pending):
            if not ID.fullmatch(path.stem) or not path.exists():
                continue
            if (OUTBOX / (path.stem + ".result")).exists():
                path.unlink(missing_ok=True)
                continue
            render(path, path.stem)
        time.sleep(0.5)


if __name__ == "__main__":
    serve()
