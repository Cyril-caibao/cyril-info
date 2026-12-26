import asyncio, json, os
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
os.makedirs(OUT, exist_ok=True)


async def desktop(b):
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    page = await ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
    step = 'load'
    try:
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2600)

        async def snap():
            return await page.evaluate("""() => {
                const insp = document.querySelector('#inspector');
                const links = Array.from(document.querySelectorAll('#linksRoot .link-group'));
                const live = links.filter(g => g.classList.contains('traffic-live'));
                const info = links.slice(0, 40).map(g => {
                    const lbl = g.querySelector('.link-label');
                    const cs = getComputedStyle(lbl);
                    const flow = g.querySelector('.link-flow');
                    const pkts = g.querySelectorAll('.pkt');
                    const visPkts = Array.from(pkts).filter(p => p.style.display !== 'none');
                    return {
                        id: g.dataset.id, live: g.classList.contains('traffic-live'),
                        down: g.classList.contains('down'), malicious: g.classList.contains('malicious'),
                        labelOpacity: cs.opacity, labelPE: cs.pointerEvents,
                        flowAnim: flow ? getComputedStyle(flow).animationName : 'lite',
                        flowOpacity: flow ? getComputedStyle(flow).opacity : 'lite',
                        flowDisplay: flow ? getComputedStyle(flow).display : 'lite',
                        pktVisible: visPkts.length, pkt0: pkts[0] ? pkts[0].style.display : null,
                        color: g.style.color, sw: g.style.getPropertyValue('--sw'),
                        text: g.querySelector('.link-label-text').textContent
                    };
                });
                const selectedCount = document.querySelectorAll('.node.selected').length;
                const selectedName = (document.querySelector('.node.selected .node-name') || {}).textContent || '';
                const hasNodeInspector = !!document.querySelector('#npName');
                const hasLinkInspector = !!document.querySelector('#linkTitle');
                return {
                    focus: selectedCount ? selectedName : null,
                    selectedKind: hasNodeInspector ? 'node' : (hasLinkInspector ? 'link' : null),
                    selectedCount: selectedCount, selectedName: selectedName,
                    trafficFocus: document.querySelector('#canvas').classList.contains('traffic-focus'),
                    liveCount: live.length, linkCount: links.length,
                    hasNodeInspector: hasNodeInspector,
                    monVisible: !!document.querySelector('#inspector .mon-hero'),
                    inspSnippet: insp ? insp.innerText.replace(/\\s+/g, ' ').slice(0, 60) : '',
                    info: info
                };
            }""")

        step = 'initial quiet'
        s0 = await snap()
        print('desktop initial:', {k: s0[k] for k in ('focus','selectedKind','selectedCount','trafficFocus','liveCount','linkCount','hasNodeInspector')})
        assert s0['focus'] is None and s0['selectedCount'] == 0 and s0['liveCount'] == 0 and not s0['hasNodeInspector'] and s0['monVisible']
        assert all(i['labelOpacity'] == '0' and i['labelPE'] == 'none' and i['pktVisible'] == 0 and i['flowAnim'] == 'none' and i['flowOpacity'] == '0' for i in s0['info']), 'initial links must be static/quiet'
        assert all(i['color'] == 'rgb(100, 116, 139)' for i in s0['info']), 'initial links should be neutral'
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_initial.png'))

        step = 'first click focus only'
        node = page.locator('.node', has_text='Web 网关 WEB-01')
        await node.click(); await page.wait_for_timeout(450)
        s1 = await snap()
        print('desktop first click:', {k: s1[k] for k in ('focus','selectedKind','selectedCount','selectedName','trafficFocus','liveCount','hasNodeInspector','monVisible')})
        live1 = [i for i in s1['info'] if i['live']]
        quiet1 = [i for i in s1['info'] if not i['live']]
        assert s1['selectedCount'] == 1 and s1['selectedName'] == 'Web 网关 WEB-01'
        assert s1['selectedKind'] is None and not s1['hasNodeInspector'] and s1['monVisible'], 'first click must only focus, not open details'
        assert s1['trafficFocus'] and s1['liveCount'] == len(live1) >= 1
        assert all(i['labelOpacity'] == '1' and i['labelPE'] == 'auto' and i['pktVisible'] > 0 and i['flowAnim'] == 'flowDash' and i['color'] != 'rgb(100, 116, 139)' for i in live1), live1[:2]
        assert all(i['labelOpacity'] == '0' and i['pktVisible'] == 0 and i['flowAnim'] == 'none' and i['color'] == 'rgb(100, 116, 139)' for i in quiet1), quiet1[:2]
        assert all(('Mbps' in i['text'] or 'Gbps' in i['text']) and '%' in i['text'] for i in live1), [i['text'] for i in live1[:4]]
        # live link labels show protocol · rate · util%
        print(' live link labels:', [i['text'] for i in live1[:4]])
        # 粒子沿曲线运动（动态特效真实生效）
        cx0 = await page.evaluate("() => { const p = document.querySelector('#linksRoot .link-group.traffic-live .pkt'); return p ? p.getAttribute('cx') : null; }")
        await page.wait_for_timeout(320)
        cx1 = await page.evaluate("() => { const p = document.querySelector('#linksRoot .link-group.traffic-live .pkt'); return p ? p.getAttribute('cx') : null; }")
        print(' particle cx:', cx0, '->', cx1)
        assert cx0 not in (None, '0') and cx1 not in (None, '0') and cx0 != cx1, (cx0, cx1)
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_single.png'))

        step = 'second click expands details'
        await node.click(); await page.wait_for_timeout(420)
        s2 = await snap()
        print('desktop second click:', {k: s2[k] for k in ('focus','selectedKind','selectedCount','trafficFocus','liveCount','hasNodeInspector')})
        assert s2['selectedKind'] == 'node' and s2['hasNodeInspector'] and s2['focus'] == s1['focus'] and s2['liveCount'] == s1['liveCount']
        assert await page.input_value('#npName') == 'Web 网关 WEB-01'
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_expanded.png'))

        step = 'click blank clears focus & details'
        await page.mouse.click(300, 650); await page.wait_for_timeout(420)
        s3 = await snap()
        print('desktop blank click:', {k: s3[k] for k in ('focus','selectedKind','selectedCount','trafficFocus','liveCount','hasNodeInspector','monVisible')})
        assert s3['focus'] is None and s3['selectedCount'] == 0 and s3['liveCount'] == 0 and not s3['hasNodeInspector'] and s3['monVisible']

        step = 'click link shows only that link traffic'
        pt = await page.evaluate("""() => {
            const groups = Array.from(document.querySelectorAll('#linksRoot .link-group'));
            for (const g of groups) {
                const hit = g.querySelector('.link-hit');
                if (!hit || !hit.getTotalLength) continue;
                const L = hit.getTotalLength(); if (!L) continue;
                for (const f of [0.5, 0.4, 0.6, 0.35, 0.65]) {
                    const p = hit.getPointAtLength(L * f);
                    const m = hit.getScreenCTM();
                    const x = p.x * m.a + p.y * m.c + m.e, y = p.x * m.b + p.y * m.d + m.f;
                    const el = document.elementFromPoint(x, y);
                    if (el && el.closest('.link-group') === g) return {x, y, id: g.dataset.id};
                }
            }
            return null;
        }""")
        print(' link click point:', pt)
        assert pt, 'no clickable link point'
        await page.mouse.click(pt['x'], pt['y']); await page.wait_for_timeout(420)
        s4 = await snap()
        print('desktop link click:', {k: s4[k] for k in ('focus','selectedKind','selectedCount','trafficFocus','liveCount','hasNodeInspector')})
        assert s4['focus'] is None and s4['selectedKind'] == 'link' and s4['liveCount'] == 1
        live4 = [i for i in s4['info'] if i['live']]
        assert len(live4) == 1 and live4[0]['id'] == pt['id'] and live4[0]['labelOpacity'] == '1'
        print(' link inspector title:', await page.locator('#linkTitle').inner_text())
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_link.png'))

        step = 'outage mode + focus endpoint shows down label statically'
        # 先点空白清除已选链路（否则链路故障模拟会优先中断当前选中链路），再切故障模式
        await page.mouse.click(300, 650); await page.wait_for_timeout(350)
        await page.select_option('#modeSelect', 'outage'); await page.wait_for_timeout(1300)
        assert await page.locator('.link-group.down').count() == 1
        await page.locator('.node', has_text='接入交换机 SW-A').first.click(); await page.wait_for_timeout(450)
        down_state = await page.evaluate("""() => {
            const g = document.querySelector('#linksRoot .link-group.down');
            if (!g) return null;
            const lbl = g.querySelector('.link-label'); const flow = g.querySelector('.link-flow');
            return { live: g.classList.contains('traffic-live'), labelOpacity: getComputedStyle(lbl).opacity,
                     text: g.querySelector('.link-label-text').textContent,
                     flowDisplay: flow ? getComputedStyle(flow).display : 'lite',
                     pktVisible: Array.from(g.querySelectorAll('.pkt')).filter(p => p.style.display !== 'none').length };
        }""")
        print('outage down link focused:', down_state)
        assert down_state and down_state['live'] and down_state['labelOpacity'] == '1' and '中断' in down_state['text']
        assert down_state['flowDisplay'] == 'none' and down_state['pktVisible'] == 0

        step = 'attack mode auto-focus target when nothing selected'
        await page.mouse.click(300, 650); await page.wait_for_timeout(350)
        await page.select_option('#modeSelect', 'attack'); await page.wait_for_timeout(1300)
        atk = await page.evaluate("""() => ({
            selected: document.querySelectorAll('.node.selected.under-attack').length,
            liveMal: document.querySelectorAll('.link-group.malicious.traffic-live').length,
            malTotal: document.querySelectorAll('.link-group.malicious').length,
            inspNode: !!document.querySelector('#npName'),
            liveLabel: (() => { const g = document.querySelector('.link-group.malicious.traffic-live .link-label'); return g ? getComputedStyle(g).opacity : null; })()
        })""")
        print('attack auto focus:', atk)
        assert atk['selected'] == 1 and atk['malTotal'] >= 1 and atk['liveMal'] >= 1 and not atk['inspNode'] and atk['liveLabel'] == '1'
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_attack.png'))
        await page.select_option('#modeSelect', 'normal'); await page.wait_for_timeout(700)

        print('desktop errors:', errs)
        assert not errs
        print('V134 FOCUS TRAFFIC DESKTOP OK')
    except Exception as e:
        print('DESKTOP FAILED at step:', step, '->', repr(e))
        try: await page.screenshot(path=os.path.join(OUT, 'v134_focus_desktop_fail.png'))
        except Exception: pass
        raise
    finally:
        await ctx.close()


