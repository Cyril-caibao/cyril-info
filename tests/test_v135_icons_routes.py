"""v1.3.5 专项测试：
1) 新增 16 类内置设备图标（暗色线框 + 白底经典）在图标库与画布中可正常渲染、可添加到画布；
2) 新路由算法：模板链路不穿过无关节点/名称卡片、枢纽端口分散、标签不重叠、端点在图标轮廓上。
"""
import asyncio, json, math, os, re
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')
NEW_KEYS = ('vpngw', 'proxy', 'dns', 'honeypot', 'bastion', 'scanner', 'audit', 'mail', 'ad', 'cache', 'mq', 'backup', 'printer', 'iot', 'camera', 'cdn')

JS_METRICS = r"""
() => {
  const nodes = [...document.querySelectorAll('#nodesLayer .node')].map(el => {
    const left = parseFloat(el.style.left), top = parseFloat(el.style.top);
    const x = left + 66, y = top + 37;
    const ln = (el.querySelector('.node-name')||{}).textContent||'';
    const badge = el.querySelector('.node-badges') && el.querySelector('.node-badges').children.length > 0;
    return { id: el.dataset.id, name: ln, x, y, orbY: y-1,
      card: {x0:x-66.5, x1:x+66.5, y0:y+42.4, y1:y+(badge?102.6:88.2)} };
  });
  const links = [...document.querySelectorAll('#linksRoot .link-group')].map(g => {
    const path = g.querySelector('.link-base');
    const total = path.getTotalLength();
    const pts = [];
    for (let i=0;i<=24;i++) { const p = path.getPointAtLength(total*i/24); pts.push([p.x,p.y]); }
    const lab = g.querySelector('.link-label');
    const tr = lab ? lab.getAttribute('transform') : '';
    const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(tr||'');
    return { id: g.dataset.id, pts, start: pts[0], end: pts[pts.length-1], d: path.getAttribute('d'), label: m ? {x:parseFloat(m[1]), y:parseFloat(m[2])} : null };
  });
  const nearest = (p) => { let best=null; for (const n of nodes) { const d=Math.hypot(p[0]-n.x,p[1]-n.orbY); if(!best||d<best.d) best={d,id:n.id}; } return best; };
  let obstacleHits=0, linksWithHit=0; const hitDetail=[];
  for (const l of links) {
    const a = nearest(l.start).id, b = nearest(l.end).id;
    let hit=0;
    for (let i=2;i<23;i++) {
      const [px,py]=l.pts[i];
      for (const n of nodes) {
        if (n.id===a || n.id===b) continue;
        const inOrb = (px-n.x)**2 + (py-n.orbY)**2 <= 34.0**2;
        const c=n.card, inCard = px>c.x0-1 && px<c.x1+1 && py>c.y0-1 && py<c.y1+1;
        if (inOrb || inCard) { hit++; if (hitDetail.length<20) hitDetail.push({link:l.id,node:n.name}); break; }
      }
    }
    if (hit) { obstacleHits += hit; linksWithHit++; }
  }
  let sharedStart=0, sharedEnd=0;
  for (let i=0;i<links.length;i++) for (let j=i+1;j<links.length;j++) {
    if (Math.hypot(links[i].start[0]-links[j].start[0], links[i].start[1]-links[j].start[1]) < 4) sharedStart++;
    if (Math.hypot(links[i].end[0]-links[j].end[0], links[i].end[1]-links[j].end[1]) < 4) sharedEnd++;
  }
  let labelOverlaps=0;
  for (let i=0;i<links.length;i++) { const la=links[i].label; if (!la) continue;
    for (let j=i+1;j<links.length;j++) { const lb=links[j].label; if (!lb) continue;
      if (Math.abs(la.x-lb.x) < 86 && Math.abs(la.y-lb.y) < 20) labelOverlaps++; } }
  return { nNodes:nodes.length, nLinks:links.length, linksWithHit, obstacleHits, sharedStart, sharedEnd, labelOverlaps, hitDetail,
    nodes: nodes.map(n=>({id:n.id, left:n.x-66, top:n.y-37, d:0})), links: links.map(l=>({id:l.id, d:l.d})) };
}
"""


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


