import asyncio,sys
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
tag=sys.argv[1] if len(sys.argv)>1 else 'before'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();errs=[]
    for W,H,dev in [(390,844,'phone'),(1280,860,'desk')]:
      pg=await (await b.new_context(viewport={'width':W,'height':H})).new_page()
      pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
      await pg.route('http://app.test/fonts/*',lambda r:r.fulfill(path='/home/claude/repbook/fonts/'+r.request.url.rsplit('/',1)[1],content_type='font/woff2'))
      await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(300)
      await pg.evaluate("localStorage.setItem('trainvo.welcome.trainer','1')")
      await pg.click('[data-a=authTab][data-k=trainer]');await pg.click('[data-a=demoGo]');await pg.wait_for_timeout(300)
      await pg.add_style_tag(content='.demobar,.welcome{display:none!important}')
      await pg.screenshot(path=f'/tmp/shots/C_{tag}_{dev}.png',full_page=(dev=='phone'))
      if dev=='phone':
        h=await pg.evaluate("[...document.querySelectorAll('main.wrap > *')].map(e=>e.className+':'+e.offsetHeight).join(' | ')");print(h)
        if await pg.locator('[data-a=attMore]').count():
          await pg.click('[data-a=attMore]');await pg.wait_for_timeout(150);print('after more rows:',await pg.locator('.attr').count())
      await pg.close()
    print('errors',errs);await b.close()
asyncio.run(main())
