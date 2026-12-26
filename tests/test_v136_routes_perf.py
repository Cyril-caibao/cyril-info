"""v1.3.6 专项测试：
1) 四侧出线（上/右/下/左四侧均有链路）+ 低弯曲走线：三模板避障 0 命中、端点不共享、标签不重叠、弯曲幅度较 v1.3.5 大幅下降；
2) 多线程后台路由：Worker 返回完整低弯结果（routeQuality=full / routeWorkerRuns>0 / workerBroken=false），拖拽后自动后台补齐；
3) 布局签名缓存：切工具等未改动布局的操作不再重算路由（routeComputes 不增、routeCacheHits 增加）；
4) 拖拽轻量路由：拖拽帧只走 fast/lite 纯路由，routeDragAvgMs 受控且松手后 DOM 三条路径完全一致；
5) 预渲染缓存：启动预渲染 117+ 键快速完成、无挂起请求。
"""
import asyncio, json, math, os, re, statistics
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')
FIX = json.load(open(os.path.join(ROOT, 'fixtures', 'templates_routing.json'), encoding='utf-8'))

JS_METRICS = r"""
() => {
  const nodes = [...document.querySelectorAll('#nodesLayer .node')].map(el => {
    const left = parseFloat(el.style.left), top = parseFloat(el.style.top);
    const x = left + 66, y = top + 37;
    const badge = el.querySelector('.node-badges') && el.querySelector('.node-badges').children.length > 0;
    return { id: el.dataset.id, x, y, orbY: y - 1,
      card: { x0: x - 66.5, x1: x + 66.5, y0: y + 42.4, y1: y + (badge ? 102.6 : 88.2) } };
  });
  const links = [...document.querySelectorAll('#linksRoot .link-group')].map(g => {
    const path = g.querySelector('.link-base');
    const total = path.getTotalLength();
    const pts = [];
    for (let i = 0; i <= 24; i++) { const p = path.getPointAtLength(total * i / 24); pts.push([p.x, p.y]); }
    const d = path.getAttribute('d') || '';
    const paths = ['link-hit', 'link-base', 'link-flow'].map(c => (g.querySelector('.' + c) || {}).getAttribute ? g.querySelector('.' + c).getAttribute('d') : null);
    const m = /M\s*([-\d.]+)[ ,]+([-\d.]+)\s*C\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)/.exec(d);
    let bend = 0, len = 0, sideA = -1, sideB = -1;
    if (m) {
      const [x0, y0, c1x, c1y, c2x, c2y, x3, y3] = m.slice(1).map(Number);
      const dx = x3 - x0, dy = y3 - y0; len = Math.hypot(dx, dy) || 1;
      const dist = (px, py) => Math.abs((px - x0) * dy - (py - y0) * dx) / len;
      bend = (dist(c1x, c1y) + dist(c2x, c2y)) / 2;
      const nearest = (px, py) => { let best = null; for (const n of nodes) { const dd = Math.hypot(px - n.x, py - n.orbY); if (!best || dd < best.d) best = { d: dd, n }; } return best; };
      const sideOf = (px, py) => { const b = nearest(px, py); const ux = px - b.n.x, uy = py - b.n.orbY; return Math.abs(ux) > Math.abs(uy) ? (ux >= 0 ? 1 : 3) : (uy >= 0 ? 2 : 0); };
      sideA = sideOf(x0, y0); sideB = sideOf(x3, y3);
    }
    const lab = g.querySelector('.link-label'); const tr = lab ? lab.getAttribute('transform') : '';
    const lm = /translate\(([-\d.]+),([-\d.]+)\)/.exec(tr || '');
    return { id: g.dataset.id, pts, d, paths, bend, len, sideA, sideB,
      start: pts[0], end: pts[pts.length - 1], label: lm ? { x: parseFloat(lm[1]), y: parseFloat(lm[2]) } : null };
  });
  const nearestId = p => { let best = null; for (const n of nodes) { const d = Math.hypot(p[0] - n.x, p[1] - n.orbY); if (!best || d < best.d) best = { d, id: n.id }; } return best.id; };
  let obstacleHits = 0, sharedStart = 0, sharedEnd = 0, labelOverlaps = 0, midOverlaps = 0;
  for (const l of links) {
    const a = nearestId(l.start), b = nearestId(l.end);
    for (let i = 2; i < 23; i++) {
      const [px, py] = l.pts[i];
      for (const n of nodes) {
        if (n.id === a || n.id === b) continue;
        const inOrb = (px - n.x) ** 2 + (py - n.orbY) ** 2 <= 34.0 ** 2;
        const c = n.card, inCard = px > c.x0 - 1 && px < c.x1 + 1 && py > c.y0 - 1 && py < c.y1 + 1;
        if (inOrb || inCard) { obstacleHits++; break; }
      }
    }
  }
  for (let i = 0; i < links.length; i++) for (let j = i + 1; j < links.length; j++) {
    if (Math.hypot(links[i].start[0] - links[j].start[0], links[i].start[1] - links[j].start[1]) < 4) sharedStart++;
    if (Math.hypot(links[i].end[0] - links[j].end[0], links[i].end[1] - links[j].end[1]) < 4) sharedEnd++;
    const la = links[i].label, lb = links[j].label;
    if (la && lb && Math.abs(la.x - lb.x) < 86 && Math.abs(la.y - lb.y) < 20) labelOverlaps++;
    if (Math.hypot(links[i].pts[12][0] - links[j].pts[12][0], links[i].pts[12][1] - links[j].pts[12][1]) < 12) midOverlaps++;
  }
  const bends = links.map(l => l.bend); const sides = [0, 0, 0, 0];
  links.forEach(l => { if (l.sideA >= 0) sides[l.sideA]++; if (l.sideB >= 0) sides[l.sideB]++; });
  const triplesEqual = links.every(l => l.paths[0] === l.paths[1] && l.paths[1] === l.paths[2]);
  return {
    nodes: nodes.length, links: links.length, obstacleHits, sharedStart, sharedEnd, labelOverlaps, midOverlaps,
    sides, maxBend: +Math.max(...bends).toFixed(1), avgBend: +(bends.reduce((a, b) => a + b, 0) / Math.max(1, bends.length)).toFixed(2),
    lengths: links.map(l => +l.len.toFixed(1)), triplesEqual
  };
}
"""

