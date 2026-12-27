import asyncio, json, os
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8866/CyrilInfo.html'
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = f'{ROOT}/shots'
TMP = '/tmp/cyril_v12_export.json'

PRIV_IDS = ['unknown', 'guest', 'user', 'service', 'admin', 'domainadmin', 'root', 'network']
OS_GROUPS = ['Windows 系统', 'Linux 系统', 'macOS 系统', '网关 / 路由系统', '安全网关 / 防火墙', '虚拟化平台', '容器平台', '移动终端']


async def theme_state(page):
    return await page.evaluate("""() => ({
        theme: document.documentElement.dataset.theme,
        bodyCls: document.body.className,
        bg: getComputedStyle(document.body).backgroundColor,
        canvasBg: getComputedStyle(document.querySelector('#canvas')).backgroundColor,
        meta: (document.querySelector('meta[name="theme-color"]') || {}).content || '',
        scheme: (document.querySelector('meta[name="color-scheme"]') || {}).content || '',
        title: (document.querySelector('#themeBtn') || {}).title || '',
        pressed: (document.querySelector('#themeBtn') || {getAttribute: () => null}).getAttribute('aria-pressed'),
        ls: localStorage.getItem('cyril_theme'),
        sw: document.documentElement.scrollWidth, iw: innerWidth
    })""")


