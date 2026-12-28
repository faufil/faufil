# Planche d'aperçu : python3 planche.py <dossier de captures> <image de sortie> [colonnes] [largeur]
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont
files = sorted(glob.glob(sys.argv[1] + '/*.png'))
C, W = int((sys.argv[3:] + [3])[0]), int((sys.argv[4:] + [960])[0])
P, L = 30, 44
w, h = Image.open(files[0]).size
H = W * h // w
im = Image.new('RGB', (C * (W + P) + P, -(-len(files) // C) * (H + P + L) + P), '#f4f1ec')
draw = ImageDraw.Draw(im)
fonts = glob.glob('/usr/share/fonts/**/DejaVuSans.ttf', recursive=True)
font = ImageFont.truetype(fonts[0], 24) if fonts else ImageFont.load_default()
for i, f in enumerate(files):
    x, y = P + i % C * (W + P), P + i // C * (H + P + L)
    im.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS), (x, y))
    draw.text((x, y + H + 8), os.path.basename(f)[:-4], fill='#222', font=font)
im.save(sys.argv[2])
