# SPDX-License-Identifier: GPL-3.0-or-later
"""Approved Blender sequence templates and final encoding."""
import json
import sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parent))
from layout import slots

WORK = Path(sys.argv[sys.argv.index("--") + 1])
DATA = json.loads((WORK / "timeline.json").read_text(encoding="utf-8"))
SCENE = bpy.context.scene
EDITOR = SCENE.sequence_editor_create()
STRIPS = EDITOR.strips if hasattr(EDITOR, "strips") else EDITOR.sequences
WIDTH, HEIGHT = 854, 480


def color(name, channel, first, last, shade):
    strip = STRIPS.new_effect(name, "COLOR", channel, first, frame_end=last)
    strip.color = tuple(int(shade[i:i+2], 16) / 255 for i in (0, 2, 4))
    return strip


def rect(name, channel, first, last, x, y, w, h, shade, delay=0):
    strip = color(name, channel, first, last, shade)
    strip.blend_type = "ALPHA_OVER"
    transform = strip.transform
    transform.scale_x, transform.scale_y = w / WIDTH, h / HEIGHT
    transform.offset_x = -x if DATA["rtl"] else x
    transform.offset_y = y
    end = min(first + delay + 10, last - 1)
    start = min(first + delay, end)
    transform.keyframe_insert(data_path="scale_y", frame=end)
    transform.scale_y = 0.004
    transform.keyframe_insert(data_path="scale_y", frame=start)


def diagram(first, last):
    for i, height in enumerate((56, 104, 141, 180)):
        rect("diagram bar", 3+i, first, last, -195+i*104, -79+height/2, 76, height,
             ("4b8d70", "75b28d", "a4d5b1", "e0f5c7")[i], i*4)


def timeline(first, last):
    rect("timeline rail", 3, first, last, 0, -11, 504, 7, "659b81")
    for i, x in enumerate((-222, -74, 74, 222)):
        rect("timeline marker", 4+i*2, first, last, x, -11, 40, 40, "d9efc7", 3+i*5)
        rect("timeline tick", 5+i*2, first, last, x, -11, 11, 22, "31634e", 5+i*5)


def comparison(first, last):
    for i, x in enumerate((-145, 145)):
        rect("comparison panel", 3+i, first, last, x, -13, 228, 149, ("447d63","6caa82")[i], i*6)
        rect("comparison value", 5+i, first, last, x, 8, (92,152)[i], 22, "ddf0c7", 7+i*6)
        rect("comparison underline", 7+i, first, last, x, -35, 127, 9, "abcbb5", 13+i*5)


def worked(first, last):
    for i, y in enumerate((48, -10, -68)):
        rect("example step", 3+i*2, first, last, 0, y, 442, 40, ("2e694e","3d8260","5da079")[i], i*6)
        rect("example marker", 4+i*2, first, last, -194, y, 18, 18, "e1f3ca", 4+i*6)
        rect("example line", 9+i, first, last, -45+i*16, y, 230+i*32, 8, "badaae", 6+i*6)


TEMPLATES = dict(diagram=diagram, timeline=timeline, comparison=comparison, worked=worked)


def image(name, path, channel, first, last):
    strip = STRIPS.new_image(name, str(WORK / path), channel, first)
    strip.frame_final_end = last
    strip.blend_type = "ALPHA_OVER"
    return strip


def visual_items(item, first, last):
    layers = item["itemImages"]
    template = item["template"]
    if template == "timeline":
        rect("event rail", 3, first, last, 0, 26, 590, 4, "648b78")
    elif template == "diagram" and len(layers) > 1:
        rect("concept links", 3, first, last, 0, -8, 360, 4, "648b78")
        if len(layers) > 2:
            rect("concept spine", 4, first, last, 0, -8, 4, 125, "648b78")
    for index, ((x,y,w,h), path) in enumerate(zip(slots(template,len(layers)),layers)):
        delay = index * 6
        if template == "timeline":
            rect("event marker", 10+index, first, last, x, 26, 14, 14, "cfedc7", delay)
        rect("lesson item", 5+index, first, last, x, y, w, h,
             ("315d4c", "3a6c57", "396752", "2f5948")[index], delay)
        begin = min(first + delay + 4, last - 1)
        label = image("lesson label", path, 20+index, begin, last)
        label.blend_alpha = 0
        label.keyframe_insert(data_path="blend_alpha", frame=begin)
        label.blend_alpha = 1
        label.keyframe_insert(data_path="blend_alpha", frame=min(begin+7,last-1))


def main():
    render = SCENE.render
    render.resolution_x, render.resolution_y = WIDTH, HEIGHT
    render.resolution_percentage = 100
    render.fps = DATA["fps"]
    render.use_sequencer = True
    render.image_settings.file_format = "FFMPEG"
    render.ffmpeg.format = "MPEG4"
    render.ffmpeg.codec = "H264"
    render.ffmpeg.constant_rate_factor = "MEDIUM"
    render.ffmpeg.audio_codec = "AAC"
    render.ffmpeg.audio_bitrate = 128
    render.filepath = str(WORK / "video.mp4")
    SCENE.view_settings.view_transform = "Standard"
    SCENE.frame_start, SCENE.frame_end = 1, DATA["frames"]
    color("background", 1, 1, DATA["frames"] + 1, "16362d")
    for item in DATA["scenes"]:
        first, last = item["start"]+1, item["end"]+1
        STRIPS.new_sound("narration", str(WORK / item["wav"]), 2, first)
        if item.get("itemImages"):
            visual_items(item, first, last)
        else:
            TEMPLATES[item["template"]](first, last)
        image("title", item["titleImage"], 14, first, last)
        for cue in item["captions"]:
            image("captions", cue["image"], 15, cue["start"]+1, cue["end"]+1)
    bpy.ops.render.render(animation=True)
    print("AIM100_EXPORT_OK", flush=True)


main()
