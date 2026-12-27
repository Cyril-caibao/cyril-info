import asyncio, json, os, re, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

CHECK_JS = r"""
() => {
  const nodes=[...document.querySelectorAll('#nodesLayer .node')].map(el=>{const x=parseFloat(el.style.left)+66,y=parseFloat(el.style.top)+37; const hasBadge=!!(el.querySelector('.node-badges')&&el.querySelector('.node-badges').children.length); return {id:el.dataset.id,name:(el.querySelector('.node-name')||{}).textContent||'',x,y,orbY:y-1,card:{x0:x-66.5,x1:x+66.5,y0:y+42.4,y1:y+(hasBadge?102.6:88.2)}}});
  const links=[...document.querySelectorAll('#linksRoot .link-group')].map(g=>{const d=g.querySelector('.link-base').getAttribute('d'); const nums=(d.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number); const pts=[]; for(let i=0;i+1<nums.length;i+=2) pts.push({x:nums[i],y:nums[i+1]}); return {id:g.dataset.id,d,pts};});
  const segs=[]; const segInfos=[];
  for(const l of links){ const ls=[]; for(let i=1;i<l.pts.length;i++){const a=l.pts[i-1],b=l.pts[i]; const len=Math.hypot(b.x-a.x,b.y-a.y); if(len<0.3)continue; const dx=b.x-a.x,dy=b.y-a.y; const ang=Math.atan2(dy,dx)*180/Math.PI; const horizontal=Math.abs(dx)<0.2, vertical=Math.abs(dy)<0.2, diag=Math.abs(Math.abs(dx)-Math.abs(dy))<0.2; if(!(horizontal||vertical||diag)) segInfos.push({link:l.id,type:'badDir',ang:+ang.toFixed(1)}); ls.push({x1:a.x,y1:a.y,x2:b.x,y2:b.y,len});} segs.push({id:l.id,ls}); }
  function nearEnd(x,y,s,thr){return Math.hypot(x-s.x1,y-s.y1)<thr||Math.hypot(x-s.x2,y-s.y2)<thr;}
  function cross(s,r){const d1x=s.x2-s.x1,d1y=s.y2-s.y1,d2x=r.x2-r.x1,d2y=r.y2-r.y1,den=d1x*d2y-d1y*d2x; if(Math.abs(den)<1e-4) return null; const t=((r.x1-s.x1)*d2y-(r.y1-s.y1)*d2x)/den,u=((r.x1-s.x1)*d1y-(r.y1-s.y1)*d1x)/den; if(t<0.001||t>0.999||u<0.001||u>0.999)return null; return {x:s.x1+d1x*t,y:s.y1+d1y*t};}
  const crosses=[];
  for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){for(const s of segs[i].ls)for(const r of segs[j].ls){const h=cross(s,r); if(!h)continue; if(nearEnd(h.x,h.y,s,3)||nearEnd(h.x,h.y,r,3))continue; crosses.push({a:segs[i].id,b:segs[j].id,x:+h.x.toFixed(1),y:+h.y.toFixed(1)});}}
  function segCircle(s,cx,cy,R){const dx=s.x2-s.x1,dy=s.y2-s.y1; const L2=dx*dx+dy*dy; if(L2<1e-6) return false; let t=((cx-s.x1)*dx+(cy-s.y1)*dy)/L2; t=Math.max(0,Math.min(1,t)); const px=s.x1+dx*t,py=s.y1+dy*t; return Math.hypot(px-cx,py-cy)<=R;}
  function segRect(s,r,pad){const x0=r.x0-pad,x1=r.x1+pad,y0=r.y0-pad,y1=r.y1+pad; const dx=s.x2-s.x1,dy=s.y2-s.y1; let t0=0,t1=1; const p=[-dx,dx,-dy,dy],q=[s.x1-x0,x1-s.x1,s.y1-y0,y1-s.y1]; for(let i=0;i<4;i++){ if(Math.abs(p[i])<1e-9){ if(q[i]<0) return false; } else { const t=q[i]/p[i]; if(p[i]<0){ if(t>t1) return false; if(t>t0)t0=t;} else { if(t<t0) return false; if(t<t1)t1=t;} } } return t0<=t1; }
  const obs=[], ownCard=[], ownDrop=[];
  function sideOf(n,p){ const dx=p.x-n.x, dy=p.y-n.orbY; if(Math.abs(dx)>Math.abs(dy)+2) return dx>0?'right':'left'; return dy>0?'bottom':'top'; }
  const sideCounts={top:0,right:0,bottom:0,left:0};
  for(const l of links){
    const p0=l.pts[0], p1=l.pts[l.pts.length-1];
    const near=(p)=>nodes.reduce((b,n)=>{const d=Math.hypot(p.x-n.x,p.y-n.orbY); return (!b||d<b.d)?{d,n}:b;},null);
    const a=near(p0).n, b=near(p1).n;
    const aSide=sideOf(a,p0), bSide=sideOf(b,p1);
    sideCounts[aSide]++; sideCounts[bSide]++;
    const lastIdx=l.pts.length-1;
    /* 允许从底侧端口朝下出线 / 从下方接入底侧端口时从自身名称卡片下方穿过（链路层在卡片下层，被卡片自然遮挡）；
       其余方向穿自身卡片仍判失败 */
    const aBottomExit = aSide==='bottom' && l.pts[1] && (l.pts[1].y > l.pts[0].y + 0.5);
    const bBottomEntry = bSide==='bottom' && l.pts[lastIdx-1] && (l.pts[lastIdx-1].y > l.pts[lastIdx].y + 0.5);
    let ownDropHit = false;
    for(let i=1;i<l.pts.length;i++){
      const s={x1:l.pts[i-1].x,y1:l.pts[i-1].y,x2:l.pts[i].x,y2:l.pts[i].y};
      const hitA=segRect(s,a.card,1.0), hitB=segRect(s,b.card,1.0);
      const dropA = aBottomExit && hitA;
      const riseB = bBottomEntry && hitB;
      if ((hitA && !dropA) || (hitB && !riseB)) ownCard.push({link:l.id,seg:[Math.round(s.x1),Math.round(s.y1),Math.round(s.x2),Math.round(s.y2)]});
      else if ((hitA && dropA) || (hitB && riseB)) ownDropHit = true;
      for(const o of nodes){ if(o===a||o===b) continue;
        const orb=segCircle(s,o.x,o.orbY,34.8);
        const rect=segRect(s,o.card,0.6);
        if(orb||rect){ obs.push({link:l.id,other:o.name,kind:orb?'orb':'card',seg:[Math.round(s.x1),Math.round(s.y1),Math.round(s.x2),Math.round(s.y2)]}); break; }
      }
    }
    if (ownDropHit) ownDrop.push(l.id);
  }
  return {n:links.length,crosses,obs,ownCard,ownDrop,sideCounts,segInfos,curvePaths:links.filter(l=>/[CQST]/.test(l.d)).map(l=>l.id).slice(0,6),paths:links.map(l=>({id:l.id,d:l.d}))};
}
"""

