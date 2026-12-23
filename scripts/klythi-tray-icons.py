"""Draw Klythi's Trame menu bar and notification area icons.

Standard library only. Run from the repository root:
    python3 scripts/klythi-tray-icons.py
"""
import struct
import zlib
from pathlib import Path

SIZE, SCALE = 64, 4  # final pixels, supersampling factor
# The symbol uses the same 32-unit grid as the brand SVG. Each vertical
# stroke is five units wide, with square ends. The last one is interrupted.
STROKES = ((3, 9, 23), (11, 1, 31), (19, 6, 26), (27, 1, 13), (27, 19, 31))
# The activity dot takes the place of the last stroke's upper half.
ACTIVE = STROKES[:3] + STROKES[4:]
PROCESSING = tuple((x, 13.5, 18.5) for x, _, _ in ACTIVE)
WHITE, INK = (255, 255, 255), (7, 20, 43)
BLUE, LIGHT_BLUE = (0, 73, 237), (119, 183, 255)
AMBER, LIGHT_AMBER = (161, 77, 0), (255, 188, 120)
ERROR, LIGHT_ERROR = (180, 29, 54), (255, 150, 163)


def sample(x, y, strokes, colour, badge, warning):
    # macOS renders only the alpha mask. Keep the warning hollow, the
    # recording dot solid, and the short processing bars recognisable.
    if badge:
        radius_squared = (x - 27) ** 2 + (y - 5) ** 2
        if radius_squared < 25:
            return None if warning and radius_squared < 6.25 else badge

    for cx, top, bottom in strokes:
        if abs(x - cx) < 2.5 and top <= y < bottom:
            return colour
    return None


def render(colour, badge=None, warning=False, transcribing=False):
    strokes = ACTIVE if badge else STROKES
    if transcribing:
        strokes = PROCESSING
    rows = []
    for py in range(SIZE):
        row = bytearray([0])  # PNG filter type: none
        for px in range(SIZE):
            hits = {}
            for sy in range(SCALE):
                for sx in range(SCALE):
                    x = (px + (sx + 0.5) / SCALE) * 32 / SIZE
                    y = (py + (sy + 0.5) / SCALE) * 32 / SIZE
                    c = sample(x, y, strokes, colour, badge, warning)
                    if c is not None:
                        hits[c] = hits.get(c, 0) + 1
            total = sum(hits.values())
            if not total:
                row += bytes(4)
                continue
            rgb = [round(sum(c[i] * n for c, n in hits.items()) / total) for i in range(3)]
            row += bytes(rgb + [round(255 * total / SCALE**2)])
        rows.append(bytes(row))

    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
        + chunk(b"IEND", b"")
    )


ICONS = {
    "tray_idle": dict(colour=WHITE),
    "tray_idle_dark": dict(colour=INK),
    "tray_idle_warning": dict(colour=WHITE, badge=LIGHT_ERROR, warning=True),
    "tray_idle_warning_dark": dict(colour=INK, badge=ERROR, warning=True),
    "tray_recording": dict(colour=WHITE, badge=LIGHT_AMBER),
    "tray_recording_dark": dict(colour=INK, badge=AMBER),
    "tray_transcribing": dict(colour=WHITE, badge=LIGHT_BLUE, transcribing=True),
    "tray_transcribing_dark": dict(colour=INK, badge=BLUE, transcribing=True),
    "klythi": dict(colour=LIGHT_BLUE),
    "klythi_warning": dict(colour=LIGHT_BLUE, badge=LIGHT_ERROR, warning=True),
    "recording": dict(colour=WHITE, badge=LIGHT_AMBER),
    "transcribing": dict(colour=WHITE, badge=LIGHT_BLUE, transcribing=True),
}

if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "src-tauri" / "resources"
    for name, options in ICONS.items():
        (out / f"{name}.png").write_bytes(render(**options))
        print("wrote", name)
