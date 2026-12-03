/* ASCII Studio — product shell. Apple-inspired UI, presets on top, effects then camera
   then advanced (technical details hidden). Defaults reproduce the previous build:
   color ASCII, centered contain framing, cinematic reveal→hold→zoom, breathing.
   MEDIA ENTRY: #file / drop / paste / demo. MEDIA OUTPUT: local PNG export. */
"use strict";
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const canvas = $("stage");
const engine = new Engine(canvas);

const THEMES = {
  photo: { tint: [1, 1, 1], mode: 1 },
  silver: { tint: [0.92, 0.95, 1], mode: 0 },
  phosphor: { tint: [0.35, 1, 0.55], mode: 0 },
  amber: { tint: [1, 0.72, 0.25], mode: 0 },
  ice: { tint: [0.45, 0.8, 1], mode: 0 },
  magenta: { tint: [1, 0.4, 0.85], mode: 0 },
};
const GLYPHS = {
  classic: " .,:;-~=+*!?#%@08&$",
  blocks: " ░▒▓█",
  binary: " .01",
  fine: " .·:+xX#%@",
};
const HOVER = { repel: 0, attract: 1, vortex: 2, calm: 3 };
/* defaults = previous build */
const DEF = {
  theme: "photo",
  saturation: 1.25,
  glyph: "classic",
  backdrop: "vignette",
  bloom: 0.65,
  bloomRadius: 3.5,
  flicker: 1,
  wind: 1,
  hair: 1,
  timeScale: 1,
  assemble: 5,
  revealHold: 2,
  zoomIn: 3.4,
  zoomOut: 0,
  loop: false,
  zoomAmt: 1.9,
  depth: 0,
  autoOrbit: 0,
  fov: 900,
  glyphScale: 1,
  aberration: 0,
  scanlines: 0,
  vignette: 0.35,
  grain: 0.012,
  warp: 0,
  hue: 0,
  turbulence: 0,
  echo: 0,
  pulse: 0,
  hoverMode: "repel",
  hoverForce: 1,
  hoverRadius: 96,
  hoverSwirl: 0.16,
  hoverLag: 0.35,
  ripple: 1,
  hoverGlow: 1,
  density: 220,
  renderScale: 1,
  quality: "auto",
  fpsCap: 60,
  auto: true,
  cover: false,
  themes: THEMES,
  hoverModes: HOVER,
};
let S = { ...DEF };
try {
  const s = JSON.parse(localStorage.getItem("asciiStudio.v2") || "null");
  if (s) S = { ...S, ...s, themes: THEMES, hoverModes: HOVER };
} catch (e) {}
let pT = 0;
const persist = () => {
  clearTimeout(pT);
  pT = setTimeout(() => {
    try {
      const { themes, hoverModes, ...r } = S;
      localStorage.setItem("asciiStudio.v2", JSON.stringify(r));
    } catch (e) {}
  }, 300);
};

const PRESETS = [
  {
    id: "original",
    name: "Original",
    sw: "#64d2ff",
    set: {
      theme: "photo",
      saturation: 1.25,
      backdrop: "vignette",
      bloom: 0.65,
      scanlines: 0,
      vignette: 0.35,
      grain: 0.012,
      aberration: 0,
      warp: 0,
      echo: 0,
      hue: 0,
      turbulence: 0,
      pulse: 0,
      depth: 0,
    },
  },
  {
    id: "noir",
    name: "Noir",
    sw: "#c9d4e3",
    set: {
      theme: "silver",
      saturation: 0,
      backdrop: "vignette",
      bloom: 0.5,
      scanlines: 0.15,
      vignette: 0.5,
      grain: 0.02,
    },
  },
  {
    id: "phosphor",
    name: "Phosphor",
    sw: "#30d158",
    set: {
      theme: "phosphor",
      saturation: 0,
      backdrop: "void",
      bloom: 0.9,
      scanlines: 0.5,
      vignette: 0.4,
      grain: 0.02,
    },
  },
  {
    id: "amber",
    name: "Amber",
    sw: "#ff9f0a",
    set: {
      theme: "amber",
      saturation: 0,
      backdrop: "vignette",
      bloom: 0.7,
      scanlines: 0.35,
      vignette: 0.45,
      grain: 0.02,
    },
  },
  {
    id: "ice",
    name: "Ice",
    sw: "#64d2ff",
    set: {
      theme: "ice",
      saturation: 0.4,
      backdrop: "aurora",
      bloom: 0.8,
      warp: 1.5,
      hue: 0.2,
      vignette: 0.3,
    },
  },
  {
    id: "magenta",
    name: "Magenta",
    sw: "#ff375f",
    set: {
      theme: "magenta",
      saturation: 0.6,
      backdrop: "aurora",
      bloom: 1,
      aberration: 1,
      echo: 0.2,
      vignette: 0.3,
    },
  },
  {
    id: "aurora",
    name: "Aurora",
    sw: "#bf5af2",
    set: {
      theme: "photo",
      saturation: 1.4,
      backdrop: "aurora",
      bloom: 0.9,
      warp: 2,
      hue: 0.35,
      echo: 0.15,
      depth: 1.2,
      autoOrbit: 0.15,
    },
  },
];
let activePreset = "original";

