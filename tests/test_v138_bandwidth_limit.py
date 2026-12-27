"""v1.3.8 回归：输入即同步刷新 + 链路带宽上限说明 + 一键匹配带宽。

覆盖用户截图场景：链路带宽 10 Mbps、基准流量 1000 Mbps 时吞吐被上限卡在 9.85 Mbps；
基准流量改小到 100 Mbps 仍超过 10 Mbps 带宽，所以仍显示红色拥塞——但数值/颜色/提示必须即时刷新，
检查器明确说明是带宽上限导致，并可一键匹配带宽立即恢复正常。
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
      const hint = document.querySelector('#linkLimitHint');
      return {
        id: g && g.dataset.id, cls: g ? g.getAttribute('class') : '', color: g ? g.style.color : '',
        label: g ? txt(g.querySelector('.link-label-text')) : '',
        base: (document.querySelector('#lfBase') || {}).value || '',
        bw: (document.querySelector('#lfBandwidth') || {}).value || '',
        liveState: txt(document.querySelector('#linkLiveState')),
        util, liveVal: txt(document.querySelector('#linkLiveVal')),
        hintCls: hint ? hint.className : '', hint: hint ? txt(hint) : '',
        paused: document.querySelector('#canvas')?.classList.contains('paused') || false
      };
    }""")

async def select_link(pg, link_id):
    ok = await pg.evaluate("""(lid) => {
      const g = document.querySelector(`#linksRoot .link-group[data-id="${lid}"]`) || document.querySelector('#linksRoot .link-group');
      const hit = g && g.querySelector('.link-hit'); if (!hit) return null;
      hit.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, pointerType:'mouse', button:0}));
      return g.dataset.id;
    }""", link_id)
    await pg.wait_for_timeout(320)
    assert ok and await pg.locator('#linkLiveVal').count() == 1, 'link inspector not open'

async def type_into(pg, sel, text, blur=False):
    await pg.click(sel); await pg.keyboard.press('Control+A'); await pg.keyboard.type(str(text))
    if blur: await pg.keyboard.press('Tab')

def is_hot(s): return 'hot' in s['cls'].split()