async def get_snap(page):
    return await page.evaluate('window.__cyrilPerf.snapshot()')

async def wait_full(page, timeout_ms=3500):
    for _ in range(int(timeout_ms / 80)):
        s = await get_snap(page)
        if s['routeQuality'] == 'full' and not s['routePending'] and s['routeWorkerPending'] == 0:
            return s
        await page.wait_for_timeout(80)
    return await get_snap(page)

async def goto_template(page, key):
    await page.click('#projectBtn'); await page.wait_for_timeout(180)
    await page.click(f'[data-template="{key}"]'); await page.wait_for_timeout(450)
    if await page.locator('#confirmOkBtn').is_visible():
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(450)

async def drag_bench(page):
    info = await page.evaluate("""() => {
      const nodes = [...document.querySelectorAll('#nodesLayer .node')];
      const links = [...document.querySelectorAll('#linksRoot .link-group')];
      const cnt = {};
      for (const g of links) {
        const p = g.querySelector('.link-base'); const L = p.getTotalLength(); const a = p.getPointAtLength(0), b = p.getPointAtLength(L);
        let ba = null, bb = null;
        for (const el of nodes) {
          const x = parseFloat(el.style.left) + 66, y = parseFloat(el.style.top) + 37;
          const da = Math.hypot(a.x - x, a.y - (y - 1)), db = Math.hypot(b.x - x, b.y - (y - 1));
          if (!ba || da < ba.d) ba = { d: da, id: el.dataset.id };
          if (!bb || db < bb.d) bb = { d: db, id: el.dataset.id };
        }
        cnt[ba.id] = (cnt[ba.id] || 0) + 1; cnt[bb.id] = (cnt[bb.id] || 0) + 1;
      }
      let best = null;
      for (const el of nodes) { const c = cnt[el.dataset.id] || 0; if (!best || c > best.c) best = { id: el.dataset.id, c, el }; }
      const r = best.el.querySelector('.node-orb').getBoundingClientRect();
      return { id: best.id, deg: best.c, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }""")
    x0, y0 = info['x'], info['y']; dx, dy = 70, 35
    s0 = await get_snap(page)
    await page.evaluate("""() => { window.__fr = []; window.__rec = true; let last = performance.now(); function tick(t) { if (!window.__rec) return; window.__fr.push(t - last); last = t; requestAnimationFrame(tick); } requestAnimationFrame(tick); }""")
    await page.mouse.move(x0, y0); await page.mouse.down()
    for i in range(1, 36):
        await page.mouse.move(x0 + dx * i / 35, y0 + dy * i / 35)
        await page.wait_for_timeout(12)
    await page.mouse.up(); await page.wait_for_timeout(220)
    fr = await page.evaluate("() => { window.__rec = false; return window.__fr.slice(1); }")
    s1 = await wait_full(page, 3000)
    metrics = await page.evaluate(JS_METRICS)
    fs = sorted(fr)
    return {
        'node': info['id'], 'frames': len(fr), 'avgFrameMs': round(statistics.mean(fr), 2) if fr else 0,
        'p95Ms': round(fs[int(len(fs) * 0.95)], 1) if fr else 0,
        'routeDragCalls': s1['routeDragCalls'] - s0['routeDragCalls'],
        'routeDragAvgMs': round((s1['routeDragAvgMs'] if s1['routeDragCalls'] else 0), 2),
        'workerRunsDelta': s1['routeWorkerRuns'] - s0['routeWorkerRuns'],
        'routeComputesDelta': s1['routeComputes'] - s0['routeComputes'],
        'snapAfter': s1, 'triplesEqual': metrics['triplesEqual'],
    }

