# SPDX-License-Identifier: GPL-3.0-or-later
"""Card centers in Blender coordinates and widths/heights in pixels."""


def slots(template, count):
    if template == "worked":
        return [(0, 55 - 51 * i, 560, 42) for i in range(count)]
    if template == "comparison":
        return [(-153 + 306 * i, -12, 270, 124) for i in range(count)]
    if template == "diagram":
        if count == 2:
            return [(-159 + 318 * i, -8, 270, 82) for i in range(count)]
        return [(-153 + 306 * (i % 2), 43 - 105 * (i // 2), 264, 74) for i in range(count)]
    return [(int((i - (count - 1) / 2) * 185), -31, 170, 72) for i in range(count)]
