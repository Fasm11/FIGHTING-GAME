"""Build assets/ from the "Streets of Fight" pack by Ansimuz (CC0).

Usage: python tools/make_assets.py "<path to pack>/Assets"
Writes one atlas per Player (rows = animations, 96x63 frames), P2 recolored blue, plus the stage and shadow.
"""
import sys
from pathlib import Path
from PIL import Image

ROWS = ['idle', 'walk', 'jab', 'punch', 'kick', 'jump_kick', 'hurt']  # order must match ANIMS in main.js
FW, FH = 96, 63
# P2: swap the red outfit/hair palette for blue; skin and yellow stay.
P2_COLORS = {
    (0x8a, 0x0b, 0x41): (0x0b, 0x3a, 0x8a),
    (0xce, 0x20, 0x38): (0x20, 0x60, 0xce),
    (0xed, 0x49, 0x24): (0x24, 0xa8, 0xed),
    (0x79, 0x3d, 0x4e): (0x3d, 0x4e, 0x79),
    (0x58, 0x2d, 0x39): (0x2d, 0x39, 0x58),
}

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'assets'
out.mkdir(exist_ok=True)

atlas = Image.new('RGBA', (FW * 10, FH * len(ROWS)))
for i, name in enumerate(ROWS):
    sheet = Image.open(src / 'Spritesheets' / 'Brawler Girl' / f'{name}.png').convert('RGBA')
    assert sheet.height == FH and sheet.width % FW == 0, name
    atlas.paste(sheet, (0, FH * i))
atlas.save(out / 'p1.png')

p2 = atlas.copy()
p2.putdata([P2_COLORS.get(px[:3], px[:3]) + (px[3],) for px in atlas.getdata()])
p2.save(out / 'p2.png')

# Stage: a 400x225 slice of the preview street, clear of the fighters baked into it (they stand near x=380-470).
Image.open(src / 'Previews' / 'Stage' / 'preview_stage.png').convert('RGBA').crop((560, 0, 960, 225)).save(out / 'stage.png')
Image.open(src / 'Sprites' / 'shadow.png').save(out / 'shadow.png')
print('wrote', sorted(p.name for p in out.iterdir()))
