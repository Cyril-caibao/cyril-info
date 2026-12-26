import asyncio, json, os
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')


async def choose_template(page, key, confirm=True):
    await page.click('#projectBtn'); await page.wait_for_timeout(180)
    await page.click(f'[data-template="{key}"]'); await page.wait_for_timeout(280)
    if confirm and await page.locator('#confirmModal:not([hidden])').count():
        await page.click('#confirmOkBtn')
    await page.wait_for_timeout(950)



async def blank_point(page):
    return await page.evaluate("""() => {
        const canvas = document.querySelector('#canvas');
        const bad = '.node,.zone,.link-group,.canvas-tools,.kpi-strip,.zoom-dock,.mobile-dock,.mode-banner,.toast,.empty-state,.drawer-backdrop,.legend,.canvas-hint,.link-mode-hint';
        for (let y = 150; y < innerHeight - 120; y += 10) for (let x = 14; x < innerWidth - 14; x += 10) {
            const el = document.elementFromPoint(x, y);
            if (el && !el.closest(bad) && el.closest('#canvas') === canvas) return { x, y };
        }
        return null;
    }""")


async def center(page, nid, sel='.node-orb'):
    bb = await page.locator(f'.node[data-id="{nid}"] {sel}').bounding_box()
    assert bb, f'no bbox for {nid} {sel}'
    return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2


async def counts(page):
    return await page.evaluate("""() => ({
        nodes: document.querySelectorAll('#nodesLayer .node').length,
        links: document.querySelectorAll('#linksRoot .link-group').length,
        linkSource: document.querySelectorAll('.node.link-source').length,
        draft: document.querySelectorAll('#linkDraftSvg .link-draft-line').length,
        linkSel: document.querySelectorAll('#linksRoot .link-group.selected').length,
        linkTitle: document.querySelectorAll('#linkTitle').length,
        hintHidden: document.querySelector('#linkHint').hidden,
        hintText: document.querySelector('#linkHint').textContent,
        linkActive: document.querySelector('#canvasTools [data-tool="link"]').classList.contains('active'),
        selectActive: document.querySelector('#canvasTools [data-tool="select"]').classList.contains('active'),
        inspOpen: document.querySelector('#inspector').classList.contains('open'),
        inspTitle: (document.querySelector('#inspector h3, #inspector .insp-title') || {}).textContent || ''
    })""")


async def clickable_link_point(page):
    # v1.3.4：默认链路标签隐藏（只有聚焦/选中链路的标签可见），优先点可见标签，否则沿 .link-hit 命中路径采样
    return await page.evaluate("""() => {
        const groups = Array.from(document.querySelectorAll('#linksRoot .link-group'));
        for (const g of groups) {
            const label = g.querySelector('.link-label');
            if (!label) continue;
            const cs = getComputedStyle(label);
            if (cs.opacity === '0' || cs.pointerEvents === 'none') continue;
            const r = label.getBoundingClientRect();
            if (r.width < 6 || r.height < 6) continue;
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            const el = document.elementFromPoint(x, y);
            if (el && el.closest('.link-group') === g) return { id: g.dataset.id, x, y, via: 'label' };
        }
        for (const g of groups) {
            const hit = g.querySelector('.link-hit');
            if (!hit || !hit.getTotalLength) continue;
            const L = hit.getTotalLength(); if (!L) continue;
            for (const f of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75]) {
                const p = hit.getPointAtLength(L * f);
                const m = hit.getScreenCTM();
                const x = p.x * m.a + p.y * m.c + m.e, y = p.x * m.b + p.y * m.d + m.f;
                const el = document.elementFromPoint(x, y);
                if (el && el.closest('.link-group') === g) return { id: g.dataset.id, x, y, via: 'hit' };
            }
        }
        return null;
    }""")


