"""v1.3.7 回归：修改链路带宽 / 基准流量时即时刷新仿真，修复从 10000 改回 100 后仍残留堵塞变红。

复现与验证要点：
1) 暂停仿真（排除 1.2s 定时 tick 干扰），聚焦基准流量输入框把 10000 直接改回 100（不失焦、不触发 change），
   立即应离开 hot 状态、恢复中性/青绿色，检查器状态回到「正常」，利用率同步降到 ~10%；
2) 同一焦点内 430 → 10000 → 430（不触发 change）也能即时恢复；
3) 链路带宽 10000 → 100（基准流量 100）即时显示真实拥塞，再改回 1000 即时恢复；
4) 移动端同样验证输入中即时刷新。
"""
import asyncio, os, re, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)

async def state_of(pg):
    return await pg.evaluate("""() => {
      const g = document.querySelector('#linksRoot .link-group.selected');
      const txt = el => el ? el.textContent.trim() : '';
      const util = parseFloat(txt(document.querySelector('#linkUtilText'))) || 0;
      return {
        id: g && g.dataset.id,
        cls: g ? g.getAttribute('class') : '',
        color: g ? g.style.color : '',
        label: g ? txt(g.querySelector('.link-label-text')) : '',
        base: (document.querySelector('#lfBase') || {}).value || '',
        bw: (document.querySelector('#lfBandwidth') || {}).value || '',
        liveState: txt(document.querySelector('#linkLiveState')),
        util,
        liveVal: txt(document.querySelector('#linkLiveVal')),
        alerts: txt(document.querySelector('#monAlerts')),
        paused: document.querySelector('#canvas')?.classList.contains('paused') || false
      };
    }""")

async def select_link(pg, link_id):
    ok = await pg.evaluate("""(lid) => {
      const g = document.querySelector(`#linksRoot .link-group[data-id="${lid}"]`) || document.querySelector('#linksRoot .link-group');
      const hit = g && g.querySelector('.link-hit');
      if (!hit) return null;
      hit.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, pointerType:'mouse', button:0}));
      return g.dataset.id;
    }""", link_id)
    await pg.wait_for_timeout(320)
    assert ok, 'no link'
    assert await pg.locator('#linkLiveVal').count() == 1, 'link inspector not open'

async def clear_sel(pg):
    pt = await pg.evaluate("""() => {
      const c = document.querySelector('#canvas'); const r = c.getBoundingClientRect();
      for (let y = r.top + 30; y < r.bottom - 30; y += 22) for (let x = r.left + 30; x < r.right - 30; x += 22) {
        const el = document.elementFromPoint(x, y);
        if (el && el.id === 'canvas') return {x, y};
      }
      return null;
    }""")
    assert pt, 'no blank canvas point'
    await pg.mouse.click(pt['x'], pt['y'])
    await pg.wait_for_timeout(280)

async def type_into(pg, sel, text, blur=False):
    await pg.click(sel)
    await pg.keyboard.press('Control+A')
    await pg.keyboard.type(str(text))
    if blur:
        await pg.keyboard.press('Tab')

def is_hot(s):
    return 'hot' in s['cls'].split()

