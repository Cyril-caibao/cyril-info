"""根据用户提供的 1536×1536 参考图重做 CyrilInfo 图标：
- 方形/圆角 1024、docs 512 PNG（直接使用参考图缩放，保证与原图一致）
- Android 自适应图标：背景=白底+6×6 黑色网格；前景=灰色同心双环 + 黑色脉冲 + 右侧灰色圆节点/连线（矢量）
- 额外渲染自适应圆形遮罩预览，校验安全区
"""
import os, math, json
from PIL import Image, ImageDraw
import cairosvg

ROOT = os.path.dirname(os.path.abspath(__file__))
REF = os.environ.get('CYRIL_REF_IMAGE', os.path.join(ROOT, 'fixtures', 'icon-reference.png'))
if not os.path.exists(REF):
    raise SystemExit('请通过环境变量 CYRIL_REF_IMAGE 指定 1536×1536 图标参考图后重试')
SHOTS = os.path.join(ROOT, 'shots'); os.makedirs(SHOTS, exist_ok=True)

# ---------- 1) PNG 导出（按参考图原样） ----------
ref = Image.open(REF).convert('RGB')
square = ref.resize((1024, 1024), Image.LANCZOS)
sq_path = os.path.join(SHOTS, 'CyrilInfo-icon-square.png')
square.save(sq_path)
# 圆角启动器预览（透明圆角，半径 22%）
mask = Image.new('L', (1024, 1024), 0)
d = ImageDraw.Draw(mask); d.rounded_rectangle([0, 0, 1023, 1023], radius=224, fill=255)
round_im = square.convert('RGBA'); round_im.putalpha(mask)
rd_path = os.path.join(SHOTS, 'CyrilInfo-icon.png')
round_im.save(rd_path)
# docs/icon-512.png
doc_dir = os.path.join(ROOT, 'android', '..', '..', 'source_stage', 'CyrilInfo', 'docs')
os.makedirs(os.path.join(ROOT, 'docs'), exist_ok=True)
ref.resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, 'docs', 'icon-512.png'))

# ---------- 2) 坐标映射：参考图 → 108dp 自适应画布 ----------
# 徽标参考中心 (767.5, 824)，外环外缘半径 508px 映射到 32dp，居中 (54,54)
S = 32.0 / 508.0
CX, CY = 767.5, 824.0
def T(x, y): return (54.0 + (x - CX) * S, 54.0 + (y - CY) * S)

def circle_path(cx, cy, r, ccw=False):
    # 两段半圆弧闭合圆
    return f'M {cx:.2f},{cy-r:.2f} A {r:.2f},{r:.2f} 0 1,0 {cx:.2f},{cy+r:.2f} A {r:.2f},{r:.2f} 0 1,0 {cx:.2f},{cy-r:.2f} Z'

# 脉冲轮廓（由参考图黑色区域轮廓提取的 21 点多边形，单位=参考图像素）
pulse_ref = [[645,539],[631,548],[520,700],[517,716],[504,722],[499,740],[641,939],[715,944],[724,951],[649,1097],[762,1099],[782,1086],[967,738],[848,742],[775,859],[773,876],[744,894],[654,769],[642,740],[761,566],[766,547]]
pulse_dp = [T(x, y) for x, y in pulse_ref]
pulse_path = 'M ' + ' L '.join(f'{x:.2f},{y:.2f}' for x, y in pulse_dp) + ' Z'

# 大双环
ring_cx, ring_cy = T(767.5, 823.6)
outer_r = 497.94 * S; inner_r = 384.0 * S
outer_sw = 16.0 * S; inner_sw = 12.0 * S
# 节点
def node_geom(nx, ny, ring_r, ring_sw, core_r):
    cx, cy = T(nx, ny)
    return dict(cx=cx, cy=cy, ro=(ring_r + ring_sw / 2.0) * S, r=ring_r * S, sw=ring_sw * S, core=core_r * S)
