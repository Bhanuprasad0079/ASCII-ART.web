"""
build_my_portrait.py — high-density generator for the GPU renderer.

>>> MEDIA PLACEHOLDER: input image = CLI arg 1 (default 'prepared_photo.jpg').
>>> Usage:  python tools/build_my_portrait.py [image] [cols]
>>>         e.g.  python tools/build_my_portrait.py prepared_photo.jpg 400
>>> MEDIA OUTPUTS:
>>>   portrait-data.js               (project root — consumed by wallpaper.js)
>>>   preview_output/ascii_preview.png
>>>   preview_output/mask_preview.png
"""
import sys, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
IMG_PATH = ROOT / (sys.argv[1] if len(sys.argv) > 1 else 'prepared_photo.jpg')  # MEDIA INPUT
COLS = int(sys.argv[2]) if len(sys.argv) > 2 else 400     # 400 = high density (GPU handles it)
ROWS = int(round(COLS * 92 / 220))
OUT_JS = ROOT / 'portrait-data.js'                        # MEDIA OUTPUT
PREVIEW_DIR = ROOT / 'preview_output'                     # MEDIA OUTPUT
W, H = 1024, 576
BRIGHTNESS, CONTRAST = 0.0, 1.0
MANUAL_EYES = False
EYE_L_MANUAL = {'cx': 430.0, 'cy': 230.0, 'rx': 30.0, 'ry': 13.0}
EYE_R_MANUAL = {'cx': 560.0, 'cy': 230.0, 'rx': 30.0, 'ry': 13.0}

CW, CH = W / COLS, H / ROWS
RAMP = " .,:;-~=+*!?#%@08&$"
R_HAIR, R_FACE, R_EYE_L, R_EYE_R, R_BODY = 1, 2, 3, 4, 7

def point_in_poly(x, y, poly):
    inside, j = False, len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi):
            inside = not inside
        j = i
    return inside

def dist_to_poly_edges(x, y, poly):
    min_d = 1e9
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % len(poly)]
        dx, dy = x2 - x1, y2 - y1
        l2 = dx * dx + dy * dy
        t = 0.0 if l2 < 1e-9 else max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / l2))
        d = math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
        min_d = min(min_d, d)
    return min_d

def eye_local_coords(x, y, eye):
    dx, dy = x - eye['cx'], y - eye['cy']
    ct, st = math.cos(eye['tilt']), math.sin(eye['tilt'])
    u = (dx * ct + dy * st) / eye['rx']
    v = (-dx * st + dy * ct) / eye['ry']
    if abs(u) >= 1.0: return None
    max_v = (1.0 - u * u) ** 0.70
    if abs(v) <= max_v:
        return (u, v / (max_v + 1e-6))
    return None

def detect_features(rgb):
    import cv2
    gray = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2GRAY)
    cascade = cv2.data.haarcascades
    faces = cv2.CascadeClassifier(cascade + 'haarcascade_frontalface_default.xml')\
        .detectMultiScale(gray, 1.1, 5, minSize=(70, 70))
    if len(faces) == 0:
        print('!! No face found — centered estimate used.')
        fx, fy, fw, fh = int(W * .38), int(H * .12), int(W * .24), int(H * .55)
    else:
        fx, fy, fw, fh = max(faces, key=lambda r: r[2] * r[3])
    if MANUAL_EYES:
        el, er = dict(EYE_L_MANUAL), dict(EYE_R_MANUAL)
    else:
        roi = gray[fy:fy + int(fh * .65), fx:fx + fw]
        eyes = cv2.CascadeClassifier(cascade + 'haarcascade_eye.xml').detectMultiScale(roi, 1.1, 6)
        eyes = sorted(eyes, key=lambda e: e[2] * e[3], reverse=True)[:2]
        if len(eyes) == 2:
            eyes = sorted(eyes, key=lambda e: e[0])
            def mk(e):
                ex, ey, ew, eh = [int(v) for v in e]
                return {'cx': fx + ex + ew / 2, 'cy': fy + ey + eh * .58,
                        'rx': ew * .55, 'ry': max(7.0, eh * .30)}
            el, er = mk(eyes[0]), mk(eyes[1])
            print('Eyes auto-detected.')
        else:
            print('!! Eye estimate used — check mask_preview.png.')
            el = {'cx': fx + fw * .30, 'cy': fy + fh * .40, 'rx': fw * .14, 'ry': fh * .065}
            er = {'cx': fx + fw * .70, 'cy': fy + fh * .40, 'rx': fw * .14, 'ry': fh * .065}
    tilt = max(-0.25, min(0.25, math.atan2(er['cy'] - el['cy'], er['cx'] - el['cx'])))
    el['tilt'] = er['tilt'] = tilt
    return (fx, fy, fw, fh), el, er

