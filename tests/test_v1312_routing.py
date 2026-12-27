import asyncio, json, math, os, tempfile, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

# 复现用户 03:10 截图的扇出拓扑：路由器向下方 5 台终端/存储出线，原先 router→PC-02 绕左侧远路
NODES = [
    ('kali', 'kali', 'kali', '10.10.0.10', 306, 420),
    ('cloud', 'cloud', '云节点-01', '10.10.0.8', 588, 425),
    ('db', 'database', '数据库-01', '10.10.0.2', 850, 425),
    ('fw', 'firewall', '防火墙-01', '10.10.0.9', 588, 590),
    ('router', 'router', '路由器-01', '10.10.0.1', 588, 760),
    ('pc02', 'pc', 'PC-02', '10.10.0.6', 305, 1080),
    ('pc01', 'pc', 'PC-01', '10.10.0.5', 575, 1060),
    ('laptop', 'laptop', '笔记本-01', '10.10.0.4', 715, 1060),
    ('mobile', 'mobile', '移动终端-01', '10.10.0.7', 845, 1055),
    ('printer', 'printer', '打印机-01', '10.10.0.11', 390, 1355),
    ('nas', 'nas', 'NAS 存储-01', '10.10.0.3', 870, 1340),
]
LINKS = [
    ('l1', 'kali', 'cloud'), ('l2', 'cloud', 'db'), ('l3', 'cloud', 'fw'), ('l4', 'fw', 'router'),
    ('l5', 'router', 'pc02'), ('l6', 'router', 'pc01'), ('l7', 'router', 'laptop'), ('l8', 'router', 'mobile'),
    ('l9', 'router', 'nas'), ('l10', 'pc02', 'printer'), ('l11', 'printer', 'nas'), ('l12', 'pc01', 'printer'),
]
FAN = [('l5', 'router', 'pc02'), ('l6', 'router', 'pc01'), ('l7', 'router', 'laptop'), ('l8', 'router', 'mobile'), ('l9', 'router', 'nas')]

def fixture():
    nodes = []
    for nid, typ, name, ip, x, y in NODES:
        nodes.append({'id': nid, 'type': typ, 'name': name, 'ip': ip, 'x': x, 'y': y, 'status': 'online', 'privilege': 'unknown', 'findings': []})
    links = [{'id': lid, 'from': a, 'to': b} for lid, a, b in LINKS]
    zones = [
        {'id': 'z-internet', 'type': 'network', 'name': '互联网出口区', 'x': 380, 'y': 520, 'w': 760, 'h': 400, 'notes': ''},
        {'id': 'z-office', 'type': 'intranet', 'name': '内网业务区', 'x': 150, 'y': 960, 'w': 900, 'h': 540, 'notes': ''},
    ]
    return {'format': 'cyrilinfo-project', 'version': 2, 'app': 'CyrilInfo', 'projectName': '路由器扇出回归',
            'nodes': nodes, 'links': links, 'zones': zones,
            'ui': {'libStyle': 'dark', 'libMotion': 'auto', 'theme': 'dark', 'routeMode': 'straight'},
            'customIcons': [], 'pocs': {}}

async def wait_full(page, timeout=12.0):
    t0 = time.perf_counter(); last = None
    while time.perf_counter() - t0 < timeout:
        sn = await page.evaluate('window.__cyrilPerf.snapshot()')
        last = {k: sn.get(k) for k in ('routeQuality', 'routeLastMode', 'routeLastError', 'routePending', 'routeWorkerRuns')}
        if sn.get('routeQuality') == 'full' and sn.get('routeLastMode') == 'worker-full' and not sn.get('routePending') and not sn.get('routeLastError') and (sn.get('routeWorkerRuns') or 0) >= 1:
            return sn
        await page.wait_for_timeout(120)
    raise AssertionError(f'route full timeout {last}')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1600)
        await page.click('#projectBtn'); await page.wait_for_timeout(180)
        await page.click('[data-template="blank"]'); await page.wait_for_timeout(250)
        if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn')
        await page.wait_for_timeout(900)
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump(fixture(), f, ensure_ascii=False); path = f.name
        await page.set_input_files('#projectImportInput', path); await page.wait_for_timeout(900)
        if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn'); await page.wait_for_timeout(700)
        os.unlink(path)
        for _ in range(60):
            if await page.locator('#linksRoot .link-group').count() >= 12: break
            await page.wait_for_timeout(100)
        assert await page.locator('#linksRoot .link-group').count() == 12
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'true'
        snap = await wait_full(page)
        print('fan route snapshot:', {k: snap.get(k) for k in ('routeQuality', 'routeLastMode', 'routeWorkerRuns', 'routeWorkerMs')})
        res = await page.evaluate("""() => {
            const nodes = {}; document.querySelectorAll('#nodesLayer .node').forEach(el => { nodes[el.dataset.id] = {x: parseFloat(el.style.left)+66, y: parseFloat(el.style.top)+37}; });
            const out = {};
            document.querySelectorAll('#linksRoot .link-group').forEach(g => {
                const d = g.querySelector('.link-base').getAttribute('d');
                const nums = (d.match(/-?\\d+(?:\\.\\d+)?/g)||[]).map(Number); const pts=[]; for(let i=0;i+1<nums.length;i+=2) pts.push([nums[i],nums[i+1]]);
                let len=0; for(let i=1;i<pts.length;i++) len+=Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]);
                out[g.dataset.id] = {d, len, pts, segs: Math.max(0, pts.length-1)};
            });
            return {nodes, out};
        }""")
        nodes, paths = res['nodes'], res['out']
        for lid, a, bn in FAN:
            pa, pb = nodes[a], nodes[bn]
            eu = math.hypot(pa['x']-pb['x'], pa['y']-pb['y'])
            info = paths[lid]
            print(f"fan {lid} {a}->{bn}: euclid {eu:.0f} len {info['len']:.0f} segs {info['segs']} d={info['d']}")
            # 禁止远路：路径长度不超过直线距离的 1.45 倍 + 90px，且最多 2 次折弯（3 段）
            assert info['len'] <= eu * 1.45 + 90, (lid, eu, info['len'], info['d'])
            # l9 需绕过下方一排终端卡片，允许 3 次折弯；其余扇出最多 2 次折弯
            assert info['segs'] <= (4 if lid == 'l9' else 3), (lid, info['segs'], info['d'])
        # 路由器右侧/中部扇出必须是短路径（旧算法 router→pc02 会绕到 800px+）
        assert paths['l5']['len'] < 520, paths['l5']
        assert paths['l8']['len'] < 420, paths['l8']
        assert paths['l9']['len'] < 1000, paths['l9']
        # 所有链路：只允许横/竖/45°
        bad = []
        for lid, info in paths.items():
            for i in range(1, len(info['pts'])):
                dx = info['pts'][i][0]-info['pts'][i-1][0]; dy = info['pts'][i][1]-info['pts'][i-1][1]
                if max(abs(dx), abs(dy)) < 0.3: continue
                if not (abs(dx) < 0.25 or abs(dy) < 0.25 or abs(abs(dx)-abs(dy)) < 0.25): bad.append((lid, round(dx, 1), round(dy, 1)))
        print('bad dirs:', bad)
        assert not bad, bad
        await page.screenshot(path=os.path.join(OUT, 'v1312_routing_fan.png'))
        assert not errs, errs[:5]
        await b.close()
        print('V1312_ROUTING_TEST_OK')

asyncio.run(main())
