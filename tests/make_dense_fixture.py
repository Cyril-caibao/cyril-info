import os
import json, random, os
random.seed(42)
src = '/tmp/cyril_v12_export.json'
if not os.path.exists(src):
    raise SystemExit('need /tmp/cyril_v12_export.json from v12 test')
base = json.load(open(src, encoding='utf-8'))
COLS, ROWS = 16, 10
types = ['router','gateway','switch','firewall','server','database','pc','laptop','mobile','cloud','ap','lb','waf','ids','storage','container','virtualization','virtualization']
os_pool = ['ubuntu-22.04','debian-12','rhel-9','win-11','centos-7','fortios-7.0','ios-17','android-14','kylin-v10','macos-15']
priv_pool = ['user','service','admin','root','network','unknown']
nodes=[]; links=[]; zones=[]
zone_cols = [(0,0,8,5,'DMZ 隔离区','dmz'),(8,0,8,5,'内网办公区','office'),(0,5,8,5,'核心服务器区','server'),(8,5,8,5,'运维管理区','ops')]
for zi,(zc,zr,zcw,zrh,zname,ztype) in enumerate(zone_cols):
    x = 140 + zc*150 - 90; y = 120 + zr*120 - 100
    zones.append({'id':'dz-'+str(zi+1),'name':zname,'type':ztype,'x':x,'y':y,'w':zcw*150+30,'h':zrh*120+40,'notes':'密集网络基准分区 '+zname})
idx=0
for r in range(ROWS):
    for c in range(COLS):
        t = types[(r*COLS+c) % len(types)]
        n = {
          'id': f'dn-{idx+1:03d}', 'type': t, 'iconId': None, 'iconStyle': 'classic', 'iconMotion': 'auto',
          'osId': os_pool[(r*3+c) % len(os_pool)] if (idx % 3 != 0) else '',
          'privilege': priv_pool[(r+c) % len(priv_pool)] if (idx % 3 != 0) else 'unknown',
          'customSnapshot': None,
          'name': f'{t[:1].upper()+t[1:]}-{r+1:02d}-{c+1:02d}' if t != 'pc' else f'办公PC-{r+1:02d}-{c+1:02d}',
          'ip': f'10.{10+r}.{c//4}.{(c%4)*20+10}', 'model': f'{t} baseline node', 'status': random.choice(['online','online','online','warning','offline']),
          'tags': ['dense'], 'notes': '', 'x': 140 + c*150, 'y': 120 + r*120, 'findings': []
        }
        if idx % 17 == 0:
            n['findings'] = [{'id': f'df-{idx}','title':'演示待验证漏洞','severity':'high','cvss':8.1,'cve':'CVE-2024-0001','component':'demo','status':'todo','desc':'','evidence':'','impact':'','fix':'','source':'离线知识库','pocs':{},'createdAt':'2026-12-26'}]
        nodes.append(n); idx += 1
def nid(r,c): return f'dn-{r*COLS+c+1:03d}'
li=0
for r in range(ROWS):
    for c in range(COLS):
        if c+1 < COLS:
            li+=1; links.append({'id':f'dl-{li:04d}','from':nid(r,c),'to':nid(r,c+1),'name':f'东向链路 {r+1}-{c+1}','protocol':random.choice(['TCP','HTTP','HTTPS','TRUNK']),'bandwidth':1000,'baseTraffic':random.randint(120,760),'latency':random.randint(2,18)})
        if r+1 < ROWS:
            li+=1; links.append({'id':f'dl-{li:04d}','from':nid(r,c),'to':nid(r+1,c),'name':f'南向链路 {r+1}-{c+1}','protocol':random.choice(['TCP','LDAP','SQL','IPSEC']),'bandwidth':1000,'baseTraffic':random.randint(100,720),'latency':random.randint(2,22)})
data = {'format':'cyrilinfo-project','version':2,'app':'CyrilInfo','exportedAt':'2026-12-26T10:00:00.000Z','projectName':'密集网络基准 160 节点','nodes':nodes,'links':links,'zones':zones,'ui':{'libStyle':'classic','libMotion':'auto','theme':'light'},'customIcons':[],'pocs':{}}
out=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'dense_160.json')
json.dump(data,open(out,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('written',out,'nodes',len(nodes),'links',len(links),'zones',len(zones),'bytes',os.path.getsize(out))
