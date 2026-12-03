/* CPU fallback + region assembly for ASCII generation. Runs off the main thread.
   MEDIA: receives an ImageBitmap (user photo, already downscaled) — never leaves device. */
'use strict';
const RAMP = ' .,:;-~=+*!?#%@08&$';

function regions(cx, cy, W, H, face) {
  // face = {x,y,w,h} normalized heuristic or detected box
  const fx = face.x * W, fy = face.y * H, fw = face.w * W, fh = face.h * H;
  const fcx = fx + fw / 2, fcy = fy + fh * .52;
  const frx = fw * .55, fry = fh * .60;
  const dx = (cx - fcx) / frx, dy = (cy - fcy) / fry;
  const inFace = dx * dx + dy * dy <= 1;
  const eye = (ex, ey, rx, ry) => { const a = (cx - ex) / rx, b = (cy - ey) / ry; return a * a + b * b <= 1; };
  const elx = fx + fw * .30, erx = fx + fw * .70, eyy = fy + fh * .40, erx2 = fw * .14, ery2 = fh * .065;
  if (eye(elx, eyy, erx2, ery2)) return { reg: 3, u: (cx - elx) / erx2, v: (cy - eyy) / ery2 };
  if (eye(erx, eyy, erx2, ery2)) return { reg: 4, u: (cx - erx) / erx2, v: (cy - eyy) / ery2 };
  if (inFace) return { reg: 2, u: 0, v: 0 };
  if (cy > fy + fh * .82) return { reg: 7, u: 0, v: 0 };
  return { reg: 1, u: 0, v: 0 };
}

self.onmessage = (e) => {
  const { bitmap, cols, rows, W, H, face, lum, rgb } = e.data;
  const rowsN = rows, colsN = cols;
  const cw = W / colsN, ch = H / rowsN;
  let L, C;
  if (lum && rgb) { L = lum; C = rgb; }           // GPU-computed path supplies these
  else {
    const cv = new OffscreenCanvas(W, H);
    const cx2 = cv.getContext('2d', { willReadFrequently: true });
    cx2.drawImage(bitmap, 0, 0, W, H);
    const d = cx2.getImageData(0, 0, W, H).data;
    L = new Float32Array(colsN * rowsN); C = new Float32Array(colsN * rowsN * 3);
    for (let r = 0; r < rowsN; r++) for (let c = 0; c < colsN; c++) {
      let sr = 0, sg = 0, sb = 0, sl = 0, n = 0;
      const x0 = (c * cw) | 0, x1 = Math.max(x0 + 1, ((c + 1) * cw) | 0);
      const y0 = (r * ch) | 0, y1 = Math.max(y0 + 1, ((r + 1) * ch) | 0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2];
        sl += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; n++;
      }
      const k = r * colsN + c; L[k] = sl / n; C[k * 3] = sr / n; C[k * 3 + 1] = sg / n; C[k * 3 + 2] = sb / n;
    }
  }
  const cells = [];
  for (let r = 0; r < rowsN; r++) for (let c = 0; c < colsN; c++) {
    const k = r * colsN + c;
    const raw = L[k];
    const cx = (c + .5) * cw, cy = (r + .5) * ch;
    const R = regions(cx, cy, W, H, face);
    let v, th;
    if (R.reg === 1) { v = Math.max(0, (raw - 4) * 1.48); v = v > 0 ? Math.min(255, Math.pow(v / 255, .84) * 255) : 0; th = 10.5; }
    else if (R.reg === 3 || R.reg === 4) { v = Math.min(255, Math.max(0, (raw - 6) * 1.34)); th = -1; }
    else { v = Math.min(255, Math.max(0, (raw - 6) * 1.32)); th = 12; }
    if (v < th) continue;
    const idx = v < 10 ? 0 : Math.min(RAMP.length - 1, Math.max(1, Math.floor(Math.pow(v / 255, .9) * (RAMP.length - 1))));
    const lumI = Math.min(255, v < 10 ? 0 : (50 + v * .82)) | 0;
    const hw = R.reg === 1 ? 60 : 0;
    cells.push([c, r, idx, lumI, R.reg, hw, (c / 34) | 0 % 10, R.reg === 1 ? (cx < W / 2 ? 1 : 2) : 0,
      R.reg === 3 || R.reg === 4 ? Math.round(R.u * 100) : 0,
      R.reg === 3 || R.reg === 4 ? Math.round(R.v * 100) : 0,
      C[k * 3] | 0, C[k * 3 + 1] | 0, C[k * 3 + 2] | 0]);
  }
  const out = { cols: colsN, rows: rowsN, srcW: W, srcH: H, ramp: RAMP,
    faceCenter: [face.x + face.w / 2, face.y + face.h * .52],
    eyes: { left: { cx: face.x + face.w * .30, cy: face.y + face.h * .40, rx: face.w * .14, ry: face.h * .065 },
            right: { cx: face.x + face.w * .70, cy: face.y + face.h * .40, rx: face.w * .14, ry: face.h * .065 } },
    cells };
  self.postMessage(out);
};