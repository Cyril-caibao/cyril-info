import asyncio, json, os
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8866/CyrilInfo.html'
ROOT=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(ROOT,'shots')
os.makedirs(OUT, exist_ok=True)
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
            await page.goto(URL, wait_until='load'); await page.wait_for_timeout(2500)
            step='pause'
            t1 = await page.locator('#kpiTotal').inner_text(); await page.wait_for_timeout(1400); t2 = await page.locator('#kpiTotal').inner_text()
            await page.click('#pauseBtn'); await page.wait_for_timeout(200)
            assert await page.locator('#canvas.paused').count() == 1
            p1 = await page.locator('#kpiTotal').inner_text(); await page.wait_for_timeout(1600); p2 = await page.locator('#kpiTotal').inner_text()
            print('pause:', t1, t2, '| paused:', p1, p2)
            assert p1 == p2 and t1 != t2
            await page.click('#pauseBtn'); await page.wait_for_timeout(1500)
            assert await page.locator('#canvas.paused').count() == 0
            r = await page.locator('#kpiTotal').inner_text(); print('resumed:', r)
            step='attack mode'
            webnode = page.locator('.node', has_text='Web 网关 WEB-01')
            await webnode.click(); await page.wait_for_timeout(300)
            # v1.3.4：首次单击聚焦，再点一次才展开节点详情
            assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
            await webnode.click(); await page.wait_for_timeout(350)
            assert await page.locator('.node-insp-top').count() == 1
            await page.select_option('#modeSelect', 'attack'); await page.wait_for_timeout(1400)
            banner = await page.locator('#modeBanner').inner_text()
            print('attack banner:', banner)
            assert 'DDoS 攻击模拟' in banner and 'Web 网关 WEB-01' in banner
            assert await page.locator('.sim-control.mode-attack').count() == 1
            assert await page.locator('.link-group.malicious').count() >= 1
            assert await page.locator('.node.selected.under-attack').count() == 1
            await page.click('[data-insp-tab="traffic"]'); await page.wait_for_timeout(300)
            atxt = await page.locator('#ntAlert').inner_text(); print('node traffic alert:', atxt[:80])
            assert 'DDoS' in atxt
            await page.screenshot(path=f'{OUT}/d10_attack_node.png')
            await page.keyboard.press('Escape'); await page.wait_for_timeout(1400)
            assert await page.locator('#monAlerts .alert-item.sev-critical', has_text='DDoS').count() >= 1
            await page.screenshot(path=f'{OUT}/d11_attack_monitor.png')
            step='outage mode'
            await page.select_option('#modeSelect', 'outage'); await page.wait_for_timeout(1500)
            banner = await page.locator('#modeBanner').inner_text(); print('outage banner:', banner)
            assert '链路故障模拟' in banner and '接入交换机 SW-A' in banner and '中断' in banner
            assert await page.locator('.link-group.down').count() == 1
            mtxt = await page.locator('#monAlerts').inner_text(); print('outage alerts:', mtxt[:120].replace('\n',' | '))
            assert '中断' in mtxt
            await page.screenshot(path=f'{OUT}/d12_outage_monitor.png')
            step='peak mode'
            await page.select_option('#modeSelect', 'peak'); await page.wait_for_timeout(1600)
            banner = await page.locator('#modeBanner').inner_text(); assert '业务高峰场景' in banner
            assert await page.locator('.link-group.down').count() == 0 and await page.locator('.link-group.malicious').count() == 0
            print('peak kpi:', await page.locator('#kpiTotal').inner_text(), await page.locator('#kpiAvgUtil').inner_text(), '| hot links:', await page.locator('.link-group.hot').count())
            await page.screenshot(path=f'{OUT}/d13_peak_monitor.png')
            step='normal mode'
            await page.select_option('#modeSelect', 'normal'); await page.wait_for_timeout(1300)
            assert await page.locator('#modeBanner').is_hidden()
            assert await page.locator('.sim-control.mode-normal').count() == 1
            step='zoom + straight routing toggle'
            z0 = await page.locator('#zoomValue').inner_text(); await page.click('#zoomInBtn'); await page.wait_for_timeout(200)
            z1 = await page.locator('#zoomValue').inner_text(); assert z0 != z1, (z0,z1)
            await page.click('#zoomValue'); await page.wait_for_timeout(200); assert await page.locator('#zoomValue').inner_text() == '100%'
            assert await page.locator('#autoLayoutBtn').count() == 0, '自动整理布局入口应已删除'
            await page.click('#fitViewBtn'); await page.wait_for_timeout(300)
            zfit = await page.locator('#zoomValue').inner_text(); print('zoom:', z0, z1, '| after fit view:', zfit)
            await page.click('#straightModeBtn'); await page.wait_for_timeout(550)
            assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'true'
            assert await page.locator('#toastRoot .toast', has_text='直线走线').count() >= 1
            st_d = await page.locator('#linksRoot .link-base').first.get_attribute('d')
            assert ' C ' not in st_d and ' L ' in st_d, st_d
            await page.click('#straightModeBtn'); await page.wait_for_timeout(500)
            assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'false'
            assert await page.locator('#toastRoot .toast', has_text='恢复曲线走线').count() >= 1
            step='add nodes and link'
            await page.click('.cat-tab[data-cat="all"]')
            await page.locator('.lib-card[data-lib-key="router"]').click(); await page.wait_for_timeout(350)
            await page.locator('.lib-card[data-lib-key="server"]').click(); await page.wait_for_timeout(400)
            assert await page.locator('.node').count() == 15
            await page.click('#canvasTools [data-tool="link"]'); await page.wait_for_timeout(150)
            await page.locator('.node', has_text='路由器-01').click(); await page.wait_for_timeout(200)
            await page.locator('.node', has_text='应用服务器-01').click(); await page.wait_for_timeout(500)
            lt = await page.locator('#linkTitle').inner_text() if await page.locator('#linkTitle').count() else ''
            print('after link (v1.3 persistent mode): links=', await page.locator('.link-group').count(), '| linkActive=', await page.locator('#canvasTools [data-tool="link"].active').count(), '| inspector title=', repr(lt))
            assert await page.locator('.link-group').count() == 14
            # v1.3：连线模式持久化，连完不自动退出、不选中链路、不弹出链路详情
            assert await page.locator('#canvasTools [data-tool="link"].active').count() == 1
            assert await page.locator('#linkHint').is_visible()
            assert await page.locator('#linkTitle').count() == 0 and await page.locator('.link-group.selected').count() == 0
            # Esc 退出连线模式后，在画布上点击刚创建的链路打开检查器
            await page.keyboard.press('Escape'); await page.wait_for_timeout(220)
            assert await page.locator('#canvasTools [data-tool="select"].active').count() == 1
            # 新增节点与原有节点较近，先把「应用服务器-01」拖开一段，让新链路完整露出（真实使用中也可拖动节点查看链路）
            nb = await page.locator('.node', has_text='应用服务器-01').locator('.node-orb').bounding_box()
            await page.mouse.move(nb['x'] + nb['width'] / 2, nb['y'] + nb['height'] / 2); await page.mouse.down()
            await page.mouse.move(nb['x'] + nb['width'] / 2 + 210, nb['y'] + nb['height'] / 2 + 70, steps=8); await page.mouse.up()
            await page.wait_for_timeout(350)
            lp = await page.evaluate("""() => {
                const g = document.querySelector('#linksRoot .link-group[data-id^="l_"]');
                if (!g) return null;
                const r = g.getBoundingClientRect();
                for (let y = r.top + 2; y < r.bottom - 2; y += 7) for (let x = r.left + 2; x < r.right - 2; x += 7) {
                    const el = document.elementFromPoint(x, y);
                    if (el && el.closest('.link-group') === g) return { x, y };
                }
                return null;
            }""")
            assert lp, 'new link not clickable'
            await page.mouse.click(lp['x'], lp['y']); await page.wait_for_timeout(320)
            assert await page.locator('#linkTitle').count() == 1 and await page.locator('.link-group[data-id^="l_"].selected').count() == 1
            await page.wait_for_timeout(1300)
            print('link live:', await page.locator('#linkLiveVal').inner_text(), '|', await page.locator('#linkLiveState').inner_text(), '| util', await page.locator('#linkUtilText').inner_text())
            await page.screenshot(path=f'{OUT}/d14_link_inspector.png')
            step='edit link fields'
            await page.fill('#lfName', '测试新增链路'); await page.press('#lfName', 'Tab'); await page.wait_for_timeout(250)
            await page.fill('#lfBase', '420'); await page.press('#lfBase', 'Tab'); await page.wait_for_timeout(1400)
            print('link title:', await page.locator('#linkTitle').inner_text(), '| label:', await page.locator('.link-group.selected .link-label-text').text_content())
            assert await page.locator('#linkTitle').inner_text() == '测试新增链路'
            # 链路标签显示实时速率（随仿真波动），带宽字段通过检查器输入值与链路标题核验
            assert await page.input_value('#lfBase') == '420'
            lbl = await page.locator('.link-group.selected .link-label-text').text_content()
            assert 'Mbps' in lbl and 'TCP' in lbl, lbl
            step='delete link'
            await page.click('[data-action="delete-link"]'); await page.wait_for_selector('#confirmModal:not([hidden])')
            assert await page.locator('#confirmOkBtn.danger-fill').count() == 1
            await page.screenshot(path=f'{OUT}/d15_confirm_delete.png')
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(500)
            assert await page.locator('.link-group').count() == 13
            step='delete node'
            await page.locator('.node', has_text='应用服务器-01').click(); await page.wait_for_timeout(250)
            await page.click('#deleteSelBtn'); await page.wait_for_selector('#confirmModal:not([hidden])')
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(400)
            assert await page.locator('.node').count() == 14
            step='rename & export'
            await page.click('#projectBtn'); await page.wait_for_timeout(150)
            await page.fill('#projNameInput', '深圳测试拓扑'); await page.press('#projNameInput', 'Tab'); await page.wait_for_timeout(400)
            print('label:', await page.locator('#projectNameLabel').inner_text(), '| doc:', await page.title())
            assert await page.locator('#projectNameLabel').inner_text() == '深圳测试拓扑' and '深圳测试拓扑' in await page.title()
            if await page.locator('#projectMenu').is_hidden(): await page.click('#projectBtn')
            async with page.expect_download() as dl:
                await page.click('#pmExport')
            d = await dl.value; jp = f'{OUT}/project_export.json'; await d.save_as(jp)
            data = json.load(open(jp, encoding='utf-8'))
            print('export:', d.suggested_filename, '| nodes', len(data['nodes']), '| links', len(data['links']), '| pocs', len(data['pocs']), '| icons', len(data['customIcons']))
            assert d.suggested_filename.startswith('CyrilInfo_Project_') and data['format'] == 'cyrilinfo-project' and data['projectName'] == '深圳测试拓扑'
            assert len(data['nodes']) == 14 and len(data['links']) == 13 and len(data['pocs']) >= 3
            step='template switch cancel then confirm'
            await page.click('#projectBtn'); await page.locator('#projectMenu [data-template="ecommerce"]').click()
            await page.wait_for_selector('#confirmModal:not([hidden])'); await page.click('#confirmCancelBtn'); await page.wait_for_timeout(200)
            assert await page.locator('.node').count() == 14 and await page.locator('#projectNameLabel').inner_text() == '深圳测试拓扑'
            await page.click('#projectBtn'); await page.locator('#projectMenu [data-template="ecommerce"]').click()
            await page.wait_for_selector('#confirmModal:not([hidden])'); await page.click('#confirmOkBtn')
            await page.wait_for_timeout(1200)
            print('ecommerce:', await page.locator('.node').count(), await page.locator('.link-group').count(), await page.locator('#projectNameLabel').inner_text())
            assert await page.locator('.node').count() == 11 and await page.locator('.link-group').count() == 13 and await page.locator('#projectNameLabel').inner_text() == '电商双活数据中心'
            await page.screenshot(path=f'{OUT}/d16_ecommerce_template.png')
            step='import project'
            await page.click('#projectBtn')
            async with page.expect_file_chooser() as fc:
                await page.click('#pmImport')
            await (await fc.value).set_files(jp)
            await page.wait_for_selector('#confirmModal:not([hidden])', timeout=4000)
            await page.click('#confirmOkBtn'); await page.wait_for_timeout(1300)
            print('imported:', await page.locator('.node').count(), await page.locator('.link-group').count(), await page.locator('#projectNameLabel').inner_text())
            assert await page.locator('.node').count() == 14 and await page.locator('.link-group').count() == 13 and await page.locator('#projectNameLabel').inner_text() == '深圳测试拓扑'
            # check finding view of web & poc download after import（v1.3.4：先单击聚焦，再点一次展开详情）
            web2 = page.locator('.node', has_text='Web 网关 WEB-01')
            await web2.click(); await page.wait_for_timeout(250)
            assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
            await web2.click(); await page.wait_for_timeout(300)
            await page.click('[data-insp-tab="vuln"]'); await page.wait_for_timeout(250)
            assert await page.locator('.finding-card').count() == 2
            async with page.expect_download() as dl2:
                await page.locator('.finding-card').first.locator('.poc-chip').first.click()
            d2 = await dl2.value; print('poc after import:', d2.suggested_filename)
            assert d2.suggested_filename.endswith('.md')
            step='reload persistence'
            await page.reload(wait_until='load'); await page.wait_for_timeout(2800)
            print('after reload:', await page.locator('.node').count(), await page.locator('.link-group').count(), await page.locator('#projectNameLabel').inner_text())
            assert await page.locator('.node').count() == 14 and await page.locator('.link-group').count() == 13 and await page.locator('#projectNameLabel').inner_text() == '深圳测试拓扑'
            assert await page.locator('#inspector .mon-hero').count() == 1
            await page.screenshot(path=f'{OUT}/d17_after_reload.png')
            print('FLOW2 OK')
        except Exception as e:
            print('FLOW2 FAILED at step:', step, '->', repr(e))
            try: await page.screenshot(path=f'{OUT}/flow2_fail.png')
            except Exception: pass
            raise
        finally:
            print('ERRORS', json.dumps(errs, ensure_ascii=False, indent=1))
            await browser.close()
asyncio.run(main())