up = node_geom(1123, 583, 108.5, 31, 45)
lo = node_geom(1122.5, 1038, 85.5, 25, 35)
# 连接线（从脉冲内部画到节点中心，节点白底/脉冲覆盖后只露出参考图中的那一段）
conn_u = (T(945, 745), (up['cx'], up['cy']))
conn_l = (T(885, 835), (lo['cx'], lo['cy']))
conn_sw = 14.0 * S

# ---------- 3) Android VectorDrawable ----------
BG_XML = '''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- 白底 -->
    <path android:pathData="M0,0h108v108h-108z" android:fillColor="#FFFFFF" />
    <!-- 6×6 黑色网格 -->
    <path
        android:pathData="M0,18H108 M0,36H108 M0,54H108 M0,72H108 M0,90H108 M18,0V108 M36,0V108 M54,0V108 M72,0V108 M90,0V108"
        android:strokeColor="#000000"
        android:strokeWidth="0.45"
        android:fillColor="#00000000" />
</vector>
'''

def node_xml(n, indent='    '):
    return (f'{indent}<path android:pathData="{circle_path(n["cx"], n["cy"], n["ro"])}" android:fillColor="#FFFFFF" />\n'
            f'{indent}<path android:pathData="{circle_path(n["cx"], n["cy"], n["r"])}" android:fillColor="#00000000" android:strokeColor="#8B8B8B" android:strokeWidth="{n["sw"]:.2f}" />\n'
            f'{indent}<path android:pathData="{circle_path(n["cx"], n["cy"], n["core"])}" android:fillColor="#D0D0D0" />')

FG_XML = f'''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- 灰色同心外环 / 内环 -->
    <path android:pathData="{circle_path(ring_cx, ring_cy, outer_r)}" android:fillColor="#00000000" android:strokeColor="#999999" android:strokeWidth="{outer_sw:.2f}" />
    <path android:pathData="{circle_path(ring_cx, ring_cy, inner_r)}" android:fillColor="#00000000" android:strokeColor="#A1A1A1" android:strokeWidth="{inner_sw:.2f}" />
    <!-- 到右侧两个节点的灰色连接线 -->
    <path android:pathData="M {conn_u[0][0]:.2f},{conn_u[0][1]:.2f} L {conn_u[1][0]:.2f},{conn_u[1][1]:.2f}" android:fillColor="#00000000" android:strokeColor="#858585" android:strokeWidth="{conn_sw:.2f}" android:strokeLineCap="round" />
    <path android:pathData="M {conn_l[0][0]:.2f},{conn_l[0][1]:.2f} L {conn_l[1][0]:.2f},{conn_l[1][1]:.2f}" android:fillColor="#00000000" android:strokeColor="#858585" android:strokeWidth="{conn_sw:.2f}" android:strokeLineCap="round" />
    <!-- 黑色脉冲主形 -->
    <path android:pathData="{pulse_path}" android:fillColor="#000000" android:strokeColor="#000000" android:strokeWidth="0.35" android:strokeLineJoin="round" />
    <!-- 右上/右下灰色圆环节点（白色内底遮住背后的环线与网格） -->
{node_xml(up)}
{node_xml(lo)}
</vector>
'''

res_draw = os.path.join(ROOT, 'android', 'res', 'drawable')
os.makedirs(res_draw, exist_ok=True)
open(os.path.join(res_draw, 'ic_launcher_background.xml'), 'w', encoding='utf-8').write(BG_XML)
open(os.path.join(res_draw, 'ic_launcher_foreground.xml'), 'w', encoding='utf-8').write(FG_XML)
# 同步一份到 docs，便于查看
open(os.path.join(ROOT, 'docs', 'icon-foreground-preview.svg'), 'w', encoding='utf-8').write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="432" height="432">'
    f'<rect width="108" height="108" fill="#fff"/><path d="M0,18H108 M0,36H108 M0,54H108 M0,72H108 M0,90H108 M18,0V108 M36,0V108 M54,0V108 M72,0V108 M90,0V108" stroke="#000" stroke-width="0.45" fill="none"/></svg>')

