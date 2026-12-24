import asyncio
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();errs=[]
    for W,H,tag in [(390,844,'phone'),(820,1180,'tablet'),(1280,860,'desk')]:
      pg=await (await b.new_context(viewport={'width':W,'height':H})).new_page()
      pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
      await pg.route('http://app.test/fonts/*',lambda r:r.fulfill(path='/home/claude/repbook/fonts/'+r.request.url.rsplit('/',1)[1],content_type='font/woff2'))
      await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(300)
      await pg.click('[data-a=authTab][data-k=trainer]');await pg.click('[data-a=demoGo]');await pg.wait_for_timeout(300)
      await pg.screenshot(path=f'/tmp/shots/D_{tag}.png')
      if tag!='phone': await pg.close();continue
      print('tiles:',[t.replace('\n',' | ') for t in await pg.locator('.ovt').all_inner_texts()])
      print('next:',await pg.locator('.ovnext').all_inner_texts())
      for a in ['ovQuiet','ovPkg','ovMoney']:
        await pg.click(f'[data-a={a}]');await pg.wait_for_timeout(200);await pg.screenshot(path=f'/tmp/shots/D_{a}.png')
        print(a,':',(await pg.locator('.sheet').inner_text()).replace('\n',' | ')[:300]);await pg.click('.sheet [data-a=mClose]');await pg.wait_for_timeout(150)
      # add a paid package to first client and check money tile
      await pg.click('.cc >> nth=0');await pg.click('[data-a=tab][data-k=program]');await pg.wait_for_timeout(150)
      await pg.click('[data-a=pkgAdd] >> nth=0');await pg.fill('#pkn','10');await pg.fill('#pkamt','$750');await pg.click('.sheet button.pri');await pg.wait_for_timeout(200)
      await pg.evaluate("history.back()") if False else None
      await pg.evaluate("go('home')");await pg.wait_for_timeout(200)
      print('after pkg:',[t.replace('\n',' | ') for t in await pg.locator('.ovt').all_inner_texts()])
      await pg.click('[data-a=ovMoney]');await pg.wait_for_timeout(150);print('money sheet:',(await pg.locator('.sheet').inner_text()).replace('\n',' | ')[:300]);await pg.click('.sheet [data-a=mClose]')
      await pg.click('[data-a=ovPkg]');await pg.click('.sheet [data-a=ovOpen] >> nth=0');await pg.wait_for_timeout(200);print('opened view:',await pg.evaluate("document.body.dataset.view"),await pg.locator('.tabs .on').all_inner_texts())
      await pg.evaluate("go('home')");await pg.click('[data-a=ovWeek]');await pg.wait_for_timeout(150);print('week tab:',await pg.locator('header h1').inner_text())
      await pg.close()
    print('errors',errs);await b.close()
asyncio.run(main())
