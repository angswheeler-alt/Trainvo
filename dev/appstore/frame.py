# Wraps raw captures in App Store frames: caption on top, screenshot below with rounded corners.
import asyncio,sys,base64,os
from playwright.async_api import async_playwright
SETS={'iphone':dict(raw=(440,956,3),out=(1320,2868)),'ipad':dict(raw=(1032,1376,2),out=(2064,2752))}
CAPS=[('1_clients','Your whole roster','at a glance'),('3_workout','Log sessions','while you coach'),('2_program','Build programs','in minutes'),
      ('6_howto','369 exercises','with animated guides'),('4_progress','Progress clients','can actually see'),('5_nutrition','Nutrition, macros','and water')]
FONT='/home/claude/repbook/fonts/'
def b64(p):return base64.b64encode(open(p,'rb').read()).decode()
async def main():
  dev=sys.argv[1];S=SETS[dev];OW,OH=S['out']
  css=f"""@font-face{{font-family:B;src:url(data:font/woff2;base64,{b64(FONT+'barlow-condensed-latin-700-normal.woff2')})}}
@font-face{{font-family:I;src:url(data:font/woff2;base64,{b64(FONT+'inter-latin-600-normal.woff2')})}}
html,body{{margin:0;width:{OW}px;height:{OH}px;overflow:hidden;background:radial-gradient(120% 70% at 50% 0%,#24306b 0%,#0d0f14 62%);font-family:I}}
.c{{position:absolute;left:0;right:0;top:{int(OH*0.045)}px;text-align:center;color:#fff}}
h1{{font-family:B;font-size:{int(OW*0.105)}px;line-height:.98;margin:0;letter-spacing:.5px}}
h1 span{{color:#7b90ff;display:block}}
.s{{position:absolute;left:50%;transform:translateX(-50%);top:{int(OH*0.215)}px;width:{int(OW*0.86)}px;border-radius:{int(OW*0.06)}px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 {max(3,OW//300)}px rgba(255,255,255,.12)}}
.s img{{display:block;width:100%}}"""
  async with async_playwright() as p:
    b=await p.chromium.launch();pg=await (await b.new_context(viewport={'width':OW,'height':OH})).new_page()
    os.makedirs('/tmp/as/final',exist_ok=True)
    for i,(k,l1,l2) in enumerate(CAPS,1):
      src=f'/tmp/as/{dev}_{k}.png'
      await pg.set_content(f"<style>{css}</style><div class=c><h1>{l1}<span>{l2}</span></h1></div><div class=s><img src='data:image/png;base64,{b64(src)}'></div>")
      await pg.wait_for_timeout(300);await pg.screenshot(path=f'/tmp/as/final/Trainvo {dev} {i}.png')
    await b.close()
asyncio.run(main())