/* ---------- state ---------- */
let data = null,
  srcBitmap = null,
  running = false,
  elapsed = 0,
  lastRaw = performance.now(),
  acc = 0;
let fpsEMA = 60,
  msEMA = 16.6,
  autoScale = 1,
  slowF = 0,
  fastF = 0,
  hudT = 0;
const cursor = {
  sx: -9999,
  sy: -9999,
  px: -9999,
  py: -9999,
  prevPx: -9999,
  vx: 0,
  vy: 0,
  speed: 0,
  active: false,
  idle: 10,
  lagX: 0,
  lagY: 0,
  cool: 0,
};
const rips = [];
const eye = {
  blink: 0,
  state: "idle",
  timer: 0,
  next: 6.25,
  dbl: false,
  gx: 0,
  gy: 0,
  tx: 0,
  ty: 0,
  sacT: 2.2,
  ix: 0,
  iy: 0,
  shimmer: 0,
};
const pointers = new Map();
let pinchD = 0,
  pinchZ = 1,
  panStart = null;

/* ---------- helpers ---------- */
let tT = 0;
const toast = (m) => {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(tT);
  tT = setTimeout(() => t.classList.remove("show"), 2200);
};
const banner = (m) => {
  const b = $("banner");
  b.textContent = m;
  b.hidden = false;
  setTimeout(() => (b.hidden = true), 5000);
};
const prog = (on, label) => {
  $("progress").hidden = !on;
  if (label) $("progLabel").textContent = label;
};

/* ---------- atlas ---------- */
function makeAtlas() {
  const ramp = GLYPHS[S.glyph] || GLYPHS.classic;
  const C = 128;
  const cv = document.createElement("canvas");
  cv.width = 16 * C;
  cv.height = 2 * C;
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = '500 96px -apple-system,"SF Pro Text","Segoe UI",monospace';
  for (let i = 0; i < ramp.length; i++)
    c.fillText(ramp[i], (i % 16) * C + C / 2, ((i / 16) | 0) * C + C / 2 + 4);
  return cv;
}

/* ---------- generation ---------- */
const worker = new Worker("js/worker.js");
let genToken = 0,
  regenT = 0;