async def desktop(browser):
    ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    page = await ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
    await page.goto(URL, wait_until='load')
    await page.wait_for_timeout(2000)
    await choose_template(page, 'classic')
    c0 = await counts(page)
    print('desktop classic initial:', c0)
    assert c0['links'] == 20 and c0['nodes'] == 18

    # ---------- 1. 长按拖拽引出连线（选择模式） ----------
    x1, y1 = await center(page, 'c-pc1')
    x2, y2 = await center(page, 'c-pc2')
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.wait_for_timeout(470)
    mid = await counts(page)
    draft_d = await page.evaluate("() => { const p = document.querySelector('#linkDraftSvg .link-draft-line'); return p ? p.getAttribute('d') : ''; }")
    print('during long-press:', mid, 'draft_d=', draft_d[:48])
    assert mid['draft'] == 1 and mid['linkSource'] >= 1 and draft_d.startswith('M ')
    for i in range(1, 13):
        await page.mouse.move(x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12)
        await page.wait_for_timeout(14)
    during = await page.evaluate("""() => ({
        src: document.querySelectorAll('.node.link-source').length,
        target: document.querySelector('.node[data-id="c-pc2"]').classList.contains('link-source'),
        draft: document.querySelectorAll('#linkDraftSvg .link-draft-line').length
    })""")
    print('drag over target:', during)
    assert during['src'] == 2 and during['target'] and during['draft'] == 1
    await page.mouse.up()
    await page.wait_for_timeout(260)
    c1 = await counts(page)
    print('after long-press drag link:', c1)
    assert c1['links'] == 21 and c1['linkSource'] == 0 and c1['draft'] == 0
    assert not c1['linkActive'] and c1['selectActive']
    assert c1['linkSel'] == 0 and c1['linkTitle'] == 0 and c1['inspOpen'] is False
    assert c1['hintHidden'] is True
    await page.screenshot(path=os.path.join(OUT, 'v13_desktop_drag_link.png'))

    # ---------- 2. 长按到空白取消 ----------
    x1, y1 = await center(page, 'c-pc1')
    await page.mouse.move(x1, y1); await page.mouse.down(); await page.wait_for_timeout(480)
    await page.mouse.move(x1 + 40, y1 - 220, steps=8); await page.wait_for_timeout(60)
    await page.mouse.up(); await page.wait_for_timeout(200)
    c2 = await counts(page)
    print('after long-press cancel:', c2)
    assert c2['links'] == 21 and c2['draft'] == 0 and c2['linkSource'] == 0 and c2['linkTitle'] == 0

    # ---------- 3. 长按重复连线：提示已存在、不新增 ----------
    x1, y1 = await center(page, 'c-pc1'); x2, y2 = await center(page, 'c-pc2')
    await page.mouse.move(x1, y1); await page.mouse.down(); await page.wait_for_timeout(480)
    await page.mouse.move(x2, y2, steps=10); await page.wait_for_timeout(50)
    await page.mouse.up(); await page.wait_for_timeout(250)
    c2b = await counts(page)
    toast_txt = await page.evaluate("() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')")
    print('after duplicate drag:', c2b['links'], 'toast=', toast_txt[:60])
    assert c2b['links'] == 21 and '已经存在' in toast_txt

    # ---------- 4. 快速拖动仍然是移动节点，不会误触连线 ----------
    x1, y1 = await center(page, 'c-pc1')
    left_before = await page.evaluate("() => document.querySelector('.node[data-id=\"c-pc1\"]').style.left")
    await page.mouse.move(x1, y1); await page.mouse.down()
    for i in range(1, 9):
        await page.mouse.move(x1 + i * 12, y1 + i * 3); await page.wait_for_timeout(12)
    await page.mouse.up(); await page.wait_for_timeout(220)
    left_after = await page.evaluate("() => document.querySelector('.node[data-id=\"c-pc1\"]').style.left")
    c3 = await counts(page)
    print('quick drag: left', left_before, '->', left_after, 'links', c3['links'], 'draft', c3['draft'])
    assert left_before != left_after and c3['links'] == 21 and c3['draft'] == 0

    # ---------- 5. 连线模式点击可连续建多条、模式持久化、不弹详情 ----------
    await page.click('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(200)
    lm0 = await counts(page)
    print('link mode on:', lm0['linkActive'], lm0['hintHidden'], lm0['hintText'])
    assert lm0['linkActive'] and not lm0['hintHidden'] and '连线模式' in lm0['hintText']
    # 第一组 c-laptop -> c-pc1（不预先选中任何链路）
    xa, ya = await center(page, 'c-laptop'); xb, yb = await center(page, 'c-pc1')
    await page.mouse.click(xa, ya); await page.wait_for_timeout(150)
    lm1 = await counts(page)
    assert lm1['linkSource'] == 1
    await page.mouse.click(xb, yb); await page.wait_for_timeout(280)
    lm2 = await counts(page)
    print('link click #1:', lm2)
    assert lm2['links'] == 22 and lm2['linkActive'] and not lm2['hintHidden']
    assert lm2['linkSel'] == 0 and lm2['linkTitle'] == 0 and lm2['linkSource'] == 0

    # 第二组 c-mobile -> c-pc2：无需再次点击连线按钮
    xa, ya = await center(page, 'c-mobile'); xb, yb = await center(page, 'c-pc2')
    await page.mouse.click(xa, ya); await page.wait_for_timeout(150)
    await page.mouse.click(xb, yb); await page.wait_for_timeout(280)
    lm3 = await counts(page)
    print('link click #2 (persisted):', lm3)
    assert lm3['links'] == 23 and lm3['linkActive'] and not lm3['hintHidden']
    assert lm3['linkSel'] == 0 and lm3['linkTitle'] == 0 and lm3['linkSource'] == 0

    # 起点后再点空白：仅取消起点，仍在连线模式
    xa, ya = await center(page, 'c-ios')
    await page.mouse.click(xa, ya); await page.wait_for_timeout(150)
    assert (await counts(page))['linkSource'] == 1
    bp = await blank_point(page); print('blank point:', bp); assert bp
    await page.mouse.click(bp['x'], bp['y']); await page.wait_for_timeout(200)
    lm4 = await counts(page)
    print('blank cancels source only:', lm4['linkActive'], lm4['linkSource'], lm4['hintHidden'])
    assert lm4['linkActive'] and lm4['linkSource'] == 0 and not lm4['hintHidden']

    # Esc 第一次取消起点（若有）→ 再按退出连线模式
    xa, ya = await center(page, 'c-ios')
    await page.mouse.click(xa, ya); await page.wait_for_timeout(150)
    await page.keyboard.press('Escape'); await page.wait_for_timeout(150)
    lm5 = await counts(page)
    assert lm5['linkActive'] and lm5['linkSource'] == 0
    await page.keyboard.press('Escape'); await page.wait_for_timeout(180)
    lm6 = await counts(page)
    print('after Esc exit link mode:', lm6)
    assert not lm6['linkActive'] and lm6['selectActive'] and lm6['hintHidden']

    # 选择模式下点击链路标签仍可打开链路检查器（原有编辑能力保留）
    pt = await clickable_link_point(page)
    print('clickable link label pt:', pt)
    assert pt
    await page.mouse.click(pt['x'], pt['y']); await page.wait_for_timeout(250)
    c4 = await counts(page)
    form = await page.evaluate("""() => ({ title: (document.querySelector('#linkTitle')||{}).textContent||'', name: (document.querySelector('#lfName')||{}).value||'' })""")
    print('after click link:', c4['linkSel'], c4['linkTitle'], form)
    assert c4['linkSel'] == 1 and c4['linkTitle'] == 1 and form['name']

    print('desktop errors:', errs)
    assert not errs
    await ctx.close()


async def mobile(browser):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
    await page.goto(URL, wait_until='load')
    await page.wait_for_timeout(2400)
    await choose_template(page, 'classic')
    m0 = await counts(page)
    print('mobile classic initial:', m0)
    assert m0['links'] == 20 and m0['nodes'] == 18

    # 触摸长按拖拽连线：c-web -> c-vcenter（移动端 36% 缩放视野内可见的一对未连接节点）
    p1 = await center(page, 'c-web'); p2 = await center(page, 'c-vcenter')
    cdp = await ctx.new_cdp_session(page)
    x1, y1 = p1; x2, y2 = p2
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x1, 'y': y1, 'id': 1}]})
    await page.wait_for_timeout(500)
    mid = await page.evaluate("() => ({ draft: document.querySelectorAll('#linkDraftSvg .link-draft-line').length, src: document.querySelectorAll('.node.link-source').length })")
    for i in range(1, 14):
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x1 + (x2 - x1) * i / 13, 'y': y1 + (y2 - y1) * i / 13, 'id': 1}]})
        await page.wait_for_timeout(18)
    over = await page.evaluate("""() => ({ src: document.querySelectorAll('.node.link-source').length, target: document.querySelector('.node[data-id="c-vcenter"]').classList.contains('link-source') })""")
    print('mobile touch drag mid/over:', mid, over)
    assert mid['draft'] == 1 and mid['src'] >= 1 and over['src'] == 2 and over['target']
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    await page.wait_for_timeout(320)
    m1 = await counts(page)
    print('mobile after touch drag link:', m1)
    assert m1['links'] == 21 and m1['draft'] == 0 and m1['linkSource'] == 0
    assert m1['inspOpen'] is False and m1['linkTitle'] == 0 and m1['linkSel'] == 0
    assert not m1['linkActive'] and m1['selectActive']
    await page.screenshot(path=os.path.join(OUT, 'v13_mobile_drag_link.png'))

    # 移动端连线模式：连续点击建链、保持连线模式、不弹抽屉
    await page.tap('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(220)
    mm = await counts(page)
    assert mm['linkActive'] and not mm['hintHidden']
    for a, b, expect in (('c-comm', 'c-ops', 22), ('c-laptop', 'c-ios', 23)):
        xa, ya = await center(page, a); xb, yb = await center(page, b)
        await page.touchscreen.tap(xa, ya); await page.wait_for_timeout(180)
        await page.touchscreen.tap(xb, yb); await page.wait_for_timeout(320)
        mc = await counts(page)
        print(f'mobile link click {a}->{b}:', mc['links'], 'inspOpen', mc['inspOpen'], 'linkActive', mc['linkActive'])
        assert mc['links'] == expect and mc['linkActive'] and not mc['hintHidden']
        assert mc['inspOpen'] is False and mc['linkTitle'] == 0 and mc['linkSel'] == 0 and mc['linkSource'] == 0
    # 起点后 Android 返回键：第一次取消起点，第二次退出连线模式
    xa, ya = await center(page, 'c-vcenter')
    await page.touchscreen.tap(xa, ya); await page.wait_for_timeout(160)
    assert (await counts(page))['linkSource'] == 1
    r1 = await page.evaluate('window.handleAndroidBack()')
    m2 = await counts(page)
    assert r1 is True and m2['linkActive'] and m2['linkSource'] == 0
    r2 = await page.evaluate('window.handleAndroidBack()')
    m3 = await counts(page)
    print('mobile back exits link:', r2, m3['linkActive'], m3['hintHidden'], m3['inspOpen'])
    assert r2 is True and not m3['linkActive'] and m3['hintHidden'] and m3['inspOpen'] is False

    # v1.3.4：轻点节点先聚焦高亮（不弹抽屉），再点同一个已聚焦图标才展开详情抽屉
    xa, ya = await center(page, 'c-jump')
    await page.touchscreen.tap(xa, ya); await page.wait_for_timeout(350)
    m4a = await counts(page)
    sel_first = await page.locator('.node.selected').count()
    print('mobile tap #1 focuses only:', m4a['inspOpen'], m4a['linkSel'], 'selected', sel_first)
    assert m4a['inspOpen'] is False and m4a['linkSel'] == 0 and sel_first == 1
    xb, yb = await center(page, 'c-jump')
    await page.touchscreen.tap(xb, yb); await page.wait_for_timeout(400)
    m4 = await counts(page)
    print('mobile tap #2 opens inspector:', m4['inspOpen'], m4['linkSel'])
    assert m4['inspOpen'] is True and m4['linkSel'] == 0

    print('mobile errors:', errs)
    assert not errs
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        await desktop(b)
        await mobile(b)
        print('V13 LINKS OK')
        await b.close()

asyncio.run(main())