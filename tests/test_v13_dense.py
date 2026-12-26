import asyncio, json, os, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(ROOT, 'fixtures', 'dense_160.json')
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2300)
        snap0 = await page.evaluate('window.__cyrilPerf.snapshot()')
        print('boot snapshot:', {k: snap0[k] for k in ('backend', 'engineReady', 'iconsPre', 'workerCount', 'workerBroken', 'simCalls', 'simMs')})
        assert snap0['backend'] == 'rust-wasm' and snap0['engineReady']
        # 等待启动预渲染（39 类 × 3 键 = 117 张基础位图）完成，避免与密集导入的变体栅格化互相干扰
        await page.evaluate('window.__cyrilPerf.prerenderIcons()')
        snapBoot = await page.evaluate('window.__cyrilPerf.snapshot()')
        print('boot prerender done:', snapBoot['iconsPre'])
        assert snapBoot['iconsPre'] >= 117
        # 导入 160 节点密集夹具
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.set_input_files('#projectImportInput', FIX); await page.wait_for_timeout(500)
        t0 = time.perf_counter()
        await page.click('#confirmOkBtn')
        ok = False
        for _ in range(80):
            await page.wait_for_timeout(80)
            st = await page.evaluate("""() => ({ n: document.querySelectorAll('#nodesLayer .node').length, l: document.querySelectorAll('#linksRoot .link-group').length, s: window.__cyrilPerf.snapshot() })""")
            if st['n'] >= 160 and st['l'] >= 294:
                ok = True; break
        mount_ms = round((time.perf_counter() - t0) * 1000, 1)
        assert ok, f'dense mount timeout: {st}'
        print('mount wall ms:', mount_ms, 'snapshot:', {k: st['s'][k] for k in ('dense', 'nodesMounted', 'linksMounted', 'firstNodeMs', 'allNodesMs', 'allLinksMs', 'nodesPending', 'linksPending')})
        assert st['s']['dense'] and st['s']['nodesPending'] is False and st['s']['linksPending'] is False
        # 等 OS/容器/存储变体位图异步栅格化完成（160 个节点全部切换为 .art-pre）
        for _ in range(160):
            artn = await page.evaluate("document.querySelectorAll('.node-icon.art-pre').length")
            if artn >= 160: break
            await page.wait_for_timeout(100)
        print('variant prerender art-pre:', artn, 'snapshot iconsPre:', (await page.evaluate('window.__cyrilPerf.snapshot()'))['iconsPre'])
        assert artn == 160, artn
        await page.wait_for_timeout(250)
        dom = await page.evaluate("""() => ({
            nodeEls: document.querySelectorAll('.node *').length, linkEls: document.querySelectorAll('.link-group *').length,
            art: document.querySelectorAll('.node-icon.art-pre').length, inlineIcons: document.querySelectorAll('.node-icon > .cico, .node-icon > .ico').length,
            labelsHidden: getComputedStyle(document.querySelector('#linksRoot .link-label')).display,
            lod: document.querySelector('#canvas').classList.contains('lod-low'), denseMode: document.body.classList.contains('dense-mode')
        })""")
        print('dense DOM:', dom)
        assert dom['art'] == 160 and dom['lod'] and dom['labelsHidden'] == 'none' and dom['denseMode']
        await page.screenshot(path=os.path.join(OUT, 'v13_dense_desktop.png'))

        # ---------- 自动布局：优先走 Rust/WASM 内核 ----------
        await page.click('#autoLayoutBtn'); await page.wait_for_timeout(900)
        snap1 = await page.evaluate('window.__cyrilPerf.snapshot()')
        lay = {k: snap1[k] for k in ('backend', 'layoutCalls', 'layoutMs', 'nodesMounted', 'linksMounted', 'nodesPending', 'linksPending')}
        print('auto layout snapshot:', lay)
        assert snap1['layoutCalls'] >= 1 and snap1['layoutMs'] < 2000 and snap1['nodesMounted'] == 160 and snap1['linksMounted'] == 294
        toast_txt = await page.evaluate("() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent).join(' | ')")
        print('layout toast:', toast_txt)
        assert 'Rust/WASM' in toast_txt

        # ---------- 缩放放大后视口裁剪（cull），再适应画布恢复 ----------
        for _ in range(7):
            await page.click('#zoomInBtn'); await page.wait_for_timeout(90)
        await page.wait_for_timeout(700)
        cull = await page.evaluate("""() => ({ zoom: document.querySelector('#zoomValue').textContent, culledNodes: document.querySelectorAll('#nodesLayer .node.cull').length, culledLinks: document.querySelectorAll('#linksRoot .link-group.cull').length, hidden: window.__cyrilPerf.snapshot().cullHidden, lod: document.querySelector('#canvas').classList.contains('lod-low') })""")
        print('zoom in cull state:', cull)
        assert cull['culledNodes'] > 0 and cull['culledLinks'] > 0 and cull['hidden'] > 0 and not cull['lod']
        await page.click('#fitViewBtn'); await page.wait_for_timeout(700)
        cull2 = await page.evaluate("""() => ({ zoom: document.querySelector('#zoomValue').textContent, culledNodes: document.querySelectorAll('#nodesLayer .node.cull').length, culledLinks: document.querySelectorAll('#linksRoot .link-group.cull').length, lod: document.querySelector('#canvas').classList.contains('lod-low'), labelDisp: getComputedStyle(document.querySelector('#linksRoot .link-label')).display })""")
        print('fitView restored:', cull2)
        assert cull2['culledNodes'] == 0 and cull2['culledLinks'] == 0 and cull2['lod'] and cull2['labelDisp'] == 'none'

        # ---------- 密集图选中并编辑节点名称：走局部增量 patch ----------
        bb = await page.locator('.node[data-id="dn-001"] .node-orb').bounding_box()
        assert bb
        # v1.3.4：首次单击只聚焦节点（高亮 + 相邻链路流量细节），再点一次已聚焦图标才展开详情
        await page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await page.wait_for_timeout(350)
        first_sel = await page.evaluate("() => ({ selected: document.querySelectorAll('.node.selected').length, insp: !!document.querySelector('#npName'), live: document.querySelectorAll('#linksRoot .link-group.traffic-live').length })")
        print('dense first click (focus only):', first_sel)
        assert first_sel['selected'] == 1 and not first_sel['insp'] and first_sel['live'] >= 1
        await page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await page.wait_for_timeout(350)
        name_before = await page.input_value('#npName')
        assert name_before
        await page.fill('#npName', '核心边界-01'); await page.wait_for_timeout(650)
        edit = await page.evaluate("""() => ({
            label: document.querySelector('.node[data-id="dn-001"] .node-name').textContent,
            nodes: document.querySelectorAll('#nodesLayer .node').length,
            links: document.querySelectorAll('#linksRoot .link-group').length,
            pend: window.__cyrilPerf.snapshot().nodesPending,
            art: document.querySelectorAll('.node-icon.art-pre').length
        })""")
        print('after inline edit:', edit)
        assert edit['label'] == '核心边界-01' and edit['nodes'] == 160 and edit['links'] == 294 and edit['pend'] is False and edit['art'] == 160

        # ---------- 密集图连线模式：持久模式 + 单条链路增量插入 ----------
        await page.click('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(220)
        def orb_center(nid):
            return page.evaluate(f"""() => {{ const r = document.querySelector('.node[data-id="{nid}"] .node-orb').getBoundingClientRect(); return {{x: r.left + r.width/2, y: r.top + r.height/2}}; }}""")
        a = await orb_center('dn-001'); c = await orb_center('dn-003')
        await page.mouse.click(a['x'], a['y']); await page.wait_for_timeout(180)
        await page.mouse.click(c['x'], c['y']); await page.wait_for_timeout(380)
        dense_link = await page.evaluate("""() => ({
            links: document.querySelectorAll('#linksRoot .link-group').length,
            pending: window.__cyrilPerf.snapshot().linksPending,
            linkActive: document.querySelector('#canvasTools [data-tool="link"]').classList.contains('active'),
            selectedLinks: document.querySelectorAll('#linksRoot .link-group.selected').length,
            linkTitle: document.querySelectorAll('#linkTitle').length
        })""")
        print('dense link add:', dense_link)
        assert dense_link['links'] == 295 and dense_link['pending'] is False and dense_link['linkActive'] and dense_link['selectedLinks'] == 0 and dense_link['linkTitle'] == 0
        await page.keyboard.press('Escape'); await page.wait_for_timeout(200)

        snap2 = await page.evaluate('window.__cyrilPerf.snapshot()')
        print('final snapshot:', json.dumps({k: snap2[k] for k in ('backend', 'engineReady', 'layoutCalls', 'layoutMs', 'simCalls', 'simMs', 'iconsPre', 'workerCount', 'workerBroken', 'nodesMounted', 'linksMounted', 'dense')}, ensure_ascii=False))
        print('errors:', errs)
        assert not errs
        print('V13 DENSE OK')
        await b.close()

asyncio.run(main())