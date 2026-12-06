# Writes a full white mask next to every HD source (full-image img2img).
import glob
from PIL import Image
for p in glob.glob(r'C:\Users\jake1\Desktop\abraxas\design\hd-all\*\hd_f*_src.png'):
    Image.new('RGB', Image.open(p).size, (255, 255, 255)).save(p.replace('_src.png', '_mask.png'))
