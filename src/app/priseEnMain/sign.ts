const { abs, min, max, sin, cos, sqrt, round } = Math;
type Point = [number, number];

export function smooth(value: number) {
  const t = max(0, min(1, value));
  return t * t * (3 - 2 * t);
}

// Trame's two reference prints have their own inks. Other themes use
// their surface, filled button, accent and heading in the same tonal order.
function palette(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D) {
  const style = getComputedStyle(canvas);
  const inks = style.getPropertyValue("--sign-inks").trim();
  const ramp = g.createLinearGradient(0.5, 0, 7.5, 0);
  const stops = inks
    ? inks.split(",")
    : [
        "fond-obsidienne",
        "accent-plein",
        "accent-obsidienne",
        "encre-titre",
      ].map((name) => style.getPropertyValue("--color-" + name));
  stops.forEach((ink, i) =>
    ramp.addColorStop(i / (stops.length - 1), ink.trim()),
  );
  g.fillStyle = ramp;
  g.fillRect(0, 0, 8, 1);
  return new Uint32Array(g.getImageData(0, 0, 8, 1).data.buffer);
}

/** Five strokes, five units thick, with the break in the last one exactly
 * as in the master SVG. Project each face into a fixed dither pattern.
 * Only the light and the fragment positions change between frames. */
export function createSign(
  canvas: HTMLCanvasElement,
  g: CanvasRenderingContext2D,
) {
  const matrix = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const parts = [
    [-12, -7, 7],
    [-4, -15, 15],
    [4, -10, 10],
    [12, -15, -3],
    [12, 3, 15],
  ];

  const scale = Math.min(1.38, 1420 / canvas.clientWidth);
  const w = (canvas.width = Math.max(8, round(canvas.clientWidth * scale)));
  const h = (canvas.height = Math.max(8, round(canvas.clientHeight * scale)));
  const unit = min(h / 40, w / 43);
  const colors = palette(canvas, g);
  let state = 391;
  const random = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const seed = new Float32Array(w * h);
  const spread: number[][] = [];
  for (let i = 0; i < seed.length; i++) {
    const x = i % w,
      y = (i / w) | 0;
    seed[i] =
      ((matrix[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5) * 0.81 +
      0.5 +
      (random() - 0.5) * 0.92;
    if (abs(x - w / 2) < 20 * unit && random() < 0.184)
      spread.push([
        i,
        x,
        y,
        random(),
        (random() - 0.5) * unit * 18,
        random(),
        random() - 0.5,
      ]);
  }
  const screen = g.createImageData(w, h);
  const out = new Uint32Array(screen.data.buffer);
  return (t: number, mouse: number, tilt: number, activity: number) => {
    const yaw = 0.59 + mouse * 0.22 + activity * 0.085 * cos(t * 3);
    const pitch = 0.49 + tilt * 0.115;
    const cp = cos(pitch),
      sp = sin(pitch),
      cy = cos(yaw),
      sy = sin(yaw);
    const project = (x: number, y: number, z: number): Point => [
      w * 0.5 + (x * cy + z * sy) * unit,
      h * 0.51 + (y * cp + sp * (z * cy - x * sy)) * unit,
    ];
    function face(points: Point[], stops: number[], start = 0, end = 2) {
      g.beginPath();
      for (const p of points) g.lineTo(...p);
      g.closePath();
      const grad = g.createLinearGradient(...points[start], ...points[end]);
      // This pass stores light intensity, before mapping it to the theme's inks.
      stops.forEach((v, i) =>
        grad.addColorStop(
          i / (stops.length - 1),
          "hsl(0 0% " + round(v) / 2.55 + "%)",
        ),
      );
      g.fillStyle = g.strokeStyle = grad;
      g.lineWidth = 0.9;
      g.fill();
      g.stroke();
    }
    g.clearRect(0, 0, w, h);
    for (const [x, a, b] of parts) {
      const shift =
        activity * (1.9 * sin(6 * t + x * 1.52) + 0.62 * cos(10 * t));
      const at = (l: number, r: number, s: number) =>
        project(x + l, a + (b - a) * r + shift, s);
      const v1 = at(-2.5, 0, 2.5),
        v2 = at(2.5, 0, 2.5),
        v3 = at(2.5, 1, 2.5),
        v4 = at(-2.5, 1, 2.5);
      const top = at(-2.5, 0, -2.5),
        back = at(2.5, 0, -2.5),
        low = at(-2.5, 1, -2.5);
      face([top, low, v4, v1], [61, 117, 129, 160, 91]);
      face([top, back, v2, v1], [63, 122 + mouse * 14, 94, 129], 0, 1);
      face([v1, v2, v3, v4], [176, 228, 247, 189, 136, 188, 253, 216, 165]);
    }
    const raw = g.getImageData(0, 0, w, h).data;
    out.fill(0);
    const midX = round(w / 2);
    const span = round(19 * unit);
    for (let y = 0; y < h; y++) {
      const row = y * w,
        fade = 1 - 0.18 * smooth((y / h - 0.7) / 0.2);
      for (let i = row + midX - span; i < row + midX + span; i++) {
        if (!raw[i * 4 + 3]) continue;
        const v = (raw[i * 4] / 37) * fade + seed[i];
        if (v < 2.2 && seed[i] < 0.12) continue;
        out[i] = colors[min(7, max(1, v | 0))];
      }
    }
    for (const [id, x, y, u, dy, f, trail] of spread) {
      if (!raw[id * 4 + 3]) continue;
      const sign = x < w / 2 ? -1 : 1;
      const step = u * u * u;
      const px =
        x +
        step *
          sign *
          (1.1 + f * min(w * 0.39, unit * 43)) *
          (1 + 0.07 * activity * cos(t * 2 + f * 10)) +
        mouse * step * unit;
      const offset = y - h / 2;
      const drift =
        (sin((px / w) * 15 + 1.6) + 0.35 * sin((px / w) * 38)) *
        (0.145 + 0.035 * activity * sin(4 * t));
      const py =
        h / 2 +
        offset * (1 - sqrt(step) * 0.82) +
        step * h * drift +
        dy * sqrt(step) +
        trail * unit * 1.4;
      if (py <= 3 || px <= 0 || py >= h - 3 || px >= w - 1) continue;
      const factor =
        (1.03 - step * 0.58) *
        (1 - 0.73 * smooth((abs(px / w - 0.5) - 0.28) / 0.205)) *
        smooth(min(py, h - py) / (0.18 * h));
      const tone = min(
        7,
        ((raw[id * 4] / 42 + f * 1.43 + activity * 0.97) * factor) | 0,
      );
      if (tone < 1) continue;
      const idx = round(px) + round(py) * w;
      if (!out[idx] || u < 0.36) out[idx] = colors[tone];
      if (f > 0.958 && tone >= 3) {
        out[idx + 1] = colors[tone];
        out[idx + w] = colors[tone];
      }
    }
    g.putImageData(screen, 0, 0);
  };
}