async def mobile(b):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
    step = 'load'
    try:
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2600)

        async def snap():
            return await page.evaluate("""() => {
                const insp = document.querySelector('#inspector');
                const links = Array.from(document.querySelectorAll('#linksRoot .link-group'));
                const live = links.filter(g => g.classList.contains('traffic-live'));
                const selectedCount = document.querySelectorAll('.node.selected').length;
                const selectedName = (document.querySelector('.node.selected .node-name') || {}).textContent || '';
                const hasNodeInspector = !!document.querySelector('#npName');
                return {
                    focus: selectedCount ? selectedName : null,
                    selectedKind: hasNodeInspector ? 'node' : null,
                    selectedCount: selectedCount, selectedName: selectedName,
                    liveCount: live.length, linkCount: links.length,
                    inspOpen: insp ? (insp.classList.contains('open') && getComputedStyle(insp).display !== 'none' && insp.getBoundingClientRect().width > 0) : false,
                    hasNodeInspector: hasNodeInspector,
                    drawerBackdrop: document.querySelector('#drawerBackdrop') ? !document.querySelector('#drawerBackdrop').hidden : false
                };
            }""")

        step = 'initial'
        s0 = await snap()
        print('mobile initial:', s0)
        assert s0['selectedCount'] == 0 and s0['liveCount'] == 0 and not s0['inspOpen']
        if s0['drawerBackdrop']:
            await page.mouse.click(380, 400); await page.wait_for_timeout(300)

        step = 'first tap focuses only'
        node = page.locator('.node', has_text='Web 网关 WEB-01')
        bb = await node.bounding_box(); assert bb
        await page.touchscreen.tap(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await page.wait_for_timeout(500)
        s1 = await snap()
        print('mobile first tap:', s1)
        assert s1['selectedCount'] == 1 and s1['selectedName'] == 'Web 网关 WEB-01'
        assert s1['selectedKind'] is None and not s1['inspOpen'] and not s1['hasNodeInspector'], 'mobile first tap must only focus'
        assert s1['liveCount'] >= 1
        vis = await page.evaluate("""() => {
            const g = document.querySelector('#linksRoot .link-group.traffic-live');
            const lbl = g.querySelector('.link-label'); const flow = g.querySelector('.link-flow'); const pk = g.querySelector('.link-particles');
            return {opacity: getComputedStyle(lbl).opacity, pe: getComputedStyle(lbl).pointerEvents,
                    text: g.querySelector('.link-label-text').textContent,
                    pktShown: Array.from(g.querySelectorAll('.pkt')).filter(p => p.style.display !== 'none').length,
                    flowDisplay: flow ? getComputedStyle(flow).display : 'lite',
                    pktGroupDisplay: pk ? getComputedStyle(pk).display : 'lite',
                    zoomedOut: document.querySelector('#canvas').classList.contains('zoomed-out'),
                    zoom: document.querySelector('#zoomValue').textContent};
        }""")
        print(' mobile live link:', vis)
        assert vis['opacity'] == '1' and vis['pe'] == 'auto' and ('Mbps' in vis['text'] or 'Gbps' in vis['text']) and '%' in vis['text']
        # 即使移动端处于概览缩放（zoomed-out），聚焦节点的关联链路仍显示流动虚线 + 运动粒子
        assert vis['flowDisplay'] != 'none' and vis['pktGroupDisplay'] != 'none' and vis['pktShown'] > 0, vis
        mcx0 = await page.evaluate("() => { const p = document.querySelector('#linksRoot .link-group.traffic-live .pkt'); return p ? p.getAttribute('cx') : null; }")
        await page.wait_for_timeout(320)
        mcx1 = await page.evaluate("() => { const p = document.querySelector('#linksRoot .link-group.traffic-live .pkt'); return p ? p.getAttribute('cx') : null; }")
        print(' mobile particle cx:', mcx0, '->', mcx1)
        assert mcx0 not in (None, '0') and mcx1 not in (None, '0') and mcx0 != mcx1, (mcx0, mcx1)
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_mobile_single.png'))

        step = 'second tap expands drawer'
        bb2 = await node.bounding_box()
        await page.touchscreen.tap(bb2['x'] + bb2['width'] / 2, bb2['y'] + bb2['height'] / 2); await page.wait_for_timeout(600)
        s2 = await snap()
        print('mobile second tap:', s2)
        assert s2['selectedKind'] == 'node' and s2['inspOpen'] and s2['hasNodeInspector'] and s2['selectedCount'] == 1
        await page.screenshot(path=os.path.join(OUT, 'v134_focus_mobile_expanded.png'))

        step = 'close clears focus'
        await page.click('[data-action="close-insp"]'); await page.wait_for_timeout(450)
        s3 = await snap()
        print('mobile close:', s3)
        assert s3['selectedCount'] == 0 and s3['liveCount'] == 0 and not s3['inspOpen']
        print('mobile errors:', errs)
        assert not errs
        print('V134 FOCUS TRAFFIC MOBILE OK')
    except Exception as e:
        print('MOBILE FAILED at step:', step, '->', repr(e))
        try: await page.screenshot(path=os.path.join(OUT, 'v134_focus_mobile_fail.png'))
        except Exception: pass
        raise
    finally:
        await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            await desktop(b)
            await mobile(b)
        finally:
            await b.close()
        print('V134 FOCUS TRAFFIC OK')

asyncio.run(main())