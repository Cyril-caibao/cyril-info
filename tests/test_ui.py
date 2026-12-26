import asyncio, json, sys, os
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots')
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load')
        await page.wait_for_timeout(2600)
        info = await page.evaluate('''() => ({
          title: document.title,
          boot: !!document.querySelector('#bootOverlay'),
          nodes: document.querySelectorAll('.node').length,
          links: document.querySelectorAll('.link-group').length,
          monitor: !!document.querySelector('#monTotal'),
          kpiTotal: document.querySelector('#kpiTotal')?.textContent,
          kpiLinks: document.querySelector('#kpiLinks')?.textContent,
          monTotal: document.querySelector('#monTotal')?.textContent,
          alerts: document.querySelectorAll('.alert-item').length,
          transform: document.querySelector('#world')?.style.transform,
          zoom: document.querySelector('#zoomValue')?.textContent
        })''')
        print('INFO', json.dumps(info, ensure_ascii=False))
        print('ERRORS', json.dumps(errs, ensure_ascii=False, indent=1))
        await page.screenshot(path=f'{OUT}/desktop_initial.png')
        # mobile
        mctx = await browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mpage = await mctx.new_page()
        merrs=[]
        mpage.on('console', lambda m: merrs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        mpage.on('pageerror', lambda e: merrs.append(f'[pageerror] {e}'))
        await mpage.goto(URL, wait_until='load')
        await mpage.wait_for_timeout(2600)
        minfo = await mpage.evaluate('''() => ({
          w: innerWidth, h: innerHeight, nodes: document.querySelectorAll('.node').length,
          kpiTotal: document.querySelector('#kpiTotal')?.textContent, zoom: document.querySelector('#zoomValue')?.textContent,
          transform: document.querySelector('#world')?.style.transform,
          bodyScrollW: document.body.scrollWidth, docScrollW: document.documentElement.scrollWidth
        })''')
        print('MINFO', json.dumps(minfo, ensure_ascii=False))
        print('MERRORS', json.dumps(merrs, ensure_ascii=False, indent=1))
        await mpage.screenshot(path=f'{OUT}/mobile_initial.png')
        await browser.close()
asyncio.run(main())
