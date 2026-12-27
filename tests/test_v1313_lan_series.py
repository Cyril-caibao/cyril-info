import asyncio, json, math, os, re, tempfile, time
from playwright.async_api import async_playwright

URL = os.environ.get('CYRILINFO_URL', 'http://127.0.0.1:8866/CyrilInfo.html')
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'shots')
CHROME = os.environ.get('CHROMIUM_PATH', '/usr/local/bin/chromium')

NODES = [('kali','pc','kali',306,300),('cloud','cloud','云节点-01',588,320),('db','database','数据库-01',920,300),('fw','firewall','防火墙-01',588,560),('router','router','路由器-01',588,730),('pc02','pc','PC-02',270,1090),('pc01','pc','PC-01',540,1060),('laptop','laptop','笔记本-01',740,1060),('mobile','mobile','移动终端-01',920,1050),('camera','camera','摄像头-01',330,1320),('printer','printer','打印机-01',510,1320),('nas','nas','NAS 存储-01',800,1320)]
LINKS = [('l1','kali','cloud'),('l2','cloud','db'),('l3','cloud','fw'),('l4','fw','router'),('l5','router','pc02'),('l6','router','pc01'),('l7','router','laptop'),('l8','router','mobile'),('l9','router','nas'),('l10','router','camera'),('l11','pc02','pc01'),('l12','pc01','laptop'),('l13','laptop','mobile'),('l14','pc02','laptop'),('l15','pc01','mobile'),('l16','pc02','printer'),('l17','printer','nas'),('l18','camera','printer'),('l19','mobile','nas'),('l20','kali','printer')]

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

def parse_pts(d):
    nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', d)]
    return list(zip(nums[0::2], nums[1::2]))

def plen(pts):
    return sum(math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]) for i in range(1, len(pts)))