src = ImageOps.exif_transpose(Image.open(IMG_PATH)).convert('RGB')
if src.size != (W, H):
    print(f'Note: resizing {src.size} -> {W}x{H}')
    src = src.resize((W, H), Image.LANCZOS)

(fx, fy, fw, fh), EYE_L, EYE_R = detect_features(src)
face_cx, face_cy = fx + fw / 2, fy + fh * .52
face_rx, face_ry = fw * .55, fh * .60
FACE_POLY = [(face_cx + face_rx * math.cos(a * 2 * math.pi / 24),
              face_cy + face_ry * math.sin(a * 2 * math.pi / 24)) for a in range(24)]
hair_bottom = fy + fh * .82

gray = src.convert('L')
rgb_arr = np.array(src, dtype=float)          # MEDIA INPUT colors, sampled per cell
sm = gray.filter(ImageFilter.GaussianBlur(radius=1.7))
raw = np.array(gray, dtype=float)
smooth = np.array(sm, dtype=float)
raw = np.clip((raw - 128) * CONTRAST + 128 + BRIGHTNESS, 0, 255)
smooth = np.clip((smooth - 128) * CONTRAST + 128 + BRIGHTNESS, 0, 255)

PREVIEW_DIR.mkdir(exist_ok=True)
prev = Image.new('RGB', (1280, 720), (0, 0, 0))
pdraw = ImageDraw.Draw(prev)
font = None
for fp in ('C:/Windows/Fonts/consola.ttf', '/System/Library/Fonts/Menlo.ttc',
           '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'):
    try:
        font = ImageFont.truetype(fp, max(4, int(720 / ROWS * 1.08))); break
    except Exception:
        pass
if font is None: font = ImageFont.load_default()
sx_p, sy_p = 1280 / COLS, 720 / ROWS
mask = src.copy(); mdraw = ImageDraw.Draw(mask)

