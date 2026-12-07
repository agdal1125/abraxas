import json, sys, os, html
from PIL import Image
R = sys.argv[1]; OUT = sys.argv[2]; picks = json.loads(sys.argv[3])
os.makedirs(OUT + '/img', exist_ok=True)
chars = json.load(open(os.path.join(os.path.dirname(__file__), 'chars.json'), encoding='utf-8'))
for c in chars:
    im = Image.open(os.path.join(R, picks[c['id']] + '.png')).convert('RGB')
    im.resize((1344, 768)).save(f"{OUT}/img/{c['id']}.jpg", quality=84)
    w, h = im.size
    im.crop((0, 0, w // 3, h)).resize((300, 516)).save(f"{OUT}/img/{c['id']}-front.jpg", quality=84)
e = html.escape
def card(c, big=False):
    sw = ''.join(f'<span class="sw" style="background:{x}" title="{x}"></span><code>{x}</code>' for x in c['color'])
    return f'''<article class="card{' big' if big else ''}" id="{c['id']}">
<img src="img/{c['id']}.jpg" alt="{e(c['ko'])} 정면·3/4·뒷면" loading="lazy" width="1344" height="768">
<div class="txt"><h3>{e(c['ko'])} <small>{e(c['en'])}</small></h3><p class="role">{e(c['role'])}</p>
<div class="sws">{sw}</div>
<dl><dt>실루엣</dt><dd>{e(c['silhouette'])}</dd><dt>모티프</dt><dd>{e(c['motif'])}</dd><dt>성격 단서</dt><dd>{e(c['cue'])}</dd></dl></div></article>'''
grp = lambda g: [c for c in chars if c['group'] == g]
order = ['player','demi','sola','pomu','selen','tors','wisp','garland','hearth','archive','anvil','shore','drifter','little-a','little-b']
byid = {c['id']: c for c in chars}
strip = ''.join(f'<a class="fr" href="#{i}"><img src="img/{i}-front.jpg" alt="" width="300" height="516"><span>{e(byid[i]["ko"])}</span></a>' for i in order)
page = open(os.path.join(os.path.dirname(__file__), 'template.html'), encoding='utf-8').read()
page = page.replace('{{STRIP}}', strip)
page = page.replace('{{LEADS}}', ''.join(card(c, True) for c in grp('주인공') + grp('안내자')))
page = page.replace('{{GODS}}', ''.join(card(c) for c in grp('주역 신수')))
page = page.replace('{{SPIRITS}}', ''.join(card(c) for c in grp('정령')))
open(OUT + '/index.html', 'w', encoding='utf-8').write(page)
print('built', len(chars))
