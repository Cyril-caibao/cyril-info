"""v1.3.4 长按拖拽引线草稿层屏幕对齐回归：
复现用户反馈「长按图标拖动引出的路线偏移（从图标左边出现、未连接端也在图标左侧）」：
检查长按后拖拽期间草稿线是否画在 #canvas 整幅屏幕覆盖层（不再是 #world 内 1×1 overflow SVG），
以及草稿两端在屏幕坐标上是否严格贴合：起点贴 72px 图标壳轮廓、未连接端严格跟随手指/鼠标。
覆盖：桌面 1440×900 + 移动 390×844、深色 + 白底经典、100% / 适应画布 / 平移后、向右下/左/竖直向下绕卡拖动，
以及拖到目标节点松手后创建出的正式链路仍然贴合图标。
"""
import asyncio, math, os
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


MEASURE = """() => {
  const canvas = document.querySelector('#canvas');
  const cr = canvas.getBoundingClientRect();
  const orbs = [...document.querySelectorAll('#nodesLayer .node')].map(el => {
    const r = el.querySelector('.node-orb').getBoundingClientRect();
    return { id: el.dataset.id, name: (el.querySelector('.node-name')||{}).textContent||'',
             cx: r.left + r.width/2, cy: r.top + r.height/2, w: r.width, h: r.height,
             classic: el.classList.contains('style-classic') };
  });
  const out = { orbs, canvas: { left: cr.left, top: cr.top, w: cr.width, h: cr.height }, svg: null, path: null, end: null,
                draftCount: document.querySelectorAll('#linkDraftSvg .link-draft-line').length };
  const svg = document.querySelector('#linkDraftSvg');
  if (svg) {
    const sr = svg.getBoundingClientRect(); const cs = getComputedStyle(svg);
    out.svg = { parent: svg.parentElement ? svg.parentElement.id : '', inWorld: !!svg.closest('#world'),
                left: sr.left - cr.left, top: sr.top - cr.top, w: sr.width, h: sr.height,
                overflow: cs.overflow, transform: cs.transform, position: cs.position,
                styleW: svg.style.width, styleH: svg.style.height, root: svg.querySelector('#linkDraftRoot') ? 'g' : '' };
    const p = svg.querySelector('.link-draft-line'), e = svg.querySelector('.link-draft-end');
    if (p) {
      const m = p.getScreenCTM(); const d = p.getAttribute('d') || '';
      const mm = d.match(/M\\s+(-?[\\d.]+)\\s+(-?[\\d.]+)\\s+Q\\s+(-?[\\d.]+)\\s+(-?[\\d.]+),\\s*(-?[\\d.]+)\\s+(-?[\\d.]+)/);
      if (mm) {
        const u = mm.slice(1).map(Number);
        const toS = (x, y) => ({ x: m.a*x + m.c*y + m.e, y: m.b*x + m.d*y + m.f });
        out.path = { d, s: toS(u[0], u[1]), c: toS(u[2], u[3]), e: toS(u[4], u[5]) };
      }
    }
    if (e) {
      const m = e.getScreenCTM(); const x = parseFloat(e.getAttribute('cx')), y = parseFloat(e.getAttribute('cy'));
      out.end = { x: m.a*x + m.c*y + m.e, y: m.b*x + m.d*y + m.f };
    }
  }
  return out;
}"""

COLLECT_LINKS = """() => {
  const orbs = [...document.querySelectorAll('#nodesLayer .node')].map(el => {
    const r = el.querySelector('.node-orb').getBoundingClientRect();
    return { name: (el.querySelector('.node-name')||{}).textContent||'', cx: r.left + r.width/2, cy: r.top + r.height/2, w: r.width, classic: el.classList.contains('style-classic') };
  });
  const links = [...document.querySelectorAll('#linksRoot .link-group')].map(g => {
    const p = g.querySelector('.link-base'); const ctm = p.getScreenCTM(); const L = p.getTotalLength();
    const toS = (pt) => ({ x: ctm.a*pt.x + ctm.c*pt.y + ctm.e, y: ctm.b*pt.x + ctm.d*pt.y + ctm.f });
    return { a: toS(p.getPointAtLength(0)), b: toS(p.getPointAtLength(L)) };
  });
  return { orbs, links };
}"""