async def wait_full(page, timeout=15.0):
    t0 = time.perf_counter(); last = None
    while time.perf_counter() - t0 < timeout:
        sn = await page.evaluate('window.__cyrilPerf.snapshot()')
        last = {k: sn.get(k) for k in ('routeQuality','routeLastMode','routeLastError','routePending','routeWorkerRuns','routeWorkerMs')}
        if sn.get('routeQuality') == 'full' and sn.get('routeLastMode') == 'worker-full' and not sn.get('routePending') and not sn.get('routeLastError'):
            return sn
        await page.wait_for_timeout(120)
    raise AssertionError(f'route full wait timeout, last={last}')

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        await page.goto(URL, wait_until='load'); await page.wait_for_timeout(1500)
        await page.click('#projectBtn'); await page.wait_for_timeout(180)
        await page.click('[data-template="blank"]'); await page.wait_for_timeout(250)
        if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn')
        await page.wait_for_timeout(600)
        fx = {
            'format': 'cyrilinfo-project', 'version': 2, 'app': 'CyrilInfo', 'projectName': 'LAN series probe',
            'nodes': [{'id': i, 'type': t, 'name': nm, 'x': x, 'y': y, 'status': 'online', 'privilege': 'unknown', 'findings': []} for i, t, nm, x, y in NODES],
            'links': [{'id': i, 'from': a, 'to': b} for i, a, b in LINKS],
            'zones': [{'id': 'z-inet', 'type': 'network', 'name': '互联网出口区', 'x': 330, 'y': 470, 'w': 520, 'h': 380, 'notes': ''}, {'id': 'z-lan', 'type': 'intranet', 'name': '内网业务区', 'x': 150, 'y': 960, 'w': 970, 'h': 490, 'notes': ''}],
            'ui': {'libStyle': 'dark', 'libMotion': 'auto', 'theme': 'dark', 'routeMode': 'straight'}, 'customIcons': [], 'pocs': {}
        }
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump(fx, f, ensure_ascii=False); path = f.name
        await page.set_input_files('#projectImportInput', path); await page.wait_for_timeout(800)
        if await page.locator('#confirmOkBtn').is_visible(): await page.click('#confirmOkBtn'); await page.wait_for_timeout(500)
        os.unlink(path)
        for _ in range(80):
            if await page.locator('#linksRoot .link-group').count() >= 20: break
            await page.wait_for_timeout(100)
        snap = await wait_full(page); await page.wait_for_timeout(300)
        rc = await page.evaluate(CHECK_JS)
        pos = await page.evaluate("""() => { const o = {}; document.querySelectorAll('#nodesLayer .node').forEach(el => { o[el.dataset.id] = [parseFloat(el.style.left) + 66, parseFloat(el.style.top) + 37]; }); return o; }""")
        print('lan series route:', {k: snap.get(k) for k in ('routeQuality','routeLastMode','routeWorkerMs')}, 'cross', len(rc['crosses']), 'obs', len(rc['obs']), 'ownCard', len(rc['ownCard']), 'ownDrop', len(rc['ownDrop']), 'badDir', len(rc['segInfos']), 'curvePaths', rc['curvePaths'])
        assert len(rc['paths']) == 20, rc['paths']
        pc_names = {'PC-02', 'PC-01', '笔记本-01', '移动终端-01'}
        real_obs = [o for o in rc['obs'] if not (o['link'] in {'l11','l12','l13','l14','l15'} and o['other'] in pc_names)]
        print('series rail allowed pc pass-through:', len(rc['obs']) - len(real_obs), 'real obs:', len(real_obs))
        assert not real_obs, ('链路不得穿透无关图标/卡片', real_obs[:4])
        assert not rc['ownCard'], ('链路不得穿透自身名称卡片', rc['ownCard'][:4])
        assert not rc['segInfos'] and not rc['curvePaths'], ('所有路径仅允许横/竖/45°折线', rc['segInfos'][:4], rc['curvePaths'])
        paths = {p['id']: p['d'] for p in rc['paths']}
        pts_map = {k: parse_pts(v) for k, v in paths.items()}
        # 1) 不得再绕全局外围大圈：所有点都必须落在节点总包围盒 + 70px 边距内（旧版外圈在 x=174/1014、y=1431）
        xs = [pos[n[0]][0] for n in NODES]; ys = [pos[n[0]][1] for n in NODES]
        minX, maxX, minY, maxY = min(xs), max(xs), min(ys), max(ys)
        for lid, pts in pts_map.items():
            for x, y in pts:
                assert minX - 70 <= x <= maxX + 70 and minY - 70 <= y <= maxY + 70, ('链路仍绕到全局外围大圈', lid, round(x,1), round(y,1))
        # 2) 4 台电脑（PC-02 / PC-01 / 笔记本 / 移动终端）之间的 5 条互连链路共用同一条串联干线（类似串联电路灯泡）
        rail_ys = []
        for lid in ('l11','l12','l13','l14','l15'):
            pts = pts_map[lid]
            hsegs = [(pts[i-1], pts[i]) for i in range(1, len(pts)) if abs(pts[i][1]-pts[i-1][1]) < 0.5 and abs(pts[i][0]-pts[i-1][0]) > 45]
            assert hsegs, ('电脑互连链路应有水平串联干线', lid, pts)
            seg = max(hsegs, key=lambda s: abs(s[1][0]-s[0][0]))
            rail_ys.append((seg[0][1] + seg[1][1]) / 2)
            nm = dict((i, (a, b)) for i, a, b in LINKS)[lid]
            eu = math.hypot(pos[nm[0]][0]-pos[nm[1]][0], pos[nm[0]][1]-pos[nm[1]][1])
            assert plen(pts) <= eu * 1.12, ('电脑互连不应各自绕远', lid, round(plen(pts),1), round(eu,1))
        spread = max(rail_ys) - min(rail_ys)
        print('pc series rail y:', [round(v,2) for v in rail_ys], 'spread', round(spread,2))
        assert spread <= 0.6, ('4 台电脑互连链路未共用同一串联干线', rail_ys)
        # 3) 原本绕外圈的三条长链路必须走短路径（允许适当交叉，不得绕整圈）
        specs = {'l9': (950, 1.55), 'l10': (700, 1.15), 'l20': (1200, 1.15)}
        for lid, (max_len, max_ratio) in specs.items():
            a, b = dict((i, (x, y)) for i, x, y in LINKS)[lid]
            eu = math.hypot(pos[a][0]-pos[b][0], pos[a][1]-pos[b][1])
            ln = plen(pts_map[lid])
            print(lid, 'len', round(ln), 'eu', round(eu), 'ratio', round(ln/eu, 2), paths[lid])
            assert ln <= max_len and ln <= eu * max_ratio, ('长链路仍绕远', lid, round(ln,1), round(eu,1))
        # 4) 适当交叉被允许，但不得爆炸成乱线
        assert len(rc['crosses']) <= 12, ('交叉过多', len(rc['crosses']))
        await page.screenshot(path=os.path.join(OUT, 'v1313_lan_series_desktop.png'))
        assert not errs, errs[:5]
        print('V1313_LAN_SERIES_TEST_OK')
        await browser.close()

asyncio.run(main())