cells = []
counts = {1: 0, 2: 0, 3: 0, 4: 0, 7: 0}
for r in range(ROWS):
    y0, y1 = int(r * CH), max(int(r * CH) + 1, int((r + 1) * CH))
    cy = (r + 0.5) * CH
    for c in range(COLS):
        x0, x1 = int(c * CW), max(int(c * CW) + 1, int((c + 1) * CW))
        cx = (c + 0.5) * CW
        raw_v = (0.50 * smooth[y0:y1, x0:x1].mean()
                 + 0.35 * raw[y0:y1, x0:x1].mean()
                 + 0.15 * np.percentile(raw[y0:y1, x0:x1], 90))
        cr, cg, cb = rgb_arr[y0:y1, x0:x1].mean(axis=(0, 1))

        el = eye_local_coords(cx, cy, EYE_L)
        er = eye_local_coords(cx, cy, EYE_R)
        if el is not None: region = R_EYE_L
        elif er is not None: region = R_EYE_R
        elif point_in_poly(cx, cy, FACE_POLY): region = R_FACE
        elif cy > hair_bottom: region = R_BODY
        else: region = R_HAIR

        if region == R_HAIR:
            v = max(0.0, (raw_v - 4.0) * 1.48)
            v = min(255.0, (v / 255.0) ** 0.84 * 255.0) if v > 0 else 0.0
            threshold = 10.5
        elif region in (R_EYE_L, R_EYE_R):
            v = min(255.0, max(0.0, (raw_v - 6.0) * 1.34)); threshold = -1.0
        else:
            v = min(255.0, max(0.0, (raw_v - 6.0) * 1.32)); threshold = 12.0
        if v < threshold: continue

        hw, hs, hz, edge = 0.0, 0, 0, 0
        if region == R_HAIR:
            d_face = dist_to_poly_edges(cx, cy, FACE_POLY)
            w_dist = min(1.0, d_face / max(40.0, fw * .45))
            w_vert = min(1.0, max(0.0, (cy - fy) / max(80.0, fh * 1.2)))
            hw = max(0.08, min(1.0, 0.25 * w_dist + 0.75 * (w_dist ** .65) * (0.38 + 0.62 * w_vert)))
            if cy > hair_bottom - fh * .1: hw = min(1.0, hw * 1.15)
            if cy < fy + fh * .18 and fx - fw * .2 < cx < fx + fw * 1.2:
                hz = 0; hs = int(abs(cx - fx) / max(12.0, fw * .16)) % 8
            elif cx <= face_cx:
                hz = 3 if cy > fy + fh * .7 else 1
                hs = int((cx + math.sin(cy * .014) * 28.0) / 34.0) % 10
            else:
                hz = 4 if cy > fy + fh * .6 else 2
                hs = (10 + int((cx + math.sin(cy * .016 + 1.2) * 20.0) / 28.0)) % 16
            oc = max(0, c - 2) if cx < face_cx else min(COLS - 1, c + 2)
            ox0, ox1 = int(oc * CW), max(int(oc * CW) + 1, int((oc + 1) * CW))
            edge = 1 if smooth[y0:y1, ox0:ox1].mean() < 8.0 else 0

        idx = 0 if v < 10 else min(len(RAMP) - 1, max(1, int((v / 255.0) ** .90 * (len(RAMP) - 1))))
        lum = int(min(255, 0 if v < 10 else (50 + v * 0.82)))
        if region in (R_EYE_L, R_EYE_R):
            loc = el if region == R_EYE_L else er
            u_i, v_i = int(round(loc[0] * 100)), int(round(loc[1] * 100))
        else:
            u_i, v_i = edge, 0
        cells.append([c, r, idx, lum, region, int(round(hw * 100)), hs, hz, u_i, v_i,
                      int(cr), int(cg), int(cb)])
        counts[region] += 1
        if idx > 0:
            pdraw.text((c * sx_p, r * sy_p), RAMP[idx], fill=(lum, lum, lum), font=font)
        if idx > 0 or region in (R_EYE_L, R_EYE_R):
            col = {1: (40, 140, 255), 2: (255, 200, 80), 3: (80, 255, 110),
                   4: (80, 255, 110), 7: (170, 170, 170)}[region]
            mdraw.rectangle([x0, y0, x0 + 2, y0 + 2], fill=col)

payload = {
    'cols': COLS, 'rows': ROWS, 'srcW': W, 'srcH': H, 'ramp': RAMP,
    'faceCenter': [face_cx / W, face_cy / H],
    'eyes': {
        'left':  {'cx': EYE_L['cx'] / W, 'cy': EYE_L['cy'] / H, 'rx': EYE_L['rx'] / W, 'ry': EYE_L['ry'] / H},
        'right': {'cx': EYE_R['cx'] / W, 'cy': EYE_R['cy'] / H, 'rx': EYE_R['rx'] / W, 'ry': EYE_R['ry'] / H},
    },
    'cells': cells
}
with open(OUT_JS, 'w', encoding='utf-8') as f:
    f.write('// Auto-generated high-density portrait data (GPU renderer)\n')
    f.write('window.PORTRAIT_DATA = ')
    json.dump(payload, f, separators=(',', ':'))
    f.write(';\n')
prev.save(PREVIEW_DIR / 'ascii_preview.png')   # MEDIA OUTPUT
mask.save(PREVIEW_DIR / 'mask_preview.png')    # MEDIA OUTPUT

print(f'Grid {COLS}x{ROWS} · {len(cells)} cells · {OUT_JS.stat().st_size // 1024} KB')
print('Regions:', counts)
print(f'Wrote {OUT_JS}')