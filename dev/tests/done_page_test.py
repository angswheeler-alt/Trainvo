import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();pg=await (await b.new_context(viewport={'width':390,'height':844},color_scheme='dark')).new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('http://app.test/**',lambda r:r.fulfill(path='/home/claude/repbook/'+r.request.url.split('app.test/')[1].split('#')[0].split('?')[0]))
    for h in ['wear=ok&provider=whoop','wear=cancelled','paid=ok','sub=cancel','pay=linked','']:
      await pg.goto('http://app.test/done.html#'+h);await pg.reload();await pg.wait_for_timeout(200)
      print(repr(h),'->',await pg.locator('h1').inner_text(),'|',await pg.locator('#m').inner_text())
    await pg.goto('http://app.test/done.html#wear=ok&provider=whoop');await pg.reload();await pg.wait_for_timeout(300);await pg.screenshot(path='/tmp/shots/done.png')
    print('errors',errs);await b.close()
asyncio.run(main())
