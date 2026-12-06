# SPDX-License-Identifier: MIT
"""Shaped static text textures for Blender compositing."""
from PIL import Image, ImageDraw, ImageFont, features
from layout import slots

WIDTH, HEIGHT = 854, 480
NAMES = {
    "en": ["Diagram", "Timeline", "Comparison", "Worked example"],
    "he": ["תרשים", "ציר זמן", "השוואה", "דוגמה פתורה"],
    "fr": ["Schéma", "Frise", "Comparaison", "Exemple résolu"],
    "ar": ["مخطط", "خط زمني", "مقارنة", "مثال محلول"],
}
KINDS = ("diagram", "timeline", "comparison", "worked")


class TextLayers:
    def __init__(self, language, font, bold):
        if not features.check_feature("raqm"):
            raise RuntimeError("Pillow requires RAQM")
        self.language = language
        self.rtl = language in ("he", "ar")
        self.opts = dict(direction="rtl" if self.rtl else "ltr", language=language)
        self.filenames = dict(normal=font, bold=bold)
        self.measure = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
        self.fonts = {}

    def font(self, size, weight="normal"):
        key = (size, weight)
        if key not in self.fonts:
            self.fonts[key] = ImageFont.truetype(self.filenames[weight], size, layout_engine=ImageFont.Layout.RAQM)
        return self.fonts[key]

    def width(self, value, font):
        return self.measure.textlength(value, font=font, **self.opts)

    def wrap(self, value, font, limit):
        rows, line = [], ""
        for word in value.split():
            candidate = (line + " " + word).strip()
            if self.width(candidate, font) <= limit:
                line = candidate
            else:
                if line:
                    rows.append(line)
                if self.width(word, font) > limit:
                    raise ValueError("Unbreakable text exceeds safe width")
                line = word
        if line:
            rows.append(line)
        return rows

    def title(self, work, index, title, template, visual):
        image = Image.new("RGBA", (WIDTH, HEIGHT))
        ctx = ImageDraw.Draw(image)
        start, anchor = (810, "rt") if self.rtl else (44, "lt")
        ctx.text((start, 31), NAMES[self.language][KINDS.index(template)], font=self.font(17, "bold"),
                 fill="#bddfc9", anchor=anchor, **self.opts)
        value = " ".join(title.split())
        size = next((i for i in range(38, 19, -1) if self.width(value, self.font(i, "bold")) <= 766), 20)
        for row, line in enumerate(self.wrap(value, self.font(size, "bold"), 766)):
            if row >= 2:
                raise ValueError("Title exceeds safe height")
            ctx.text((start, 66 + row * 26), line, font=self.font(size, "bold"), fill="#ffffff", anchor=anchor, **self.opts)
        if visual:
            visual = " ".join(visual.split())
            font = self.font(24, "bold")
            options = self.opts if any(char.isalpha() for char in visual) else dict(direction="ltr", language="en")
            width = ctx.textlength(visual, font=font, **options)
            if width > 750:
                font = self.font(17, "bold")
                width = ctx.textlength(visual, font=font, **options)
            if width > 750:
                raise ValueError("Scene label exceeds safe width")
            ctx.rounded_rectangle((427 - width/2 - 12, 118, 427 + width/2 + 12, 154), radius=8, fill="#ddefc8")
            ctx.text((427, 136), visual, font=font, fill="#16362d", anchor="mm", **options)
        name = f"title-{index}.png"
        image.save(work / name)
        return name

    def groups(self, value):
        lines = self.wrap(value, self.font(28), 735)
        return ["\n".join(lines[i:i + 2]) for i in range(0, len(lines), 2)]

    def items(self, work, index, template, labels):
        names = []
        for position, (label, slot) in enumerate(zip(labels, slots(template, len(labels)))):
            x, y, width, height = slot
            x = WIDTH / 2 + (-x if self.rtl else x)
            y = HEIGHT / 2 - y
            image = Image.new("RGBA", (WIDTH, HEIGHT))
            draw = ImageDraw.Draw(image)
            size = next((size for size in range(23, 10, -1)
                         if self.width(label, self.font(size, "bold")) <= width - 18), None)
            if size:
                rows = [label]
            else:
                size = 13
                rows = self.wrap(label, self.font(size, "bold"), width - 18)
            if len(rows) > 2:
                raise ValueError("Scene item exceeds safe height")
            for row, text in enumerate(rows):
                draw.text((x, y + (row - (len(rows) - 1) / 2)*17), text,
                          font=self.font(size, "bold"), fill="#f0f8f3", anchor="mm", **self.opts)
            name = f"item-{index}-{position}.png"
            image.save(work / name)
            names.append(name)
        return names

    def caption(self, work, index, part, value):
        image = Image.new("RGBA", (WIDTH, HEIGHT))
        ctx = ImageDraw.Draw(image)
        rows = value.splitlines()
        top = 402 if len(rows) == 1 else 374
        ctx.rounded_rectangle((34, top - 10, 820, 449), radius=14, fill=(5, 25, 20, 230))
        for row, line in enumerate(rows):
            start, anchor = (793, "rt") if self.rtl else (61, "lt")
            ctx.text((start, top + row * 30), line, font=self.font(28), fill="white", anchor=anchor, **self.opts)
        name = f"caption-{index}-{part}.png"
        image.save(work / name)
        return name