async function detectFace(bitmap) {
  try {
    if ("FaceDetector" in window) {
      const fd = new window.FaceDetector({
        fastMode: true,
        maxDetectedFaces: 1,
      });
      const f = await fd.detect(bitmap);
      if (f && f.length) {
        const b = f[0].boundingBox;
        return {
          cx: (b.x + b.width / 2) / bitmap.width,
          cy: (b.y + b.height / 2) / bitmap.height,
          w: b.width / bitmap.width,
          h: b.height / bitmap.height,
        };
      }
    }
  } catch (e) {}
  return null;
}
async function generate() {
  if (!srcBitmap) return;
  const token = ++genToken;
  prog(true, "Rebuilding in type…");
  const long = 1024;
  const iw = srcBitmap.width,
    ih = srcBitmap.height;
  const sc = Math.min(1, long / Math.max(iw, ih));
  const W = Math.max(2, Math.round(iw * sc)),
    H = Math.max(2, Math.round(ih * sc));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.drawImage(srcBitmap, 0, 0, W, H);
  const px = cx.getImageData(0, 0, W, H).data;
  const face = await detectFace(srcBitmap);
  if (token !== genToken) return;
  const cellW = long / S.density;
  const cols = Math.max(40, Math.round(W / cellW));
  const rows = Math.max(24, Math.round(H / (cellW * 1.346)));
  const buf = px.buffer.slice(0);
  const result = await new Promise((res) => {
    const h = (e) => {
      worker.removeEventListener("message", h);
      res(e.data);
    };
    worker.addEventListener("message", h);
    worker.postMessage(
      { px: new Uint8ClampedArray(buf), W, H, cols, rows, face },
      [buf],
    );
  });
  if (token !== genToken) return;
  data = result;
  engine.setData(data);
  engine.panX = 0;
  engine.panY = 0;
  engine.userZoom = 1;
  engine.yaw = 0;
  engine.pitch = 0;
  elapsed = 0;
  lastRaw = performance.now();
  acc = 0;
  running = true;
  $("hero").hidden = true;
  prog(false);
  toast(face ? "Portrait ready" : "Artwork ready");
}
function scheduleRegen() {
  clearTimeout(regenT);
  regenT = setTimeout(generate, 250);
}