def check_draft(m, ptr, src_idx, label):
    assert m['draftCount'] == 1 and m['svg'] and m['path'] and m['end'], f'{label}: no draft line {m}'
    s = m['svg']
    assert s['parent'] == 'canvas' and not s['inWorld'], f'{label}: draft SVG must be direct child of #canvas (not #world): {s}'
    assert s['overflow'] == 'hidden', f'{label}: draft SVG overflow should be hidden, got {s["overflow"]}'
    assert s['transform'] == 'none', f'{label}: draft SVG should have no CSS transform: {s["transform"]}'
    assert abs(s['left']) <= 1.0 and abs(s['top']) <= 1.0, f'{label}: draft SVG not at canvas origin: left={s["left"]:.1f} top={s["top"]:.1f}'
    assert s['w'] >= m['canvas']['w'] - 1.5 and s['h'] >= m['canvas']['h'] - 1.5, f'{label}: draft SVG must cover whole canvas: svg={s["w"]:.1f}x{s["h"]:.1f} canvas={m["canvas"]["w"]:.1f}x{m["canvas"]["h"]:.1f}'
    # 未连接端必须严格跟随手指/鼠标（屏幕坐标）
    ex, ey = m['end']['x'] - ptr[0], m['end']['y'] - ptr[1]
    assert abs(ex) <= 1.3 and abs(ey) <= 1.3, f'{label}: draft loose end off pointer by ({ex:.2f},{ey:.2f})'
    # 起点必须贴在源节点 72px 图标壳轮廓上
    o = m['orbs'][src_idx]
    p = m['path']['s']
    dd = math.hypot(p['x'] - o['cx'], p['y'] - o['cy'])
    scale = o['w'] / 72.0
    ux, uy = (p['x'] - o['cx']) / (dd or 1), (p['y'] - o['cy']) / (dd or 1)
    bd = orb_boundary(ux, uy, o['classic']) * scale
    gap = (dd - bd) / scale
    assert -2.6 <= gap <= 0.4, f'{label}: draft start off {o["name"]} orb outline by {gap:.2f} css px (d={dd:.1f}, boundary={bd:.1f}, zoom={scale:.2f})'
    print(f'{label}: draft ok (end off {ex:+.2f},{ey:+.2f}px; start gap {gap:.2f}px; svg {s["w"]:.0f}x{s["h"]:.0f})')


def check_links(data, label):
    assert len(data['links']) >= 1, f'{label}: no created link'
    for l in data['links']:
        for pt in (l['a'], l['b']):
            best = min(data['orbs'], key=lambda o: math.hypot(pt['x'] - o['cx'], pt['y'] - o['cy']))
            dd = math.hypot(pt['x'] - best['cx'], pt['y'] - best['cy'])
            scale = best['w'] / 72.0
            ux, uy = (pt['x'] - best['cx']) / (dd or 1), (pt['y'] - best['cy']) / (dd or 1)
            gap = (dd - orb_boundary(ux, uy, best['classic']) * scale) / scale
            assert -2.6 <= gap <= 0.4, f'{label}: created link endpoint off {best["name"]} outline by {gap:.2f}px'
    print(f'{label}: created link endpoints ok ({len(data["links"])} link)')


async def desktop_setup(p, style):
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
    return b, page, errs


async def desktop_case(page, label, src_idx, dx, dy, release_to_target=False, release_blank=True):
    m0 = await page.evaluate(MEASURE)
    o = m0['orbs'][src_idx]
    x0, y0 = o['cx'], o['cy']
    tx, ty = x0 + dx, y0 + dy
    await page.mouse.move(x0, y0); await page.mouse.down()
    await page.wait_for_timeout(520)
    # 长按刚触发时：初始短草稿 stub 也应贴图标（朝右 +42）
    m_stub = await page.evaluate(MEASURE)
    check_draft(m_stub, (x0 + 42 * (o['w'] / 72.0), y0), src_idx, f'{label} stub')
    for i in range(1, 11):
        await page.mouse.move(x0 + dx * i / 10, y0 + dy * i / 10); await page.wait_for_timeout(14)
    await page.wait_for_timeout(60)
    check_draft(await page.evaluate(MEASURE), (tx, ty), src_idx, f'{label} drag({dx:+.0f},{dy:+.0f})')
    await page.mouse.up(); await page.wait_for_timeout(320)
    m_after = await page.evaluate(MEASURE)
    assert m_after['draftCount'] == 0, f'{label}: draft not cleared after release'
    if release_to_target:
        check_links(await page.evaluate(COLLECT_LINKS), label)


async def mobile_setup(p, style):
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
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
    return b, page, cdp, errs