async def choose_template(page, key, confirm=True):
    await page.click('#projectBtn'); await page.wait_for_timeout(180)
    await page.click(f'[data-template="{key}"]'); await page.wait_for_timeout(280)
    if confirm and await page.locator('#confirmModal:not([hidden])').count():
        await page.click('#confirmOkBtn')
    await page.wait_for_timeout(950)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])

        # ============================== DESKTOP ==============================
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1, accept_downloads=True)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2200)

        # ---------- 1. white theme toggle ----------
        t0 = await theme_state(page)
        print('initial theme:', t0)
        assert t0['theme'] == 'dark' and t0['title'] == '切换白色主题' and t0['pressed'] == 'false', t0
        assert await page.locator('#themeBtn').count() == 1
        await page.click('#themeBtn'); await page.wait_for_timeout(550)
        t1 = await theme_state(page)
        print('after theme toggle:', t1)
        assert t1['theme'] == 'light' and t1['bodyCls'].find('theme-light') >= 0, t1
        assert t1['bg'] == 'rgb(238, 243, 250)' and t1['canvasBg'] == 'rgb(238, 243, 250)', t1
        assert t1['title'] == '切换深色主题' and t1['pressed'] == 'true', t1
        assert t1['meta'] == '#f2f6fb' and t1['scheme'] == 'light', t1
        assert t1['ls'] == 'light', t1
        assert await page.evaluate("getComputedStyle(document.querySelector('#inspector')).backgroundColor") == 'rgb(255, 255, 255)'

        # classic template keeps theme
        await choose_template(page, 'classic')
        assert await page.locator('.node').count() == 18 and await page.locator('.zone').count() == 6
        assert (await theme_state(page))['theme'] == 'light'
        assert await page.locator('#libStyleSwitch [data-lib-style="classic"].active').count() == 1
        print('classic loaded in light theme: 18 nodes / 6 zones')

        # ---------- 2. select gateway; light select styling fixed; privilege icons ----------
        gw = page.locator('.node', has_text='出口网关 · OpenWrt 19.07')
        # v1.3.4：首次单击只聚焦图标，再点同一个已聚焦图标才展开右侧详情栏
        await gw.locator('.node-orb').click(); await page.wait_for_timeout(450)
        assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
        await gw.locator('.node-orb').click(); await page.wait_for_timeout(450)
        assert await page.locator('.node-insp-top').count() == 1
        assert await page.input_value('#npOs') == 'openwrt-19.07'
        assert await page.input_value('#npPriv') == 'admin'
        sel = await page.evaluate("""() => {
            const s = document.querySelector('#npOs'), c = getComputedStyle(s), r = s.getBoundingClientRect();
            return {repeat: c.backgroundRepeat, pos: c.backgroundPosition, size: c.backgroundSize, color: c.backgroundColor,
                    h: r.height, img: c.backgroundImage.slice(0, 30), optBg: getComputedStyle(document.querySelector('#npPriv option')).backgroundColor};
        }""")
        print('light select style:', sel)
        assert sel['repeat'] == 'no-repeat' and ('9px' in sel['pos']) and sel['h'] <= 37, sel
        assert sel['color'] == 'rgb(255, 255, 255)' and sel['img'].startswith('url("data:image/svg+xml'), sel

        nb_priv = await page.locator('.node .nb-priv').count()
        nb_priv_ico = await page.locator('.node .nb-priv .priv-ico').count()
        print('classic privilege badges:', nb_priv, 'with icons:', nb_priv_ico)
        assert nb_priv >= 14 and nb_priv_ico == nb_priv

        priv_opts = await page.eval_on_selector_all('#npPriv option', 'els => els.map(e => e.value)')
        print('privilege options:', priv_opts)
        assert priv_opts == PRIV_IDS, priv_opts
        sigs = {}
        for pid in PRIV_IDS:
            await page.select_option('#npPriv', pid); await page.wait_for_timeout(230)
            info = await page.evaluate("""() => {
                const gwNode = [...document.querySelectorAll('.node')].find(n => (n.querySelector('.node-name') || {}).textContent && n.querySelector('.node-name').textContent.includes('出口网关'));
                const ico = document.querySelector('#npPrivIco svg');
                const desc = document.querySelector('.priv-desc-ico svg');
                const badge = gwNode ? gwNode.querySelector('.nb-priv') : null;
                const zn = gwNode ? document.querySelector(`.zone-node-row[data-select-node="${gwNode.dataset.id}"] .zn-priv svg`) : null;
                const wrap = document.querySelector('.priv-select-wrap');
                const dd = document.querySelector('.priv-desc');
                const osInline = document.querySelector('.os-card .os-priv-inline svg');
                return {
                    ico: ico ? ico.innerHTML : '', desc: desc ? desc.innerHTML : '',
                    badgeCls: badge ? badge.className : '', badgeIco: badge && badge.querySelector('svg') ? badge.querySelector('svg').innerHTML : '',
                    zoneIco: zn ? zn.innerHTML : '', wrapCls: wrap ? wrap.querySelector('#npPrivIco').className : '',
                    descCls: dd ? dd.className : '', osInline: osInline ? osInline.innerHTML : ''
                };
            }""")
            assert info['ico'] and info['ico'] == info['desc'], (pid, 'select icon != desc icon')
            assert f'priv-{pid}' in info['wrapCls'] and f'priv-{pid}' in info['descCls'], (pid, info['wrapCls'], info['descCls'])
            if pid == 'unknown':
                assert info['badgeCls'] == '', info['badgeCls']
            else:
                assert f'priv-{pid}' in info['badgeCls'] and info['badgeIco'] == info['ico'], (pid, info['badgeCls'])
            if info['zoneIco']:
                assert info['zoneIco'] == info['ico'], (pid, 'zone row icon mismatch')
            sigs[pid] = info['ico']
        assert len(set(sigs.values())) == len(PRIV_IDS), f'privilege icons not unique: {len(set(sigs.values()))}'
        print(f'{len(PRIV_IDS)} privilege icon signatures unique:', [len(v) for v in sigs.values()])

        # zone node rows also render per-privilege icons (gateway = unknown, then restore admin)
        await page.select_option('#npPriv', 'unknown'); await page.wait_for_timeout(260)

        async def select_zone_idx(idx):
            return await page.evaluate("""(idx) => {
                const z = [...document.querySelectorAll('.zone')][idx]; const h = z.querySelector('.zone-head'); const r = h.getBoundingClientRect();
                const base = {bubbles: true, cancelable: true, pointerId: 91, pointerType: 'mouse', button: 0, clientX: r.x + 30, clientY: r.y + r.height / 2};
                h.dispatchEvent(new PointerEvent('pointerdown', Object.assign({buttons: 1}, base)));
                h.dispatchEvent(new PointerEvent('pointerup', Object.assign({buttons: 0}, base)));
                return z.querySelector('.zone-name').textContent;
            }""", idx)

        found_zone = None
        for zi in range(await page.locator('.zone').count()):
            zname = await select_zone_idx(zi); await page.wait_for_timeout(220)
            rows = page.locator('.zone-node-row')
            rc = await rows.count()
            ic = await page.locator('.zone-node-row .zn-priv .priv-ico').count()
            gz = page.locator('.zone-node-row', has_text='出口网关')
            if await gz.count():
                found_zone = zname
                row_txt = await gz.first.inner_text()
                row_ico = await gz.first.locator('.zn-priv svg').inner_html()
                print('gateway zone row:', zname, '|', row_txt.replace('\n', ' | '))
                assert row_ico == sigs['unknown'], 'zone row unknown privilege icon mismatch'
                assert '未标注' in row_txt
            if rc:
                assert ic == rc, (zname, 'zone row icon count', ic, rc)
            if found_zone:
                break
        assert found_zone, 'gateway row not found in any zone inspector'
        await page.locator('.zone-node-row', has_text='出口网关').first.click(); await page.wait_for_timeout(450)
        assert await page.locator('#npPriv').count() == 1 and await page.input_value('#npPriv') == 'unknown'
        # restore gateway privilege, test OS option expansion + auto default privilege + KB matching
        await page.select_option('#npPriv', 'admin'); await page.wait_for_timeout(260)
        os_info = await page.evaluate("""() => {
            const sel = document.querySelector('#npOs');
            const groups = [...sel.querySelectorAll('optgroup')].map(g => ({ label: g.label, n: g.children.length, values: [...g.children].map(o => o.value), texts: [...g.children].map(o => o.textContent) }));
            const all = [...sel.options].map(o => ({ value: o.value, text: o.textContent }));
            return { groups, all };
        }""")
        gmap = {g['label']: g for g in os_info['groups']}
        print('OS select: total options', len(os_info['all']), 'groups', [(g['label'], g['n']) for g in os_info['groups']])
        assert len(os_info['all']) == 54, len(os_info['all'])
        assert os_info['all'][0]['value'] == ''
        assert list(gmap.keys()) == OS_GROUPS, list(gmap.keys())
        assert gmap['Linux 系统']['n'] == 23 and gmap['macOS 系统']['n'] == 4 and gmap['容器平台']['n'] == 4 and gmap['移动终端']['n'] == 5, [(k, gmap[k]['n']) for k in ('Linux 系统', 'macOS 系统', '容器平台', '移动终端')]
        bad_opt = [o for o in os_info['all'][1:] if '（' not in o['text'] or '0 条' in o['text']]
        assert not bad_opt, bad_opt
        assert 'kylin-v10' in gmap['Linux 系统']['values'] and 'ios-17' in gmap['移动终端']['values'] and 'macos-15' in gmap['macOS 系统']['values']
        assert all(k in gmap['容器平台']['values'] for k in ('k8s-1.27', 'docker-24', 'podman-5', 'containerd-2'))

        async def switch_os(oid, exp_priv, exp_cve, exp_os_text):
            await page.select_option('#npOs', oid); await page.wait_for_timeout(480)
            priv = await page.input_value('#npPriv')
            cves = await page.locator('.kb-cand .kb-cve').all_inner_texts()
            card = await page.locator('.os-card').inner_text()
            card_priv_ico = await page.evaluate("document.querySelector('.os-card .os-priv-inline svg')?.innerHTML || ''")
            print(f'  OS {oid}: default priv={priv}, cands={len(cves)} {cves}')
            assert priv == exp_priv, (oid, priv, exp_priv)
            assert any(exp_cve in c for c in cves), (oid, cves, exp_cve)
            assert exp_os_text in card, (oid, card[:120])
            assert card_priv_ico == sigs[exp_priv], (oid, 'OS card default privilege icon mismatch')
            return cves

        print('OS switch / auto privilege / historical CVE matching:')
        await switch_os('kylin-v10', 'user', 'CVE-2021-4034', '银河麒麟 V10 SP3')
        await switch_os('fedora-39', 'service', 'CVE-2024-1086', 'Fedora 39')
        cves_mac = await switch_os('macos-15', 'user', 'CVE-2024-44308', 'macOS 15')
        assert any('CVE-2024-44309' in c for c in cves_mac)
        await switch_os('ios-17', 'user', 'CVE-2024-23222', 'iOS 17')
        # add all candidates for iOS 17 -> vulnerability findings
        addall = page.locator('[data-action="kb-add-all"]')
        assert await addall.count() == 1
        await addall.click(); await page.wait_for_timeout(650)
        assert await page.locator('.kb-all-done').count() == 1
        tab_cnt = int(await page.locator('.insp-tab[data-insp-tab="vuln"] .tab-count').inner_text())
        print('  iOS 17 findings added:', tab_cnt)
        assert tab_cnt >= 2, tab_cnt
        await switch_os('android-14', 'user', 'CVE-2023-45866', 'Android 14')
        await switch_os('debian-12', 'service', 'CVE-2023-4911', 'Debian 12')
        await switch_os('openwrt-19.07', 'admin', 'CVE-2020-7982', 'OpenWrt 19.07')
        assert await page.input_value('#npPriv') == 'admin'
        print('OS expansion + KB matching OK')

        # ---------- 3. export (theme in ui) ----------
        await page.click('#projectBtn'); await page.wait_for_timeout(180)
        async with page.expect_download() as dl_info:
            await page.click('#pmExport')
        dl = await dl_info.value
        await dl.save_as(TMP)
        data = json.load(open(TMP, encoding='utf-8'))
        print('exported:', data.get('version'), len(data['nodes']), len(data.get('zones', [])), data.get('ui'))
        assert data['version'] == 2 and len(data['nodes']) == 18 and len(data['zones']) == 6
        assert data['ui']['libStyle'] == 'classic' and data['ui']['theme'] == 'light', data.get('ui')
        gw_exp = [n for n in data['nodes'] if '出口网关' in n.get('name', '')][0]
        assert gw_exp.get('osId') == 'openwrt-19.07' and gw_exp.get('privilege') == 'admin', (gw_exp.get('osId'), gw_exp.get('privilege'))
        assert any('知识库' in (f.get('source') or '') for f in gw_exp.get('findings', [])), 'KB findings missing after adding'
        # exported node badge marks iOS candidates on gateway? findings persisted

        # toggle back to dark, then import light project -> theme restored from import
        await page.click('#themeBtn'); await page.wait_for_timeout(500)
        td = await theme_state(page)
        assert td['theme'] == 'dark' and td['ls'] == 'dark' and td['bg'] != 'rgb(238, 243, 250)', td
        await page.click('#projectBtn'); await page.wait_for_timeout(180)
        await page.set_input_files('#projectImportInput', TMP); await page.wait_for_timeout(600)
        assert await page.locator('#confirmModal:not([hidden])').count() == 1
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(1300)
        ti = await theme_state(page)
        print('after import:', ti['theme'], ti['ls'], ti['bg'])
        assert ti['theme'] == 'light' and ti['ls'] == 'light' and ti['bg'] == 'rgb(238, 243, 250)', ti
        assert await page.locator('.node').count() == 18 and await page.locator('.zone').count() == 6
        assert await page.locator('.node.style-classic').count() == 18
        gw2 = page.locator('.node', has_text='出口网关 · OpenWrt 19.07')
        gw2_txt = await gw2.inner_text()
        assert 'OpenWrt 19.07' in gw2_txt and '管理员' in gw2_txt, gw2_txt

        # reload -> theme + project persist
        await page.reload(wait_until='load'); await page.wait_for_timeout(2300)
        tr = await theme_state(page)
        print('after reload:', tr['theme'], tr['ls'], tr['bg'])
        assert tr['theme'] == 'light' and tr['bg'] == 'rgb(238, 243, 250)', tr
        assert await page.locator('.node').count() == 18 and await page.locator('.zone').count() == 6
        assert await page.locator('.node.style-classic').count() == 18

        # template switch keeps white theme (campus -> classic)
        await choose_template(page, 'campus')
        assert await page.locator('.node').count() == 13
        assert (await theme_state(page))['theme'] == 'light'
        await choose_template(page, 'classic')
        assert await page.locator('.node').count() == 18 and (await theme_state(page))['theme'] == 'light'
        print('template switch keeps light theme')

        await page.screenshot(path=f'{OUT}/v12_desktop_light_final.png')
        derr = [e for e in errs if 'favicon' not in e]
        print('desktop errors:', derr)
        assert not derr
        await ctx.close()

        # ============================== MOBILE ==============================
        ctx2 = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
        mp = await ctx2.new_page(); merrs = []
        mp.on('console', lambda m: merrs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        mp.on('pageerror', lambda e: merrs.append(f'[pageerror] {e}'))
        await mp.goto(URL, wait_until='load'); await mp.wait_for_timeout(2200)

        boxes = await mp.evaluate("""() => {
            const g = s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height, right: r.right}; };
            return { blank: g('#blankCanvasBtn'), theme: g('#themeBtn'), sw: document.documentElement.scrollWidth, iw: innerWidth, themeMode: document.documentElement.dataset.theme };
        }""")
        print('mobile topbar boxes:', boxes)
        assert boxes['blank']['w'] <= 36 and boxes['blank']['right'] <= 390
        assert 26 <= boxes['theme']['w'] <= 36 and boxes['theme']['h'] <= 36 and boxes['theme']['right'] <= 390 and boxes['theme']['x'] > boxes['blank']['x']
        assert boxes['sw'] <= 390
        await mp.click('#themeBtn'); await mp.wait_for_timeout(500)
        mt = await theme_state(mp)
        print('mobile light:', mt['theme'], mt['bg'], 'sw', mt['sw'])
        assert mt['theme'] == 'light' and mt['bg'] == 'rgb(238, 243, 250)' and mt['sw'] <= 390

        await choose_template(mp, 'classic')
        assert await mp.locator('.node').count() == 18 and await mp.locator('.zone').count() == 6
        assert (await theme_state(mp))['theme'] == 'light'
        assert await mp.evaluate('document.documentElement.scrollWidth') <= 390
        # make sure no inspector initially
        if await mp.evaluate("document.querySelector('#inspector').classList.contains('open')"):
            await mp.locator('#inspector .insp-close').first.click(); await mp.wait_for_timeout(350)
        assert not await mp.evaluate("document.querySelector('#inspector').classList.contains('open')")

        async def zone_head_event(idx, typ, x, y, pid, dx=0, dy=0):
            return await mp.evaluate("""([idx, typ, x, y, pid, dx, dy]) => {
                const z = [...document.querySelectorAll('.zone')][idx]; const h = z.querySelector('.zone-head');
                const r = h.getBoundingClientRect();
                const cx = (x === null ? r.x + Math.min(70, r.width * 0.35) : x) + dx;
                const cy = (y === null ? r.y + r.height / 2 : y) + dy;
                h.dispatchEvent(new PointerEvent(typ, {bubbles: true, cancelable: true, pointerId: pid, pointerType: 'touch', isPrimary: true,
                    clientX: cx, clientY: cy, button: typ === 'pointerdown' ? 0 : -1, buttons: typ === 'pointerdown' ? 1 : 0}));
                return {cx, cy, left: z.style.left, top: z.style.top, rect: z.getBoundingClientRect().toJSON(), dragging: z.classList.contains('dragging'), selected: z.classList.contains('selected')};
            }""", [idx, typ, x, y, pid, dx, dy])

        async def insp_state():
            return await mp.evaluate("""() => ({
                open: document.querySelector('#inspector').classList.contains('open'),
                zonePanel: document.querySelectorAll('.zone-insp-head').length,
                zoneTitle: (document.querySelector('#zoneTitle') || {}).textContent || '',
                selectedZones: [...document.querySelectorAll('.zone.selected')].map(z => (z.querySelector('.zone-name') || {}).textContent || ''),
                sw: document.querySelector('#inspector').scrollWidth, cw: document.querySelector('#inspector').clientWidth
            })""")

        # ---------- 4. touch: pointerdown must NOT open zone details; tap (up) opens ----------
        before = await insp_state()
        print('mobile before zone touch:', before)
        assert not before['open'] and before['zonePanel'] == 0
        d = await zone_head_event(1, 'pointerdown', None, None, 71)
        await mp.wait_for_timeout(260)
        st_down = await insp_state()
        print('after pointerdown (no move):', st_down, 'zone left/top', d['left'], d['top'])
        assert not st_down['open'] and st_down['zonePanel'] == 0 and not st_down['selectedZones'], st_down
        assert 'zone-dragging' not in await mp.evaluate("[...document.querySelectorAll('.zone')][1].className")
        # tiny jitter under threshold should still not open
        await zone_head_event(1, 'pointermove', d['cx'], d['cy'], 71, dx=1.5, dy=1.5)
        await mp.wait_for_timeout(120)
        st_jit = await insp_state()
        assert not st_jit['open'] and st_jit['zonePanel'] == 0, st_jit
        # pointerup after tap -> now opens zone inspector
        await zone_head_event(1, 'pointerup', d['cx'], d['cy'], 71, dx=1.5, dy=1.5)
        await mp.wait_for_timeout(520)
        st_up = await insp_state()
        print('after pointerup tap:', st_up)
        assert st_up['open'] and st_up['zonePanel'] == 1 and 'DMZ' in st_up['zoneTitle'], st_up
        assert st_up['sw'] <= st_up['cw'] + 1, st_up
        await mp.screenshot(path=f'{OUT}/v12_mobile_zone_touch.png')

        # close zone inspector
        await mp.locator('.zone-insp-head .insp-close').click(); await mp.wait_for_timeout(450)
        assert not (await insp_state())['open']

        # ---------- 5. touch drag on unselected zone head: moves zone, does NOT open details ----------
        zidx = 2
        info0 = await mp.evaluate("""(idx) => { const z=[...document.querySelectorAll('.zone')][idx]; const r=z.getBoundingClientRect(); return {left: parseFloat(z.style.left)||0, top: parseFloat(z.style.top)||0, rect:r.toJSON(), name: z.querySelector('.zone-name').textContent}; }""", zidx)
        d0 = await zone_head_event(zidx, 'pointerdown', None, None, 72)
        await mp.wait_for_timeout(180)
        assert not (await insp_state())['open'], 'pointerdown on unselected zone opened inspector'
        await zone_head_event(zidx, 'pointermove', d0['cx'], d0['cy'], 72, dx=55, dy=34)
        await mp.wait_for_timeout(200)
        mid = await insp_state()
        mid_drag = await mp.evaluate("[...document.querySelectorAll('.zone')][2].classList.contains('dragging')")
        print('during drag: inspector open?', mid['open'], 'dragging class:', mid_drag)
        assert not mid['open'] and mid['zonePanel'] == 0 and mid_drag
        await zone_head_event(zidx, 'pointerup', d0['cx'], d0['cy'], 72, dx=55, dy=34)
        await mp.wait_for_timeout(520)
        info1 = await mp.evaluate("""(idx) => { const z=[...document.querySelectorAll('.zone')][idx]; const r=z.getBoundingClientRect(); return {left: parseFloat(z.style.left)||0, top: parseFloat(z.style.top)||0, rect:r.toJSON(), dragging:z.classList.contains('dragging'), selected:z.classList.contains('selected')}; }""", zidx)
        after_drag = await insp_state()
        ddx, ddy = info1['rect']['x'] - info0['rect']['x'], info1['rect']['y'] - info0['rect']['y']
        print(f"drag zone '{info0['name']}': left/top {info0['left']:.0f},{info0['top']:.0f} -> {info1['left']:.0f},{info1['top']:.0f} | screen move {ddx:.1f},{ddy:.1f}", 'insp:', after_drag)
        assert ddx > 15 and ddy > 8, (ddx, ddy)
        assert info1['left'] != info0['left'] or info1['top'] != info0['top']
        assert not info1['dragging'] and not info1['selected']
        assert not after_drag['open'] and after_drag['zonePanel'] == 0 and not after_drag['selectedZones'], after_drag

        # ---------- 6. real touch tap on a visible unselected zone head opens details ----------
        target = await mp.evaluate("""() => {
            const zones = [...document.querySelectorAll('.zone')];
            for (let i = 0; i < zones.length; i++) {
                const z = zones[i]; if (z.classList.contains('selected')) continue;
                const h = z.querySelector('.zone-head'); const r = h.getBoundingClientRect();
                const cx = r.x + Math.min(50, r.width * 0.3), cy = r.y + r.height / 2;
                if (cx < 12 || cx > 378 || cy < 70 || cy > 720) continue;
                const el = document.elementFromPoint(cx, cy);
                if (el && (el.closest('.zone-head') === h)) return {idx: i, cx, cy, name: z.querySelector('.zone-name').textContent};
            }
            return null;
        }""")
        print('real tap target:', target)
        assert target, 'no visible unselected zone head for real touch tap'
        await mp.touchscreen.tap(target['cx'], target['cy']); await mp.wait_for_timeout(650)
        rt = await insp_state()
        print('after real touch tap:', rt)
        assert rt['open'] and rt['zonePanel'] == 1 and rt['selectedZones'] and rt['selectedZones'][0] == target['name'], rt
        assert rt['sw'] <= rt['cw'] + 1, rt

        # toggle back dark on mobile, verify theme works both ways and no overflow
        await mp.click('#themeBtn'); await mp.wait_for_timeout(500)
        md = await theme_state(mp)
        print('mobile back to dark:', md['theme'], md['bg'], 'sw', md['sw'])
        assert md['theme'] == 'dark' and md['bg'] != 'rgb(238, 243, 250)' and md['sw'] <= 390, md
        await mp.screenshot(path=f'{OUT}/v12_mobile_dark_after.png')

        merr = [e for e in merrs if 'favicon' not in e]
        print('mobile errors:', merr)
        assert not merr
        await ctx2.close(); await browser.close()
        print('V12 FULL OK')


asyncio.run(main())