/* ---------- upload / demo ---------- */
async function loadFile(file) {
  if (!file || !/^image\//.test(file.type)) {
    banner("Please choose an image (JPG, PNG, WebP, HEIC).");
    return;
  }
  if (file.size > 40 * 1024 * 1024) {
    banner("That image is too large (>40MB). Try a smaller one.");
    return;
  }
  prog(true, "Reading photo…");
  try {
    const bmp = await createImageBitmap(file);
    if (srcBitmap) srcBitmap.close();
    srcBitmap = bmp;
    await generate();
  } catch (e) {
    prog(false);
    banner("Could not read that image. Try JPG or PNG.");
  }
}
function loadDemo() {
  /* MEDIA PLACEHOLDER: procedural demo portrait, generated locally (no external asset). */
  const cv = document.createElement("canvas");
  cv.width = 768;
  cv.height = 1024;
  const c = cv.getContext("2d");
  const g = c.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, "#0a0f18");
  g.addColorStop(1, "#05070c");
  c.fillStyle = g;
  c.fillRect(0, 0, 768, 1024);
  const rg = c.createRadialGradient(384, 430, 40, 384, 430, 330);
  rg.addColorStop(0, "#e8d9c8");
  rg.addColorStop(0.6, "#8a7a6a");
  rg.addColorStop(1, "rgba(20,20,25,0)");
  c.fillStyle = rg;
  c.beginPath();
  c.ellipse(384, 440, 160, 205, 0, 0, 7);
  c.fill();
  c.fillStyle = "#2a2622";
  c.beginPath();
  c.ellipse(384, 300, 185, 130, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = "#1a1a20";
  c.beginPath();
  c.ellipse(322, 420, 28, 13, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.ellipse(446, 420, 28, 13, 0, 0, 7);
  c.fill();
  c.fillStyle = "#f5efe6";
  c.beginPath();
  c.ellipse(322, 420, 9, 7, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.ellipse(446, 420, 9, 7, 0, 0, 7);
  c.fill();
  c.fillStyle = "#5a4a3a";
  c.beginPath();
  c.ellipse(384, 560, 44, 16, 0, 0, Math.PI);
  c.fill();
  c.fillStyle = "#3a3f4a";
  c.beginPath();
  c.ellipse(384, 900, 290, 150, 0, Math.PI, 0);
  c.fill();
  createImageBitmap(cv).then((b) => {
    if (srcBitmap) srcBitmap.close();
    srcBitmap = b;
    generate();
  });
}

/* ---------- export ---------- */
function exportPNG() {
  if (!data) {
    toast("Load a photo first");
    return;
  }
  engine.render(elapsed, S, cursor, rips, eye);
  canvas.toBlob((b) => {
    if (!b) {
      toast("Export failed");
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `ascii-studio-${Date.now()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Saved to your device");
  }, "image/png");
}

/* ---------- fullscreen ---------- */
let full = false;
function setFull(on) {
  full = on;
  S.cover = on;
  document.body.classList.toggle("full", on);
  $("exitFull").hidden = !on;
  if (on) {
    if (document.documentElement.requestFullscreen)
      document.documentElement.requestFullscreen().catch(() => {});
  } else {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  doResize();
  persist();
}
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && full) {
    full = false;
    S.cover = false;
    document.body.classList.remove("full");
    $("exitFull").hidden = true;
    doResize();
    persist();
  }
});

/* ---------- panel / controls ---------- */
function slider(id, label, min, max, step, fmt) {
  return `<div class="ctl"><div class="lab"><span>${label}</span><output id="o_${id}"></output></div>
  <input type="range" id="c_${id}" min="${min}" max="${max}" step="${step}"></div>`;
}
function seg(id, label, opts) {
  return `<div class="ctl"><div class="lab"><span>${label}</span></div><div class="seg" id="c_${id}">${opts.map((o) => `<button data-v="${o[0]}">${o[1]}</button>`).join("")}</div></div>`;
}
function sw(id, label) {
  return `<div class="switchRow"><span>${label}</span><label class="sw"><input type="checkbox" id="c_${id}"><i></i></label></div>`;
}
function buildControls() {
  $("fxControls").innerHTML =
    slider("bloom", "Glow", 0, 1.5, 0.05) +
    slider("bloomRadius", "Glow spread", 1, 8, 0.25) +
    slider("flicker", "Shimmer", 0, 2, 0.05) +
    slider("saturation", "Color intensity", 0, 2, 0.05) +
    slider("aberration", "Chromatic", 0, 3, 0.05) +
    slider("warp", "Warp", 0, 8, 0.1) +
    slider("echo", "Echo", 0, 0.6, 0.02) +
    slider("hue", "Hue drift", 0, 1, 0.02) +
    slider("turbulence", "Turbulence", 0, 6, 0.1) +
    slider("pulse", "Pulse", 0, 0.5, 0.01) +
    slider("scanlines", "Scanlines", 0, 1, 0.02) +
    slider("vignette", "Vignette", 0, 1, 0.02) +
    slider("grain", "Grain", 0, 0.06, 0.002);
  $("camControls").innerHTML =
    slider("zoomAmt", "Cinematic zoom", 1, 3, 0.05) +
    slider("assemble", "Reveal time", 1, 10, 0.1) +
    slider("revealHold", "Hold", 0, 6, 0.1) +
    slider("zoomIn", "Zoom duration", 0.5, 8, 0.1) +
    slider("zoomOut", "Zoom out", 0, 8, 0.1) +
    sw("loop", "Loop camera") +
    slider("wind", "Wind", 0, 2, 0.05) +
    slider("hair", "Flow", 0, 2, 0.05) +
    slider("timeScale", "Speed", 0.25, 2, 0.05) +
    slider("depth", "Depth", 0, 3, 0.05) +
    slider("autoOrbit", "Auto orbit", 0, 1, 0.02) +
    seg("hoverMode", "Pointer", [
      ["repel", "Repel"],
      ["attract", "Attract"],
      ["vortex", "Vortex"],
      ["calm", "Calm"],
    ]) +
    slider("hoverForce", "Pointer force", 0, 2, 0.05) +
    slider("hoverRadius", "Pointer reach", 40, 200, 2) +
    slider("ripple", "Ripples", 0, 2, 0.05);
  $("advControls").innerHTML =
    seg("glyph", "Glyphs", [
      ["classic", "Classic"],
      ["blocks", "Blocks"],
      ["binary", "Binary"],
      ["fine", "Fine"],
    ]) +
    seg("backdrop", "Backdrop", [
      ["void", "Void"],
      ["vignette", "Vignette"],
      ["aurora", "Aurora"],
    ]) +
    slider("density", "Density", 120, 420, 20) +
    slider("glyphScale", "Glyph size", 0.7, 1.6, 0.02) +
    slider("renderScale", "Resolution", 0.5, 2, 0.05) +
    seg("quality", "Quality", [
      ["auto", "Auto"],
      ["high", "High"],
      ["low", "Low"],
    ]) +
    seg("fpsCap", "Frame cap", [
      ["30", "30"],
      ["60", "60"],
      ["120", "120"],
      ["0", "Max"],
    ]) +
    sw("auto", "Adaptive quality") +
    `<div class="techNote" id="techNote"></div>`;
}
const RANGE = [
  "bloom",
  "bloomRadius",
  "flicker",
  "saturation",
  "aberration",
  "warp",
  "echo",
  "hue",
  "turbulence",
  "pulse",
  "scanlines",
  "vignette",
  "grain",
  "zoomAmt",
  "assemble",
  "revealHold",
  "zoomIn",
  "zoomOut",
  "wind",
  "hair",
  "timeScale",
  "depth",
  "autoOrbit",
  "hoverForce",
  "hoverRadius",
  "ripple",
  "density",
  "glyphScale",
  "renderScale",
];
const paint = (el) =>
  el.style.setProperty(
    "--fill",
    ((el.value - el.min) / (el.max - el.min)) * 100 + "%",
  );
function syncUI() {
  for (const id of RANGE) {
    const el = $("c_" + id);
    if (!el) continue;
    el.value = S[id];
    paint(el);
    const o = $("o_" + id);
    if (o) o.textContent = (+S[id]).toFixed(2);
  }
  for (const id of ["glyph", "backdrop", "quality", "fpsCap", "hoverMode"]) {
    const el = $("c_" + id);
    if (!el) continue;
    el.querySelectorAll("button").forEach((b) =>
      b.classList.toggle("on", b.dataset.v === String(S[id])),
    );
  }
  for (const id of ["loop", "auto"]) {
    const el = $("c_" + id);
    if (el) el.checked = !!S[id];
  }
  document
    .querySelectorAll(".chip")
    .forEach((ch) => ch.classList.toggle("on", ch.dataset.id === activePreset));
  const tn = $("techNote");
  if (tn)
    tn.textContent = `Renderer: ${engine.mode} · ${engine.gpuName || ""} · ${data ? data.cells.length : 0} glyphs · ${Math.round(fpsEMA)} fps`;
}
function wireControls() {
  for (const id of RANGE) {
    const el = $("c_" + id);
    el.addEventListener("input", () => {
      S[id] = +el.value;
      paint(el);
      const o = $("o_" + id);
      if (o) o.textContent = (+el.value).toFixed(2);
      if (id === "renderScale" || id === "density") {
        if (id === "density") scheduleRegen();
        else doResize();
      }
      activePreset = "";
      syncChips();
      persist();
    });
  }
  for (const id of ["glyph", "backdrop", "quality", "fpsCap", "hoverMode"]) {
    const el = $("c_" + id);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      S[id] = b.dataset.v;
      if (id === "glyph") engine.setAtlas(makeAtlas());
      if (id === "fpsCap") S.fpsCap = +b.dataset.v;
      if (id === "quality") {
        S.quality = b.dataset.v;
        autoScale = 1;
        doResize();
      }
      syncUI();
      persist();
    });
  }
  for (const id of ["loop", "auto"]) {
    const el = $("c_" + id);
    el.addEventListener("change", () => {
      S[id] = el.checked;
      if (id === "auto") {
        autoScale = 1;
        doResize();
      }
      persist();
    });
  }
}
function syncChips() {
  document
    .querySelectorAll(".chip")
    .forEach((ch) => ch.classList.toggle("on", ch.dataset.id === activePreset));
}
function buildPresets() {
  $("presetRail").innerHTML = PRESETS.map(
    (p) =>
      `<button class="chip" data-id="${p.id}" role="tab"><span class="sw" style="background:${p.sw}"></span>${p.name}</button>`,
  ).join("");
  $("presetRail").addEventListener("click", (e) => {
    const ch = e.target.closest(".chip");
    if (!ch) return;
    const p = PRESETS.find((x) => x.id === ch.dataset.id);
    Object.assign(S, p.set);
    activePreset = p.id;
    engine.setAtlas(makeAtlas());
    syncUI();
    persist();
    toast(p.name + " applied");
  });
}

/* ---------- resize / quality ---------- */
function doResize() {
  const cap = S.quality === "low" ? 0.8 : S.quality === "high" ? 1.6 : 1.4;
  const eff = S.renderScale * (S.auto ? autoScale : 1);
  engine.resize(innerWidth, innerHeight, Math.min(eff, cap));
}
addEventListener("resize", doResize);
document.addEventListener("visibilitychange", () => {
  lastRaw = performance.now();
  acc = 0;
});

/* ---------- pointer / touch ---------- */
const overUI = (e) =>
  e.target &&
  e.target.closest &&
  (e.target.closest(".panel") ||
    e.target.closest(".bar") ||
    e.target.closest(".presetRail") ||
    e.target.closest(".hero") ||
    e.target.closest(".exitFull"));
canvas.addEventListener("pointerdown", (e) => {
  if (overUI(e)) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchD = Math.hypot(a.x - b.x, a.y - b.y);
    pinchZ = engine.userZoom;
    panStart = {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      px: engine.panX,
      py: engine.panY,
    };
  } else {
    cursor.sx = e.clientX;
    cursor.sy = e.clientY;
    cursor.active = true;
    cursor.idle = 0;
    if (S.ripple > 0.01 && data) {
      const cam = engine.camera(elapsed, S);
      const nx = (e.clientX - cam.offX) / cam.scale,
        ny = (e.clientY - cam.offY) / cam.scale;
      if (rips.length >= 8) rips.shift();
      rips.push({ x: nx, y: ny, r: 8, max: 155, s: 1, age: 0, life: 1.1 });
    }
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (overUI(e)) return;
  if (pointers.has(e.pointerId))
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchD > 0) engine.userZoom = clamp((pinchZ * d) / pinchD, 0.3, 6);
    if (panStart) {
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      engine.panX = panStart.px + (mx - panStart.x);
      engine.panY = panStart.py + (my - panStart.y);
    }
    return;
  }
  if (pointers.size === 1 && S.depth > 0) {
    const p = pointers.get(e.pointerId);
    engine.yaw += (e.clientX - p.x) * 0.004;
    engine.pitch = clamp(engine.pitch + (e.clientY - p.y) * 0.003, -1, 1);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  cursor.sx = e.clientX;
  cursor.sy = e.clientY;
  cursor.active = true;
  cursor.idle = 0;
});
const up = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) {
    pinchD = 0;
    panStart = null;
  }
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);
canvas.addEventListener("pointerleave", () => (cursor.active = false));
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    engine.userZoom = clamp(
      engine.userZoom * (e.deltaY > 0 ? 0.92 : 1.08),
      0.3,
      6,
    );
  },
  { passive: false },
);

/* ---------- sim ---------- */
function eyeUpdate(dt, t) {
  if (!data || !data.face) {
    eye.blink = 0;
    return;
  }
  const P1 = S.assemble;
  if (t > P1 - 0.4) {
    if (eye.state === "idle") {
      eye.next -= dt;
      if (eye.next <= 0) {
        eye.state = "closing";
        eye.timer = 0;
      }
    } else if (eye.state === "closing") {
      eye.timer += dt;
      const p = clamp(eye.timer / 0.078, 0, 1);
      eye.blink = p * p * (2.2 - 1.2 * p);
      if (p >= 1) {
        eye.blink = 1;
        eye.state = "hold";
        eye.timer = 0;
      }
    } else if (eye.state === "hold") {
      eye.timer += dt;
      eye.blink = 1;
      if (eye.timer >= 0.036) {
        eye.state = "opening";
        eye.timer = 0;
      }
    } else {
      eye.timer += dt;
      const p = clamp(eye.timer / 0.145, 0, 1),
        iv = 1 - p;
      eye.blink = iv * iv * iv;
      if (p >= 1) {
        eye.blink = 0;
        eye.state = "idle";
        if (eye.dbl) {
          eye.dbl = false;
          eye.next = 0.19 + Math.random() * 0.11;
        } else {
          eye.next = 2.7 + Math.random() * 3.7;
          eye.dbl = Math.random() < 0.17;
        }
      }
    }
  }
  eye.sacT -= dt;
  if (eye.sacT <= 0) {
    eye.sacT = 2.2 + Math.random() * 3.6;
    eye.ix = (Math.random() - 0.5) * 0.14;
    eye.iy = (Math.random() - 0.5) * 0.08;
  }
  const w = cursor.active ? clamp(1 - cursor.idle / 4.5, 0, 1) : 0;
  if (w > 0.02 && t > P1 - 0.8) {
    const ex = data.face.cx * data.srcW,
      ey = data.face.cy * data.srcH;
    const cx = Math.atan((cursor.px - ex) / 155) * (2 / Math.PI) * 0.27,
      cy = Math.atan((cursor.py - ey) / 135) * (2 / Math.PI) * 0.17;
    eye.tx = cx * w + eye.ix * (1 - w);
    eye.ty = cy * w + eye.iy * (1 - w);
  } else {
    eye.tx = eye.ix;
    eye.ty = eye.iy;
  }
  const k = 1 - Math.exp(-dt * 5.8);
  eye.gx += (eye.tx - eye.gx) * k;
  eye.gy += (eye.ty - eye.gy) * k;
  eye.shimmer = 0.5 + 0.5 * Math.sin(t * 2.15) * Math.cos(t * 0.87 + 0.5);
}
function cursorUpdate(dt) {
  cursor.idle += dt;
  cursor.cool = Math.max(0, cursor.cool - dt);
  if (cursor.active && data) {
    const cam = engine.camera(elapsed, S);
    const nx = (cursor.sx - cam.offX) / cam.scale,
      ny = (cursor.sy - cam.offY) / cam.scale;
    if (cursor.prevPx < -5000) cursor.prevPx = nx;
    const d = 1 - Math.exp(-dt * 12);
    cursor.vx +=
      (clamp((nx - cursor.prevPx) / Math.max(dt, 0.008), -900, 900) -
        cursor.vx) *
      d;
    cursor.vy +=
      (clamp(
        (ny - (cursor.py < -5000 ? ny : cursor.py)) / Math.max(dt, 0.008),
        -900,
        900,
      ) -
        cursor.vy) *
      d;
    cursor.speed = Math.hypot(cursor.vx, cursor.vy);
    cursor.px = nx;
    cursor.py = ny;
    cursor.prevPx = nx;
    const lk = 1 - Math.exp(-dt * (30 - 26 * S.hoverLag));
    cursor.lagX += (nx - cursor.lagX) * lk;
    cursor.lagY += (ny - cursor.lagY) * lk;
    if (cursor.speed > 55 && cursor.cool <= 0 && S.ripple > 0.01) {
      if (rips.length >= 8) rips.shift();
      rips.push({
        x: nx,
        y: ny,
        r: 10,
        max: 95 + Math.min(85, cursor.speed * 0.14),
        s: Math.min(1, 0.35 + cursor.speed / 480),
        age: 0,
        life: 0.95,
      });
      cursor.cool = 0.11;
    }
  } else {
    const dec = Math.exp(-dt * 7);
    cursor.vx *= dec;
    cursor.vy *= dec;
    cursor.speed *= dec;
    cursor.prevPx = -9999;
    cursor.py = -9999;
  }
  for (let i = rips.length - 1; i >= 0; i--) {
    const r = rips[i];
    r.age += dt;
    const p = r.age / r.life;
    if (p >= 1) rips.splice(i, 1);
    else r.r = 10 + (r.max - 10) * (1 - (1 - p) * (1 - p));
  }
}

/* ---------- loop ---------- */
function tick(now) {
  requestAnimationFrame(tick);
  if (!running || document.hidden) {
    lastRaw = now;
    return;
  }
  const rawDt = now - lastRaw;
  lastRaw = now;
  const interval = S.fpsCap > 0 ? 1000 / S.fpsCap : 0;
  if (interval) {
    acc += rawDt;
    if (acc < interval) return;
    acc = Math.min(acc - interval, interval);
  } else acc = 0;
  const dt = clamp(rawDt * 0.001, 0.001, 0.05);
  elapsed += dt * S.timeScale;
  if (S.autoOrbit > 0) engine.yaw += dt * S.autoOrbit * 0.6;
  cursorUpdate(dt);
  eyeUpdate(dt, elapsed);
  engine.render(elapsed, S, cursor, rips, eye);
  const ms = interval ? interval : rawDt;
  msEMA += (ms - msEMA) * 0.08;
  fpsEMA += (1000 / Math.max(ms, 0.1) - fpsEMA) * 0.08;
  if (S.auto && interval) {
    if (msEMA > interval * 1.25) {
      slowF++;
      fastF = 0;
    } else if (msEMA < interval * 1.05) {
      fastF++;
      slowF = 0;
    } else {
      slowF = 0;
      fastF = 0;
    }
    if (slowF > 20 && autoScale > 0.55) {
      autoScale *= 0.85;
      slowF = 0;
      doResize();
    }
    if (fastF > 90 && autoScale < 1) {
      autoScale = Math.min(1, autoScale * 1.1);
      fastF = 0;
      doResize();
    }
  }
  hudT += dt;
  if (hudT > 0.5) {
    hudT = 0;
    const tn = $("techNote");
    if (tn && !$("advControls").hidden)
      tn.textContent = `Renderer: ${engine.mode} · ${engine.gpuName || ""} · ${data ? data.cells.length : 0} glyphs · ${Math.round(fpsEMA)} fps`;
  }
}

/* ---------- boot ---------- */
function boot() {
  buildPresets();
  buildControls();
  wireControls();
  syncUI();
  engine.setAtlas(makeAtlas());
  doResize();
  $("navUpload").onclick = () => $("file").click();
  $("heroUpload").onclick = () => $("file").click();
  $("navDemo").onclick = loadDemo;
  $("heroDemo").onclick = loadDemo;
  $("file").onchange = () => {
    if ($("file").files[0]) loadFile($("file").files[0]);
    $("file").value = "";
  };
  $("navFull").onclick = () => setFull(!full);
  $("exitFull").onclick = () => setFull(false);
  $("navPanel").onclick = () => $("panel").classList.toggle("open");
  $("panelClose").onclick = () => $("panel").classList.remove("open");
  $("advToggle").onclick = () => {
    const a = $("advControls");
    a.hidden = !a.hidden;
    $("advToggle").classList.toggle("open", !a.hidden);
  };
  $("actExport").onclick = exportPNG;
  $("actReset").onclick = () => {
    const q = S.quality,
      f = S.fpsCap;
    Object.assign(S, DEF, {
      quality: q,
      fpsCap: f,
      themes: THEMES,
      hoverModes: HOVER,
    });
    activePreset = "original";
    autoScale = 1;
    engine.setAtlas(makeAtlas());
    doResize();
    syncUI();
    persist();
    toast("Reset");
  };
  $("actRandom").onclick = () => {
    const p = PRESETS[1 + Math.floor(Math.random() * (PRESETS.length - 1))];
    Object.assign(S, p.set);
    S.saturation = +(0.6 + Math.random() * 1.2).toFixed(2);
    S.bloom = +(0.3 + Math.random() * 0.9).toFixed(2);
    S.warp = +(Math.random() * 3).toFixed(2);
    S.turbulence = +(Math.random() * 2).toFixed(2);
    activePreset = p.id;
    engine.setAtlas(makeAtlas());
    syncUI();
    persist();
    toast("Surprise applied");
  };
  addEventListener("paste", (e) => {
    const it = [...(e.clipboardData?.items || [])].find((i) =>
      i.type.startsWith("image/"),
    );
    if (it) loadFile(it.getAsFile());
  });
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  });
  addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "f" || e.key === "F") setFull(!full);
    else if (e.key === "Escape" && full) setFull(false);
  });
  if (engine.mode === "cpu")
    banner(
      "Your browser is using a simplified renderer. For the full experience, enable hardware acceleration.",
    );
  loadDemo(); /* open already alive */
  requestAnimationFrame(tick);
}
boot();
