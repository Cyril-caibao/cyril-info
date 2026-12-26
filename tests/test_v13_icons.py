import asyncio, json, os, re
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(ROOT, 'fixtures', 'node_types_meta.json')
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

def logo_path(slug):
    txt = open(os.path.join(ROOT, 'js2a_logos.js'), encoding='utf-8').read()
    m = re.search(r'"' + re.escape(slug) + r'"\s*:\s*\{\s*d:\s*"([^"]+)"', txt)
    if not m:
        m = re.search(r"['\"]?" + re.escape(slug) + r"['\"]?\s*:\s*\{\s*d:\s*'([^']+)'", txt)
    assert m, f'logo path not found for {slug}'
    return m.group(1)[:70]

async def main():
    K8S = logo_path('kubernetes'); DOCKER = logo_path('docker'); KALI = logo_path('kalilinux')
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page(); errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1300)
        # 图标库：39 类（v1.3.5 新增 16 类），含 k8s/docker/nas/san/objectstore 以及 vpngw/honeypot/printer/cdn 等
        keys = await page.evaluate("() => [...document.querySelectorAll('#libGrid .lib-card[data-lib-key]')].map(c => c.dataset.libKey)")
        print('library keys:', len(keys), keys[-6:])
        NEW_KEYS = ('vpngw', 'proxy', 'dns', 'honeypot', 'bastion', 'scanner', 'audit', 'mail', 'ad', 'cache', 'mq', 'backup', 'printer', 'iot', 'camera', 'cdn')
        assert len(keys) == 39 and all(k in keys for k in ('k8s', 'docker', 'nas', 'san', 'objectstore') + NEW_KEYS), (len(keys), keys)
        # 切换暗色线框，卡片数量不变、包含新增类型
        await page.click('#libStyleSwitch [data-lib-style="dark"]'); await page.wait_for_timeout(260)
        keys_dark = await page.evaluate("() => [...document.querySelectorAll('#libGrid .lib-card[data-lib-key]')].map(c => c.dataset.libKey)")
        assert len(keys_dark) == 39 and all(k in keys_dark for k in ('k8s', 'docker', 'nas', 'san', 'objectstore') + NEW_KEYS), len(keys_dark)
        await page.click('#libStyleSwitch [data-lib-style="classic"]'); await page.wait_for_timeout(200)

        # 导入验证夹具
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.set_input_files('#projectImportInput', FIX); await page.wait_for_timeout(500)
        await page.click('#confirmOkBtn'); await page.wait_for_timeout(1000)
        info = await page.evaluate("""() => [...document.querySelectorAll('#nodesLayer .node')].map(n => ({
            name: n.querySelector('.node-name').textContent, meta: n.querySelector('.node-meta').textContent,
            html: n.querySelector('.node-icon').innerHTML, badge: n.querySelector('.nb-os')?.textContent || ''
        }))""")
        by = {x['name']: x for x in info}
        for nm in ('容器平台-A', '容器平台-B', '备份存储 NAS-01', '核心 SAN 阵列', '对象存储 OSS-01', '编排平台', '容器引擎', '终端-A'):
            print(f"  {nm}: meta={by[nm]['meta']!r} badge={by[nm]['badge']!r} iconLen={len(by[nm]['html'])}")
        # 容器 / 存储细分 meta 自动推断
        assert by['容器平台-A']['meta'] == 'K8S' and by['容器平台-B']['meta'] == 'DOCKER', (by['容器平台-A']['meta'], by['容器平台-B']['meta'])
        assert by['备份存储 NAS-01']['meta'] == 'NAS' and by['核心 SAN 阵列']['meta'] == 'SAN' and by['对象存储 OSS-01']['meta'] == 'OBJECT / S3'
        assert by['编排平台']['meta'] == 'K8S' and by['容器引擎']['meta'] == 'DOCKER'
        # 存储阵列图标显示类型标签
        assert '>NAS<' in by['备份存储 NAS-01']['html'] and '>SAN<' in by['核心 SAN 阵列']['html'] and '>S3<' in by['对象存储 OSS-01']['html']
        # 容器平台徽标使用官方 K8s / Docker 标志
        assert 'os-badge' in by['容器平台-A']['html'] and K8S in by['容器平台-A']['html'], 'container A missing official k8s badge'
        assert 'os-badge' in by['容器平台-B']['html'] and DOCKER in by['容器平台-B']['html'], 'container B missing official docker badge'
        # 显式 k8s/docker 集群图标已内置官方标志，且不重复叠加 os-badge
        assert K8S in by['编排平台']['html'] and 'os-badge' not in by['编排平台']['html']
        assert DOCKER in by['容器引擎']['html'] and 'os-badge' not in by['容器引擎']['html']
        # 桌面壳：屏幕内嵌官方 Ubuntu/Debian/Kali 等标志（通过 OS 切换验证联动）
        html0 = by['终端-A']['html']
        assert 'os-screen' in html0
        term_a = page.locator('.node', has_text='终端-A').locator('.node-orb')
        await term_a.click(); await page.wait_for_timeout(350)
        assert await page.locator('.node.selected').count() == 1 and await page.locator('.node-insp-top').count() == 0
        await term_a.click(); await page.wait_for_timeout(350)
        assert await page.input_value('#npOs') == 'win-10'
        await page.select_option('#npOs', 'kali-2024'); await page.wait_for_timeout(520)
        after = await page.evaluate("""() => { const n=[...document.querySelectorAll('#nodesLayer .node')].find(x=>x.querySelector('.node-name').textContent==='终端-A'); return { html:n.querySelector('.node-icon').innerHTML, badge:n.querySelector('.nb-os')?.textContent||'', key:n.querySelector('.node-icon svg')?.outerHTML.length || 0 }; }""")
        print('OS switch win-10 -> kali-2024:', {'badge': after['badge'], 'len0': len(html0), 'len1': len(after['html']), 'kaliPath': KALI in after['html']})
        assert after['badge'].startswith('Kali') and KALI in after['html'] and after['html'] != html0 and 'os-screen' in after['html']
        assert not errs, errs
        await page.screenshot(path=os.path.join(OUT, 'v13_icons_meta_test.png'))
        print('V13 ICONS OK')
        await b.close()

asyncio.run(main())
