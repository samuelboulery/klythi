// The keycaps are projected in 3D and converted to fixed, screen-space pixels.
(() => {
  "use strict";
  function createRenderer(canvas) {
    const view = canvas.getContext("2d", { alpha: false });
    const layer = document.createElement("canvas");
    const g = layer.getContext("2d", { willReadFrequently: true });
    if (!view || !g) return null;
    const clamp = (t) => Math.min(1, Math.max(0, t));
    const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
    const out = (t) => 1 - (1 - clamp(t)) ** 4;
    const { sin, cos, PI } = Math;
    const bars = [
      [-15, -7, 7],
      [-7, -15, 15],
      [1, -10, 10],
      [9, -15, -3],
      [9, 3, 15],
    ];
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const grey = Array.from({ length: 256 }, (_, i) => "rgb(" + i + "," + i + "," + i + ")");
    const inks = [
      ["f4f7fc", "c9dcff", "84b3ff", "4b8aff", "185cf5", "0041d6", "042994", "031e6c"],
      ["050a14", "0c2051", "093aa7", "0c58f1", "238aff", "60bdff", "a5dcff", "eefaff"],
    ].map((p) =>
      p.map((c) => parseInt("ff" + c.slice(4) + c.slice(2, 4) + c.slice(0, 2), 16) >>> 0),
    );
    let w, h, mobile, baseline, raw, screen, noise, shift, field;
    let lastSize = "";
    function resize() {
      const rect = canvas.getBoundingClientRect();
      const buttons = canvas.closest(".home").querySelector(".buttons");
      const edge = buttons.offsetParent.offsetTop + buttons.offsetTop + buttons.offsetHeight;
      const key = [rect.width, rect.height, edge].join("/");
      if (key === lastSize) return false;
      lastSize = key;
      mobile = matchMedia("(max-width:760px),(max-aspect-ratio:10/11)").matches;
      const landscape = matchMedia("(max-height:500px) and (min-aspect-ratio:3/2)").matches;
      if (landscape) mobile = false;
      const pitch = Math.max(
        mobile ? 1.26 : 1.55,
        Math.sqrt((rect.width * rect.height) / 365000),
      );
      w = canvas.width = layer.width = Math.max(2, Math.round(rect.width / pitch));
      h = canvas.height = layer.height = Math.max(2, Math.round(rect.height / pitch));
      const unit = w / rect.width;
      const top = canvas.closest(".home").querySelector("header").offsetHeight * unit;
      baseline = (edge * h) / rect.height;
      raw = view.createImageData(w, h);
      screen = new Uint32Array(raw.data.buffer);
      noise = new Float32Array(w * h);
      shift = new Int32Array(w * h);
      field = new Float32Array(w * h);
      let seed = 81425;
      const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x,
            u = x / w;
          const t = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
          const grain = rand();
          const speckle = Math.fround(rand());
          noise[i] = t * 0.73 + grain * 0.59 - 0.16;
          const guard = smooth((y - top * 0.65) / (h * 0.117));
          const edge = Math.abs(u - 0.5) * 2;
          const rise = baseline + (h - baseline) * (0.2 - 0.5 * edge ** 1.65);
          const outside = smooth((edge - 0.31) / 0.31);
          const lower = smooth((y - baseline - 6 * unit) / ((h - baseline) * 0.197));
          const veil =
            guard *
            smooth((y - rise + Math.min(w, h) * 0.18) / (Math.min(w, h) * 0.19)) *
            (mobile ? lower : Math.max(lower, outside));
          const scatter = 0.013 + (1 - veil) * 0.65 + Math.max(0, edge - 0.5) * 0.11;
          const drift = Math.min(w, h) * 0.145;
          // The soft edge doesn't move with the camera. Compute its coverage once.
          field[i] =
            veil >= 0.999
              ? 1
              : speckle > 0.19 + veil * 1.24
                ? 0
                : clamp(veil * 1.44 + speckle * 0.91 - 0.5);
          const r = rand(),
            wide = rand();
          let dx = 0,
            dy = 0;
          if (r < scatter) {
            const reach = drift * (0.15 + wide * 0.85);
            dx = Math.round((rand() - 0.5) * reach * 1.62);
            dy = Math.round((rand() - 0.48) * reach);
          }
          const xx = x + dx,
            yy = y + dy;
          shift[i] = xx < 0 || xx >= w || yy < 0 || yy >= h ? -1 : xx + yy * w;
        }
      return true;
    }
    function shape(pts, values, axis = 2) {
      let paint;
      if (Array.isArray(values)) {
        paint = g.createLinearGradient(...pts[0], ...pts[axis]);
        values.forEach((v, i) =>
          paint.addColorStop(
            i / (values.length - 1),
            grey[Math.max(0, Math.min(255, Math.round(v)))],
          ),
        );
      } else paint = grey[values];
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x, y);
      g.closePath();
      g.fillStyle = paint;
      g.fill();
    }
    // Rounded keycaps are tapered solids, each with a separate travel distance.
    const corners = Array.from({ length: 24 }, (_, i) => {
      const j = Math.floor(i / 6);
      const a = ((j + (i % 6) / 5) * PI) / 2;
      return [j === 0 || j === 3 ? 0.5 : -0.5, j < 2 ? 0.5 : -0.5, cos(a), sin(a)];
    });
    function keyboard(time, x, y) {
      const arrival = out(time / 0.79);
      const press = smooth((time - 0.25) / 0.135) * (1 - smooth((time - 0.415) / 0.235));
      const rise = out((time - 0.4) / 0.52);

      const focus = (mobile ? 0.51 : 0.5) * w;
      const room = h - baseline;
      const size =
        Math.min(w * (mobile ? 0.432 : 0.206), room * (mobile ? 0.67 : 0.786)) *
        (1 + 0.29 * (1 - arrival));
      const centre =
        baseline +
        room * (mobile ? 0.55 : 0.565) +
        size * (0.52 * (1 - arrival) + 0.025 * press);
      const yaw = 0.305 + 0.17 * x + 0.2 * (1 - arrival),
        angle = 0.69 + 0.13 * y + 0.105 * (1 - arrival);
      const ax = cos(yaw),
        az = sin(yaw),
        bx = sin(angle),
        bz = cos(angle);
      const project = (u, v, z) => [
        focus + size * (u * ax + v * az),
        centre + size * ((v * ax - u * az) * bx - z * bz),
      ];
      const ring = (u, v, z, sx, sy, r) => {
        const pts = [];
        for (let i = 0; i < 24; i++) {
          const q = corners[i];
          pts.push(
            project(u + q[0] * (sx - 2 * r) + q[2] * r, v + q[1] * (sy - 2 * r) + q[3] * r, z),
          );
        }
        return pts;
      };
      const row = (u, v, sx, code) => {
        const [cx, cy] = project(u, v, 0);
        const extent = size * (0.735 + 0.5 * (sx - 1));
        if (
          cx + extent < 0 ||
          cx - extent > w ||
          cy + extent < baseline - 0.32 * h ||
          cy - extent > h
        )
          return;
        const lag = 0.06 * Math.abs(u) + 0.04 * Math.abs(v);
        const enter = out((time - lag) / 0.65);
        const special = code === "voice";
        const height =
          (special ? 0.2 - 0.162 * press + 0.075 * rise : 0.125) -
          0.33 * (1 - enter) * (mobile ? 1.48 : 1);
        const base = ring(u, v, -0.24, sx - 0.03, 0.97, 0.113);
        const lip = ring(u, v, height - 0.032, sx - 0.143, 0.857, 0.107);
        const face = ring(u, v, height, sx - 0.187, 0.813, 0.086);
        const shadow = ring(u + 0.005, v + 0.05, -0.27, sx + 0.05, 1.05, 0.12);
        shape(shadow, [229, 250, 242], 13);
        shape(base, [174, 228, 249], 13);
        for (let i = 0; i < 24; i++) {
          const j = (i + 1) % 24;
          const side = clamp((i - 3) / 3);
          const bright = special ? 202 + 37 * side : 90 + 68 * side;
          if (base[i][0] < base[j][0] && lip[i][0] < lip[j][0]) continue;
          shape([base[i], base[j], lip[j], lip[i]], [bright + 17, bright, bright - 26]);
        }
        shape(lip, special ? [150, 124, 186] : [29, 15, 56], 13);
        shape(face, special ? [178, 158, 149, 196] : [39, 14, 26, 52], 13);
        if (special) {
          const s = 0.021;
          const p = (a, b, h) => project(u + a * s, v + b * s, height + h);
          const lift = 0.006 + 0.066 * rise;
          for (const [a, b, c] of [...bars].reverse()) {
            shape([p(a, b, 0), p(a, c, 0), p(a, c, lift), p(a, b, lift)], [112, 61, 97]);
            shape([p(a, c, lift), p(a + 5, c, lift), p(a + 5, c, 0), p(a, c, 0)], 87);
            shape(
              [p(a, b, lift), p(a + 5, b, lift), p(a + 5, c, lift), p(a, c, lift)],
              [1, 8, 2],
            );
          }
        } else if (code) {
          const origin = project(u, v, height + 0.001);
          g.save();
          g.setTransform(
            (size * ax) / 100,
            (-size * az * bx) / 100,
            (size * az) / 100,
            (size * ax * bx) / 100,
            ...origin,
          );
          g.lineWidth = 2.3;
          g.lineJoin = "round";
          g.lineCap = "round";
          g.strokeStyle = grey[155];
          const icons = {
            option: "M-16 -10H-7L5 10H16M5 -10H16",
            command:
              "M-7 7V-11A5 5 0 1 0-12 -6H12A5 5 0 1 0 7 -11V11A5 5 0 1 0 12 6H-12A5 5 0 1 0 -7 11Z",
            enter: "M14 -10V5H-14M-5 -4L-14 5L-5 14",
            shift: "M-15 0L0 -14L15 0H8V11H-8V0Z",
            left: "M14 0H-14M-5 -9L-14 0L-5 9",
            right: "M-14 0H14M5 -9L14 0L5 9",
            space: "M-38 -4V4H38V-4",
            plus: "M0 -12V12M-12 0H12",
            up: "M0 14V-14M-9 -5L0 -14L9 -5",
          };
          g.stroke(new Path2D(icons[code]));
          g.restore();
        }
      };
      const keys = [];
      for (let j = -2; j <= 2; j++)
        for (let i = -5; i <= 5; i++) {
          if (j === 1 && Math.abs(i) <= 1) continue;
          const icons =
            j === 0
              ? ["shift", "option", "voice", "command", "enter"]
              : j === -1
                ? ["left", "right", "up", "plus", "shift"]
                : [];
          keys.push([i, j, 1, icons[i + 2]]);
        }
      keys.push([0, 1, 3, "space"]);
      keys.sort((a, b) => (a[1] - b[1]) * ax - (a[0] - b[0]) * az);
      keys.forEach((args) => row(...args));
    }

    function draw(time, x, y, dark) {
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
      keyboard(time, x, y);
      const px = g.getImageData(0, 0, w, h).data;
      const palette = inks[+dark];
      for (let i = 0; i < screen.length; i++) {
        const src = shift[i];
        const density = src < 0 ? 0 : px[src * 4] * 0.02675 * field[i];
        const level =
          density > 0
            ? Math.max(0, Math.min(7, (density + 0.5 + (noise[i] - 0.47) * 1.04) | 0))
            : 0;
        screen[i] = palette[level];
      }
      view.putImageData(raw, 0, 0);
    }
    return { draw, resize };
  }

  function mount(home) {
    const scene = home.querySelector("figure");
    const renderer = createRenderer(scene.querySelector("canvas"));
    if (!renderer) return;
    const replay = home.querySelector("#replay");
    const menu = home.querySelector("#menu");
    const theme = home.querySelector("#theme");
    const copy = home.querySelector(".hero");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    // Reading MediaQueryList.matches during a frame can consume a pending change.
    let reduceMotion = reduced.matches;
    const events = new AbortController();
    const listen = (el, name, fn) => el.addEventListener(name, fn, { signal: events.signal });
    const duration = 1870;
    let frame = 0,
      start = null,
      last = 0,
      progress = 1,
      active = false;
    let x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    let animations = [];
    const draw = () => {
      renderer.draw(progress, x, y, document.documentElement.classList.contains("dark"));
      home.classList.add("rendered");
    };
    function wake() {
      if (!frame && active && !document.hidden && !reduceMotion)
        frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = 0;
      if (!active || document.hidden || reduceMotion) return;
      if (start === null) {
        start = now;
        last = now;
        // The entrance already painted its first frame synchronously.
        wake();
        return;
      }
      progress = Math.min(1, (now - start) / duration);
      const follow = 1 - Math.exp(-Math.min(50, now - last) * 0.0068);
      last = now;
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      const moving = Math.abs(targetX - x) + Math.abs(targetY - y) > 0.0005;
      if (!moving) {
        x = targetX;
        y = targetY;
      }
      draw();
      if (progress < 1 || moving) wake();
    }
    function finish() {
      cancelAnimationFrame(frame);
      frame = 0;
      animations.forEach((a) => a.cancel());
      animations = [];
      x = y = targetX = targetY = 0;
      start = -Infinity;
      progress = 1;
    }
    function enter() {
      if (!active || document.hidden || reduceMotion) return;
      finish();
      progress = 0;
      start = null;
      if (Element.prototype.animate) {
        const parts = copy.querySelectorAll(".line>span,p,.buttons");
        parts.forEach((el, i) => {
          const title = i < 2;
          animations.push(
            el.animate(
              [
                {
                  transform: title ? "translateY(106%)" : "translateY(12px)",
                  opacity: title ? 0.24 : 0,
                },
                { transform: "none", opacity: 1 },
              ],
              {
                fill: "backwards",
                delay: (0.06 + i * 0.055) * duration,
                duration: duration * (title ? 0.43 : 0.37),
                easing: "cubic-bezier(.18,.79,.19,1)",
              },
            ),
          );
        });
      }
      draw();
      wake();
    }
    function settle() {
      finish();
      if (active && !document.hidden) draw();
    }
    // Mobile browser chrome can change the viewport height on every scroll step.
    // Keep the last frame stretched until the viewport settles.
    let resizeTimer = 0;
    let lastWidth = scene.clientWidth;
    function redraw() {
      if (active && renderer.resize()) draw();
    }
    function resize() {
      const width = scene.clientWidth;
      clearTimeout(resizeTimer);
      if (width === lastWidth && matchMedia("(pointer:coarse)").matches) {
        resizeTimer = setTimeout(redraw, 110);
      } else redraw();
      lastWidth = width;
    }
    function updateTheme() {
      theme.title = theme.getAttribute("aria-label");
      if (active) draw();
    }
    function resetPointer() {
      targetX = targetY = 0;
      wake();
    }
    listen(home, "pointermove", (ev) => {
      if (!active || reduceMotion || ev.target.closest("header,#replay")) return;
      const rect = scene.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, (2 * (ev.clientX - rect.left)) / rect.width - 1));
      targetY = Math.max(-1, Math.min(1, (2 * (ev.clientY - rect.top)) / rect.height - 1));
      wake();
    });
    listen(home.querySelector("header"), "pointerenter", resetPointer);
    listen(home, "pointerleave", resetPointer);
    listen(home, "pointerup", (ev) => {
      if (ev.pointerType !== "mouse") resetPointer();
    });
    listen(home, "pointercancel", resetPointer);
    listen(replay, "click", enter);
    listen(scene, "click", (e) => {
      if (
        progress === 1 &&
        menu.getAttribute("aria-expanded") !== "true" &&
        e.clientY >= copy.getBoundingClientRect().bottom
      )
        enter();
    });
    listen(document, "trame", updateTheme);
    listen(document, "visibilitychange", settle);
    listen(reduced, "change", (event) => {
      reduceMotion = event.matches;
      settle();
    });
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(scene);
    sizeObserver.observe(copy);
    const viewport = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === active) return;
      active = entry.isIntersecting;
      if (active) renderer.resize();
      settle();
    });
    viewport.observe(scene);
    updateTheme();
    active = home.getBoundingClientRect().bottom > 0;
    renderer.resize();
    if (
      active &&
      !reduceMotion &&
      !document.hidden &&
      (!location.hash || location.hash === "#top")
    )
      enter();
    else draw();
    return {
      destroy() {
        finish();
        clearTimeout(resizeTimer);
        viewport.disconnect();
        sizeObserver.disconnect();
        events.abort();
      },
    };
  }

  const keyboard = mount(document.querySelector(".home"));
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) keyboard?.destroy();
  });
})();
