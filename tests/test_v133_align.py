"""v1.3.3 链路屏幕对齐回归：
模拟用户「空白画布 → 添加路由器/防火墙 → 连线 → 拖开两个节点 → 切回连线模式 → 适应画布/100%/平移」
检查每一条链路的两端在【屏幕坐标】上始终贴合对应节点 72px 图标壳轮廓，不出现整体偏移；
同时检查新的链路 SVG 视口框不是 1×1、且竖直双节点不会甩出夸张大弧线。
"""
import asyncio, math, os, re, sys
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')


def orb_boundary(ux, uy, classic):
    if not classic:
        return 36.0
    half, rr = 36.0, 18.0
    s = half - rr
    m = max(abs(ux), abs(uy)) or 1.0
    te = half / m
    px, py = ux * te, uy * te
    if abs(px) <= s + 1e-6 or abs(py) <= s + 1e-6:
        return te
    cx = (1 if ux >= 0 else -1) * s
    cy = (1 if uy >= 0 else -1) * s
    dot = ux * cx + uy * cy
    return dot + math.sqrt(max(0.0, dot * dot - (cx * cx + cy * cy - rr * rr)))


async def collect(page):
    return await page.evaluate("""() => {
      const orbs = [...document.querySelectorAll('#nodesLayer .node')].map(el => {
        const r = el.querySelector('.node-orb').getBoundingClientRect();
        return { id: el.dataset.id, name: (el.querySelector('.node-name')||{}).textContent||'',
                 cx: r.left + r.width/2, cy: r.top + r.height/2, w: r.width, h: r.height,
                 classic: el.classList.contains('style-classic') };
      });
      const links = [...document.querySelectorAll('#linksRoot .link-group')].map(g => {
        const p = g.querySelector('.link-base');
        const ctm = p.getScreenCTM();
        const L = p.getTotalLength();
        const toScreen = (pt) => ({ x: ctm.a*pt.x + ctm.c*pt.y + ctm.e, y: ctm.b*pt.x + ctm.d*pt.y + ctm.f });
        const a = toScreen(p.getPointAtLength(0)), b = toScreen(p.getPointAtLength(L));
        const r = p.getBoundingClientRect();
        return { id: g.dataset.id, a, b, left:r.left, right:r.right, top:r.top, bottom:r.bottom, d:p.getAttribute('d') };
      });
      const svg = document.querySelector('#linksSvg'); const sr = svg.getBoundingClientRect();
      const rootT = document.querySelector('#linksRoot').getAttribute('transform') || '';
      return { orbs, links, svg: {left: parseFloat(svg.style.left), top: parseFloat(svg.style.top), w: svg.style.width, h: svg.style.height, rw: sr.width, rh: sr.height, overflow: getComputedStyle(svg).overflow, transform: rootT} };
    }""")


def check(data, label, max_bow=90.0):
    assert len(data['links']) >= 1, f'{label}: no links'
    assert len(data['orbs']) >= 2, f'{label}: no nodes'
    gaps = []
    for l in data['links']:
        for px, py in ((l['a']['x'], l['a']['y']), (l['b']['x'], l['b']['y'])):
            best = None
            for o in data['orbs']:
                dd = math.hypot(px - o['cx'], py - o['cy'])
                if best is None or dd < best[0]:
                    best = (dd, o)
            dd, o = best
            scale = o['w'] / 72.0  # node orb CSS size = 72 * zoom
            ux, uy = (px - o['cx']) / (dd or 1), (py - o['cy']) / (dd or 1)
            bd = orb_boundary(ux, uy, o['classic']) * scale
            gap = (dd - bd) / scale
            assert -2.6 <= gap <= 0.3, f'{label}: link {l["id"]} screen endpoint off {o["name"]} outline by {gap:.2f} css px (d={dd:.1f}, boundary={bd:.1f}, zoom={scale:.2f})'
            gaps.append(gap)
    # 新的 SVG 视口框：绝不是 1×1
    s = data['svg']
    assert s['rw'] > 200 and s['rh'] > 200, f'{label}: linksSvg still tiny {s}'
    assert s['transform'].startswith('translate('), f'{label}: linksRoot missing translate transform {s}'
    # 竖直成对节点的绕卡曲线不能甩出很远的横向大弧（旧的破图观感）
    xs = [o['cx'] for o in data['orbs']]
    if len(data['orbs']) == 2 and abs(data['orbs'][0]['cy'] - data['orbs'][1]['cy']) > 2.2 * abs(data['orbs'][0]['cx'] - data['orbs'][1]['cx']):
        min_orb_x = min(o['cx'] - o['w']/2 for o in data['orbs'])
        bow = (min_orb_x - min(l['left'] for l in data['links'])) / (data['orbs'][0]['w'] / 72.0)
        assert bow <= max_bow, f'{label}: vertical link bows {bow:.1f}px left of icons (max {max_bow})'
        print(f'{label}: {len(data["links"])} link(s), {len(gaps)} endpoints gap {min(gaps):.2f}..{max(gaps):.2f}px, bow {bow:.1f}px')
    else:
        print(f'{label}: {len(data["links"])} link(s), {len(gaps)} endpoints gap {min(gaps):.2f}..{max(gaps):.2f}px')


async def mouse_drag(page, x0, y0, dx, dy, steps=10):
    await page.mouse.move(x0, y0); await page.mouse.down()
    for i in range(1, steps + 1):
        await page.mouse.move(x0 + dx * i / steps, y0 + dy * i / steps); await page.wait_for_timeout(12)
    await page.mouse.up(); await page.wait_for_timeout(350)


