import asyncio, json, os, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(ROOT, 'fixtures', 'unbounded.json')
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
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1200)

        # 1) 导入负世界坐标工程：负坐标节点 / 分区 / 链路都应正常显示
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.set_input_files('#projectImportInput', FIX); await page.wait_for_timeout(500)
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(1400)
        info = await page.evaluate("""() => {
          const node = document.querySelector('#nodesLayer .node');
          const vr = document.querySelector('#canvas').getBoundingClientRect();
          const nr = node.getBoundingClientRect();
          const link = document.querySelector('#linksRoot .link-group path');
          const lr = link ? link.getBoundingClientRect() : null;
          const zone = document.querySelector('.zones-layer .zone');
          const zr = zone ? zone.getBoundingClientRect() : null;
          const world = getComputedStyle(document.querySelector('#world')).transform;
          const linksSvg = document.querySelector('#linksSvg');
          return {
            nodeLeft: node.style.left, nodeTop: node.style.top,
            nodeVisible: nr.left >= vr.left - 40 && nr.right <= vr.right + 40 && nr.top >= vr.top - 40 && nr.bottom <= vr.bottom + 40,
            linkD: link ? link.getAttribute('d').slice(0, 60) : null, linkRect: lr ? [lr.left, lr.top, lr.width, lr.height] : null,
            linkVisibleInViewport: lr ? (lr.right > vr.left && lr.left < vr.right && lr.bottom > vr.top && lr.top < vr.bottom) : false,
            zoneRect: zr ? [zr.left, zr.top, zr.width, zr.height] : null,
            zoneVisibleInViewport: zr ? (zr.right > vr.left && zr.left < vr.right && zr.bottom > vr.top && zr.top < vr.bottom) : false,
            linksSvgBox: [linksSvg.getBoundingClientRect().width, linksSvg.getBoundingClientRect().height],
            transform: world
          };
        }""")
        print('negative world:', json.dumps(info, ensure_ascii=False))
        assert info['nodeVisible'] and info['linkD'] and info['linkVisibleInViewport'] and info['zoneVisibleInViewport'], info
        await page.screenshot(path=os.path.join(OUT, 'v13_unbounded_negative.png'))

        # 2) 平移无边界：连续 6 次从画布中部向下拖 620px（每次增加 panY），世界坐标持续上移，无停住
        tf = []
        for i in range(6):
            await page.mouse.move(700, 190); await page.mouse.down()
            await page.mouse.move(700, 810, steps=6); await page.mouse.up()
            await page.wait_for_timeout(90)
            m = await page.evaluate("""() => { const t = getComputedStyle(document.querySelector('#world')).transform; const p = t.match(/matrix\\(([^)]+)\\)/); const v = p ? p[1].split(',').map(Number) : [1,0,0,1,0,0]; return [v[4], v[5]]; }""")
            tf.append(m)
        print('pan translations:', tf)
        assert all(tf[i+1][1] > tf[i][1] + 500 for i in range(len(tf)-1)), tf
        # 3) 极端负 y 区域落点新增节点：从图标库点击添加，坐标不受 clamp（应落在当前视野世界坐标，远小于 70）
        #    此时 pan 很大，viewport 中心世界坐标 y 为负
        await page.click('.lib-card[data-lib-key="router"]'); await page.wait_for_timeout(300)
        add = await page.evaluate("""() => { const els=[...document.querySelectorAll('#nodesLayer .node')]; const n=els[els.length-1]; return {left:n.style.left, top:n.style.top, name:n.querySelector('.node-name')?.textContent}; }""")
        print('added in far region:', add)
        lv = float(add['left'].replace('px','')); tv = float(add['top'].replace('px',''))
        assert lv < 0 or tv < -1000, add
        await page.screenshot(path=os.path.join(OUT, 'v13_unbounded_far_add.png'))

        # 4) 将已有节点向上拖出原有限制（反复从底部向上拖），坐标应突破 ~-70 并继续变小
        ys = []
        for i in range(4):
            # 先保证节点在画面中：点击 fit 后回到起点再拖？改用当前新节点仍在视口内，直接向上拖
            box = await page.evaluate("""() => { const els=[...document.querySelectorAll('#nodesLayer .node')]; const n=els[els.length-1]; const r=n.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]; }""")
            await page.mouse.move(box[0], box[1]); await page.mouse.down()
            await page.mouse.move(box[0], 12, steps=8); await page.mouse.up(); await page.wait_for_timeout(150)
            y = await page.evaluate("""() => { const els=[...document.querySelectorAll('#nodesLayer .node')]; const n=els[els.length-1]; return parseFloat(n.style.top); }""")
            ys.append(y)
            if box[1] < 120: break
        print('node drag tops:', ys)
        assert ys and ys[0] < -1000, ys
        assert not errs, errs
        print('UNBOUNDED_OK')
        await b.close()

asyncio.run(main())
