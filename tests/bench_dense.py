import asyncio, json, os, statistics, time
from playwright.async_api import async_playwright
URL=os.environ.get('CYRILINFO_URL','http://127.0.0.1:8866/CyrilInfo.html')
ROOT=os.path.dirname(os.path.abspath(__file__))
FIX=os.path.join(ROOT,'fixtures','dense_160.json')
W=os.environ.get('BENCH_WIDTH','1440'); H=os.environ.get('BENCH_HEIGHT','900'); MOBILE=os.environ.get('BENCH_MOBILE','0')=='1'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/local/bin/chromium'), args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':int(W),'height':int(H)}, device_scale_factor=2 if MOBILE else 1, is_mobile=MOBILE, has_touch=MOBILE)
        page = await ctx.new_page(); errs=[]
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1200)
        await page.evaluate('window.__cyrilPerf.prerenderIcons()')
        # import dense fixture and measure mount
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.set_input_files('#projectImportInput', FIX); await page.wait_for_timeout(500)
        await page.click('#confirmOkBtn')
        t0 = time.perf_counter()
        first_ms = all_ms = None
        while time.perf_counter()-t0 < 25:
            c = await page.evaluate("document.querySelectorAll('.node').length")
            now = (time.perf_counter()-t0)*1000
            if c > 0 and first_ms is None: first_ms = round(now,1)
            if c >= 160: all_ms = round(now,1); break
            await page.wait_for_timeout(25)
        # 等待 OS/容器/存储变体位图全部栅格化（160 个节点），再测平移帧率
        for _ in range(160):
            artn = await page.evaluate("document.querySelectorAll('.node-icon.art-pre').length")
            if artn >= 160: break
            await page.wait_for_timeout(100)
        await page.wait_for_timeout(400)
        counts = await page.evaluate("""() => ({
            nodes: document.querySelectorAll('.node').length, links: document.querySelectorAll('.link-group').length,
            nodeEls: document.querySelectorAll('.node *').length, linkEls: document.querySelectorAll('.link-group *').length,
            imgs: document.querySelectorAll('.node img').length, svgs: document.querySelectorAll('.node svg').length,
            icons: document.querySelectorAll('.node .node-icon > *').length,
            total: document.querySelectorAll('#app *').length
        })""")
        # find blank pan start point
        pt = await page.evaluate("""() => {
            const canvas = document.querySelector('#canvas');
            const bad = '.node,.zone,.link-group,.canvas-tools,.kpi-strip,.zoom-dock,.mobile-dock,.mode-banner,.toast,.empty-state,.drawer-backdrop,.legend,.canvas-hint';
            for (let y = 140; y < innerHeight - 90; y += 10) for (let x = 10; x < innerWidth - 10; x += 10) {
                const el = document.elementFromPoint(x, y);
                if (el && !el.closest(bad) && el.closest('#canvas') === canvas) return {x, y};
            }
            return null;
        }""")
        if not pt:
            print(json.dumps({'error':'no blank point','counts':counts}, ensure_ascii=False)); await browser.close(); return
        cdp = await ctx.new_cdp_session(page)
        await page.evaluate("""() => { window.__frames=[]; let last=performance.now(); window.__running=true; function f(t){ if(!window.__running) return; window.__frames.push(t-last); last=t; requestAnimationFrame(f);} requestAnimationFrame(f); }""")
        x0,y0 = pt['x'], pt['y']; dx = -90 if x0 > 160 else 90; dy = -70 if y0 > 300 else 70
        # clamp inside screen
        x1 = max(8, min(int(W)-8, x0+dx)); y1 = max(140, min(int(H)-110, y0+dy))
        await cdp.send('Input.dispatchMouseEvent', {'type':'mousePressed','x':x0,'y':y0,'button':'left','buttons':1,'clickCount':1})
        steps=90
        for i in range(1,steps+1):
            x=x0+(x1-x0)*i/steps; y=y0+(y1-y0)*i/steps
            await cdp.send('Input.dispatchMouseEvent', {'type':'mouseMoved','x':x,'y':y,'button':'left','buttons':1})
            await asyncio.sleep(0.016)
        await cdp.send('Input.dispatchMouseEvent', {'type':'mouseReleased','x':x1,'y':y1,'button':'left','buttons':0,'clickCount':1})
        await page.wait_for_timeout(350)
        frames = await page.evaluate("() => { window.__running=false; return window.__frames; }")
        dur=sum(frames); fps=len(frames)/(dur/1000) if dur else 0
        long=[f for f in frames if f>33.4]; very=[f for f in frames if f>50]
        res={'viewport':f'{W}x{H}','start_pt':pt,'first_node_ms':first_ms,'all_nodes_ms':all_ms,'counts':counts,
             'frames':len(frames),'duration_ms':round(dur,1),'avg_fps':round(fps,1),'avg_frame_ms':round(statistics.mean(frames),2),
             'p95_ms':round(sorted(frames)[int(len(frames)*0.95)],2),'max_ms':round(max(frames),1),'long_frames_gt33ms':len(long),'severe_gt50ms':len(very),'pageerrors':errs}
        print(json.dumps(res, ensure_ascii=False))
        await browser.close()
asyncio.run(main())