def check_base_metrics(label, m, s):
    print(f'  {label}: nodes={m["nodes"]} links={m["links"]} sides={m["sides"]} maxBend={m["maxBend"]} avgBend={m["avgBend"]} '
          f'obstacleHits={m["obstacleHits"]} shared={m["sharedStart"]}/{m["sharedEnd"]} labelOv={m["labelOverlaps"]} midOv={m["midOverlaps"]} '
          f'routeQuality={s["routeQuality"]} workerRuns={s["routeWorkerRuns"]} ms={s["routeMs"]}')
    assert m['obstacleHits'] == 0, f'{label}: obstacle hits {m["obstacleHits"]}'
    assert m['sharedStart'] == 0 and m['sharedEnd'] == 0, f'{label}: shared endpoints {m["sharedStart"]}/{m["sharedEnd"]}'
    assert m['labelOverlaps'] == 0 and m['midOverlaps'] == 0, f'{label}: overlaps labels={m["labelOverlaps"]} mids={m["midOverlaps"]}'
    assert all(c > 0 for c in m['sides']), f'{label}: not all four sides used: {m["sides"]}'
    assert m['triplesEqual'], f'{label}: link-hit/link-base/link-flow path mismatch'
    assert s['workerBroken'] is False, f'{label}: worker broken'
    assert s['routeQuality'] == 'full', f'{label}: routeQuality={s["routeQuality"]}'
    assert s['routeWorkerRuns'] >= 1, f'{label}: routeWorkerRuns={s["routeWorkerRuns"]}'
    assert s['routePending'] is False and s['routeWorkerPending'] == 0
    assert s['routeLastError'] == '', s['routeLastError']

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load')
        # 1) 启动预渲染 + 后台图标缓存：117 个基础键在 2.5s 内完成，无挂起请求
        s_boot = None
        for _ in range(30):
            await page.wait_for_timeout(100)
            s_boot = await get_snap(page)
            if s_boot['iconsPre'] >= 117 and s_boot['iconPending'] == 0:
                break
        print('boot prerender:', {k: s_boot[k] for k in ('iconsPre', 'iconCacheCount', 'iconPending', 'iconMainRuns', 'iconFailures', 'workerBroken', 'workerCount')})
        assert s_boot['workerBroken'] is False and s_boot['workerCount'] >= 1
        assert s_boot['iconsPre'] >= 117, s_boot['iconsPre']
        assert s_boot['iconCacheCount'] >= 117, s_boot['iconCacheCount']
        assert s_boot['iconPending'] == 0, s_boot['iconPending']

        # 2) campus：四侧出线 + 低弯曲 + 避障 + Worker 完整结果
        s = await wait_full(page, 3000)
        m = await page.evaluate(JS_METRICS)
        check_base_metrics('campus', m, s)
        assert m['maxBend'] <= 40, m['maxBend']
        assert m['avgBend'] <= 25, m['avgBend']

        # 3) 布局签名缓存：切工具不重算路由
        s0 = await get_snap(page)
        await page.click('[data-tool="link"]'); await page.wait_for_timeout(120)
        await page.click('[data-tool="select"]'); await page.wait_for_timeout(120)
        s1 = await get_snap(page)
        print('cache hit:', {'computes': (s0['routeComputes'], s1['routeComputes']), 'hits': (s0['routeCacheHits'], s1['routeCacheHits']), 'quality': s1['routeQuality']})
        assert s1['routeComputes'] == s0['routeComputes'], 'cache miss on unchanged layout'
        assert s1['routeCacheHits'] >= s0['routeCacheHits'] + 1
        assert s1['routeQuality'] == 'full'

        # 4) 节点拖拽：fast 路由（不冻结主线程），松手后 Worker 后台补齐 full
        d = await drag_bench(page)
        print('campus drag:', {k: d[k] for k in ('node', 'frames', 'avgFrameMs', 'p95Ms', 'routeDragCalls', 'routeDragAvgMs', 'workerRunsDelta', 'routeComputesDelta', 'triplesEqual')})
        assert d['routeDragCalls'] >= 5, d['routeDragCalls']
        assert d['routeDragAvgMs'] <= 25, d['routeDragAvgMs']
        assert d['routeComputesDelta'] >= d['routeDragCalls'], d
        assert d['workerRunsDelta'] >= 1, d['workerRunsDelta']
        assert d['snapAfter']['routeQuality'] == 'full'
        assert d['triplesEqual'], 'DOM link paths inconsistent after drag settle'

        # 5) classic：低弯曲幅度对比 v1.3.5 基线（maxBend 269.82 / avgBend 82.37）
        await goto_template(page, 'classic')
        s = await wait_full(page, 3000)
        m = await page.evaluate(JS_METRICS)
        check_base_metrics('classic', m, s)
        base = FIX['classic_drag']
        assert m['maxBend'] < 140, f'classic maxBend {m["maxBend"]}'
        assert m['avgBend'] < 45, f'classic avgBend {m["avgBend"]}'
        dclassic = await drag_bench(page)
        print('classic drag:', {k: dclassic[k] for k in ('node', 'frames', 'avgFrameMs', 'p95Ms', 'routeDragCalls', 'routeDragAvgMs', 'workerRunsDelta', 'triplesEqual')})
        assert dclassic['routeDragCalls'] >= 5 and dclassic['routeDragAvgMs'] <= 25
        assert dclassic['workerRunsDelta'] >= 1 and dclassic['triplesEqual']

        # 6) ecommerce
        await goto_template(page, 'ecommerce')
        s = await wait_full(page, 3000)
        m = await page.evaluate(JS_METRICS)
        check_base_metrics('ecommerce', m, s)
        assert m['maxBend'] <= 45 and m['avgBend'] <= 25, (m['maxBend'], m['avgBend'])

        if errs: print('console errors:', errs[:10])
        assert not errs, errs[:5]
        print('V136 ROUTES + PERF OK')
        await b.close()

asyncio.run(main())