async def touch(cdp, t, x, y):
    await cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': ([] if t == 'touchEnd' else [{'x': x, 'y': y, 'id': 1}])})


async def mobile_case(page, cdp, label, src_idx, dx, dy, release_to_target=False):
    m0 = await page.evaluate(MEASURE)
    o = m0['orbs'][src_idx]
    x0, y0 = o['cx'], o['cy']
    tx, ty = x0 + dx, y0 + dy
    await touch(cdp, 'touchStart', x0, y0)
    await page.wait_for_timeout(560)
    m_stub = await page.evaluate(MEASURE)
    check_draft(m_stub, (x0 + 42 * (o['w'] / 72.0), y0), src_idx, f'{label} stub')
    for i in range(1, 9):
        await touch(cdp, 'touchMove', x0 + dx * i / 8, y0 + dy * i / 8); await page.wait_for_timeout(18)
    await page.wait_for_timeout(80)
    check_draft(await page.evaluate(MEASURE), (tx, ty), src_idx, f'{label} drag({dx:+.0f},{dy:+.0f})')
    await page.screenshot(path=f'/tmp/v134_{label.replace(" ", "_").replace("/", "_")}.png')
    await touch(cdp, 'touchEnd', 0, 0); await page.wait_for_timeout(380)
    m_after = await page.evaluate(MEASURE)
    assert m_after['draftCount'] == 0, f'{label}: draft not cleared after touch end'
    if release_to_target:
        check_links(await page.evaluate(COLLECT_LINKS), label)


async def pan_desktop(page, dx, dy):
    await page.mouse.move(300, 760); await page.mouse.down()
    for i in range(1, 8):
        await page.mouse.move(300 + dx * i / 7, 760 + dy * i / 7); await page.wait_for_timeout(12)
    await page.mouse.up(); await page.wait_for_timeout(350)


async def main():
    async with async_playwright() as p:
        for style in ('dark', 'classic'):
            b, page, errs = await desktop_setup(p, style)
            # 100%：右下方拖动，路径应贴图标；随后长按拖到目标松手建链
            await desktop_case(page, f'desktop-{style}-100%', 0, 150, 70)
            await desktop_case(page, f'desktop-{style}-100%-left', 0, -90, 55)
            await desktop_case(page, f'desktop-{style}-100%-down', 0, 4, 120)  # 竖直向下（经绕卡分支）
            # 拖到目标节点松手建链并检查正式链路
            m = await page.evaluate(MEASURE)
            a, c = m['orbs'][0], m['orbs'][1]
            await desktop_case(page, f'desktop-{style}-connect', 0, c['cx'] - a['cx'], c['cy'] - a['cy'], release_to_target=True)
            # 适应画布（非 100% 缩放）+ 平移后再测
            await page.click('#fitBtn2'); await page.wait_for_timeout(450)
            await desktop_case(page, f'desktop-{style}-fit', 1, 110, -60)
            await pan_desktop(page, 90, -50)
            await desktop_case(page, f'desktop-{style}-pan', 0, 100, 80)
            assert not errs, f'desktop-{style} console errors: {errs[:3]}'
            await b.close()

        for style in ('classic', 'dark'):
            b, page, cdp, errs = await mobile_setup(p, style)
            await mobile_case(page, cdp, f'mobile-{style}-100%', 0, 90, 70)
            await mobile_case(page, cdp, f'mobile-{style}-100%-left', 0, -60, 40)
            m = await page.evaluate(MEASURE)
            a, c = m['orbs'][0], m['orbs'][1]
            await mobile_case(page, cdp, f'mobile-{style}-connect', 0, c['cx'] - a['cx'], c['cy'] - a['cy'], release_to_target=True)
            await page.tap('#fitViewBtn'); await page.wait_for_timeout(500)
            await mobile_case(page, cdp, f'mobile-{style}-fit', 1, -55, -35)
            await page.tap('#zoomValue'); await page.wait_for_timeout(450)
            await touch(cdp, 'touchStart', 70, 640); await page.wait_for_timeout(30)
            for i in range(1, 10):
                await touch(cdp, 'touchMove', 70 + 12 * i, 640 - 8 * i); await page.wait_for_timeout(16)
            await touch(cdp, 'touchEnd', 0, 0); await page.wait_for_timeout(450)
            await mobile_case(page, cdp, f'mobile-{style}-pan', 0, 80, 60)
            assert not errs, f'mobile-{style} console errors: {errs[:3]}'
            await b.close()
    print('V13.4 DRAFT ALIGN OK')

asyncio.run(main())