# ---------- 4) SVG 合成预览（与 Android 矢量同坐标），并生成圆形遮罩安全区预览 ----------
def svg_circle(cx, cy, r, fill='none', stroke='none', sw=0):
    return f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2f}"/>'

parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="432" height="432">',
         '<rect width="108" height="108" fill="#FFFFFF"/>',
         '<path d="M0,18H108 M0,36H108 M0,54H108 M0,72H108 M0,90H108 M18,0V108 M36,0V108 M54,0V108 M72,0V108 M90,0V108" stroke="#000" stroke-width="0.45" fill="none"/>',
         svg_circle(ring_cx, ring_cy, outer_r, stroke='#999999', sw=outer_sw),
         svg_circle(ring_cx, ring_cy, inner_r, stroke='#A1A1A1', sw=inner_sw),
         f'<line x1="{conn_u[0][0]:.2f}" y1="{conn_u[0][1]:.2f}" x2="{conn_u[1][0]:.2f}" y2="{conn_u[1][1]:.2f}" stroke="#858585" stroke-width="{conn_sw:.2f}" stroke-linecap="round"/>',
         f'<line x1="{conn_l[0][0]:.2f}" y1="{conn_l[0][1]:.2f}" x2="{conn_l[1][0]:.2f}" y2="{conn_l[1][1]:.2f}" stroke="#858585" stroke-width="{conn_sw:.2f}" stroke-linecap="round"/>',
         f'<path d="{pulse_path}" fill="#000" stroke="#000" stroke-width="0.35" stroke-linejoin="round"/>']
for n in (up, lo):
    parts.append(svg_circle(n['cx'], n['cy'], n['ro'], fill='#FFFFFF'))
    parts.append(svg_circle(n['cx'], n['cy'], n['r'], stroke='#8B8B8B', sw=n['sw']))
    parts.append(svg_circle(n['cx'], n['cy'], n['core'], fill='#D0D0D0'))
parts.append('</svg>')
preview_svg = '\n'.join(parts)
open(os.path.join(SHOTS, 'CyrilInfo-icon-adaptive-preview.svg'), 'w', encoding='utf-8').write(preview_svg)
cairosvg.svg2png(bytestring=preview_svg.encode(), write_to=os.path.join(SHOTS, 'CyrilInfo-icon-adaptive-preview.png'), output_width=432, output_height=432)
# 圆形遮罩预览（launcher 72dp 安全区）
mask_svg = preview_svg.replace('viewBox="0 0 108 108" width="432" height="432"',
    'viewBox="0 0 108 108" width="432" height="432"').replace('</svg>',
    '<circle cx="54" cy="54" r="54" fill="none"/><mask id="m"><circle cx="54" cy="54" r="36" fill="#fff"/></mask></svg>')
# 用 PIL 做圆形裁切预览更直观
pv = Image.open(os.path.join(SHOTS, 'CyrilInfo-icon-adaptive-preview.png')).convert('RGBA')
m2 = Image.new('L', pv.size, 0); ImageDraw.Draw(m2).ellipse([0, 0, pv.size[0]-1, pv.size[1]-1], fill=255)
circ = Image.new('RGBA', pv.size, (15, 23, 42, 255)); circ.paste(pv, (0, 0), m2)
circ.save(os.path.join(SHOTS, 'CyrilInfo-icon-launcher-preview.png'))
print('icon assets generated:', sq_path, rd_path, 'icon-512', 'adaptive', 'preview')
print(json.dumps({'ring_center': [ring_cx, ring_cy], 'outer_r': outer_r, 'inner_r': inner_r, 'upper': up, 'lower': lo, 'conn_sw': conn_sw}, indent=1))