async def run_desktop(pw, errors):
    b = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium'), headless=True, args=['--no-sandbox'])
    pg = await b.new_page(viewport={'width': 1440, 'height': 900})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(1100)
    await select_link(pg, 'l-internet-waf')
    await pg.click('#pauseBtn'); await pg.wait_for_timeout(160)

    # 1) 截图场景：带宽 10、基准流量 1000 → 吞吐被带宽上限卡在 9.85 Mbps，红色拥塞
    await type_into(pg, '#lfBandwidth', 10); await pg.wait_for_timeout(80)
    await type_into(pg, '#lfBase', 1000); await pg.wait_for_timeout(120)
    s = await state_of(pg)
    assert s['bw'] == '10' and s['base'] == '1000', s
    assert is_hot(s) and s['liveState'] == '链路拥塞' and 98.0 <= s['util'] <= 99.0, s
    assert 'hot' in s['hintCls'].split() and '100.0 倍' in s['hint'] and '一键匹配带宽' in s['hint'], s['hint']
    assert '1510' in s['hint'], s['hint']  # 1000 基准流量对应推荐带宽 1510

    # 2) 同焦点改回 100（不 blur）：仍然红（100 Mbps > 10 Mbps 带宽，物理正确），但数值/提示即时刷新
    await type_into(pg, '#lfBase', 100); await pg.wait_for_timeout(80)
    s = await state_of(pg)
    assert s['base'] == '100' and is_hot(s) and s['liveState'] == '链路拥塞' and 98.0 <= s['util'] <= 99.0, s
    assert '10.0 倍' in s['hint'] and '≤' in s['hint'] and '6' in s['hint'], s['hint']
    pct = int(re.search(r'(\d+)%', s['label']).group(1)); assert 97 <= pct <= 100, ('label stale', s['label'])

    # 3) 事件派发后同一同步任务内（不等待 rAF / 定时器）就必须刷新，证明不依赖失焦或键盘收起
    sync = await pg.evaluate("""() => {
      const inp = document.querySelector('#lfBase'); const g = document.querySelector('#linksRoot .link-group.selected');
      const rd = () => ({ hot: g.classList.contains('hot'), state: document.querySelector('#linkLiveState').textContent,
        util: parseFloat(document.querySelector('#linkUtilText').textContent) || 0,
        hintCls: document.querySelector('#linkLimitHint').className });
      inp.focus(); inp.value = '10000'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      const hi = rd();
      inp.value = '6'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      const lo = rd();
      inp.value = '100'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      return { hi, lo, back: rd() };
    }""")
    assert sync['hi']['hot'] and sync['hi']['state'] == '链路拥塞' and sync['hi']['util'] > 98, sync
    assert (not sync['lo']['hot']) and sync['lo']['state'] == '正常' and 50 <= sync['lo']['util'] <= 68, sync
    assert sync['back']['hot'] and sync['back']['state'] == '链路拥塞', sync

    # 4) 一键匹配带宽：100 Mbps → 160 Mbps，立即恢复正常（不删除重建）
    assert await pg.locator('[data-action="match-link-bandwidth"]').count() == 1
    await pg.click('[data-action="match-link-bandwidth"]'); await pg.wait_for_timeout(140)
    s = await state_of(pg)
    assert s['bw'] == '160' and s['base'] == '100', s
    assert (not is_hot(s)) and s['liveState'] == '正常' and 55 <= s['util'] <= 70, s
    assert s['hintCls'] == 'form-hint' and '运行正常' in s['hint'], (s['hintCls'], s['hint'])
    pct = int(re.search(r'(\d+)%', s['label']).group(1)); assert 55 <= pct <= 70, s['label']
    await pg.locator('#linkLimitHint').scroll_into_view_if_needed(); await pg.wait_for_timeout(120)
    await pg.screenshot(path=os.path.join(OUT, 'v138_bw_limit_desktop.png'))

    # 5) 高带宽约束解除后改大基准流量/带宽仍即时生效
    await type_into(pg, '#lfBase', 10000); await pg.wait_for_timeout(90)
    s = await state_of(pg); assert is_hot(s) and 'hot' in s['hintCls'].split() and '15070' in s['hint'], (s['hint'], s)
    await type_into(pg, '#lfBandwidth', 20000); await pg.wait_for_timeout(90)
    s = await state_of(pg); assert not is_hot(s) and s['liveState'] == '正常' and 45 <= s['util'] <= 57, s

    # 6) 基准流量 0 会即时生效且重载后不被 normalizeLink 改回 120
    await type_into(pg, '#lfBase', 0, blur=True); await pg.wait_for_timeout(120)
    s = await state_of(pg); assert s['base'] == '0' and not is_hot(s) and s['util'] == 0, s
    await pg.wait_for_timeout(900)
    await pg.reload(); await pg.wait_for_timeout(1200)
    await select_link(pg, 'l-internet-waf')
    s = await state_of(pg)
    assert s['base'] == '0' and s['bw'] == '20000', ('persistence/normalize zero failed', s)
    await b.close()

async def run_mobile(pw, errors):
    b = await pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium'), headless=True, args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append('mobile pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('mobile console: ' + m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(1200)
    await select_link(pg, 'l-internet-waf')
    await pg.click('#pauseBtn'); await pg.wait_for_timeout(160)
    await type_into(pg, '#lfBandwidth', 10); await pg.wait_for_timeout(90)
    await type_into(pg, '#lfBase', 1000); await pg.wait_for_timeout(90)
    await type_into(pg, '#lfBase', 100); await pg.wait_for_timeout(90)
    s = await state_of(pg)
    assert s['base'] == '100' and s['bw'] == '10' and is_hot(s) and 98 <= s['util'] <= 99, s
    assert 'hot' in s['hintCls'].split() and '10.0 倍' in s['hint'] and '一键匹配带宽' in s['hint'], s['hint']
    await pg.locator('#linkLimitHint').scroll_into_view_if_needed(); await pg.wait_for_timeout(120)
    await pg.screenshot(path=os.path.join(OUT, 'v138_bw_limit_mobile_before.png'))
    await pg.click('[data-action="match-link-bandwidth"]'); await pg.wait_for_timeout(160)
    s = await state_of(pg)
    assert s['bw'] == '160' and not is_hot(s) and s['liveState'] == '正常' and 55 <= s['util'] <= 70, s
    assert '运行正常' in s['hint'], s['hint']
    await pg.screenshot(path=os.path.join(OUT, 'v138_bw_limit_mobile_after.png'))
    await ctx.close(); await b.close()

async def main():
    errors = []
    async with async_playwright() as pw:
        await run_desktop(pw, errors)
        await run_mobile(pw, errors)
    assert not errors, errors
    print('V138 BANDWIDTH LIMIT + SYNC REFRESH OK')
    print('desktop/mobile errors: []')

if __name__ == '__main__':
    asyncio.run(main())
