// Orthographic renderer for the lock. The static artwork remains in place until the first frame.
(() => {
  const mount = document.querySelector("#local .lock"),
    canvas = mount.querySelector("canvas");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motion.matches;
  const { sin, cos, abs, min, max, sqrt, PI } = Math;
  const size = canvas.width,
    scale = 89,
    centerX = 150,
    centerY = 139.5;
  const inks = [
    [0, 0xffffd7b8, 0xffff924e, 0xfff74d0e, 0xffa42801],
    [0, 0xffa9380a, 0xffff7022, 0xffffc375, 0xfffffde4],
  ];
  const homeYaw = 0.56,
    homePitch = 0.31;
  function buildModel() {
    const vertices = [],
      triangles = [];
    function band(rings, sides, point) {
      const first = vertices.length / 3;
      for (let j = 0; j <= rings; j++)
        for (let i = 0; i < sides; i++) {
          point(i, j);
          if (!j) continue;
          const a = first + j * sides + i,
            b = first + j * sides + ((i + 1) % sides);
          triangles.push(a - sides, b - sides, b, b, a, a - sides);
        }
    }
    // Sweep a rounded rectangle through both bevels. Close the two flat faces.
    const sides = 36;
    band(13, sides, (i, j) => {
      const front = j > 6,
        t = ((front ? j - 7 : 6 - j) * PI) / 12;
      const corner = (i / 9) | 0,
        angle = (corner * PI) / 2 + ((i % 9) * PI) / 16,
        r = 0.105 * cos(t);
      vertices.push(
        (corner === 1 || corner === 2 ? -0.785 : 0.785) + r * cos(angle),
        (corner > 1 ? -0.565 : 0.565) - 0.4 + r * sin(angle),
        (front ? 1 : -1) * (0.235 + 0.105 * sin(t)),
      );
    });
    for (const a of [0, sides * 13]) triangles.push(a, a + 9, a + 18, a, a + 18, a + 27);
    // Continuous tubular shackle with straight legs and a semicircular bend.
    band(42, 32, (i, j) => {
      const a = (min(40, max(0, j - 1)) * PI) / 40,
        b = (i * PI) / 16,
        r = 0.51 + 0.125 * cos(b);
      vertices.push(r * cos(a), j === 0 || j === 42 ? 0.1 : 0.69 + r * sin(a), 0.125 * sin(b));
    });
    return { points: Float32Array.from(vertices), faces: Uint16Array.from(triangles) };
  }
  function renderer() {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { points, faces } = buildModel(),
      screen = new Float32Array(points.length);
    const frame = ctx.createImageData(size, size),
      pixels = new Uint32Array(frame.data.buffer);
    const depth = new Float32Array(pixels.length),
      tone = new Float32Array(pixels.length);
    const lookup = new Uint32Array(pixels.length),
      grain = new Float32Array(pixels.length);
    // The screen-space Bayer pattern and scattered samples never flicker between frames.
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    let seed = 1911;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const k = y * size + x;
        lookup[k] = k;
        if (
          rand() <
          0.014 + 0.23 * max(0, (y - 142) / 128) ** 2 + 0.07 * max(0, (x - 216) / 64)
        ) {
          const i = x + Math.floor((rand() - 0.49) * 84),
            j = y + Math.floor((rand() - 0.5) * 72);
          lookup[k] = i >= 0 && i < size && j >= 0 && j < size ? j * size + i : 0;
        }
        grain[k] = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16 + 0.54 * (rand() - 0.5);
      }
    function triangle(a, b, c) {
      const x = screen[a],
        y = screen[a + 1],
        z = screen[a + 2];
      const dx1 = screen[b] - x,
        dy1 = screen[b + 1] - y,
        dx2 = screen[c] - x,
        dy2 = screen[c + 1] - y;
      const det = dx1 * dy2 - dx2 * dy1;
      if (abs(det) < 0.00001) return;
      const left = max(0, Math.ceil(min(x, screen[b], screen[c]))),
        right = min(size - 1, Math.floor(max(x, screen[b], screen[c])));
      const top = max(0, Math.ceil(min(y, screen[b + 1], screen[c + 1]))),
        bottom = min(size - 1, Math.floor(max(y, screen[b + 1], screen[c + 1])));
      const ux = dy2 / det,
        vx = -dy1 / det,
        uz = screen[b + 2] - z,
        vz = screen[c + 2] - z;
      for (let j = top; j <= bottom; j++) {
        let u = (left - x) * ux - ((j - y) * dx2) / det,
          v = (left - x) * vx + ((j - y) * dx1) / det;
        for (let i = left, k = j * size + i; i <= right; i++, k++, u += ux, v += vx) {
          if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
          const d = z + uz * u + vz * v;
          if (d > depth[k]) depth[k] = d;
        }
      }
    }
    function emblem(x, y) {
      return (
        (abs(x + 0.3) < 0.062 && abs(y) < 0.17) ||
        (abs(x + 0.1) < 0.062 && abs(y) < 0.368) ||
        (abs(x - 0.1) < 0.062 && abs(y) < 0.246) ||
        (abs(x - 0.3) < 0.062 && abs(y) < 0.368 && abs(y - 0.015) > 0.071)
      );
    }
    function shade(x, y, z) {
      if (z > 0.332 && emblem(x, y + 0.4)) return -1;
      let nx, ny, nz;
      if (y > 0.2701) {
        const t = max(0, y - 0.69),
          s = y > 0.69 ? 0.51 / sqrt(x * x + t * t) : 0.51 / abs(x);
        nx = x * (1 - s);
        ny = t * (1 - s);
        nz = z;
      } else {
        nx = x - max(-0.785, min(0.785, x));
        ny = y + 0.4 - max(-0.565, min(0.565, y + 0.4));
        nz = z - max(-0.235, min(0.235, z));
      }
      const norm = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nx *= norm;
      ny *= norm;
      nz *= norm;
      let spec = max(0, -nx * 0.54 + ny * 0.57 + nz * 0.62);
      spec *= spec;
      spec *= spec;
      spec *= spec;
      if (y > 0.2701)
        return 0.57 - 0.18 * ny + 0.09 * nx + 0.19 * sin(7 * ny - 4 * nz) - 0.24 * spec;
      const delta = abs(x) - 0.51,
        ao = max(0, 1 - abs(y - 0.26) * 7) * max(0, 1 - sqrt(delta * delta + z * z) * 4);
      return (
        0.58 +
        0.25 * nz +
        0.17 * nx -
        0.3 * ny +
        0.045 * sin(x * 4 + y * 7 - z * 6) +
        0.19 * ao -
        0.31 * spec
      );
    }
    return (angle, pitch) => {
      const u = sin(angle),
        v = cos(angle),
        s = sin(pitch),
        c = cos(pitch);
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i],
          y = points[i + 1],
          z = points[i + 2],
          h = z * v - x * u;
        screen[i] = centerX + scale * (x * v + z * u);
        screen[i + 1] = centerY - scale * (y * c - h * s);
        screen[i + 2] = y * s + h * c;
      }
      depth.fill(-2);
      tone.fill(0);
      for (let i = 0; i < faces.length; i += 3)
        triangle(faces[i] * 3, faces[i + 1] * 3, faces[i + 2] * 3);
      for (let k = 0; k < depth.length; k++) {
        const d = depth[k];
        if (d === -2) continue;
        const a = ((k % size) - centerX) / scale,
          b = (centerY - ((k / size) | 0)) / scale,
          h = d * c - b * s;
        tone[k] = shade(a * v - h * u, b * c + d * s, a * u + h * v);
      }
      const palette = inks[+document.documentElement.classList.contains("dark")];
      for (let k = 0; k < pixels.length; k++) {
        const value = tone[lookup[k]];
        pixels[k] =
          tone[k] < 0 || value <= 0
            ? 0
            : palette[min(4, max(0, (value * 4.12 + grain[k]) | 0))];
      }
      ctx.putImageData(frame, 0, 0);
      if (canvas.hidden) canvas.hidden = false;
    };
  }
  let draw,
    visible = false,
    entered = false,
    raf = 0,
    previous = 0,
    intro = -Infinity;
  let yaw = 0,
    pitch = 0,
    tx = 0,
    ty = 0;
  function wake() {
    if (!visible || reduced || document.hidden || raf) return;
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (!draw) draw = renderer();
    if (!draw) return;
    if (!entered) {
      entered = true;
      intro = now;
    }
    const dt = min(64, max(0, now - previous)),
      f = 1 - Math.exp(-dt / 105);
    previous = now;
    yaw += (tx - yaw) * f;
    pitch += (ty - pitch) * f;
    const moving = abs(yaw - tx) + abs(pitch - ty) > 0.0005;
    if (!moving) {
      yaw = tx;
      pitch = ty;
    }
    const progress = min(1, (now - intro) / 1250),
      turn = progress < 1 ? sin(PI * progress) ** 2 * (1.55 - progress) : 0;
    draw(homeYaw + yaw - 0.36 * turn, homePitch + pitch - 0.13 * turn);
    if (moving || progress < 1) wake();
  }
  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
    intro = -Infinity;
    tx = ty = yaw = pitch = 0;
    canvas.hidden = true;
  }
  function follow(e) {
    if (!visible || reduced) return;
    const r = mount.getBoundingClientRect();
    tx = 0.45 * Math.tanh(3.6 * ((e.clientX - r.left) / r.width - 0.5));
    ty = 0.19 * Math.tanh(3.6 * ((e.clientY - r.top) / r.height - 0.5));
    wake();
  }
  function release() {
    tx = ty = 0;
    wake();
  }
  mount.addEventListener("pointermove", follow);
  mount.addEventListener("pointerdown", follow);
  mount.addEventListener("pointerleave", release);
  mount.addEventListener("pointercancel", release);
  mount.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "mouse") release();
  });
  document.addEventListener("trame", wake);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : wake()));
  motion.addEventListener("change", (event) => {
    reduced = event.matches;
    entered = true;
    reduced ? pause() : wake();
  });
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.08;
      if (visible) wake();
      else pause();
    },
    { threshold: [0, 0.08] },
  ).observe(mount);
})();
