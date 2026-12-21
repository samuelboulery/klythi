// Orthographic paper and type. Each frame is rasterized into the same fixed pixel screen as the keyboard.
(() => {
  const DEFAULTS = { duration: 1250 };
  const palettes = [
    ["dbe9ff", "b8d7ff", "72acff", "3574ff", "0346ed", "022bb6", "031f70"],
    ["0c2051", "093aa7", "0c58f1", "238aff", "60bdff", "a5dcff", "eefaff"],
  ].map((colors) =>
    colors.map((h) => parseInt("ff" + h.slice(4) + h.slice(2, 4) + h.slice(0, 2), 16) >>> 0),
  );
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function renderer(canvas, type) {
    const w = canvas.width,
      h = canvas.height,
      ctx = canvas.getContext("2d");
    const src = document.createElement("canvas"),
      g = src.getContext("2d", { willReadFrequently: true });
    if (!ctx || !g) return;
    src.width = w;
    src.height = h;
    const image = ctx.createImageData(w, h),
      pixels = new Uint32Array(image.data.buffer);
    const threshold = new Float32Array(w * h),
      source = new Int32Array(w * h);
    let seed = 81425;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let k = 0; k < w * h; k++) {
      const x = k % w,
        y = (k / w) | 0;
      threshold[k] = (bayer[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.8 + (rand() - 0.5) * 0.74;
      const spread = rand() ** 3 * 40,
        dust = rand() < 0.11 || (y > h * 0.64 && rand() < 0.11);
      source[k] = dust
        ? k +
          Math.round((rand() - 0.5) * 2 * spread) +
          w * Math.round((rand() - 0.47) * 1.6 * spread)
        : k;
    }
    const grey = (v) => "rgb(" + v + "," + v + "," + v + ")";
    const draw = (pts, color) => {
      const [x, y] = pts[0];
      g.fillStyle = typeof color === "number" ? grey(color) : color;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]);
      g.closePath();
      g.fill();
    };
    function sheets(t, x, y) {
      const turn = 0.54 + x * 0.17 + 0.36 * (1 - t),
        u = Math.cos(turn),
        v = Math.sin(turn);
      const pitch = 0.69 + y * 0.16 + 0.14 * (1 - t),
        sin = Math.sin(pitch),
        cos = Math.cos(pitch);
      const p = (a, b, c) => [
        w / 2 + a * u + b * v,
        h / 2 + 1 + (b * u - a * v) * sin - c * cos,
      ];
      const corners = [
        [-78, -82],
        [48, -82],
        [78, -52],
        [78, 82],
        [-78, 82],
      ];
      for (let i = 0; i < 3; i++) {
        const z = (i - 1) * (16 + 31 * t) - 45 * (1 - t);
        const plate = (points, color, height = 0) =>
          draw(
            points.map(([a, b]) => p(a, b, z + height)),
            color,
          );
        const shade = g.createLinearGradient(...p(-70, -75, z), ...p(35, 90, z));
        shade.addColorStop(0, grey(i === 2 ? 18 : 70));
        shade.addColorStop(0.78, grey(i === 2 ? 61 : 156));
        shade.addColorStop(1, grey(i === 2 ? 87 : 99));
        for (const j of [3, 4]) {
          const a = corners[j],
            b = corners[(j + 1) % 5];
          draw(
            [p(...a, z), p(...a, z - 11), p(...b, z - 11), p(...b, z)],
            j === 3 ? 224 : 140,
          );
        }
        plate(corners, shade);
        plate(
          [
            [48, -82],
            [48, -52],
            [78, -52],
          ],
          124,
        );
        if (i !== 2) continue;
        for (const [a, b, c] of [
          [-54, -49, -27],
          [-42, -61, -15],
          [-30, -53, -23],
          [-18, -61, -43],
          [-18, -33, -15],
        ]) {
          plate(
            [
              [a, b],
              [a + 8, b],
              [a + 8, c],
              [a, c],
            ],
            230,
            1,
          );
        }
        for (const [b, r] of [
          [7, 53],
          [26, 53],
          [45, 17],
        ]) {
          plate(
            [
              [-54, b],
              [r, b],
              [r, b + 7],
              [-54, b + 7],
            ],
            b === 7 ? 200 : 156,
            1,
          );
        }
      }
    }
    function invite(t, x, y) {
      // The letter slides from behind the two front folds of the envelope.
      const yaw = 0.4 + 0.2 * x + 0.23 * (1 - t),
        pitch = 0.34 + 0.17 * y;
      const a = Math.cos(yaw),
        b = Math.sin(yaw),
        c = Math.cos(pitch),
        d = Math.sin(pitch);
      const p = (u, v, z) => [w / 2 + u * a + z * b, h / 2 + 18 + v * c + (z * a - u * b) * d];
      const face = (points, z, tone) =>
        draw(
          points.map(([u, v]) => p(u, v, z)),
          tone,
        );
      const left = -84,
        right = 84,
        top = -40,
        base = 59;
      draw([p(left, top, 9), p(left, top, -9), p(left, base, -9), p(left, base, 9)], 214);
      draw(
        [
          p(left, top, -9),
          p(0, -95, -9),
          p(right, top, -9),
          p(right, base, -9),
          p(left, base, -9),
        ],
        166,
      );
      draw([p(left, top, -9), p(left, top, 9), p(right, top, 9), p(right, top, -9)], 193);
      const y0 = -26 - 51 * t;
      const shade = g.createLinearGradient(...p(0, y0, 0), ...p(0, 20, 0));
      shade.addColorStop(0, grey(6));
      shade.addColorStop(1, grey(74));
      face(
        [
          [-67, y0 + 2],
          [67, y0 + 2],
          [67, 52],
          [-67, 52],
        ],
        -3,
        235,
      );
      face(
        [
          [-67, y0],
          [67, y0],
          [67, 50],
          [-67, 50],
        ],
        0,
        shade,
      );
      for (const [u, v, len] of [
        [-21, 24, 16],
        [-9, 12, 40],
        [3, 19, 26],
        [15, 12, 16],
        [15, 36, 16],
      ]) {
        face(
          [
            [u, y0 + v],
            [u + 7, y0 + v],
            [u + 7, y0 + v + len],
            [u, y0 + v + len],
          ],
          1,
          233,
        );
      }
      face(
        [
          [left, top],
          [0, 16],
          [right, top],
          [right, base],
          [left, base],
        ],
        9,
        129,
      );
      face(
        [
          [left, top],
          [0, 16],
          [left, base],
        ],
        9,
        75,
      );
      face(
        [
          [right, top],
          [0, 16],
          [right, base],
        ],
        9,
        101,
      );
      face(
        [
          [left, base],
          [0, -1],
          [right, base],
        ],
        10,
        174,
      );
      const flap = g.createLinearGradient(...p(0, 4, 11), ...p(0, 60, 11));
      flap.addColorStop(0, grey(38));
      flap.addColorStop(1, grey(117));
      face(
        [
          [left, base],
          [0, 3],
          [right, base],
        ],
        11,
        flap,
      );
    }
    function numerals(t, x, y) {
      const four = ["10010", "10010", "10010", "11111", "00010", "00010", "00010"];
      const zero = ["01110", "10001", "10001", "10001", "10001", "10001", "01110"];
      const yaw = 0.43 + 0.22 * x + 0.4 * (1 - t),
        pitch = 0.34 + 0.17 * y;
      const a = Math.cos(yaw),
        b = Math.sin(yaw),
        c = Math.cos(pitch),
        d = Math.sin(pitch);
      const unit = 19;
      for (let j = 2; j >= 0; j--) {
        const digit = j === 1 ? zero : four,
          offset = (1 - t) * (j === 1 ? -28 : 32);
        const p = (u, v, z) => [
          w / 2 + unit * (u * a + z * b),
          h / 2 + offset + unit * (v * c + (z * a - u * b) * d),
        ];
        for (let v = 6; v >= 0; v--)
          for (let u = 4; u >= 0; u--) {
            if (digit[v][u] === "0") continue;
            const l = u + 6 * j - 8.5,
              r = l + 1.015,
              top = v - 3.5,
              bottom = top + 1.02;
            const z = 1.1,
              f = -1.1;
            draw([p(l, top, z), p(l, top, f), p(l, bottom, f), p(l, bottom, z)], 216);
            draw([p(l, top, z), p(l, top, f), p(r, top, f), p(r, top, z)], 121);
            draw([p(l, top, z), p(r, top, z), p(r, bottom, z), p(l, bottom, z)], 27 + v * 13);
          }
      }
    }
    return (time, x, y) => {
      g.clearRect(0, 0, w, h);
      const t = 1 - (1 - time) ** 4;
      if (type === "sheets") sheets(t, x, y);
      else if (type === "invite") invite(t, x, y);
      else numerals(t, x, y);
      const data = g.getImageData(0, 0, w, h).data;
      const palette = palettes[+document.documentElement.classList.contains("dark")];
      for (let i = 0; i < pixels.length; i++) {
        const k = source[i] * 4;
        pixels[i] =
          data[k + 3] > 70
            ? palette[Math.max(0, Math.min(6, Math.round(data[k] / 37 + threshold[i])))]
            : 0;
      }
      ctx.putImageData(image, 0, 0);
      canvas.hidden = false;
    };
  }
  function mount(node, { duration = DEFAULTS.duration } = {}) {
    const draw = renderer(node.querySelector("canvas"), node.dataset.art);
    if (!draw) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)"),
      events = new AbortController();
    let reduced = media.matches,
      active = false,
      frame = 0,
      start = null,
      previous = 0,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0;
    const on = (el, key, fn) => el.addEventListener(key, fn, { signal: events.signal });
    function tick(now) {
      frame = 0;
      start ??= now;
      const t = Math.min(1, (now - start) / duration),
        amount = 1 - Math.exp(-Math.min(now - previous, 64) / 120);
      previous = now;
      x += (tx - x) * amount;
      y += (ty - y) * amount;
      const moving = Math.abs(tx - x) + Math.abs(ty - y) > 0.0005;
      if (!moving) {
        x = tx;
        y = ty;
      }
      draw(t, x, y);
      if (t < 1 || moving) wake();
      else node.dataset.labState = "idle";
    }
    function wake() {
      if (!active || document.hidden || frame || reduced) return;
      node.dataset.labState = "live";
      frame = requestAnimationFrame(tick);
    }
    function settle() {
      cancelAnimationFrame(frame);
      frame = 0;
      start = -Infinity;
      x = y = tx = ty = 0;
      node.dataset.labState = reduced ? "still" : "idle";
      if (active && !document.hidden) draw(1, 0, 0);
    }
    on(node, "pointermove", (ev) => {
      if (reduced) return;
      const rect = node.getBoundingClientRect();
      tx = ((ev.clientX - rect.left) * 2) / rect.width - 1;
      ty = ((ev.clientY - rect.top) * 2) / rect.height - 1;
      wake();
    });
    function resetPointer() {
      tx = ty = 0;
      wake();
    }
    on(node, "pointerleave", resetPointer);
    on(node, "pointercancel", resetPointer);
    on(node, "pointerup", (ev) => {
      if (ev.pointerType !== "mouse") resetPointer();
    });
    on(document, "trame", settle);
    on(document, "visibilitychange", settle);
    on(media, "change", (ev) => {
      reduced = ev.matches;
      settle();
    });
    const observer = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      if (!active || reduced) settle();
      else wake();
    });
    observer.observe(node);
    return {
      destroy() {
        observer.disconnect();
        events.abort();
        cancelAnimationFrame(frame);
      },
    };
  }
  const art = mount(document.querySelector("[data-art]"));
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) art?.destroy();
  });
})();
