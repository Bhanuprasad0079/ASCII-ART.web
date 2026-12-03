"""
prepare_photo.py — fit YOUR photo onto the engine's 1024x576 canvas.

>>> MEDIA PLACEHOLDER: the input image is the CLI argument (default: img1.jpg).
>>> Change it below or run:  python tools/prepare_photo.py img2.jpg
>>> MEDIA OUTPUT: 'prepared_photo.jpg' in the project root (generated image).

Run from the project root:
    python tools/prepare_photo.py img1.jpg
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]

# ===================== MEDIA PLACEHOLDER (your photo) =====================
IMG_PATH = ROOT / (sys.argv[1] if len(sys.argv) > 1 else 'img3.jpg')
# ==========================================================================
OUT_PATH = ROOT / 'prepared_photo.jpg'   # MEDIA OUTPUT (generated image)

W, H = 1024, 576   # fixed canvas — must match wallpaper.js expectations

img = ImageOps.exif_transpose(Image.open(IMG_PATH)).convert('RGB')
scale = min(W / img.width, H / img.height)
nw, nh = max(1, round(img.width * scale)), max(1, round(img.height * scale))
img = img.resize((nw, nh), Image.LANCZOS)

canvas = Image.new('RGB', (W, H), (0, 0, 0))          # black background
left = W - nw                                          # anchor RIGHT like the original
canvas.paste(img, (left, (H - nh) // 2))
canvas.save(OUT_PATH, quality=95)

print(f'Saved {OUT_PATH}  ({nw}x{nh} content inside {W}x{H})')
print(f'Your photo content starts at x = {left}')
if left > 0:
    print(f'''
>>> ACTION NEEDED in wallpaper.js (3 small edits, because your photo isn't 16:9):
    1) camera.resize():  const activeWidth = (SRC_W - 285) * this.baseScale;
                         const activeWidth = (SRC_W - {left}) * this.baseScale;
    2) same function:    if (activeWidth > vw * 0.96) {{ this.baseScale = (vw * 0.96) / (SRC_W - 285); }}
                         ... (SRC_W - {left});
    3) narrow branch:    this.baseScale = Math.min(vw / (SRC_W - 270), vh / SRC_H);
                         ... (SRC_W - {left}) ...
''')
else:
    print('Photo is 16:9 — NO wallpaper.js edits needed. Go straight to step 2.')