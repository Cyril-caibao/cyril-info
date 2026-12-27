import asyncio, re, json, base64, os, re
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
ROOT=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(ROOT,'shots'); FIX=f'{ROOT}/fixtures'
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1, accept_downloads=True)
        page = await ctx.new_page(); errs=[]
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        step='load'
        try:
            await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2500)
            step='custom icon'
            await page.click('#customPromoBtn'); await page.wait_for_selector('#customIconModal:not([hidden])')
            async with page.expect_file_chooser() as fc:
                await page.click('#customUploadBtn')
            await (await fc.value).set_files(f'{FIX}/my_gateway.svg'); await page.wait_for_timeout(400)
            await page.fill('#customNameInput', '自研网关')
            await page.click('#customAnimOptions [data-anim="ring"]'); await page.click('#customColorSwatches [data-color="#2dd4bf"]')
            await page.click('#saveCustomIconBtn'); await page.wait_for_selector('#customIconModal', state='hidden'); await page.wait_for_timeout(350)
            await page.locator('.lib-card', has_text='自研网关').click(); await page.wait_for_timeout(500)
            assert await page.locator('.node').count() == 14 and await page.locator('.node.selected .cust-ico.anim-ring img').count() == 1
            # v1.3.4：新增节点先聚焦，再点一次已聚焦图标才展开详情栏
            assert await page.locator('.node-insp-top').count() == 0
            await page.locator('.node.selected').click(); await page.wait_for_timeout(350)
            assert await page.locator('.node-insp-top').count() == 1
            step='upload poc'
            await page.click('[data-insp-tab="vuln"]'); await page.wait_for_timeout(250)
            async with page.expect_file_chooser() as fc2:
                await page.click('#quickPocDrop')
            await (await fc2.value).set_files(f'{FIX}/sql_injection_check.py')
            await page.wait_for_selector('#findingModal:not([hidden])', timeout=5000); await page.wait_for_timeout(350)
            await page.fill('#fmTitle', '自定义网关注入验证')
            await page.select_option('#fmSeverity', 'critical')
            await page.fill('#fmCvss', '9.1'); await page.fill('#fmCve', 'CVE-2026-10001')
            await page.click('#fmSaveBtn'); await page.wait_for_selector('#findingModal', state='hidden', timeout=5000); await page.wait_for_timeout(350)
            cards = page.locator('.finding-card'); print('cards:', await cards.count(), '| first:', (await cards.first.inner_text()).replace('\n',' | ')[:150])
            assert await cards.count() == 1 and await page.locator('.finding-card', has_text='自定义网关注入验证').locator('.poc-chip').count() == 1
            step='open report'
            await page.click('[data-action="node-report"]'); await page.wait_for_selector('#reportModal:not([hidden])'); await page.wait_for_timeout(500)
            paper = page.locator('#reportPaperWrap .report-paper')
            print('report:', await paper.locator('.rp-title').inner_text(), '| findings:', await paper.locator('.rp-finding').count(), '| sections:', await paper.locator('.rp-section').count())
            assert await paper.locator('.rp-finding').count() == 1
            step='native print'
            await page.evaluate("""() => {
              window.__saved = []; window.__printed = null;
              window.CyrilNative = {
                saveBase64: (fn, mime, b64) => { window.__saved.push({fn, mime, len: b64.length}); return 'OK:/sdcard/Download/CyrilInfo/' + fn; },
                printReport: (html, job) => { window.__printed = {len: html.length, job}; return 'OK'; }
              };
            }""")
            await page.click('#exportPdfBtn'); await page.wait_for_timeout(350)
            pr = await page.evaluate("window.__printed"); print('native print:', pr)
            assert pr and re.match(r'^CyrilInfo_Report_自研网关-01_\d{8}', pr['job']) and pr['len'] > 15000, pr
            assert await page.locator('#toastRoot .toast', has_text='系统打印面板').count() >= 1
            await page.evaluate("window.CyrilNative.printReport = () => 'ERR:打印服务不可用'")
            await page.click('#exportPdfBtn'); await page.wait_for_timeout(300)
            assert await page.locator('#toastRoot .toast', has_text='无法打开系统打印：打印服务不可用').count() >= 1
            step='native html/md save'
            await page.evaluate("window.CyrilNative.printReport = () => 'OK'")
            await page.click('#exportHtmlBtn'); await page.wait_for_timeout(450)
            await page.click('#exportMdBtn'); await page.wait_for_timeout(450)
            saved = await page.evaluate("window.__saved"); print('saved:', saved)
            assert saved[0]['fn'].endswith('.html') and saved[0]['mime'] == 'text/html' and saved[0]['len'] > 18000
            assert saved[1]['fn'].endswith('.md') and saved[1]['len'] > 2000
            assert await page.locator('#toastRoot .toast', has_text='/sdcard/Download/CyrilInfo/CyrilInfo_Report_').count() >= 1
            step='browser print fallback'
            await page.evaluate("""() => {
              delete window.CyrilNative;
              window.__popup = {};
              window.open = () => ({ document: { open(){}, write(h){ window.__popup.html = h; }, close(){} }, focus(){}, print(){ window.__popup.printed = true; } });
            }""")
            await page.click('#exportPdfBtn'); await page.wait_for_timeout(900)
            pop = await page.evaluate("({printed: window.__popup.printed, html: window.__popup.html})")
            assert pop['printed'] is True and len(pop['html']) > 15000
            print('popup print html len:', len(pop['html']), '| has box-sizing:', 'box-sizing:border-box' in pop['html'], '| width 860:', 'width: 860px' in pop['html'] or 'width:860px' in pop['html'])
            assert 'box-sizing:border-box' in pop['html']
            open(f'{OUT}/export_final.html', 'w', encoding='utf-8').write(pop['html'])
            assert await page.locator('#toastRoot .toast', has_text='已打开打印预览').count() >= 1
            await page.click('#reportModal [data-close-modal="reportModal"]'); await page.wait_for_selector('#reportModal', state='hidden')
            step='project export with custom+poc'
            await page.click('#projectBtn')
            async with page.expect_download() as dl:
                await page.click('#pmExport')
            d = await dl.value; jp = f'{OUT}/project_with_custom.json'; await d.save_as(jp)
            data = json.load(open(jp, encoding='utf-8'))
            print('export:', d.suggested_filename, '| nodes', len(data['nodes']), '| links', len(data['links']), '| icons', len(data['customIcons']), '| pocs', len(data['pocs']))
            assert data['projectName'] == '总部园区 · 核心业务网' and len(data['nodes']) == 14 and len(data['links']) == 13
            assert len(data['customIcons']) == 1 and data['customIcons'][0]['name'] == '自研网关' and data['customIcons'][0]['anim'] == 'ring' and data['customIcons'][0]['color'] == '#2dd4bf'
            cnode = next(n for n in data['nodes'] if n['type'] == 'custom'); fnd = cnode['findings'][0]; pocId = fnd['pocs'][0]['id']
            blob = base64.b64decode(data['pocs'][pocId]); orig = open(f'{FIX}/sql_injection_check.py','rb').read()
            print('custom node:', cnode['name'], '| iconId match:', cnode['iconId'] == data['customIcons'][0]['id'], '| blob match:', blob == orig, '| pocs', len(data['pocs']))
            assert cnode['iconId'] == data['customIcons'][0]['id'] and blob == orig and len(data['pocs']) == 4
            step='import in fresh context'
            ctx2 = await browser.new_context(viewport={'width':1440,'height':900}, device_scale_factor=1, accept_downloads=True)
            p2 = await ctx2.new_page()
            p2.on('console', lambda m: errs.append(f'[p2 {m.type}] {m.text}') if m.type in ('error','warning') else None)
            p2.on('pageerror', lambda e: errs.append(f'[p2 pageerror] {e}'))
            await p2.goto(URL, wait_until='load'); await p2.wait_for_timeout(2600)
            assert await p2.locator('.node').count() == 13
            await p2.click('#projectBtn')
            async with p2.expect_file_chooser() as fc3:
                await p2.click('#pmImport')
            await (await fc3.value).set_files(jp)
            await p2.wait_for_selector('#confirmModal:not([hidden])', timeout=4000)
            txt = await p2.locator('#confirmMsg').inner_text(); print('import confirm:', txt[:110])
            await p2.click('#confirmOkBtn'); await p2.wait_for_timeout(1500)
            assert await p2.locator('.node').count() == 14 and await p2.locator('.lib-card', has_text='自研网关').count() == 1
            img = p2.locator('.node', has_text='自研网关-01').locator('.cust-ico.anim-ring img')
            assert await img.count() == 1 and await img.evaluate("el => el.complete && el.naturalWidth > 0")
            await p2.screenshot(path=f'{OUT}/d18_imported_custom.png')
            # v1.3.4：首次点击聚焦，再点一次展开详情
            cnode2 = p2.locator('.node', has_text='自研网关-01')
            await cnode2.click(); await p2.wait_for_timeout(300)
            assert await p2.locator('.node.selected').count() == 1 and await p2.locator('.node-insp-top').count() == 0
            await cnode2.click(); await p2.wait_for_timeout(300)
            await p2.click('[data-insp-tab="vuln"]'); await p2.wait_for_timeout(300)
            card = p2.locator('.finding-card', has_text='自定义网关注入验证'); assert await card.count() == 1
            async with p2.expect_download() as dl3:
                await card.locator('.poc-chip').first.click()
            d3 = await dl3.value; pp = f'{OUT}/imported_poc_download.py'; await d3.save_as(pp)
            b3 = open(pp,'rb').read(); print('poc after import:', d3.suggested_filename, len(b3), '| match:', b3 == orig)
            assert b3 == orig
            step='reload persistence with custom+poc'
            await p2.reload(wait_until='load'); await p2.wait_for_timeout(2800)
            assert await p2.locator('.node').count() == 14 and await p2.locator('.lib-card', has_text='自研网关').count() == 1
            assert await p2.locator('.node', has_text='自研网关-01').locator('.cust-ico.anim-ring img').count() == 1
            cnode3 = p2.locator('.node', has_text='自研网关-01')
            await cnode3.click(); await p2.wait_for_timeout(300)
            await cnode3.click(); await p2.wait_for_timeout(300)
            await p2.click('[data-insp-tab="vuln"]'); await p2.wait_for_timeout(300)
            async with p2.expect_download() as dl4:
                await p2.locator('.finding-card', has_text='自定义网关注入验证').locator('.poc-chip').first.click()
            d4 = await dl4.value; pp4 = f'{OUT}/reloaded_poc_download.py'; await d4.save_as(pp4)
            assert open(pp4,'rb').read() == orig
            print('reload poc match:', True)
            await p2.screenshot(path=f'{OUT}/d19_reloaded_custom.png')
            await ctx2.close()
            print('FLOW3 OK')
        except Exception as e:
            print('FLOW3 FAILED at step:', step, '->', repr(e))
            try: await page.screenshot(path=f'{OUT}/flow3_fail.png')
            except Exception: pass
            raise
        finally:
            print('ERRORS', json.dumps(errs, ensure_ascii=False, indent=1))
            await browser.close()
asyncio.run(main())
