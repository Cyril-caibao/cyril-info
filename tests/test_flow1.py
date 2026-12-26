import asyncio, json, os
from playwright.async_api import async_playwright, TimeoutError as PWTimeout
URL='http://127.0.0.1:8866/CyrilInfo.html'
ROOT=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(ROOT,'shots')
os.makedirs(OUT, exist_ok=True)
FIX=f'{ROOT}/fixtures'
async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1, accept_downloads=True)
        page = await ctx.new_page()
        errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        step='load'
        try:
            await page.goto(URL, wait_until='load')
            await page.wait_for_timeout(2500)
            step='select node'
            await page.locator('.node', has_text='业务应用 APP-01').click()
            await page.wait_for_timeout(350)
            # v1.3.4：首次单击只聚焦图标（高亮 + 相邻链路流量细节），不展开详情栏
            assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0, 'first click must focus only'
            await page.locator('.node.selected').click()
            await page.wait_for_timeout(350)
            assert await page.locator('.node-insp-top').count() == 1, 'second click should open node inspector'
            print('selected:', await page.locator('#nitName').inner_text())
            await page.screenshot(path=f'{OUT}/d1_node_props.png')
            step='traffic tab'
            await page.click('[data-insp-tab="traffic"]')
            await page.wait_for_timeout(1350)
            print('ntIn:', await page.locator('#ntIn').inner_text(), '| ntOut:', await page.locator('#ntOut').inner_text(), '| links:', await page.locator('#ntLinkCount').inner_text())
            assert await page.locator('#ntIn').inner_text() != '--'
            await page.screenshot(path=f'{OUT}/d2_node_traffic.png')
            step='vuln tab + quick poc upload'
            await page.click('[data-insp-tab="vuln"]')
            await page.wait_for_timeout(200)
            async with page.expect_file_chooser() as fc:
                await page.click('#quickPocDrop')
            chooser = await fc.value
            await chooser.set_files(f'{FIX}/sql_injection_check.py')
            await page.wait_for_selector('#findingModal:not([hidden])', timeout=6000)
            await page.wait_for_timeout(250)
            print('fm title:', await page.input_value('#fmTitle'), '| sev:', await page.input_value('#fmSeverity'), '| sub:', await page.locator('#findingModalSub').inner_text())
            print('poc list:', (await page.locator('#fmPocList').inner_text()).replace('\n',' | '))
            assert 'sql_injection_check.py' in await page.locator('#fmPocList').inner_text()
            await page.screenshot(path=f'{OUT}/d3_poc_draft_modal.png')
            step='save finding'
            await page.fill('#fmCvss', '8.6')
            await page.fill('#fmCve', 'CVE-2024-33001')
            await page.click('#fmSaveBtn')
            await page.wait_for_selector('#findingModal', state='hidden', timeout=5000)
            await page.wait_for_timeout(1400)
            cards = page.locator('.finding-card')
            print('finding cards:', await cards.count())
            assert await cards.count() == 2
            new_card = page.locator('.finding-card', has_text='Sql Injection Check')
            assert await new_card.count() == 1
            assert '待验证' in await new_card.inner_text()
            print('kpi vulns:', await page.locator('#kpiVulns').inner_text(), '|', await page.locator('#kpiCrit').inner_text())
            await page.screenshot(path=f'{OUT}/d4_vuln_after_save.png')
            step='download poc'
            async with page.expect_download() as dl:
                await new_card.locator('.poc-chip').first.click()
            d = await dl.value
            path = await d.path()
            content = open(path, 'rb').read()
            print('download:', d.suggested_filename, len(content), 'bytes')
            assert d.suggested_filename == 'sql_injection_check.py'
            assert content == open(f'{FIX}/sql_injection_check.py','rb').read()
            step='edit finding + add poc'
            await new_card.locator('[data-action="edit-finding"]').click()
            await page.wait_for_selector('#findingModal:not([hidden])')
            title_val = await page.input_value('#fmTitle'); print('edit title:', title_val); assert title_val.startswith('Sql Injection Check')
            await page.select_option('#fmStatus', '待修复')
            async with page.expect_file_chooser() as fc2:
                await page.click('#fmAddPocBtn')
            await (await fc2.value).set_files(f'{FIX}/evidence_notes.txt')
            await page.wait_for_timeout(400)
            assert 'evidence_notes.txt' in await page.locator('#fmPocList').inner_text()
            await page.click('#fmSaveBtn')
            await page.wait_for_selector('#findingModal', state='hidden', timeout=5000)
            await page.wait_for_timeout(300)
            new_card = page.locator('.finding-card', has_text='Sql Injection Check')
            txt = await new_card.inner_text()
            print('edited card:', txt.replace('\n',' | ')[:220])
            assert '待修复' in txt and await new_card.locator('.poc-chip').count() == 2
            await page.screenshot(path=f'{OUT}/d5_vuln_final.png')
            step='open single report'
            await page.click('[data-action="node-report"]')
            await page.wait_for_selector('#reportModal:not([hidden])')
            await page.wait_for_timeout(500)
            paper = page.locator('#reportPaperWrap .report-paper')
            print('report title:', await paper.locator('.rp-title').inner_text(), '| sections:', await paper.locator('.rp-section').count(), '| findings:', await paper.locator('.rp-finding').count())
            assert await paper.locator('.rp-finding').count() == 2
            assert await paper.locator('.rp-section').count() == 6
            await page.screenshot(path=f'{OUT}/d6_report_top.png')
            step='toggle section'
            await page.uncheck('#reportSections [data-rsec="assets"]')
            await page.wait_for_timeout(200)
            assert await paper.locator('.rp-section').count() == 5
            await page.check('#reportSections [data-rsec="assets"]')
            await page.wait_for_timeout(200)
            await page.evaluate("document.querySelector('.report-preview-inner').scrollTop = 1500")
            await page.wait_for_timeout(300)
            await page.screenshot(path=f'{OUT}/d7_report_findings.png')
            step='export html/md'
            async with page.expect_download() as dlh:
                await page.click('#exportHtmlBtn')
            dh = await dlh.value
            html_path = f'{OUT}/export_test.html'; await dh.save_as(html_path)
            html_text = open(html_path, encoding='utf-8').read()
            print('export html:', dh.suggested_filename, len(html_text), 'has article:', '<article class="report-paper">' in html_text)
            assert dh.suggested_filename.startswith('CyrilInfo_Report_') and dh.suggested_filename.endswith('.html')
            assert '<article class="report-paper">' in html_text and 'Sql Injection Check' in html_text
            async with page.expect_download() as dlm:
                await page.click('#exportMdBtn')
            dm = await dlm.value
            md_path = f'{OUT}/export_test.md'; await dm.save_as(md_path)
            md_text = open(md_path, encoding='utf-8').read()
            print('export md:', dm.suggested_filename, len(md_text), 'has sha:', 'SHA-256' in md_text)
            assert dm.suggested_filename.startswith('CyrilInfo_Report_') and dm.suggested_filename.endswith('.md')
            assert '## 01 执行摘要与风险评级' in md_text and 'Sql Injection Check' in md_text
            await page.click('#reportModal [data-close-modal="reportModal"]')
            await page.wait_for_selector('#reportModal', state='hidden')
            step='custom icon'
            await page.click('#customPromoBtn')
            await page.wait_for_selector('#customIconModal:not([hidden])')
            async with page.expect_file_chooser() as fc3:
                await page.click('#customUploadBtn')
            await (await fc3.value).set_files(f'{FIX}/my_gateway.svg')
            await page.wait_for_timeout(400)
            assert await page.locator('#customPreviewStage img').count() == 1
            await page.fill('#customNameInput', '自研网关')
            await page.click('#customAnimOptions [data-anim="ring"]')
            await page.click('#customColorSwatches [data-color="#2dd4bf"]')
            await page.wait_for_timeout(250)
            await page.screenshot(path=f'{OUT}/d8_custom_icon_modal.png')
            await page.click('#saveCustomIconBtn')
            await page.wait_for_selector('#customIconModal', state='hidden')
            await page.wait_for_timeout(300)
            print('lib count:', await page.locator('#libCount').inner_text(), '| custom cards:', await page.locator('.lib-card', has_text='自研网关').count())
            assert await page.locator('.lib-card', has_text='自研网关').count() == 1
            step='add custom node'
            await page.locator('.lib-card', has_text='自研网关').click()
            await page.wait_for_timeout(500)
            print('node count:', await page.locator('.node').count())
            assert await page.locator('.node').count() == 14
            selected = page.locator('.node.selected')
            assert await selected.count() == 1
            assert await selected.locator('.cust-ico.anim-ring').count() == 1
            # 新增节点后先聚焦；再点一次已聚焦节点才展开详情栏
            assert await page.locator('.node-insp-top').count() == 0, 'add node should focus only'
            await selected.click(); await page.wait_for_timeout(350)
            print('insp name:', await page.locator('#nitName').inner_text())
            assert await page.locator('.node-insp-top').count() == 1
            await page.screenshot(path=f'{OUT}/d9_custom_node.png')
            step='drag node'
            box1 = await selected.bounding_box()
            left1 = await selected.evaluate("el => el.style.left")
            await page.mouse.move(box1['x']+box1['width']/2, box1['y']+box1['height']/2)
            await page.mouse.down()
            await page.mouse.move(box1['x']+box1['width']/2+90, box1['y']+box1['height']/2+55, steps=12)
            await page.mouse.up()
            await page.wait_for_timeout(300)
            left2 = await selected.evaluate("el => el.style.left"); top2 = await selected.evaluate("el => el.style.top")
            print('drag left:', left1, '->', left2, 'top:', top2)
            assert left1 != left2
            step='change icon type'
            await page.click('[data-insp-tab="props"]')
            await page.wait_for_selector('#npType')
            opts = await page.eval_on_selector('#npType', "el => Array.from(el.options).map(o=>o.value)")
            custom_opt = next(v for v in opts if v.startswith('custom:'))
            await page.select_option('#npType', 'router')
            await page.wait_for_timeout(400)
            selected = page.locator('.node.selected')
            assert await selected.locator('.ico').count() == 1 and await selected.locator('.cust-ico').count() == 0
            await page.select_option('#npType', custom_opt)
            await page.wait_for_timeout(400)
            assert await page.locator('.node.selected .cust-ico').count() == 1
            print('icon type roundtrip ok')
            print('FLOW1 OK')
        except Exception as e:
            print('FLOW1 FAILED at step:', step, '->', repr(e))
            try:
                await page.screenshot(path=f'{OUT}/flow1_fail.png')
            except Exception: pass
            raise
        finally:
            print('ERRORS', json.dumps(errs, ensure_ascii=False, indent=1))
            await browser.close()
asyncio.run(main())
