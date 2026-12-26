import asyncio, json, os
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
ROOT=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(ROOT,'shots')
os.makedirs(OUT, exist_ok=True)
TMP='/tmp/cyril_v11_export.json'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1, accept_downloads=True)
        page = await ctx.new_page()
        errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2200)

        # ---------- classic template ----------
        await page.click('#projectBtn'); await page.wait_for_timeout(150)
        await page.click('[data-template="classic"]'); await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(900)
        assert await page.locator('.node').count() == 18 and await page.locator('.zone').count() == 6
        gw = page.locator('.node', has_text='出口网关 · OpenWrt 19.07')
        gw_text = await gw.inner_text()
        print('gateway badges:', gw_text.replace('\n', ' | '))
        assert 'OpenWrt 19.07' in gw_text and '管理员' in gw_text, gw_text
        badges = await page.locator('.node-badge').count()
        print('total badges', badges)
        assert badges >= 33

        # ---------- OS switch -> auto privilege + vuln match ----------
        await gw.locator('.node-orb').click(); await page.wait_for_timeout(450)
        assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
        await gw.locator('.node-orb').click(); await page.wait_for_timeout(450)
        assert await page.input_value('#npOs') == 'openwrt-19.07'
        print('before os change priv', await page.input_value('#npPriv'), 'cands', await page.locator('.kb-cand').count())
        await page.select_option('#npOs', 'routeros-6'); await page.wait_for_timeout(450)
        assert await page.input_value('#npPriv') == 'network', await page.input_value('#npPriv')
        cves = await page.locator('.kb-cand .kb-cve').all_inner_texts()
        print('routeros candidates', cves)
        assert any('CVE-2018-14847' in c for c in cves)
        # add all
        addall = page.locator('[data-action="kb-add-all"]')
        assert await addall.count() == 1
        await addall.click(); await page.wait_for_timeout(600)
        assert await page.locator('.kb-all-done').count() == 1
        tab_cnt = int(await page.locator('.insp-tab[data-insp-tab="vuln"] .tab-count').inner_text())
        print('routeros findings added:', tab_cnt)
        assert tab_cnt >= 1
        # change privilege to root, ensure badge updates
        await page.select_option('#npPriv', 'root'); await page.wait_for_timeout(450)
        gw_text2 = await page.locator('.node', has_text='出口网关 · OpenWrt 19.07').inner_text()
        assert 'RouterOS 6' in gw_text2 and 'root' in gw_text2, gw_text2.replace('\n',' | ')
        # static/dynamic node seg
        await page.click('[data-node-seg="iconMotion"] [data-seg-value="static"]'); await page.wait_for_timeout(300)
        assert await page.locator('.node', has_text='出口网关 · OpenWrt 19.07').locator('.cico.motion-static').count() == 1
        await page.click('[data-node-seg="iconMotion"] [data-seg-value="auto"]'); await page.wait_for_timeout(250)

        # ---------- report preview contains OS / privilege / source ----------
        await page.click('#openReportBtn'); await page.wait_for_timeout(700)
        assert await page.locator('#reportModal:not([hidden])').count() == 1
        rp = await page.locator('.report-paper').inner_text()
        assert '系统 · 权限' in rp
        row = await page.locator('.rp-table:not(.rp-zone-table) tbody tr', has_text='出口网关 · OpenWrt 19.07').first.inner_text()
        print('report gateway row:', row.replace('\t', ' | ').replace('\n', ' '))
        assert 'RouterOS 6' in row and 'root' in row, 'OS/priv missing in asset table'
        assert '记录来源' in rp and 'CyrilInfo 离线历史漏洞知识库' in rp
        assert 'CVE-2018-14847' in rp
        assert '网络分区' in rp and 'DMZ 隔离区' in rp and '包含资产' in rp
        print('report ok: OS/priv/source/zones present')
        await page.screenshot(path=f'{OUT}/v11_report_os_source.png')
        await page.click('#reportModal [data-close-modal="reportModal"]'); await page.wait_for_timeout(300)

        # ---------- export project (zones + ui + os/priv) ----------
        await page.click('#projectBtn'); await page.wait_for_timeout(150)
        async with page.expect_download() as dl_info:
            await page.click('#pmExport')
        dl = await dl_info.value
        await dl.save_as(TMP)
        data = json.load(open(TMP, encoding='utf-8'))
        print('export:', data.get('version'), len(data['nodes']), len(data.get('zones', [])), data.get('ui'))
        assert data['version'] == 2 and len(data['zones']) == 6 and data['ui']['libStyle'] == 'classic'
        assert any(n.get('osId') == 'routeros-6' and n.get('privilege') == 'root' for n in data['nodes'])
        assert any(f.get('source') and '知识库' in f['source'] for n in data['nodes'] for f in n.get('findings', []))

        # ---------- blank via toolbar + add zone/node + drag node in/out ----------
        await page.click('#blankCanvasBtn'); await page.wait_for_timeout(250)
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(700)
        assert await page.locator('.node').count() == 0 and await page.locator('.zone').count() == 0
        assert await page.locator('.empty-state').is_visible()
        # zone bar blank button also exists
        assert await page.locator('#blankCanvasBarBtn').is_visible()
        # add a server zone
        await page.click('#zoneChips [data-add-zone="server"]'); await page.wait_for_timeout(400)
        assert await page.locator('.zone').count() == 1
        zone = page.locator('.zone').first
        zb = await zone.bounding_box()
        # add a node (library is still classic from blank)
        card = page.locator('.lib-card.classic').first
        await card.hover(); await card.locator('.lib-add').click(); await page.wait_for_timeout(450)
        assert await page.locator('.node').count() == 1
        # drag node outside zone first -> count 0
        nb = await page.locator('.node .node-orb').bounding_box()
        cx, cy = nb['x']+nb['width']/2, nb['y']+nb['height']/2
        await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx+300, cy+120, steps=10); await page.mouse.up()
        await page.wait_for_timeout(350)
        cnt_out = await page.locator('.zone .zone-count').inner_text()
        # drag node into zone center
        nb2 = await page.locator('.node .node-orb').bounding_box()
        cx2, cy2 = nb2['x']+nb2['width']/2, nb2['y']+nb2['height']/2
        z2 = await page.locator('.zone').bounding_box()
        tx, ty = z2['x']+z2['width']/2, z2['y']+z2['height']/2 + 20
        await page.mouse.move(cx2, cy2); await page.mouse.down(); await page.mouse.move(tx, ty, steps=12); await page.mouse.up()
        await page.wait_for_timeout(400)
        cnt_in = await page.locator('.zone .zone-count').inner_text()
        print('zone node count out/in:', cnt_out, '->', cnt_in)
        assert cnt_out.startswith('0') and cnt_in.startswith('1')
        # select zone, edit name + type + notes
        await page.locator('.zone .zone-head').click(); await page.wait_for_timeout(400)
        assert await page.locator('.zone-insp-head').count() == 1
        await page.fill('#zoneNameInput', '核心业务服务器区'); await page.wait_for_timeout(200)
        await page.fill('#zoneNotesInput', '承载核心数据库与业务应用'); await page.wait_for_timeout(200)
        await page.select_option('#zoneTypeSelect', 'intranet'); await page.wait_for_timeout(400)
        assert '核心业务服务器区' in await page.locator('.zone .zone-name').inner_text()
        assert '承载核心数据库' in await page.locator('.zone .zone-foot').inner_text()
        await page.screenshot(path=f'{OUT}/v11_zone_inspector.png')
        # close zone inspector by switching tab? delete via keyboard Delete -> confirm -> node remains
        await page.locator('.zone .zone-head').click(); await page.wait_for_timeout(300)
        await page.keyboard.press('Delete'); await page.wait_for_timeout(300)
        assert await page.locator('#confirmModal:not([hidden])').count() == 1
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(500)
        assert await page.locator('.zone').count() == 0 and await page.locator('.node').count() == 1
        print('zone delete keeps node ok')

        # ---------- import roundtrip restores zones + ui ----------
        await page.click('#projectBtn'); await page.wait_for_timeout(150)
        await page.set_input_files('#projectImportInput', TMP); await page.wait_for_timeout(600)
        assert await page.locator('#confirmModal:not([hidden])').count() == 1
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(1200)
        print('after import nodes/zones/classic', await page.locator('.node').count(), await page.locator('.zone').count(), await page.locator('.node.style-classic').count())
        assert await page.locator('.node').count() == 18 and await page.locator('.zone').count() == 6
        assert await page.locator('.node.style-classic').count() == 18
        assert await page.locator('#libStyleSwitch [data-lib-style="classic"].active').count() == 1
        # imported export should have RouterOS node + findings
        gw2 = page.locator('.node', has_text='出口网关 · OpenWrt 19.07')
        assert 'RouterOS 6' in await gw2.inner_text() and 'root' in await gw2.inner_text()

        # ---------- default/light style switch on campus, motion preview ----------
        await page.click('#libStyleSwitch [data-lib-style="dark"]'); await page.wait_for_timeout(300)
        assert await page.locator('.lib-card.classic').count() == 0 and not await page.locator('#libMotionRow').is_visible()
        await page.click('#libStyleSwitch [data-lib-style="classic"]'); await page.wait_for_timeout(300)
        assert await page.locator('#libMotionRow').is_visible()
        await page.locator('#libMotionSwitch [data-lib-motion="static"]').click(); await page.wait_for_timeout(250)
        assert await page.locator('.lib-card.classic .cico.motion-static').count() == 39
        await page.locator('#libMotionSwitch [data-lib-motion="dynamic"]').click(); await page.wait_for_timeout(250)
        assert await page.locator('.lib-card.classic .cico.motion-dynamic').count() == 39
        print('library style/motion switch ok')
        print('desktop errors:', [e for e in errs if 'favicon' not in e])
        assert not [e for e in errs if 'favicon' not in e]
        await page.screenshot(path=f'{OUT}/v11_classic_final.png')
        await ctx.close()

        # ---------- mobile ----------
        ctx2 = await browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
        mp = await ctx2.new_page(); merrs=[]
        mp.on('console', lambda m: merrs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        mp.on('pageerror', lambda e: merrs.append(f'[pageerror] {e}'))
        await mp.goto(URL, wait_until='load'); await mp.wait_for_timeout(2200)
        bb = await mp.locator('#blankCanvasBtn').bounding_box()
        print('mobile blank btn box', bb)
        assert bb and bb['width'] <= 36 and bb['x'] + bb['width'] <= 390
        assert await mp.evaluate('document.documentElement.scrollWidth') <= 390
        # open project menu -> classic
        await mp.click('#projectBtn'); await mp.wait_for_timeout(200)
        await mp.click('[data-template="classic"]'); await mp.wait_for_timeout(300)
        if await mp.locator('#confirmModal:not([hidden])').count():
            await mp.click('#confirmOkBtn')
        await mp.wait_for_timeout(900)
        assert await mp.locator('.node').count() == 18 and await mp.locator('.zone').count() == 6
        assert await mp.evaluate('document.documentElement.scrollWidth') <= 390
        # open library
        await mp.locator('.mobile-dock button, .mobile-dock .dock-btn').first.click(); await mp.wait_for_timeout(450)
        assert await mp.evaluate("document.querySelector('#library').classList.contains('open')")
        # add zone from chip while library open -> closes library, opens zone inspector
        await mp.locator('#zoneChips [data-add-zone="server"]').click(); await mp.wait_for_timeout(600)
        st = await mp.evaluate("({lib:document.querySelector('#library').classList.contains('open'), insp:document.querySelector('#inspector').classList.contains('open'), zone:!!document.querySelector('.zone-insp-head'), zones:document.querySelectorAll('.zone').length})")
        print('mobile after chip add:', st)
        assert st['lib'] is False and st['insp'] is True and st['zone'] is True and st['zones'] == 7
        iov = await mp.evaluate("(() => { const i=document.querySelector('#inspector'); return {sw:i.scrollWidth, cw:i.clientWidth}; })()")
        assert iov['sw'] <= iov['cw'] + 1, iov
        await mp.fill('#zoneNameInput', 'DMZ 区 (手机)'); await mp.wait_for_timeout(250)
        assert 'DMZ 区 (手机)' in await mp.locator('.zone.selected .zone-name').inner_text()
        await mp.screenshot(path=f'{OUT}/v11_mobile_zone_inspector.png')
        # close zone inspector via close button
        await mp.locator('.zone-insp-head .insp-close').click(); await mp.wait_for_timeout(350)
        # open library, add classic node -> should add and close library/inspector
        await mp.locator('.mobile-dock button, .mobile-dock .dock-btn').first.click(); await mp.wait_for_timeout(450)
        card = mp.locator('.lib-card.classic').nth(5)  # firewall
        await card.locator('.lib-add').click(); await mp.wait_for_timeout(550)
        st2 = await mp.evaluate("({nodes:document.querySelectorAll('.node').length, badges:document.querySelectorAll('.node-badge').length, lib:document.querySelector('#library').classList.contains('open')})")
        print('mobile after add node:', st2)
        assert st2['nodes'] == 19 and st2['badges'] >= 1
        # toolbar blank button works on mobile (confirm -> blank)
        await mp.click('#blankCanvasBtn'); await mp.wait_for_timeout(300)
        if await mp.locator('#confirmModal:not([hidden])').count():
            await mp.click('#confirmOkBtn')
        await mp.wait_for_timeout(750)
        assert await mp.locator('.node').count() == 0 and await mp.locator('.zone').count() == 0
        await mp.screenshot(path=f'{OUT}/v11_mobile_blank.png')
        print('mobile errors:', [e for e in merrs if 'favicon' not in e])
        assert not [e for e in merrs if 'favicon' not in e]
        await ctx2.close(); await browser.close()
        print('V11 FULL OK')

asyncio.run(main())