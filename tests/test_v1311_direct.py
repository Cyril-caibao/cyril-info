"""v1.3.11：上下对齐节点的直线模式应直连，不再为了避开自身名称卡片而绕大弯。"""
import asyncio, json, os, tempfile, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

FIXTURE = {
    'format': 'cyrilinfo-project', 'version': 2, 'app': 'CyrilInfo',
    'projectName': '直连直线复现',
    'nodes': [
        {'id': 'n-cloud', 'type': 'cloud', 'name': '云节点-01', 'ip': '10.10.0.8', 'model': '云节点', 'status': 'online', 'x': 600, 'y': 300, 'tags': ['外网'], 'notes': ''},
        {'id': 'n-fw', 'type': 'firewall', 'name': '防火墙-01', 'ip': '10.10.0.9', 'model': '防火墙', 'status': 'online', 'x': 600, 'y': 650, 'privilege': 'admin', 'tags': ['边界'], 'notes': ''},
        {'id': 'n-router', 'type': 'router', 'name': '路由器-01', 'ip': '10.10.0.1', 'model': '路由器', 'status': 'online', 'x': 600, 'y': 805, 'privilege': 'network', 'tags': ['网络'], 'notes': ''},
    ],
    'links': [
        {'id': 'l-cloud-fw', 'from': 'n-cloud', 'to': 'n-fw', 'protocol': 'TCP', 'bandwidth': 1000, 'traffic': 300},
        {'id': 'l-fw-router', 'from': 'n-fw', 'to': 'n-router', 'protocol': 'TCP', 'bandwidth': 1000, 'traffic': 300},
    ],
    'zones': [{'id': 'z-ext', 'type': 'ext', 'name': '互联网出口区', 'x': 380, 'y': 540, 'w': 680, 'h': 380, 'notes': ''}],
    'ui': {'theme': 'dark', 'routeMode': 'straight'},
    'customIcons': [], 'pocs': {},
}

async def wait_full(page, timeout=12.0):
    t0 = time.perf_counter(); last = None
    while time.perf_counter() - t0 < timeout:
        sn = await page.evaluate('window.__cyrilPerf.snapshot()')
        last = {k: sn.get(k) for k in ('routeQuality', 'routeLastMode', 'routeLastError', 'routePending', 'routeWorkerRuns', 'routeWorkerMs')}
        if sn.get('routeQuality') == 'full' and sn.get('routeLastMode') == 'worker-full' and not sn.get('routePending') and not sn.get('routeLastError'):
            return sn
        await page.wait_for_timeout(120)
    raise AssertionError(f'route full wait timeout, last={last}')

async def main():
    fd, path = tempfile.mkstemp(prefix='cyril_v1311_', suffix='.json')
    os.close(fd)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(FIXTURE, f, ensure_ascii=False)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1500)
        await page.click('#projectBtn'); await page.wait_for_timeout(150)
        await page.set_input_files('#projectImportInput', path); await page.wait_for_timeout(350)
        await page.click('#confirmOkBtn')
        for _ in range(80):
            await page.wait_for_timeout(100)
            if await page.locator('#nodesLayer .node').count() == 3:
                break
        assert await page.locator('#nodesLayer .node').count() == 3, '导入后应有 3 个节点'
        await page.wait_for_timeout(500)
        if await page.locator('#straightModeBtn').get_attribute('aria-pressed') != 'true':
            await page.click('#straightModeBtn')
        snap = await wait_full(page)
        print('direct vertical full:', {k: snap[k] for k in ('routeQuality', 'routeLastMode', 'routeWorkerRuns', 'routeWorkerMs')})
        paths = await page.evaluate("""() => Array.from(document.querySelectorAll('#linksRoot .link-group')).map(g => ({id:g.dataset.id, d:g.querySelector('.link-base').getAttribute('d')}))""")
        print('direct paths:', paths)
        assert len(paths) == 2, paths
        by_id = {x['id']: x['d'] for x in paths}
        for lid, min_gap in [('l-cloud-fw', 250), ('l-fw-router', 70)]:
            d = by_id.get(lid, '')
            nums = [float(v) for v in (__import__('re').findall(r'-?\d+(?:\.\d+)?', d))]
            assert len(nums) == 4, (lid, d)   # 仅两个端点：一条直线，没有中间折点
            x1, y1, x2, y2 = nums
            assert abs(x1 - x2) < 0.25, (lid, '应竖向直连', d)
            assert abs(x1 - 600.0) < 1.5, (lid, '应沿节点中线直连', d)
            assert y2 - y1 >= min_gap, (lid, '直连距离异常', d)
            assert ' C ' not in d and ' Q ' not in d, (lid, d)
        await page.screenshot(path=os.path.join(OUT, 'v1311_test_direct.png'))
        assert not errs, errs
        await b.close()
    try: os.remove(path)
    except OSError: pass
    print('V1311_DIRECT_TEST_OK')

if __name__ == '__main__':
    asyncio.run(main())
