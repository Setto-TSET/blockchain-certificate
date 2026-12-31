"""The pictures of apps/web/scripts/make-verify-fixtures.sh: copies of a certificate as scanners and phones make them.
Needs `pip install pymupdf pillow`.   python verify-fixtures.py <original.pdf> <forged.pdf> <out-dir>"""
import io
import sys
import zipfile
from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw, ImageFilter

src, forged, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])


def page(pdf):
    pix = pymupdf.open(pdf)[0].get_pixmap(dpi=150)
    return Image.frombytes('RGB', (pix.width, pix.height), pix.samples)


def bezier(a, b, c, d, steps=60):
    for i in range(steps + 1):
        t = i / steps
        yield tuple((1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k] for k in (0, 1))


p = page(src)
p.save(out / 'scan-q30.jpg', quality=30)
p.resize((p.width // 2, p.height // 2), Image.LANCZOS).save(out / 'small.jpg', quality=70)

# A phone photo: slightly rotated, warm paper, a little blur, on a darker background.
turned = p.rotate(-3, Image.BICUBIC, expand=True, fillcolor='#6b6157')
Image.blend(turned, Image.new('RGB', turned.size, '#f3ead8'), 0.1).filter(ImageFilter.GaussianBlur(0.6)).save(out / 'photo-rotated.jpg', quality=80)

# Signed by hand across the blank area under the date.
signed = p.copy()
pen = ImageDraw.Draw(signed)
for curve in (((520, 860), (600, 760), (680, 960), (760, 840)), ((760, 840), (820, 780), (880, 900), (960, 830))):
    pen.line(list(bezier(*curve)), fill='#1a2a7a', width=6, joint='curve')
signed.save(out / 'signed.jpg', quality=80)

page(forged).save(out / 'forged.jpg', quality=80)

# The QR code covered by a sticker: no code, no id to look up.
covered = p.copy()
ImageDraw.Draw(covered).rectangle((1400, 890, 1700, 1180), fill='#e9e2c9')
covered.save(out / 'qr-covered.jpg', quality=80)

# A scan saved back as PDF (no text layer): compared by pixels only.
scan = pymupdf.open()
scan.new_page(width=842, height=595).insert_image((0, 0, 842, 595), filename=str(out / 'scan-q30.jpg'))
buffer = io.BytesIO()
scan.save(buffer)
(out / 'scanned.pdf').write_bytes(buffer.getvalue())

with zipfile.ZipFile(out / 'bundle.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for name in ('original.pdf', 'signed.jpg', 'forged.jpg'):
        z.write(out / name, 'certs/' + name)
