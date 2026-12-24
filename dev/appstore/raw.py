import asyncio,sys
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
W,H,SC,TAG=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
HIDE='.demobar,.welcome,.tip,.toast,.sync{display:none!important}'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport={'width':W,'height':H},device_scale_factor=SC,color_scheme='dark')
    pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.add_init_script("(()=>{const n=Date.now.bind(Date);window.__off=0;Date.now=()=>n()+window.__off})()")
    await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
    await pg.route('http://app.test/fonts/*',lambda r:r.fulfill(path='/home/claude/repbook/fonts/'+r.request.url.rsplit('/',1)[1],content_type='font/woff2'))
    await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(500)
    await pg.evaluate("localStorage.setItem('trainvo.welcome.trainer','1');localStorage.setItem('trainvo.wn','9999')")
    await pg.click('[data-a=authTab][data-k=trainer]');await pg.click('[data-a=demoGo]');await pg.wait_for_timeout(600)
    async def shot(n):
      await pg.add_style_tag(content=HIDE);await pg.wait_for_timeout(400);await pg.screenshot(path=f'/tmp/as/{TAG}_{n}.png')
    await shot('1_clients')
    await pg.click('.cc >> nth=0');await pg.wait_for_timeout(400);await shot('2_program')
    tabs=await pg.locator('[data-a=tab]').evaluate_all("e=>e.map(x=>x.dataset.k)");print('tabs',tabs)
    await pg.click('[data-a=tab][data-k=progress]');await pg.wait_for_timeout(500);await shot('4_progress')
    if 'food' in tabs:
      await pg.click('[data-a=tab][data-k=food]');await pg.wait_for_timeout(500);await shot('5_nutrition')
    await pg.click('[data-a=tab][data-k=program]');await pg.wait_for_timeout(300)
    await pg.click('[data-a=start] >> nth=0');await pg.wait_for_timeout(500)
    for i in range(3):
      c=pg.locator('[data-a=chk]').nth(i)
      if await c.count(): await c.click();await pg.wait_for_timeout(200)
    await pg.evaluate('window.__off=(23*60+17)*1000');await pg.wait_for_timeout(1200)
    await pg.evaluate("window.scrollTo(0,0)");await shot('3_workout')
    h=pg.locator('[data-a=how] >> nth=0')
    if await h.count()==0: h=pg.locator('button:has-text("How to") >> nth=0')
    await h.click();await pg.wait_for_timeout(900);await shot('6_howto')
    print('errors',errs);await b.close()
asyncio.run(main())
