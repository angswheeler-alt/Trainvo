import asyncio
from playwright.async_api import async_playwright
W=open('/tmp/xt/w.txt').read();MOCK=open('/tmp/sbt/mock.js').read()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();errs=[];ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2)
    async def page():
      pg=await ctx.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'));await pg.route('**/fonts.g*/**',lambda r:r.abort())
      await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(300);return pg
    pg=await page()
    # owner signup (first user = admin in mock)
    await pg.click('[data-a=authTab][data-k=trainer]');await pg.click('[data-a=authMode]');await pg.fill('#ac','X');await pg.fill('#an','Sam Ang');await pg.fill('#ae','s@x.com');await pg.fill('#ap','secret1');await pg.click('form .btn.pri');await pg.wait_for_timeout(500)
    print('home tabs:',await pg.locator('.tabs button').all_inner_texts())
    # Me tab
    await pg.click('[data-a=htab][data-k=me]');await pg.click('[data-a=meSetup]');await pg.wait_for_timeout(200)
    await pg.click('[data-a=meEdit][data-k=program]');await (pg.click('[data-a=addMenu]') if await pg.locator('[data-a=addMenu]').count() else asyncio.sleep(0));await pg.click('.sheet [data-a=import], main [data-a=import]');await pg.fill('[data-f=itext]',W);await pg.click('[data-a=iParse]');await pg.wait_for_timeout(150);(await pg.click('.sheet [data-a=mOk]')) if await pg.locator('.sheet [data-a=mOk]').count() else None;await pg.click('[data-a=iSave]');await pg.wait_for_timeout(200)
    print('self header:',await pg.locator('.top .ghost').inner_text(),'| client access btn:',await pg.locator('[data-a=tSend]').count())
    await pg.click('[data-a=meBack]');print('me view has workouts:',await pg.locator('main .day').count())
    await pg.click('main [data-a=start] >> nth=0');await pg.click('[data-a=chk][data-i="0"][data-j="0"]');await pg.click('[data-a=finish]');await pg.click('[data-a=mOk]');await pg.wait_for_timeout(300)
    if await pg.locator('.sheet h3:has-text("changed")').count(): await pg.click('[data-a=mClose]')
    await pg.click('.sheet [data-a=mClose]');print('after finish view:',await pg.locator('h1').inner_text())
    await pg.click('[data-a=mTab][data-k=food]');await pg.click('[data-a=nAdd]');await pg.fill('#nq','banana');await pg.click('#nres [data-a=nPickFood] >> nth=0');await pg.click('.sheet .btn.pri');await pg.wait_for_timeout(700)
    print('me food:',await pg.locator('.fitem b').all_inner_texts())
    await pg.click('[data-a=htab][data-k=clients]');print('client list empty state:',(await pg.locator('body').inner_text())[:60].replace('\n',' | '))
    # real client
    await pg.click('[data-a=newClient]');await pg.fill('#cfn','Test Client');await pg.click('.sheet .btn.pri');await pg.wait_for_timeout(1000)
    await pg.wait_for_timeout(300);await pg.click('[data-a=cOpts]');await pg.wait_for_timeout(150);await pg.click('.sheet [data-a=tSend]');await pg.wait_for_timeout(200)
    imsg=await pg.input_value('#msgbox');scode=(imsg.split('setup code: ')+['',''])[1].split(',')[0] if 'setup code: ' in imsg else '';print('setup code in invite:',scode);await pg.click('.sheet [data-a=mClose]')
    # QR join attempt by a client who is already on the list
    await pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('__mockdb'));Object.values(d.trainers).forEach(t=>t.join_code='QRTEST1');localStorage.setItem('__mockdb',JSON.stringify(d))})()");await pg.reload();await pg.wait_for_timeout(600)
    if await pg.locator('[data-a=home]').count(): await pg.click('[data-a=home]')
    await pg.click('[data-a=acct]');await pg.click('[data-a=tOut]');await pg.wait_for_timeout(500)
    await pg.evaluate("window.__n=0;")
    await pg.click('[data-a=authTab][data-k=client]');await pg.click('[data-a=joinCodeOpen]');await pg.fill('#ajc','QRTEST1');await pg.click('button:has-text("Join with this code")');await pg.wait_for_timeout(300)
    print('join screen:',(await pg.locator('body').inner_text())[:300].replace('\n',' | '));await pg.screenshot(path='/tmp/shots/jx.png')
    await pg.fill('#jf','Test');await pg.fill('#jl','Client')
    btn=pg.locator('form .btn.pri')
    await btn.click();await pg.wait_for_timeout(500)
    print('after QR join -> code box:',await pg.locator('#acode').count(),'| name kept:',await pg.input_value('#af'),await pg.input_value('#al'))
    print('message:',(await pg.locator('body').inner_text())[:400].replace('\n',' | '))
    await pg.fill('#acode',scode);await pg.click('form .btn.pri');await pg.wait_for_timeout(500)
    print('pin screen:',await pg.locator('h1').inner_text())
    print('errors',errs);await b.close()
asyncio.run(main())
