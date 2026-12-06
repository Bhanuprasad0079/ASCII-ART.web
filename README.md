# ASCII ART.
website is deployed at: https://ascii-artweb.vercel.app/
Client-side, GPU-rendered living ASCII portraits. **All processing happens on the visitor's
device** — photographs are never uploaded. The host serves only static files.

## What changed in this build

- **Defaults match the previous build:** color ASCII (`photo` palette, saturation 1.25),
  centered _contain_ framing (no off-center / over-zoom), and the original camera:
  materialize → hold → cinematic zoom to the subject → breathing.
- **Any aspect ratio:** portrait or landscape is preserved (long side ≤ 1024, grid derived
  from the image's own aspect). Vertical phone photos are first-class.
- **Any subject:** face detection is used when available (blink / gaze / face-focus zoom);
  without a face the whole image still renders as living colored ASCII with gentle flow.
- **Apple-inspired product UI:** translucent top bar, preset rail pinned to the top,
  Effects → Camera → Advanced ordering, bottom-sheet panel on mobile, spring motion.
- **Technical details hidden** inside a collapsed _Advanced_ section (renderer / fps / glyph count).
- **Fullscreen toggle on every device** (native where supported, cover-fill + UI-hide elsewhere).
- **Demo image** generated locally so the app opens already alive.

## Run locally

Any static server (ES-free classic scripts + Worker require http, not file://):
`npx serve .` or `python -m http.server 8080`

## Deploy (static, no GPU server)

- Cloudflare Pages: `npx wrangler pages deploy . --project-name ascii-ART.`
- Vercel: `npx vercel --prod` (preset: Other, output dir `.`, no build command)
- Netlify: `npx netlify deploy --prod --dir .`

## Privacy

No image bytes leave the device. No analytics on pixel data. Only settings are persisted
(localStorage). Export is a local PNG download.

## Benchmark methodology (run on real devices; no numbers fabricated here)

Use DevTools Performance + the in-app Advanced readout:

1. Cold load → time to first interactive frame. 2. Upload 4K photo → decode/assemble time.
2. 60s sustained animation → avg FPS / p95 frame time / adaptive-scale events.
3. ×10 repeated uploads → JS heap growth (Memory tab) to confirm no leak.
4. Force WebGL1 / CPU (flags) → confirm fallbacks. 6. Mobile: orientation, background/foreground,
   pinch/orbit fluidity, fullscreen cover-fill.
