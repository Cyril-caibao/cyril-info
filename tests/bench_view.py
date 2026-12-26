import asyncio, json, os, sys, statistics, time
from playwright.async_api import async_playwright
URL=os.environ.get('CYRILINFO_URL','http://127.0.0.1:8866/CyrilInfo.html')
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'test_logs')
async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/local/bin/chromium'), args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2200)
        # mobile project menu -> classic
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.click('[data-template="classic"]'); await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(1100)
        cdp = await ctx.new_cdp_session(page)
        await page.evaluate("""() => { window.__frames=[]; let last=performance.now(); window.__running=true; function f(t){ if(!window.__running) return; window.__frames.push(t-last); last=t; requestAnimationFrame(f);} requestAnimationFrame(f); }""")
        # drag canvas background from lower empty region (avoid zones): pan across
        x0,y0=190,740; x1,y1=90,650
        await cdp.send('Input.dispatchMouseEvent', {'type':'mousePressed','x':x0,'y':y0,'button':'left','buttons':1,'clickCount':1})
        steps=90
        for i in range(1,steps+1):
            x=x0+(x1-x0)*i/steps; y=y0+(y1-y0)*i/steps
            await cdp.send('Input.dispatchMouseEvent', {'type':'mouseMoved','x':x,'y':y,'button':'left','buttons':1})
            await asyncio.sleep(0.016)
        await cdp.send('Input.dispatchMouseEvent', {'type':'mouseReleased','x':x1,'y':y1,'button':'left','buttons':0,'clickCount':1})
        await page.wait_for_timeout(250)
        frames = await page.evaluate("() => { window.__running=false; return window.__frames; }")
        dur=sum(frames); fps=len(frames)/(dur/1000) if dur else 0
        long=[f for f in frames if f>33.4]; very=[f for f in frames if f>50]
        res={'template':'classic','viewport':'390x844@2x','frames':len(frames),'duration_ms':round(dur,1),'avg_fps':round(fps,1),'avg_frame_ms':round(statistics.mean(frames),2),'p95_ms':round(sorted(frames)[int(len(frames)*0.95)],2),'max_ms':round(max(frames),1),'long_frames_gt33ms':len(long),'severe_gt50ms':len(very)}
        print(json.dumps(res, ensure_ascii=False))
        await browser.close()
asyncio.run(main())
