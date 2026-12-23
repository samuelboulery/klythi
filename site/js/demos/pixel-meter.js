// A full-bleed pixel field driven by simulated syllables. No audio device is used.
export const PixelMeter = (() => {
  // Two simulated speakers take turns, with brief overlaps and breaths.
  const cadence = {
    system: [
      [90, 0.81],
      [255, 0.45],
      [465, 0.97],
      [754, 0.58],
      [1020, 0.9],
      [1200, 0.62],
      [1510, 0.79],
      [1840, 0.44],
      [2020, 0.53],
      [2270, 0.9],
      [2410, 0.51],
      [2920, 0.33],
      [3420, 0.46],
      [4010, 0.28],
      [4630, 0.45],
      [4830, 0.77],
      [5040, 0.92],
      [5220, 0.39],
      [5650, 0.65],
      [5890, 0.93],
      [6190, 0.62],
      [6790, 0.34],
      [7200, 0.48],
      [8070, 0.45],
      [8390, 0.71],
    ],
    mic: [
      [60, 0.37],
      [245, 0.63],
      [805, 0.27],
      [1720, 0.38],
      [2040, 0.23],
      [2490, 0.58],
      [2710, 0.92],
      [2980, 0.56],
      [3300, 0.76],
      [3480, 0.41],
      [3700, 0.98],
      [3920, 0.7],
      [4250, 0.5],
      [5010, 0.3],
      [5590, 0.43],
      [6150, 0.46],
      [6480, 0.86],
      [6700, 0.54],
      [6970, 0.91],
      [7280, 0.63],
      [7480, 0.44],
      [7740, 0.78],
      [8030, 0.36],
    ],
  };
  const defaults = {
    pitch: 5,
    fade: 44,
    attack: 95,
    release: 740,
    settle: 360,
    loop: false,
    tone: "blue",
    adaptive: false,
  };
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const smooth = (n) => {
    const t = clamp(n);
    return t * t * (3 - 2 * t);
  };
  const grain = (n) => {
    const f = Math.sin(93.7 * n + 17.1) * 43758.5453;
    return f - Math.floor(f);
  };
  // Interpolate colour, never position. Pixel edges stay sharp as the light moves.
  const ramp = (stops) =>
    Array.from({ length: 193 }, (_, i) => {
      const t = i / 32,
        k = Math.min(5, Math.floor(t));
      return (
        "rgb(" +
        stops[k].map((v, c) => Math.round(v + (stops[k + 1][c] - v) * (t - k))).join(",") +
        ")"
      );
    });
  const palettes = {
    dayBlue: ramp([
      [240, 245, 252],
      [210, 226, 255],
      [130, 178, 255],
      [62, 131, 255],
      [10, 75, 241],
      [0, 52, 215],
      [2, 34, 168],
    ]),
    dayMint: ramp([
      [240, 246, 251],
      [196, 235, 230],
      [106, 206, 193],
      [31, 169, 152],
      [2, 132, 116],
      [0, 104, 89],
      [0, 70, 62],
    ]),
    blue: ramp([
      [11, 26, 50],
      [24, 54, 104],
      [31, 85, 191],
      [52, 130, 255],
      [117, 187, 255],
      [183, 225, 255],
      [242, 252, 255],
    ]),
    mint: ramp([
      [11, 26, 50],
      [15, 64, 78],
      [3, 113, 115],
      [14, 176, 154],
      [76, 225, 199],
      [160, 248, 227],
      [238, 255, 252],
    ]),
  };
  // All visible tracks share one clock. The last track to leave cancels the frame.
  const active = new Set();
  let frame = 0;
  function tick(now) {
    for (const draw of active) draw(now);
    frame = active.size ? requestAnimationFrame(tick) : 0;
  }
  function sleep(draw) {
    active.delete(draw);
    if (!active.size) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  function mount(canvas, options = {}) {
    const cfg = { ...defaults, ...options },
      ctx = canvas.getContext("2d");
    function colors() {
      if (cfg.adaptive && !document.documentElement.classList.contains("dark")) {
        return cfg.tone === "mint" ? palettes.dayMint : palettes.dayBlue;
      }
      return palettes[cfg.tone];
    }
    let palette = colors();
    function setTheme() {
      const next = colors();
      if (next === palette) return;
      palette = next;
      paint(running ? performance.now() - start : 0, true);
    }
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    const label = cfg.loop ? null : canvas.nextElementSibling;
    let grid = [],
      pulses = [],
      start = 0,
      duration = 0,
      visible = false,
      running = false;
    let position = 0,
      rate = 1;
    // A fixed silhouette keeps the same landmarks when seeking or resizing.
    function phrase(x) {
      const i = Math.floor(x);
      return grain(i + 17) + (grain(i + 18) - grain(i + 17)) * smooth(x - i);
    }
    function resize() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = w;
      canvas.height = h;
      const span = Math.max(1, label?.offsetLeft ?? w);
      const cols = Math.max(1, Math.round((w + 1) / cfg.pitch)),
        rows = Math.max(1, Math.round((h + 1) / cfg.pitch));
      // Divide the surface including the last gutter, then omit that gutter at the edge.
      const x = (i) => Math.round((i * (w + 1)) / cols),
        y = (i) => Math.round((i * (h + 1)) / rows);
      grid = Array.from({ length: cols }, (_, i) => {
        const u = ((x(i) + x(i + 1)) * 0.5) / span;
        const light = cfg.timeline
          ? 1
          : smooth((span - x(i)) / Math.min(span * 0.4, cfg.fade));
        const cells = Array.from({ length: rows }, (_, j) => {
          const v = ((j + 0.5) / rows) * 2 - 1,
            seed = grain(i * 97 + j * 11);
          const base = 0.012 + seed * 0.022 + light * (0.018 + seed * 0.092);
          return { y: y(j), h: y(j + 1) - y(j) - 1, v, base, seed };
        });
        // Keep a soft impression of the phrase once the last syllable dies down.
        const imprint =
          0.16 * Math.exp(-((u - 0.29) ** 2) / 0.012) +
          0.09 * Math.exp(-((u - 0.67) ** 2) / 0.008);
        const peak = cfg.timeline
          ? (0.12 + 0.88 * phrase(u * 16)) * (0.42 + 0.58 * phrase(u * 43))
          : 0;
        return {
          x: x(i),
          w: x(i + 1) - x(i) - 1,
          u,
          light,
          cells,
          bias: grain(i) - 0.5,
          imprint,
          peak,
        };
      });
      paint(running && !reduced ? performance.now() - start : 0, true);
    }
    function paint(age, full = false) {
      age *= rate;
      // A quick onset, a longer exhale and a short rest between phrases.
      const blend =
        running && !reduced
          ? smooth(age / cfg.attack) * (cfg.loop ? 1 : smooth((duration - age) / cfg.settle))
          : 0;
      for (const p of pulses) {
        // Let a syllable cross the boundary of the loop without cutting its tail.
        const t = cfg.loop
          ? ((age - p.at + duration + cfg.attack) % duration) - cfg.attack
          : age - p.at;
        p.power = blend * p.energy * smooth(1 + t / cfg.attack) * (1 - smooth(t / p.decay));
        p.center = p.origin - t * p.speed * (1 - 0.18 * clamp(t / p.decay));
      }
      for (const col of grid) {
        const { x, w, u, light, cells, bias, imprint, peak } = col;
        if (!light && !full) break;
        // Playback lights up the voice close to the playhead, leaving the
        // rest of the timeline still so it remains easy to navigate.
        const local = cfg.timeline ? 0.64 + (u - position) * 2.5 : u;
        let pressure = 0,
          lift = 0;
        if (blend && light)
          for (const p of pulses) {
            if (!p.power) continue;
            const d = (local - p.center) / p.width;
            const energy = p.power * Math.exp(-d * d);
            pressure += energy;
            lift += energy * p.lift;
          }
        const body = 1 - Math.exp(-1.68 * pressure);
        const rest = cfg.timeline ? peak * 0.78 : imprint * (1 - blend);
        const axis = (lift * 0.36) / (0.48 + pressure) + bias * 0.083;
        const radius =
          0.114 + rest + body * (cfg.timeline ? 0.4 : 0.69) + (0.09 + 0.11 * body) * bias;
        const strength = cfg.timeline ? (u <= position ? 0.98 : 0.44) + body * 0.48 : light;
        for (const cell of cells) {
          const { y, h, v, base, seed } = cell;
          const dy = (v - axis) / radius;
          const glow = Math.exp(-dy * dy * (1.12 - 0.48 * seed));
          const trace =
            (0.5 - (cfg.timeline ? 0 : 0.34 * blend) + rest + 0.78 * body) *
            (0.73 + seed * 0.36);
          const dither = (0.18 + body * 0.36) * (seed - 0.45);
          const value = base + strength * (glow * trace + Math.sqrt(glow) * dither);
          ctx.fillStyle = palette[Math.round(clamp(value) * 192)];
          ctx.fillRect(x, y, w, h);
        }
      }
    }
    function draw(now) {
      const age = now - start;
      if (!cfg.loop && age >= duration) {
        stop();
        return;
      }
      paint(age);
    }
    function resume() {
      if (!running || !visible || document.hidden || reduced) {
        sleep(draw);
        return;
      }
      active.add(draw);
      if (!frame) frame = requestAnimationFrame(tick);
    }
    function stop() {
      running = false;
      sleep(draw);
      pulses = [];
      paint(0);
    }
    function motionChanged(event) {
      reduced = event.matches;
      if (!cfg.loop) {
        stop();
        return;
      }
      resume();
      if (reduced) paint(0);
    }
    function seek(fraction, ms, playing, speed) {
      position = clamp(fraction);
      rate = speed;
      if (playing) {
        const elapsed = ms / rate;
        if (!running) play(cadence[cfg.source], 8650, elapsed);
        else if (Math.abs(performance.now() - start - elapsed) > 80)
          start = performance.now() - elapsed;
      } else if (running) {
        stop();
        return;
      }
      if (!playing || reduced) paint(0, true);
    }
    function play(events, ms, elapsed = 0) {
      if (reduced && !cfg.loop) return;
      // Each syllable blooms in a different place and drifts into the preceding one.
      pulses = events.map(([at, energy], i) => ({
        at,
        energy,
        origin: 0.59 + 0.33 * grain(i + 14),
        lift: grain(i + 92) * 2 - 1,
        speed: 0.00085 + 0.0006 * grain(i + 42),
        width: 0.085 + 0.085 * grain(i + 63),
        decay: cfg.release * (0.77 + 0.34 * grain(i + 89)),
      }));
      duration = ms;
      start = performance.now() - elapsed;
      running = true;
      resume();
    }
    const size = new ResizeObserver(resize),
      viewport = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        resume();
      });
    size.observe(canvas);
    if (label) size.observe(label);
    viewport.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    if (cfg.adaptive) document.addEventListener("trame", setTheme);
    motion.addEventListener("change", motionChanged);
    resize();
    return {
      play,
      stop,
      seek,
      speak: (source, ms) => play(cadence[source], 8650, ms),
      destroy() {
        running = false;
        sleep(draw);
        size.disconnect();
        viewport.disconnect();
        document.removeEventListener("visibilitychange", resume);
        if (cfg.adaptive) document.removeEventListener("trame", setTheme);
        motion.removeEventListener("change", motionChanged);
      },
    };
  }
  return { mount };
})();
