import asyncio, json, os
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
ROOT=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(ROOT,'shots')
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error',) else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load')
        await page.wait_for_timeout(2200)
        print('initial nodes', await page.locator('.node').count(), 'zones', await page.locator('.zone').count())
        assert await page.locator('.node').count() == 13

        # classic template
        await page.click('#projectBtn')
        await page.wait_for_timeout(150)
        await page.click('[data-template="classic"]')
        await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn')
        await page.wait_for_timeout(900)
        n = await page.locator('.node').count(); z = await page.locator('.zone').count(); links = await page.locator('.link-group').count()
        print('classic:', n, 'nodes', z, 'zones', links, 'links')
        assert n == 18 and z == 6 and links == 20, (n,z,links)
        badges = await page.locator('.node-badge').count()
        classic_nodes = await page.locator('.node.style-classic').count()
        classic_lib = await page.locator('.lib-card.classic').count()
        print('badges', badges, 'classic nodes', classic_nodes, 'classic lib', classic_lib)
        assert badges >= 15 and classic_nodes == 18 and classic_lib == 39
        await page.screenshot(path=f'{OUT}/v11_classic_desktop.png')

        # select a device with OS（v1.3.4：首次点击聚焦，再点一次展开详情）
        fw = page.locator('.node', has_text='边界防火墙').first
        await fw.click()
        await page.wait_for_timeout(350)
        assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
        await fw.click()
        await page.wait_for_timeout(350)
        print('ins title', await page.locator('#nitName').inner_text())
        osv = await page.input_value('#npOs'); priv = await page.input_value('#npPriv')
        cands = await page.locator('.kb-cand').count()
        print('selected os=', osv, 'priv=', priv, 'cands=', cands, 'profile card=', await page.locator('.os-card:not(.empty)').count())
        assert osv and cands > 0
        before = await page.locator('.insp-tab[data-insp-tab="vuln"] .tab-count').inner_text()
        await page.locator('.kb-cand .kb-add-btn').first.click()
        await page.wait_for_timeout(450)
        after = await page.locator('.insp-tab[data-insp-tab="vuln"] .tab-count').inner_text()
        added_btn = await page.locator('.kb-cand .kb-add-btn:disabled').count()
        print('finding count', before, '->', after, 'added buttons', added_btn)
        assert int(after) == int(before) + 1
        await page.screenshot(path=f'{OUT}/v11_os_match_panel.png')

        # change privilege -> match panel rerenders
        await page.select_option('#npPriv', 'admin')
        await page.wait_for_timeout(300)
        assert await page.input_value('#npPriv') == 'admin'

        # add dmz zone chip
        await page.click('#zoneChips [data-add-zone="dmz"]')
        await page.wait_for_timeout(500)
        print('zones after add', await page.locator('.zone').count(), 'zone insp', await page.locator('.zone-insp-head').count())
        assert await page.locator('.zone').count() == 7
        assert await page.locator('.zone.selected').count() == 1
        await page.screenshot(path=f'{OUT}/v11_zone_added.png')
        # drag new zone header
        sel = page.locator('.zone.selected .zone-head')
        box = await sel.bounding_box()
        await page.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2)
        await page.mouse.down(); await page.mouse.move(box['x']+box['width']/2-80, box['y']+box['height']/2-50, steps=6); await page.mouse.up()
        await page.wait_for_timeout(300)
        zb = await page.locator('.zone.selected').bounding_box()
        print('zone moved to', round(zb['x']), round(zb['y']))
        # resize via handle (dispatch synthetic pointer events so overlapping nodes don't intercept hit-testing)
        await page.evaluate('''() => {
          const h = document.querySelector('.zone.selected .zone-resize');
          const layer = document.querySelector('#zonesLayer');
          const r = h.getBoundingClientRect();
          const cx = r.x + r.width/2, cy = r.y + r.height/2;
          const mk = (type, x, y) => new PointerEvent(type, {bubbles:true, cancelable:true, pointerId: 71, pointerType:'mouse', button: 0, buttons: 1, clientX:x, clientY:y});
          h.dispatchEvent(mk('pointerdown', cx, cy));
          layer.dispatchEvent(mk('pointermove', cx + 70, cy + 50));
          layer.dispatchEvent(mk('pointerup', cx + 70, cy + 50));
        }''')
        await page.wait_for_timeout(350)
        zb2 = await page.locator('.zone.selected').bounding_box()
        print('zone resized', round(zb['width']), 'x', round(zb['height']), '->', round(zb2['width']), 'x', round(zb2['height']))
        assert zb2['width'] > zb['width'] + 20
        # edit zone name
        await page.fill('#zoneNameInput', 'DMZ 对外业务区')
        await page.wait_for_timeout(200)
        await page.locator('#zoneNameInput').blur()
        await page.wait_for_timeout(250)
        assert 'DMZ 对外业务区' in await page.locator('.zone.selected .zone-name').inner_text()
        # delete added zone via inspector button then confirm
        await page.click('[data-action="delete-zone"]')
        await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn')
        await page.wait_for_timeout(400)
        print('zones after delete', await page.locator('.zone').count())
        assert await page.locator('.zone').count() == 6

        # blank canvas
        await page.click('#blankCanvasBtn')
        await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn')
        await page.wait_for_timeout(700)
        print('blank:', await page.locator('.node').count(), 'nodes', await page.locator('.zone').count(), 'zones', 'empty visible', await page.locator('.empty-state').is_visible())
        assert await page.locator('.node').count() == 0 and await page.locator('.zone').count() == 0
        assert await page.locator('.empty-state').is_visible()
        await page.screenshot(path=f'{OUT}/v11_blank_canvas.png')

        # add zone + nodes + switch classic
        await page.click('#zoneChips [data-add-zone="intranet"]')
        await page.wait_for_timeout(350)
        await page.click('#libStyleSwitch [data-lib-style="classic"]')
        await page.wait_for_timeout(300)
        print('lib classic cards', await page.locator('.lib-card.classic').count(), 'motion row visible', await page.locator('#libMotionRow').is_visible())
        assert await page.locator('.lib-card.classic').count() == 39
        assert await page.locator('#libMotionRow').is_visible()
        await page.locator('#libMotionSwitch [data-lib-motion="dynamic"]').click()
        await page.wait_for_timeout(250)
        # add first two classic cards via their add button
        for i in range(2):
            card = page.locator('.lib-card.classic').nth(i)
            await card.hover()
            await card.locator('.lib-add').click()
            await page.wait_for_timeout(350)
        print('blank nodes', await page.locator('.node').count(), 'classic nodes', await page.locator('.node.style-classic').count(), 'badges', await page.locator('.node-badge').count())
        assert await page.locator('.node').count() == 2 and await page.locator('.node.style-classic').count() == 2
        assert await page.locator('.node-badge').count() >= 2
        await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/v11_blank_with_zone_nodes.png')

        # reload -> persistence check
        await page.wait_for_timeout(600)
        await page.reload(wait_until='load'); await page.wait_for_timeout(2200)
        print('after reload nodes', await page.locator('.node').count(), 'zones', await page.locator('.zone').count(), 'classic nodes', await page.locator('.node.style-classic').count())
        assert await page.locator('.node').count() == 2 and await page.locator('.zone').count() == 1 and await page.locator('.node.style-classic').count() == 2
        await page.screenshot(path=f'{OUT}/v11_reload_persist.png')
        print('desktop errors:', [e for e in errs if 'favicon' not in e])
        await ctx.close()

        # mobile context
        ctx2 = await browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = await ctx2.new_page()
        merrs=[]
        mp.on('console', lambda m: merrs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        mp.on('pageerror', lambda e: merrs.append(f'[pageerror] {e}'))
        await mp.goto(URL, wait_until='load'); await mp.wait_for_timeout(2200)
        ov = await mp.evaluate('({sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth})')
        print('mobile initial overflow', ov)
        await mp.screenshot(path=f'{OUT}/v11_mobile_initial.png')
        # open project menu and classic template
        await mp.click('#projectBtn'); await mp.wait_for_timeout(200)
        pm = await mp.locator('#projectMenu').bounding_box()
        print('mobile project menu box', pm)
        await mp.click('[data-template="classic"]'); await mp.wait_for_timeout(300)
        if await mp.locator('#confirmModal:not([hidden])').count():
            await mp.click('#confirmOkBtn')
        await mp.wait_for_timeout(900)
        ov2 = await mp.evaluate('({sw: document.documentElement.scrollWidth, iw: window.innerWidth})')
        print('mobile classic overflow', ov2, 'nodes', await mp.locator('.node').count(), 'zones', await mp.locator('.zone').count())
        await mp.screenshot(path=f'{OUT}/v11_mobile_classic.png')
        # click a node: 首次点击只聚焦，再点一次才展开详情抽屉
        fw_m = mp.locator('.node', has_text='边界防火墙').first
        await fw_m.click(); await mp.wait_for_timeout(450)
        assert await mp.locator('.node.selected').count() == 1 and await mp.locator('#inspector.open').count() == 0
        await fw_m.click(); await mp.wait_for_timeout(500)
        assert await mp.locator('#inspector.open').count() == 1
        iov = await mp.evaluate('''() => { const i=document.querySelector('#inspector'); return {sw: i.scrollWidth, cw: i.clientWidth, open: i.classList.contains('open'), kb: document.querySelectorAll('.kb-cand').length, os: document.querySelector('#npOs') ? document.querySelector('#npOs').value : null}; }''')
        print('mobile inspector', iov)
        await mp.screenshot(path=f'{OUT}/v11_mobile_inspector_os.png')
        # scroll inspector to kb panel
        await mp.evaluate('''() => { const sc=document.querySelector('#inspector .insp-scroll'); const el=document.querySelector('#kbMatchPanel'); if(sc&&el) sc.scrollTop = el.offsetTop - 90; }''')
        await mp.wait_for_timeout(300)
        await mp.screenshot(path=f'{OUT}/v11_mobile_kb_panel.png')
        # close inspector, open library
        await mp.locator('#inspector .nit-close').first.click(); await mp.wait_for_timeout(300)
        # open library via dock button if exists
        libBtns = await mp.locator('.mobile-dock button, .mobile-dock .dock-btn').count()
        print('mobile dock buttons', libBtns)
        if libBtns:
            await mp.locator('.mobile-dock button, .mobile-dock .dock-btn').first.click()
            await mp.wait_for_timeout(450)
        await mp.screenshot(path=f'{OUT}/v11_mobile_library.png')
        lov = await mp.evaluate('''() => { const l=document.querySelector('#library'); return {sw: l.scrollWidth, cw: l.clientWidth, open: l.classList.contains('open'), style: !!document.querySelector('#libStyleSwitch'), chips: document.querySelectorAll('#zoneChips .zone-chip').length}; }''')
        print('mobile library', lov)
        print('mobile errors:', [e for e in merrs if 'favicon' not in e])
        await ctx2.close()
        await browser.close()

asyncio.run(main())