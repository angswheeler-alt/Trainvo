import asyncio
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();pg=await (await b.new_context(viewport={'width':390,'height':844})).new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
    await pg.route('http://app.test/fonts/*',lambda r:r.fulfill(path='/home/claude/repbook/fonts/'+r.request.url.rsplit('/',1)[1],content_type='font/woff2'))
    await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(300)
    await pg.click('[data-a=authTab][data-k=trainer]');await pg.click('.lphero [data-a=demoGo]');await pg.wait_for_timeout(500)
    await pg.click('.cc >> nth=0');await pg.wait_for_timeout(300)
    hist=await pg.locator('.pvx b, .exn, .xn').all_inner_texts()
    await pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.a='import';b.id='tmpimp';document.querySelector('main').appendChild(b)})()");await pg.click('#tmpimp');await pg.wait_for_timeout(200)
    await pg.fill('textarea[data-f=itext]','New Block\nGoblet Squat 3x10 @ 30\nPush-Up 3x12\nRomanian Deadlift 3 x 8, 95\nLat Pulldown 3x12 @ 70\nZercher Squat 3x5 @ 95')
    await pg.click('[data-a=iParse]');await pg.wait_for_timeout(300)
    print('carry card:',(await pg.locator('.pvcarry').all_inner_texts()))
    print('rows:',[t.replace('\n',' | ') for t in await pg.locator('.pvx').all_inner_texts()])
    if await pg.locator('[data-a=iLast]').count():
      await pg.click('[data-a=iLast] >> nth=0');await pg.wait_for_timeout(150)
      print('after use last:',(await pg.locator('.pvx').first.inner_text()).replace('\n',' | '))
      await pg.click('[data-a=iLast] >> nth=0');await pg.wait_for_timeout(150)
      print('after undo:',(await pg.locator('.pvx').first.inner_text()).replace('\n',' | '))
      await pg.click('[data-a=iLastAll][data-k="1"]');await pg.wait_for_timeout(150)
      await pg.screenshot(path='/tmp/shots/carry.png',full_page=True)
      await pg.click('[data-a=iSave]');await pg.wait_for_timeout(300)
      print('saved view:',(await pg.locator('body').inner_text())[:200].replace('\n',' | '))
    print('errors',errs);await b.close()
asyncio.run(main())
