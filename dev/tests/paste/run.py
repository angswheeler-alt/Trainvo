import asyncio,json,sys
import os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from corpus import C
from playwright.async_api import async_playwright
MOCK=open('/tmp/sbt/mock.js').read()
only=sys.argv[1:] 
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch();pg=await b.new_page()
    await pg.route('**/supabase.js',lambda r:r.fulfill(body=MOCK,content_type='application/javascript'))
    await pg.route('http://app.test/',lambda r:r.fulfill(path='/home/claude/repbook/index.html',content_type='text/html'));await pg.goto('http://app.test/');await pg.wait_for_timeout(300)
    out={}
    for k,t in C.items():
      if only and k not in only: continue
      try:
        d=await pg.evaluate('''t=>parse(t).map(d=>({n:d.name,w:(d.warmup||[]).map(x=>x.name+(x.dose?"|"+x.dose:"")),c:(d.cooldown||[]).map(x=>x.name+(x.dose?"|"+x.dose:"")),x:d.exercises.map(e=>[e.name,e.type[0],e.sets.length,e.sets.map(s=>(s.w||"")+"x"+(s.r||s.t||s.d||"")).join(","),e.notes||"",e.ss?"SS":"",e.rest?"rest"+e.rest:"",figOf(e.name)?"":"NOFIG"])}))''',t)
      except Exception as e: d=str(e)[:200]
      out[k]=d
      print('=====',k)
      if isinstance(d,str): print('  ERR',d);continue
      for day in d:
        print(' DAY',day['n'], ('W:'+str(day['w'])) if day['w'] else '', ('C:'+str(day['c'])) if day['c'] else '')
        for x in day['x']: print('   ',x)
    json.dump(out,open('/tmp/paste_out.json','w'),indent=1)
    await b.close()
asyncio.run(m())
