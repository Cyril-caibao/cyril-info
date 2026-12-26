import asyncio, json, os
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots')
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx=await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page=await ctx.new_page(); errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        step='load'
        try:
            await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2800)
            print('nodes:', await page.locator('.node').count(), '| zoom:', await page.locator('#zoomValue').inner_text())
            m=await page.evaluate("""() => {
              const r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {l:b.left,t:b.top,r:b.right,b:b.bottom,w:b.width,h:b.height};};
              return {sw:document.documentElement.scrollWidth, cw:innerWidth, kpi:r('#kpiStrip'), tools:r('#canvasTools'), dock:r('.mobile-dock'), canvas:r('#canvas'), boot:!document.querySelector('#bootOverlay')};
            }""")
            print(m)
            k,t=m['kpi'],m['tools']
            overlap = not (k['r']<=t['l'] or t['r']<=k['l'] or k['b']<=t['t'] or t['b']<=k['t'])
            print('kpi/tools overlap:', overlap)
            assert not overlap and m['sw'] <= m['cw'] and m['canvas']['w'] > 300 and m['boot']
            await page.screenshot(path=f'{OUT}/m1_initial.png')
            step='library drawer'
            await page.tap('#mobileLibBtn'); await page.wait_for_timeout(400)
            assert await page.locator('#library.open').count() == 1 and await page.locator('#drawerBackdrop.show').count() == 1
            await page.screenshot(path=f'{OUT}/m2_library.png')
            await page.tap('#drawerBackdrop', position={'x':370,'y':400}); await page.wait_for_timeout(350)
            assert await page.locator('#library.open').count() == 0
            step='monitor drawer'
            await page.tap('#mobileMonitorBtn'); await page.wait_for_timeout(400)
            assert await page.locator('#inspector.open').count() == 1
            await page.screenshot(path=f'{OUT}/m3_monitor.png')
            await page.tap('#inspector [data-action="close-insp"]'); await page.wait_for_timeout(350)
            assert await page.locator('#inspector.open').count() == 0
            step='add from library'
            await page.tap('#mobileLibBtn'); await page.wait_for_timeout(350)
            await page.locator('.lib-card[data-lib-key="router"]').tap(); await page.wait_for_timeout(700)
            print('after add lib:', await page.locator('.node').count(), '| lib open', await page.locator('#library.open').count(), '| insp open', await page.locator('#inspector.open').count(), '| selected', await page.locator('.node.selected').count())
            assert await page.locator('.node').count() == 14 and await page.locator('#library.open').count() == 0 and await page.locator('#inspector.open').count() == 0 and await page.locator('.node.selected').count() == 1
            await page.locator('.node', has_text='路由器-01').tap(); await page.wait_for_timeout(500)
            assert await page.locator('#inspector.open').count() == 1
            await page.tap('#inspector [data-action="close-insp"]'); await page.wait_for_timeout(350)
            assert await page.locator('.node.selected').count() == 0
            step='node drawer'
            webnode = page.locator('.node', has_text='Web 网关 WEB-01')
            await webnode.tap(); await page.wait_for_timeout(500)
            # v1.3.4：单点图标只聚焦高亮（移动端不弹抽屉），再点同一个已聚焦图标才展开详情
            assert await page.locator('.node.selected').count() == 1 and await page.locator('#inspector.open').count() == 0
            await webnode.tap(); await page.wait_for_timeout(500)
            assert await page.locator('#inspector.open').count() == 1
            await page.screenshot(path=f'{OUT}/m4_node.png')
            step='mobile report'
            await page.tap('[data-action="node-report"]'); await page.wait_for_selector('#reportModal:not([hidden])'); await page.wait_for_timeout(700)
            rm=await page.evaluate("""() => { const b=document.querySelector('#reportModal .report-modal').getBoundingClientRect(); const pi=document.querySelector('#reportPreview'); return {mt:b.top, mb:b.bottom, mw:b.width, sw:document.documentElement.scrollWidth, cw:innerWidth, prevClient:pi.clientWidth, prevScroll:pi.scrollWidth, paperW:document.querySelector('#reportPaperWrap .report-paper').getBoundingClientRect().width}; }""")
            print('report modal:', rm)
            assert rm['sw'] <= rm['cw'] and rm['mw'] <= 390 and rm['mb'] <= 845
            await page.screenshot(path=f'{OUT}/m5_report.png')
            await page.tap('#reportModal [data-close-modal="reportModal"]'); await page.wait_for_selector('#reportModal', state='hidden'); await page.wait_for_timeout(250)
            step='drawer back'
            await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
            print('after esc1: insp open', await page.locator('#inspector.open').count(), 'selected', await page.locator('.node.selected').count())
            assert await page.locator('#inspector.open').count() == 0
            await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
            print('after esc2: insp open', await page.locator('#inspector.open').count(), 'selected', await page.locator('.node.selected').count())
            assert await page.locator('.node.selected').count() == 0
            print('MOBILE OK')
        except Exception as e:
            print('MOBILE FAILED at', step, repr(e))
            try: await page.screenshot(path=f'{OUT}/mobile_fail.png')
            except Exception: pass
            raise
        finally:
            print('ERRORS', json.dumps(errs, ensure_ascii=False))
            await b.close()
asyncio.run(main())
