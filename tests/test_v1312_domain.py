import asyncio, json, os
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

async def choose_template(page, key):
    await page.click('#projectBtn'); await page.wait_for_timeout(180)
    await page.click(f'[data-template="{key}"]'); await page.wait_for_timeout(280)
    if await page.locator('#confirmModal:not([hidden])').count():
        await page.click('#confirmOkBtn')
    await page.wait_for_timeout(1000)

async def open_first_visible_node(page):
    return await page.evaluate("""() => {
        const canvas = document.querySelector('#canvas').getBoundingClientRect();
        for (const n of document.querySelectorAll('#nodesLayer .node')) {
            const orb = n.querySelector('.node-orb'); if (!orb) continue;
            const r = orb.getBoundingClientRect();
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            if (x < canvas.left + 8 || x > canvas.right - 8 || y < canvas.top + 8 || y > canvas.bottom - 8) continue;
            const el = document.elementFromPoint(x, y);
            if (el && el.closest('.node') === n) return { id: n.dataset.id, x, y };
        }
        return null;
    }""")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        # ---------- desktop ----------
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1800)

        # 1) 域分区入口 + 右侧域名/IP 字段 + 画布实时显示
        await choose_template(page, 'blank')
        chip = page.locator('[data-add-zone="domain"]')
        assert await chip.count() == 1 and '域' in (await chip.inner_text()), '缺少域分区入口'
        assert '域分区' in await page.evaluate("() => document.querySelector('[data-add-zone=domain]').getAttribute('title')")
        await chip.click(); await page.wait_for_timeout(500)
        assert await page.locator('.zone.zone-domain').count() == 1, '未添加域分区'
        assert await page.locator('#zoneDomainInput').count() == 1 and await page.locator('#zoneIpInput').count() == 1, '域分区缺少域名/IP字段'
        assert '域分区' in await page.locator('#zoneSub').inner_text()
        await page.fill('#zoneDomainInput', 'corp.example.com'); await page.wait_for_timeout(250)
        await page.fill('#zoneIpInput', '10.10.60.5'); await page.wait_for_timeout(250)
        ztxt = await page.evaluate("""() => {
            const z = document.querySelector('.zone.zone-domain');
            return { dn: z.querySelector('.zd-name').textContent, ip: z.querySelector('.zd-ip').textContent,
                     echoD: (document.querySelector('#zoneDomainEcho') || {}).textContent, echoI: (document.querySelector('#zoneIpEcho') || {}).textContent,
                     empty: z.querySelectorAll('.zd-item.empty').length };
        }""")
        print('domain zone display:', ztxt)
        assert ztxt == {'dn': 'corp.example.com', 'ip': '10.10.60.5', 'echoD': 'corp.example.com', 'echoI': '10.10.60.5', 'empty': 0}, ztxt
        box = await page.evaluate("""() => { const h=document.querySelector('.zone.zone-domain .zone-head').getBoundingClientRect(); const l=document.querySelector('.zone.zone-domain .zone-domain-line').getBoundingClientRect(); return {hw:h.width, lw:l.width, hh:h.height, fits:l.right<=h.right+1 && l.left>=h.left-1}; }""")
        print('domain zone header layout:', box)
        assert box['fits'] and box['hh'] >= 27
        await page.screenshot(path=os.path.join(OUT, 'v1312_domain_zone_desktop.png'))

        # 2) 空白画布添加节点（报告需至少一个资产）后验证报告域名 / IP 列
        await page.locator('.lib-card[data-lib-key="router"]').first.click(); await page.wait_for_timeout(700)
        assert await page.locator('.node').count() == 1
        await page.click('#openReportBtn'); await page.wait_for_selector('#reportModal:not([hidden])'); await page.wait_for_timeout(650)
        rtxt = await page.locator('#reportPreview').inner_text()
        assert '域分区' in rtxt and '域名 / IP' in rtxt and 'corp.example.com' in rtxt and '10.10.60.5' in rtxt, rtxt[:500]
        await page.click('#reportModal [data-close-modal="reportModal"]'); await page.wait_for_selector('#reportModal', state='hidden'); await page.wait_for_timeout(250)
        print('domain report ok')

        # 3) 刷新持久化（域名 / IP / 分区显示）
        await page.wait_for_timeout(700); await page.reload(wait_until='load'); await page.wait_for_timeout(1700)
        z2 = await page.evaluate("""() => { const z=document.querySelector('.zone.zone-domain'); return z ? {dn:z.querySelector('.zd-name').textContent, ip:z.querySelector('.zd-ip').textContent} : null; }""")
        assert z2 == {'dn': 'corp.example.com', 'ip': '10.10.60.5'}, z2
        await page.click('.zone.zone-domain .zone-head'); await page.wait_for_timeout(450)
        assert await page.input_value('#zoneDomainInput') == 'corp.example.com'
        assert await page.input_value('#zoneIpInput') == '10.10.60.5'
        print('domain persistence ok:', z2)

        # 4) 域管理员权限：选项、节点徽标、刷新持久化
        await choose_template(page, 'classic')
        await page.wait_for_timeout(500)
        vis = await open_first_visible_node(page)
        assert vis, 'classic 模板找不到可见节点'
        await page.mouse.click(vis['x'], vis['y']); await page.wait_for_timeout(500)
        if not await page.locator('#npPriv').count():
            await page.mouse.click(vis['x'], vis['y']); await page.wait_for_timeout(500)
        assert await page.locator('#npPriv').count() == 1, '节点详情未展开'
        opts = await page.evaluate("() => Array.from(document.querySelectorAll('#npPriv option')).map(o => [o.value, o.textContent])")
        assert ['domainadmin', '域管理员'] in opts, opts
        await page.select_option('#npPriv', 'domainadmin'); await page.wait_for_timeout(450)
        badge = await page.evaluate("""(id) => { const n=document.querySelector(`.node[data-id="${id}"]`); const b=n && n.querySelector('.node-badge.priv-domainadmin'); return b ? {txt:b.textContent, title:b.getAttribute('title'), color:b.style.getPropertyValue('--bc'), svg:!!b.querySelector('svg')} : null; }""", vis['id'])
        print('domain admin badge:', badge)
        assert badge and '域管' in badge['txt'] and badge['title'] == '权限级别：域管理员' and badge['svg']
        await page.screenshot(path=os.path.join(OUT, 'v1312_domain_admin_node.png'))
        await page.wait_for_timeout(700); await page.reload(wait_until='load'); await page.wait_for_timeout(1600)
        pb = await page.evaluate("""(id) => { const b=document.querySelector(`.node[data-id="${id}"] .node-badge.priv-domainadmin`); return b ? {txt:b.textContent, title:b.getAttribute('title')} : null; }""", vis['id'])
        assert pb and '域管' in pb['txt'] and pb['title'] == '权限级别：域管理员', pb
        print('domain admin persistence ok:', vis['id'], pb)
        assert not errs, errs[:8]
        await ctx.close()

        # ---------- mobile ----------
        mctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = await mctx.new_page(); merrs = []
        mp.on('console', lambda m: merrs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        mp.on('pageerror', lambda e: merrs.append(f'[pageerror] {e}'))
        await mp.goto(URL, wait_until='load'); await mp.wait_for_timeout(2200)
        await mp.tap('#mobileLibBtn'); await mp.wait_for_timeout(400)
        dchip = mp.locator('[data-add-zone="domain"]')
        assert await dchip.count() == 1
        await dchip.tap(); await mp.wait_for_timeout(600)
        assert await mp.locator('#inspector.open').count() == 1 and await mp.locator('#zoneDomainInput').count() == 1, '移动端域分区详情未打开'
        await mp.fill('#zoneDomainInput', 'lab.example.com'); await mp.wait_for_timeout(200)
        await mp.fill('#zoneIpInput', '10.20.30.40'); await mp.wait_for_timeout(300)
        mstate = await mp.evaluate("""() => {
            const z=document.querySelector('.zone.zone-domain'); const h=z.querySelector('.zone-head'); const l=z.querySelector('.zone-domain-line'); const zr=z.getBoundingClientRect();
            return {dn:z.querySelector('.zd-name').textContent, ip:z.querySelector('.zd-ip').textContent, sw:document.documentElement.scrollWidth, cw:innerWidth,
                    headH:h.getBoundingClientRect().height, lineInside:l.getBoundingClientRect().bottom<=zr.bottom+1, fits:l.getBoundingClientRect().right<=h.getBoundingClientRect().right+1};
        }""")
        print('mobile domain zone:', mstate)
        assert mstate['dn'] == 'lab.example.com' and mstate['ip'] == '10.20.30.40' and mstate['sw'] <= mstate['cw'] and mstate['lineInside'] and mstate['fits'], mstate
        await mp.screenshot(path=os.path.join(OUT, 'v1312_domain_zone_mobile.png'))
        await mp.tap('#inspector [data-action="close-insp"]'); await mp.wait_for_timeout(350)
        await mp.screenshot(path=os.path.join(OUT, 'v1312_domain_zone_mobile_canvas.png'))
        assert not merrs, merrs[:6]
        await mctx.close(); await b.close()
        print('V1312_DOMAIN_TEST_OK')

asyncio.run(main())