async def wait_full(page, prev_sig=None, timeout=12.0):
    t0 = time.perf_counter(); last = None
    while time.perf_counter() - t0 < timeout:
        sn = await page.evaluate('window.__cyrilPerf.snapshot()')
        last = {k: sn.get(k) for k in ('routeQuality', 'routeLastMode', 'routeLastError', 'routePending', 'routeWorkerRuns', 'routeWorkerMs', 'routeSig')}
        if sn.get('routeQuality') == 'full' and sn.get('routeLastMode') == 'worker-full' and not sn.get('routePending') and not sn.get('routeLastError') and (prev_sig is None or sn.get('routeSig') != prev_sig):
            return sn
        await page.wait_for_timeout(120)
    raise AssertionError(f'route full wait timeout, last={last}')

async def wait_links(page, min_links):
    for _ in range(80):
        if await page.locator('#linksRoot .link-group').count() >= min_links:
            return
        await page.wait_for_timeout(100)
    raise AssertionError('links mount timeout')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1600)
        await wait_links(page, 10)

        # 1) 自动整理入口已删除；直线走线按钮默认关闭；曲线模式仍为贝塞尔/曲线路径
        assert await page.locator('#autoLayoutBtn').count() == 0, 'autoLayoutBtn 仍存在'
        assert await page.evaluate('typeof window.autoLayout') == 'undefined', 'autoLayout 函数仍存在'
        assert await page.locator('#straightModeBtn').count() == 1
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'false'
        d_curve = await page.locator('#linksRoot .link-base').first.get_attribute('d')
        assert ' C ' in d_curve, d_curve
        print('initial curve path:', d_curve)

        # 2) 切换直线模式：立即生效 + 后台 Worker full 升级 + 精确几何校验（横/竖/45°，0 交叉 0 穿透）
        sig_before = (await page.evaluate('window.__cyrilPerf.snapshot()'))['routeSig']
        await page.click('#straightModeBtn'); await page.wait_for_timeout(550)
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'true'
        toast_txt = await page.evaluate("() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent).join(' | ')")
        assert '直线走线' in toast_txt, toast_txt
        d_fast = await page.locator('#linksRoot .link-base').first.get_attribute('d')
        assert ' C ' not in d_fast and ' L ' in d_fast, d_fast
        snap = await wait_full(page, prev_sig=sig_before)
        print('campus straight full:', {k: snap[k] for k in ('routeQuality', 'routeLastMode', 'routeWorkerRuns', 'routeWorkerMs', 'routeSig')})
        assert snap['routeWorkerRuns'] >= 2 and snap['routeWorkerMs'] < 4000
        rc = await page.evaluate(CHECK_JS)
        print('campus straight check: links', rc['n'], 'cross', len(rc['crosses']), 'obs', len(rc['obs']), 'ownCard', len(rc['ownCard']), 'ownDrop', len(rc['ownDrop']), 'badDir', len(rc['segInfos']), 'sides', rc['sideCounts'], 'curvePaths', rc['curvePaths'])
        assert rc['n'] >= 10 and not rc['crosses'] and not rc['obs'] and not rc['ownCard'] and not rc['segInfos'] and not rc['curvePaths']
        assert all(v > 0 for v in rc['sideCounts'].values()), ('campus 四侧均应有出线', rc['sideCounts'])
        await page.screenshot(path=os.path.join(OUT, 'v139_test_campus_straight.png'))

        # 3) 聚焦图标：关联线路显示流量动态粒子，且粒子沿直线折点路径运动
        bb = await page.locator('.node .node-orb').first.bounding_box()
        assert bb
        await page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await page.wait_for_timeout(450)
        live_info = await page.evaluate("""() => {
            const g = document.querySelector('#linksRoot .link-group.traffic-live');
            if (!g) return null;
            const pts = [...g.querySelectorAll('.link-particles .pkt')].filter(c => c.style.display !== 'none').map(c => ({cx: +c.getAttribute('cx'), cy: +c.getAttribute('cy')}));
            return { id: g.dataset.id, selected: document.querySelectorAll('.node.selected').length, live: document.querySelectorAll('#linksRoot .link-group.traffic-live').length, pts };
        }""")
        assert live_info and live_info['selected'] == 1 and live_info['live'] >= 1 and live_info['pts'], live_info
        pts0 = live_info['pts']
        await page.wait_for_timeout(420)
        live2 = await page.evaluate("""() => {
            const g = document.querySelector('#linksRoot .link-group.traffic-live'); if (!g) return null;
            const d = g.querySelector('.link-base').getAttribute('d');
            const nums = (d.match(/-?\\d+(?:\\.\\d+)?/g) || []).map(Number); const segs = [];
            for (let i = 2; i + 1 < nums.length; i += 2) segs.push([nums[i-2], nums[i-1], nums[i], nums[i+1]]);
            const pts = [...g.querySelectorAll('.link-particles .pkt')].filter(c => c.style.display !== 'none').map(c => ({cx: +c.getAttribute('cx'), cy: +c.getAttribute('cy')}));
            let maxDist = 0;
            for (const p of pts) { let md = 1e9; for (const s of segs) { const dx=s[2]-s[0], dy=s[3]-s[1], L2=dx*dx+dy*dy; let t=((p.cx-s[0])*dx+(p.cy-s[1])*dy)/L2; t=Math.max(0,Math.min(1,t)); md=Math.min(md, Math.hypot(p.cx-(s[0]+dx*t), p.cy-(s[1]+dy*t))); } maxDist=Math.max(maxDist, md); }
            return { pts, maxDist };
        }""")
        assert live2 and live2['pts'] and any(abs(a['cx'] - b['cx']) + abs(a['cy'] - b['cy']) > 0.5 for a, b in zip(pts0, live2['pts'])), (pts0, live2['pts'])
        assert live2['maxDist'] < 1.2, live2
        print('straight particle check: live links', live_info['live'], 'maxDistToPolyline', round(live2['maxDist'], 3))

        # 4) 持久化：刷新后仍保持直线模式并重新完成全量路由
        await page.wait_for_timeout(650); await page.reload(wait_until='load'); await page.wait_for_timeout(1500)
        await wait_links(page, 10)
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'true', '刷新后直线模式丢失'
        snap_r = await wait_full(page)
        rc_r = await page.evaluate(CHECK_JS)
        print('reload straight:', {k: snap_r[k] for k in ('routeLastMode', 'routeCacheHits', 'routeWorkerRuns')}, 'cross', len(rc_r['crosses']), 'obs', len(rc_r['obs']), 'badDir', len(rc_r['segInfos']), 'sides', rc_r['sideCounts'])
        assert not rc_r['crosses'] and not rc_r['obs'] and not rc_r['ownCard'] and not rc_r['segInfos'] and not rc_r['curvePaths']
        assert all(v > 0 for v in rc_r['sideCounts'].values()), ('刷新后四侧均应有出线', rc_r['sideCounts'])

        # 5) 切换模板：保持直线模式并重新布线；v1.3.13 起允许“适当交叉”换短路径，不再要求经典模板 0 交叉，但仍禁止穿透/非法方向/绕整圈
        sig0 = snap_r['routeSig']
        await page.click('#projectBtn'); await page.wait_for_timeout(200)
        await page.click('[data-template="classic"]'); await page.wait_for_timeout(450)
        if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn')
        await wait_links(page, 20)
        snap_c = await wait_full(page, prev_sig=sig0, timeout=15.0)
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'true'
        rc_c = await page.evaluate(CHECK_JS)
        max_ratio_c = 0.0
        for _l in rc_c['paths']:
            _nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', _l['d'])]
            _pts = list(zip(_nums[0::2], _nums[1::2]))
            _tot = sum((( _pts[i][0]-_pts[i-1][0])**2 + (_pts[i][1]-_pts[i-1][1])**2)**0.5 for i in range(1, len(_pts)))
            _eu = ((_pts[-1][0]-_pts[0][0])**2 + (_pts[-1][1]-_pts[0][1])**2)**0.5 or 1
            max_ratio_c = max(max_ratio_c, _tot / _eu)
        print('classic straight:', {k: snap_c[k] for k in ('routeQuality', 'routeLastMode', 'routeWorkerMs')}, 'links', rc_c['n'], 'cross', len(rc_c['crosses']), 'maxRatio', round(max_ratio_c, 2), 'obs', len(rc_c['obs']), 'ownCard', len(rc_c['ownCard']), 'ownDrop', len(rc_c['ownDrop']), 'badDir', len(rc_c['segInfos']), 'sides', rc_c['sideCounts'], 'curvePaths', rc_c['curvePaths'])
        assert rc_c['n'] >= 20 and len(rc_c['crosses']) <= 8 and max_ratio_c <= 1.7 and not rc_c['obs'] and not rc_c['ownCard'] and not rc_c['segInfos'] and not rc_c['curvePaths']
        assert all(v > 0 for v in rc_c['sideCounts'].values()), ('classic 四侧均应有出线', rc_c['sideCounts'])
        await page.screenshot(path=os.path.join(OUT, 'v139_test_classic_straight.png'))

        # 6) 关闭直线模式：恢复曲线并立即生效
        await page.click('#straightModeBtn'); await page.wait_for_timeout(550)
        assert await page.locator('#straightModeBtn').get_attribute('aria-pressed') == 'false'
        toast_txt2 = await page.evaluate("() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent).join(' | ')")
        assert '恢复曲线走线' in toast_txt2, toast_txt2
        d_back = await page.locator('#linksRoot .link-base').first.get_attribute('d')
        assert ' C ' in d_back, d_back
        print('toggle back to curve ok:', d_back[:70])
        assert not errs, errs[:6]
        await b.close()
        print('V139_STRAIGHT_TEST_OK')

asyncio.run(main())