def check_anchor_math(data, classic, label):
    """按存档的节点/链路 d 计算端点与图标轮廓的间距（左上角/上边缘 = 圆/圆角方形真实轮廓）"""
    nodes = {n['id']: n for n in data['nodes']}
    gaps = []
    for l in data['links']:
        m = re.match(r'M\s+([-\d.]+)\s+([-\d.]+)\s+C\s+([-\d.]+)\s+([-\d.]+),\s+([-\d.]+)\s+([-\d.]+),\s+([-\d.]+)\s+([-\d.]+)', l['d'] or '')
        assert m, f'{label}: cannot parse path {l["id"]}'
        x0, y0, _, _, _, _, x3, y3 = map(float, m.groups())
        for px, py in ((x0, y0), (x3, y3)):
            best = None
            for nid, nd in nodes.items():
                cx, cy = nd['left'] + 66.0, nd['top'] + 36.0
                dd = math.hypot(px - cx, py - cy)
                if best is None or dd < best[0]: best = (dd, cx, cy)
            dd, cx, cy = best
            ux, uy = (px - cx) / (dd or 1), (py - cy) / (dd or 1)
            gap = dd - orb_boundary(ux, uy, classic)
            gaps.append(gap)
            assert -2.4 <= gap <= 0.25, f'{label}: {l["id"]} endpoint gap {gap:.2f}px'
    print(f'  {label}: {len(gaps)} endpoints gap {min(gaps):.2f} .. {max(gaps):.2f}px')


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1300)

        # ---------- 1) 图标库：39 类，16 个新图标两套风格均渲染 ----------
        keys = await page.evaluate("() => [...document.querySelectorAll('#libGrid .lib-card[data-lib-key]')].map(c => c.dataset.libKey)")
        assert len(keys) == 39, f'expected 39 library keys, got {len(keys)}'
        assert all(k in keys for k in NEW_KEYS), [k for k in NEW_KEYS if k not in keys]
        dark_art = await page.evaluate("""(ks) => Object.fromEntries(ks.map(k => {
            const c = document.querySelector('#libGrid .lib-card[data-lib-key="' + k + '"]');
            const ic = c && c.querySelector('.lib-icon');
            return [k, ic ? ic.innerHTML : ''];
        }))""", list(NEW_KEYS))
        for k in NEW_KEYS:
            assert len(dark_art[k]) > 120 and '<svg' in dark_art[k], f'dark icon missing: {k} ({len(dark_art[k])})'
        print(f'  icon library dark: {len(keys)} cards; new icons rendered: {sum(1 for k in NEW_KEYS if "<svg" in dark_art[k])}/16')
        await page.screenshot(path=os.path.join(OUT, 'v135_icons_lib_dark.png'))

        await page.click('#libStyleSwitch [data-lib-style="classic"]'); await page.wait_for_timeout(400)
        classic_art = await page.evaluate("""(ks) => Object.fromEntries(ks.map(k => {
            const c = document.querySelector('#libGrid .lib-card[data-lib-key="' + k + '"]');
            const ic = c && c.querySelector('.lib-icon');
            return [k, ic ? ic.innerHTML : ''];
        }))""", list(NEW_KEYS))
        for k in NEW_KEYS:
            assert len(classic_art[k]) > 120 and '<svg' in classic_art[k], f'classic icon missing: {k} ({len(classic_art[k])})'
            assert classic_art[k] != dark_art[k], f'classic icon identical to dark: {k}'
        print('  icon library classic: 16/16 new icons rendered and differ from dark')

        # ---------- 2) 空白画布逐个添加 6 个新设备，两套风格均正常渲染 ----------
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.click('[data-template="blank"]'); await page.wait_for_timeout(200)
        if await page.locator('#confirmOkBtn').is_visible():
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(700)
        await page.click('#libStyleSwitch [data-lib-style="dark"]'); await page.wait_for_timeout(300)
        demo = ['vpngw', 'honeypot', 'printer', 'cdn', 'mail', 'backup']
        for k in demo:
            await page.click(f'#libGrid .lib-card[data-lib-key="{k}"]'); await page.wait_for_timeout(120)
        nodes = await page.evaluate("""() => [...document.querySelectorAll('#nodesLayer .node')].map(el => ({
            cls: el.className, iconLen: (el.querySelector('.node-icon')||{}).innerHTML?.length || 0,
            svg: !!el.querySelector('.node-icon svg'), name: (el.querySelector('.node-name')||{}).textContent||'' }))""")
        assert len(nodes) == len(demo), f'expected {len(demo)} nodes, got {len(nodes)}'
        assert all(n['svg'] and n['iconLen'] > 120 for n in nodes), [(n['name'], n['iconLen']) for n in nodes]
        await page.screenshot(path=os.path.join(OUT, 'v135_new_icons_dark.png'))
        # 经典风格在“添加节点”时写入 node.iconStyle：切换到经典后清空画布重新添加
        await page.click('#libStyleSwitch [data-lib-style="classic"]'); await page.wait_for_timeout(400)
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.click('[data-template="blank"]'); await page.wait_for_timeout(200)
        if await page.locator('#confirmOkBtn').is_visible():
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(700)
        for k in demo:
            await page.click(f'#libGrid .lib-card[data-lib-key="{k}"]'); await page.wait_for_timeout(120)
        nodes_c = await page.evaluate("""() => [...document.querySelectorAll('#nodesLayer .node')].map(el => ({
            classic: el.classList.contains('style-classic'), iconLen: (el.querySelector('.node-icon')||{}).innerHTML?.length || 0,
            svg: !!el.querySelector('.node-icon svg'), name: (el.querySelector('.node-name')||{}).textContent||'' }))""")
        assert len(nodes_c) == len(demo) and all(n['classic'] and n['svg'] and n['iconLen'] > 120 for n in nodes_c), nodes_c
        await page.screenshot(path=os.path.join(OUT, 'v135_new_icons_classic.png'))
        print('  blank canvas: 6 new device nodes added and rendered in dark + classic')

        # ---------- 3) 路由指标：campus(dark) / classic ----------
        # 路由指标用全新浏览器上下文（IndexedDB 持久化不会带入上一个测试画布）
        ctx2 = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx2.new_page()
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1500)
        m1 = await page.evaluate(JS_METRICS)
        m1_geom = await page.evaluate("""() => ({ nodes: [...document.querySelectorAll('#nodesLayer .node')].map(el => ({ id: el.dataset.id, left: parseFloat(el.style.left), top: parseFloat(el.style.top) })),
            links: [...document.querySelectorAll('#linksRoot .link-group')].map(g => ({ id: g.dataset.id, d: g.querySelector('.link-base').getAttribute('d') })) })""")
        print('  campus:', {k: m1[k] for k in ('nNodes', 'nLinks', 'linksWithHit', 'obstacleHits', 'sharedStart', 'sharedEnd', 'labelOverlaps')})
        assert m1['linksWithHit'] == 0 and m1['obstacleHits'] == 0, m1['hitDetail']
        assert m1['sharedStart'] == 0 and m1['sharedEnd'] == 0, (m1['sharedStart'], m1['sharedEnd'])
        assert m1['labelOverlaps'] == 0, m1['labelOverlaps']
        check_anchor_math(m1_geom, False, 'campus(dark)')

        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.click('[data-template="classic"]'); await page.wait_for_timeout(900)
        if await page.locator('#confirmOkBtn').is_visible():
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(1000)
        m2 = await page.evaluate(JS_METRICS)
        m2_geom = await page.evaluate("""() => ({ nodes: [...document.querySelectorAll('#nodesLayer .node')].map(el => ({ id: el.dataset.id, left: parseFloat(el.style.left), top: parseFloat(el.style.top) })),
            links: [...document.querySelectorAll('#linksRoot .link-group')].map(g => ({ id: g.dataset.id, d: g.querySelector('.link-base').getAttribute('d') })) })""")
        print('  classic:', {k: m2[k] for k in ('nNodes', 'nLinks', 'linksWithHit', 'obstacleHits', 'sharedStart', 'sharedEnd', 'labelOverlaps')})
        assert m2['nNodes'] == 18 and m2['nLinks'] == 20
        assert m2['linksWithHit'] == 0 and m2['obstacleHits'] == 0, m2['hitDetail']
        assert m2['sharedStart'] == 0 and m2['sharedEnd'] == 0, (m2['sharedStart'], m2['sharedEnd'])
        assert m2['labelOverlaps'] == 0, m2['labelOverlaps']
        check_anchor_math(m2_geom, True, 'classic(18 nodes / 20 links)')
        await page.screenshot(path=os.path.join(OUT, 'v135_classic_routes.png'))

        assert not errs, errs
        print('V135 ICONS + ROUTES OK')
        await b.close()

asyncio.run(main())
