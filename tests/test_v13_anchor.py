"""验证链路端点精确落在节点图标壳（72px）真实轮廓上：
- 线框风格：半径 36 的圆
- 白底经典风格：72×72、圆角 18 的圆角方形
允许端点向内收 0.2–2.2px 藏在图标壳后面（视觉上线与图标边缘无缝相接），不允许出现缝隙或停在名称卡片上。
"""
import asyncio, math, os, re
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
      const nodes = {};
      document.querySelectorAll('#nodesLayer .node').forEach(el => {
        nodes[el.dataset.id] = {
          left: parseFloat(el.style.left), top: parseFloat(el.style.top),
          cls: el.className, label: (el.querySelector('.node-name') || {}).textContent || ''
        };
      });
      const links = [...document.querySelectorAll('#linksRoot .link-group')].map(g => ({
        id: g.dataset.id, d: (g.querySelector('path') || {}).getAttribute ? g.querySelector('path').getAttribute('d') : ''
      }));
      return { nodes, links };
    }""")


def check(data, label):
    gaps = []
    for l in data['links']:
        m = re.match(r'M\s+([-\d.]+)\s+([-\d.]+)\s+C\s+([-\d.]+)\s+([-\d.]+),\s+([-\d.]+)\s+([-\d.]+),\s+([-\d.]+)\s+([-\d.]+)', l['d'] or '')
        assert m, f'{label}: cannot parse path {l}'
        x0, y0, _, _, _, _, x3, y3 = map(float, m.groups())
        for px, py in ((x0, y0), (x3, y3)):
            best = None
            for nid, nd in data['nodes'].items():
                # 节点容器 top = node.y - 37，图标壳 72px 贴顶，图标壳圆心 = (left + 66, top + 36)
                cx, cy = nd['left'] + 66.0, nd['top'] + 36.0
                dd = math.hypot(px - cx, py - cy)
                if best is None or dd < best[0]:
                    best = (dd, nid, cx, cy)
            dd, nid, cx, cy = best
            ux, uy = (px - cx) / (dd or 1), (py - cy) / (dd or 1)
            bd = orb_boundary(ux, uy, 'style-classic' in data['nodes'][nid]['cls'])
            gap = dd - bd
            assert -2.4 <= gap <= 0.25, f'{label}: {l["id"]} endpoint off icon outline by {gap:.2f}px ({data["nodes"][nid]["label"]})'
            gaps.append(gap)
    print(f'{label}: {len(data["links"])} links / {len(gaps)} endpoints, gap range {min(gaps):.2f} .. {max(gaps):.2f} px (all within icon outline)')
    return gaps


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1300)

        dark = await collect(page)
        assert len(dark['links']) >= 13
        check(dark, 'dark(campus)')

        await page.click('#projectBtn'); await page.wait_for_timeout(220)
        await page.click('[data-template="classic"]'); await page.wait_for_timeout(900)
        if await page.locator('#confirmOkBtn').is_visible():
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(900)
        classic = await collect(page)
        assert len(classic['links']) == 20 and len(classic['nodes']) == 18
        check(classic, 'classic(18 nodes / 20 links)')

        # 放大到 100% 后再次检查（避免缩放导致的浮点误差）
        await page.click('#zoomValue'); await page.wait_for_timeout(250)
        check(await collect(page), 'classic@100%')
        assert not errs, errs
        print('V13 ANCHOR OK')
        await b.close()

asyncio.run(main())