async def run_desktop(pw, errors):
    b = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium'), headless=True, args=['--no-sandbox'])
    pg = await b.new_page(viewport={'width': 1440, 'height': 900})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(1100)
    await select_link(pg, 'l-internet-waf')
    s = await state_of(pg)
    assert s['id'] == 'l-internet-waf' and s['base'] == '430' and s['bw'] == '1000', s
    assert not is_hot(s) and s['liveState'] == '正常' and 35 <= s['util'] <= 48, s

    # 暂停仿真：不再依赖 1.2s 定时 tick，专测 input 即时刷新
    await pg.click('#pauseBtn'); await pg.wait_for_timeout(180)
    s = await state_of(pg); assert s['paused'], 'simulation not paused'

    # 1) 基准流量 10000（不失焦）→ 立即红；改回 100（不失焦）→ 立即恢复
    await type_into(pg, '#lfBase', 10000); await pg.wait_for_timeout(160)
    s = await state_of(pg)
    assert is_hot(s) and s['liveState'] == '链路拥塞' and s['util'] >= 95, ('base=10000 not hot', s)
    assert s['color'] == 'rgb(251, 113, 133)', s['color']
    # 清空选中回到实时监控，确认告警列表也同步出现拥塞
    await clear_sel(pg)
    mon = await pg.evaluate("() => (document.querySelector('#monAlerts')||{}).textContent || ''")
    assert '拥塞' in mon, ('alert not hot', mon)
    await select_link(pg, 'l-internet-waf')
    await type_into(pg, '#lfBase', 100); await pg.wait_for_timeout(160)
    s = await state_of(pg)
    assert s['base'] == '100', s
    assert not is_hot(s), ('still hot after base=100', s)
    assert s['liveState'] == '正常', ('inspector still congested', s)
    assert 8 <= s['util'] <= 13, ('util not refreshed', s)
    assert s['color'] != 'rgb(251, 113, 133)' and s['liveState'] != '链路拥塞', s
    pct = int(re.search(r'(\d+)%', s['label']).group(1))
    assert 7 <= pct <= 14, ('label not refreshed', s['label'])
    await clear_sel(pg)
    mon = await pg.evaluate("() => (document.querySelector('#monAlerts')||{}).textContent || ''")
    assert '拥塞' not in mon, ('congestion alert persists', mon)
    await select_link(pg, 'l-internet-waf')

    # 2) 同一焦点内回到原始值 430（浏览器不派发 change）：同样应即时恢复
    await type_into(pg, '#lfBase', 10000); await pg.wait_for_timeout(160)
    s = await state_of(pg); assert is_hot(s), s
    await type_into(pg, '#lfBase', 430); await pg.wait_for_timeout(160)
    s = await state_of(pg)
    assert s['base'] == '430' and not is_hot(s) and s['liveState'] == '正常' and 36 <= s['util'] <= 47, s

    # 3) 带宽即时生效：10000 → 100（基准 100，真实 99% 拥塞）→ 1000（恢复）
    await type_into(pg, '#lfBase', 100); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(180)
    s = await state_of(pg); assert not is_hot(s), s
    await type_into(pg, '#lfBandwidth', 10000); await pg.wait_for_timeout(160)
    s = await state_of(pg); assert s['bw'] == '10000' and not is_hot(s) and s['util'] <= 2, s
    await type_into(pg, '#lfBandwidth', 100); await pg.wait_for_timeout(160)
    s = await state_of(pg); assert s['bw'] == '100' and is_hot(s) and s['liveState'] == '链路拥塞' and s['util'] >= 90, s
    await type_into(pg, '#lfBandwidth', 1000); await pg.wait_for_timeout(160)
    s = await state_of(pg); assert s['bw'] == '1000' and not is_hot(s) and s['liveState'] == '正常' and 8 <= s['util'] <= 13, s

    await pg.click('#pauseBtn'); await pg.wait_for_timeout(180)
    s = await state_of(pg); assert not s['paused'], s
    await pg.screenshot(path=os.path.join(OUT, 'v137_traffic_edit.png'))
    await b.close()

async def run_mobile(pw, errors):
    b = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium'), headless=True, args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append('mobile pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('mobile console: ' + m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(1200)
    await select_link(pg, 'l-internet-waf')
    s = await state_of(pg); assert s['id'] == 'l-internet-waf' and not is_hot(s), s
    await type_into(pg, '#lfBase', 10000); await pg.wait_for_timeout(180)
    s = await state_of(pg); assert is_hot(s) and s['liveState'] == '链路拥塞', s
    await type_into(pg, '#lfBase', 100); await pg.wait_for_timeout(180)
    s = await state_of(pg); assert not is_hot(s) and s['liveState'] == '正常' and 8 <= s['util'] <= 13, s
    await ctx.close(); await b.close()

async def main():
    errors = []
    async with async_playwright() as pw:
        await run_desktop(pw, errors)
        await run_mobile(pw, errors)
    assert not errors, errors
    print('V137 TRAFFIC EDIT OK')

asyncio.run(main())
