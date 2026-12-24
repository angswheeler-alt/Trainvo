import asyncio
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();errs=[]
    for W,H,tag,cs in [(390,844,'phone','dark'),(1280,860,'desk','dark'),(1280,860,'desklight','light')]:
      pg=await (await b.new_context(viewport={'width':W,'height':H},color_scheme=cs)).new_page()
      pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
      await pg.route('http://app.test/fonts/*',lambda r:r.fulfill(path='/home/claude/repbook/fonts/'+r.request.url.rsplit('/',1)[1],content_type='font/woff2'))
      await pg.route('http://app.test/img/*',lambda r:r.fulfill(path='/home/claude/repbook/img/'+r.request.url.rsplit('/',1)[1],content_type='image/webp'))
      await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(500)
      await pg.evaluate("document.querySelectorAll('img[loading]').forEach(i=>i.loading='eager')");await pg.wait_for_timeout(500);await pg.screenshot(path=f'/tmp/shots/LP_{tag}.png',full_page=True)
      if tag=='desk':
        await pg.click('.lphero [data-a=demoGo]');await pg.wait_for_timeout(400);print('demo opened:',await pg.locator('header h1').first.inner_text())
      await pg.close()
    # installed app: no homepage
    pg=await (await b.new_context(viewport={'width':390,'height':844})).new_page()
    await pg.add_init_script("window.matchMedia=q=>({matches:q.includes('standalone'),addEventListener(){},removeEventListener(){}})")
    await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
    await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(400)
    print('installed app shows homepage:',await pg.locator('.lp').count())
    print('errors',errs);await b.close()
asyncio.run(main())