async def desktop(p, style='dark'):
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    page = await ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1300)
    if style == 'classic':
        await page.locator('#libStyleSwitch [data-lib-style="classic"]').click(); await page.wait_for_timeout(250)
    await page.click('#blankCanvasBtn'); await page.wait_for_timeout(350)
    if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn'); await page.wait_for_timeout(400)
    for key in ('router', 'firewall'):
        await page.locator(f'.lib-card[data-lib-key="{key}"]').click(); await page.wait_for_timeout(420)
    await page.click('#zoomValue'); await page.wait_for_timeout(250)
    await page.click('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(200)
    nodes = page.locator('#nodesLayer .node')
    for i in range(2):
        await nodes.nth(i).locator('.node-orb').click(); await page.wait_for_timeout(280)
    await page.click('#canvasTools [data-tool="select"]'); await page.wait_for_timeout(200)
    check(await collect(page), f'desktop-{style} fresh link')
    # 拖开两个节点
    def orb_centers():
        return page.evaluate("() => [...document.querySelectorAll('#nodesLayer .node .node-orb')].map(e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})")
    c = await orb_centers()
    await mouse_drag(page, c[0][0], c[0][1], 120, -70)
    c = await orb_centers()
    await mouse_drag(page, c[1][0], c[1][1], -70, 150)
    check(await collect(page), f'desktop-{style} after dragging apart')
    # 切回连线模式（截图中的状态）
    await page.click('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(300)
    check(await collect(page), f'desktop-{style} back in link mode')
    await page.click('#canvasTools [data-tool="select"]'); await page.wait_for_timeout(150)
    # 适应画布 → 100% → 平移
    await page.click('#fitBtn2'); await page.wait_for_timeout(400)
    check(await collect(page), f'desktop-{style} after fitView')
    await page.click('#zoomValue'); await page.wait_for_timeout(400)
    check(await collect(page), f'desktop-{style} after reset 100%')
    await mouse_drag(page, 300, 760, 180, -90)
    check(await collect(page), f'desktop-{style} after panning')
    assert not errs, f'console errors: {errs[:3]}'
    await b.close()


async def mobile(p, style='classic'):
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    cdp = await ctx.new_cdp_session(page)
    await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1400)
    await page.tap('#mobileLibBtn'); await page.wait_for_timeout(350)
    if style == 'classic' and await page.locator('#libStyleSwitch [data-lib-style="classic"]').is_visible():
        await page.tap('#libStyleSwitch [data-lib-style="classic"]'); await page.wait_for_timeout(250)
    await page.tap('#blankCanvasBtn'); await page.wait_for_timeout(400)
    if await page.locator('#confirmOkBtn').is_visible(): await page.tap('#confirmOkBtn'); await page.wait_for_timeout(450)
    for key in ('router', 'firewall'):
        await page.tap('#mobileLibBtn'); await page.wait_for_timeout(300)
        await page.locator(f'.lib-card[data-lib-key="{key}"]').tap(); await page.wait_for_timeout(420)
    await page.tap('#zoomValue'); await page.wait_for_timeout(250)
    await page.tap('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(250)
    nodes = page.locator('#nodesLayer .node')
    for i in range(2):
        await nodes.nth(i).locator('.node-orb').tap(); await page.wait_for_timeout(300)
    await page.tap('#canvasTools [data-tool="select"]'); await page.wait_for_timeout(200)
    check(await collect(page), f'mobile-{style} fresh link')
    async def touch(t, x, y):
        await cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': ([] if t == 'touchEnd' else [{'x': x, 'y': y, 'id': 1}])})
    async def tdrag(idx, dx, dy):
        box = await nodes.nth(idx).locator('.node-orb').bounding_box()
        sx, sy = box['x'] + box['width']/2, box['y'] + box['height']/2
        await touch('touchStart', sx, sy); await page.wait_for_timeout(40)
        for i in range(1, 13):
            await touch('touchMove', sx + dx * i / 12, sy + dy * i / 12); await page.wait_for_timeout(14)
        await touch('touchEnd', 0, 0); await page.wait_for_timeout(400)
    await tdrag(0, 34, -46)
    await tdrag(1, -22, 110)
    check(await collect(page), f'mobile-{style} after dragging apart')
    await page.tap('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(300)
    check(await collect(page), f'mobile-{style} back in link mode')
    await page.tap('#canvasTools [data-tool="select"]'); await page.wait_for_timeout(200)
    await page.tap('#zoomValue'); await page.wait_for_timeout(400)
    check(await collect(page), f'mobile-{style} after reset 100%')
    await page.tap('#fitViewBtn'); await page.wait_for_timeout(450)
    check(await collect(page), f'mobile-{style} after fitView')
    await page.tap('#zoomValue'); await page.wait_for_timeout(450)
    check(await collect(page), f'mobile-{style} after fit + 100%')
    # 平移画布
    await touch('touchStart', 70, 640); await page.wait_for_timeout(30)
    for i in range(1, 10):
        await touch('touchMove', 70 + 12 * i, 640 - 8 * i); await page.wait_for_timeout(16)
    await touch('touchEnd', 0, 0); await page.wait_for_timeout(450)
    check(await collect(page), f'mobile-{style} after pan')
    await page.screenshot(path='/tmp/v133_mobile_align.png')
    assert not errs, f'console errors: {errs[:3]}'
    await b.close()


async def main():
    async with async_playwright() as p:
        await desktop(p, 'dark')
        await desktop(p, 'classic')
        await mobile(p, 'classic')
        await mobile(p, 'dark')
    print('V13.3 ALIGN OK')

asyncio.run(main())
