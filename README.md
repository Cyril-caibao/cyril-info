# CyrilInfo · 网络拓扑绘制与漏洞评估（Android）

**版本**：1.3.6（versionCode 10）　**包名**：`com.cyril.info`　**应用名**：CyrilInfo
**交付文件**：`CyrilInfo.apk`（约 253 KB）　**系统要求**：Android 8.0（API 26）及以上，targetSdk 34　**开源协议**：[MIT](LICENSE)　**仓库**：https://github.com/Cyril-caibao/cyril-info

CyrilInfo 是一款**完全离线**的 Android 网络拓扑工作台：在无限画布上拖拽动态图标绘制网络拓扑，用**分区**组织 DMZ、内网、服务器区等安全域，把网关、防火墙、服务器等节点具体到**操作系统档案与当前权限**并自动匹配**历史漏洞线索**，实时查看**应用内仿真流量**，上传自定义动态图标，为每个目标节点归档 PoC / 验证材料，并一键生成漏洞评估报告（导出 HTML / Markdown，或调用系统打印「另存为 PDF」）。

> 界面与按钮均为中文；主界面为纯本地应用，不申请任何 Android 权限，也不发送任何网络请求。v1.3.6 与 v1.3.5 / v1.3.4 / v1.3.3 / v1.3.2 / v1.3.1 / v1.3.0 / v1.2.0 / v1.1.0 / v1.0.0 使用相同包名与签名，可直接覆盖升级。

---

## 界面截图

| 总部园区 · 核心业务网（暗色线框） | 经典企业网络 · DMZ 与内网分区（白底图标） |
|---|---|
| ![总部园区 · 核心业务网](docs/screenshots/campus-v1.3.6.jpg) | ![经典企业网络 · DMZ 与内网分区](docs/screenshots/classic-v1.3.6.jpg) |

---

## 1. 安装

1. 将 `CyrilInfo.apk` 发送到 Android 手机并点击安装；系统提示「未知来源 / 外部来源应用」时，允许当前文件管理器或浏览器安装即可。
2. 应用无任何运行时权限弹窗；首次启动直接进入内置模板「总部园区 · 核心业务网」。
3. 签名信息（自签名开发证书，APK Signature Scheme v2 + v3）：
   - 正式发布 APK 证书 Subject：`CN=CyrilInfo, OU=CyrilInfo, O=CyrilInfo, L=Shenzhen, ST=Guangdong, C=CN`
   - 正式发布 APK 证书 SHA-256：`cc2f96e4d4b73be0f6251754b6df93c2851c0e1d0c98c80e85175181758255dc`
   - **本开源仓库不包含正式发布签名密钥与口令**。从源码执行 `android/build.sh` 时，未指定密钥会在本地 `android/signing/` 自动生成开发签名（可用 `KEYSTORE` / `KS_PASS` / `KEY_ALIAS` 指定自己的密钥）；本地开发签名与正式发布包签名不同，不能直接覆盖安装正式版。

---

## 2. 版本新增能力

### v1.3.6 新增能力

| 需求 | 实现 |
|---|---|
| 图标上下左右四侧出线 + 减小弯曲幅度的新走线算法 | 重写路由内核 `cyrilPureRouteAll`（自包含、可原样注入 Worker）：每条链路从两端图标壳 **上 / 下 / 左 / 右四条边的锚点** 组合出候选，按低弯曲优先（每侧 2 个横向切分点 × 四侧，27 组低弯组合 + 64 组完整组合）统一评分；曲线为对称二阶贝塞尔小弯幅，两端切线贴合出线方向，不再像 v1.3.5 那样频繁甩出长弧线。继续以 24 段等弧长采样检查无关节点/名称卡片/自身卡片避障，并叠加同侧端口分散（同侧多条链路按最小间距均分锚点、避免重锚）、平行链路间距、标签避让与平直度/长度代价。实测三套模板（`sides` 顺序为 上/右/下/左）：总部园区 13 节点/13 链路 `[3,10,3,10]`、最大弯曲 22.9° / 平均 12.96°（v1.3.5 基线 139.9° / 41.23°）；经典企业网络 18 节点/20 链路 `[10,10,9,11]`、最大 104° / 平均 26.47°（v1.3.5 基线 269.82° / 82.37°）；电商双活 11 节点/13 链路 `[3,10,3,10]`、最大 21.3° / 平均 13.94°（基线 139.9° / 47.68°）。三模板无关节点/卡片穿越 **0**、共享起点/终点 **0**、标签重叠 **0**、中点重叠 **0**；端点仍按图标壳真实轮廓向内收 0.9px。密集图（>72 节点或 >140 链路）使用 lite 轻量候选，避免拖慢大图。 |
| 解决 v1.3.5 新算法带来的卡顿 | 拖拽期间不再每帧全量重算全部链路：只对当前节点的相邻链路做轻量 fast 路由，并且只在路径变化时写 `.link-base` 与标签 `transform`（`link-hit` / `link-flow` 延后补齐）；松手当帧先用 fast 结果同步补齐 `.link-hit` / `.link-flow` 三条路径，70 ms 后 Worker 后台升级完整低弯路线。实测拖拽路由约 **5.85–6.04 ms / 帧**（v1.3.5 全量同步重算基线约 48 ms / 帧）。按「布局签名」（节点坐标/尺寸/轮廓 + 链路拓扑）缓存路由结果：平移、缩放、切工具、状态刷新命中缓存直接复用（`routeComputes` 不增、`routeCacheHits` +1）。交互期间通过 `body.interacting` 关闭聚焦流量链路的 SVG 发光 `filter` 与流动虚线每帧重绘；并移除 `.node:hover .node-orb` 的 2px 上移 / 1.05 放大，避免悬停时图标盒偏离路由锚点。 |
| 完善多线程渲染、后台加载、缓存与预渲染 | ① **Worker 后台完整路由**：`renderLinks` / `updateAllLinkGeometry` 主线程先以 fast 结果立即出图，同时把完整低弯路由任务交给 Worker（Blob Worker 源码直接内联 `cyrilPureRouteAll`，与主线程同源算法）；返回后校验 token 与布局签名，未过期才替换 `linkGeomCache` 并仅写回变化的路径；拖拽/手势期间过期结果丢弃，Worker 不可用或失败自动回退主线程 full。② **路由缓存与后台挂载接管**：按布局签名命中直接复用，挂载新链路复用当前缓存，密集图沿用 lite。③ **图标预渲染提速**：由 `canvas.toBlob`（本环境单张 60–300 ms）改为 `canvas.toDataURL('image/png')`（约 1 ms）；SVG 缺少 `width/height` 时补 `width="150" height="150"` 避免默认尺寸慢解码；启动后 119 个基础预渲染键（39 类 × 暗色/经典静态/经典动态）全部完成且 `iconPending=0`。本环境 Chromium 146 Worker 尝试 `createImageBitmap(SVG Blob)` 解码失败，因此首次失败后标记 `iconWorkerUnsupported` 并交由主线程异步 Image+Canvas 预渲染，避免反复浪费 Worker 往返。④ **密集挂载竞态修复**：预渲染变快后可能在 160 节点分片挂载完成前完成，挂载结束与后续分片插入时都会再次调用 `perfReapplyPreArt()` 补贴 `.art-pre`，密集夹具 160/160 变体位图全部生效。调试快照 `window.__cyrilPerf.snapshot()` 新增路由质量/缓存命中/Worker 次数/拖拽耗时/图标 Worker 统计等字段，`window.__cyrilPerf.routeSnapshot()` 可导出每条链路 `{id,path,sideA,sideB,bend}`。 |

### v1.3.5 新增能力

| 需求 | 实现 |
|---|---|
| 新增 16 类内置设备图标（共 39 类） | 图标库由 23 类扩充到 **39 类**，新增：VPN 网关（`vpngw`）、API 网关（`proxy`）、DNS 服务器（`dns`）、蜜罐（`honeypot`）、堡垒机（`bastion`）、漏洞扫描（`scanner`）、日志审计（`audit`）、邮件服务器（`mail`）、域控 AD（`ad`）、缓存服务（`cache`）、消息队列（`mq`）、备份服务器（`backup`）、网络打印机（`printer`）、IoT 终端（`iot`）、网络摄像头（`camera`）、CDN 节点（`cdn`）。每个新类型在暗色线框（`ICONS`）与白底经典（`CLASSIC_ICONS`）中各有一枚 64×64 SVG 矢量图标，沿用既有 LED 呼吸、脉冲、扫描、流动、涟漪等动效；同时补齐分类、默认权限与配色，可在图标库筛选/搜索/点击或拖入画布；原有模板、自定义图标与旧项目 JSON 不受影响。 |
| 优化链路走线算法（避障 / 端口分散 / 平行分离 / 标签避让） | 在 `js2_canvas.js` 新增 `buildRouteContext` / `routeSegmentScore` / `buildRouteCandidates` / `buildWaypointCandidates` 等路由模块，每条链路在端口锚点柔和弧线、强弯、同侧绕卡（5 档俯仰角 × 4 档外扩）与单侧绕卡候选中评分：以 **30 段采样**检查无关节点图标壳（白底经典按圆角方形外轮廓）、名称卡片与自身卡片，30 段内的中段采样对已布线链路施加最小间距（<9px）与共享锚点（<5px）惩罚，再叠加曲线长度/曲率与标签避让代价。枢纽端口按相邻链路最小夹角 19°–26° 扇形分散；落入自身名称卡片遮挡扇区的默认端口角度自动压回卡片扇区外；同一对节点的多条链路按 link.id 分配全局一致的垂直车道；基础候选仍压到障碍时自适应追加“过路点”候选（二阶曲线等效三次控制点，沿法线 72–268px 绕出节点群）；标签在曲线 9 个位置 × 法向 0/±26/±46px 共 45 个位置中挑选，避开节点卡片与已放置标签。同时把白底经典图标壳的绕卡回退裁切由内切圆改为向内收 0.9px 的圆角方形，修复对角方向端点缩进 2–3px 的边界问题。密集图（>72 节点或 >140 链路）自动沿用旧几何，端点仍严格落在图标真实轮廓上。实测 3 套模板（总部园区 13 节点/13 链路、电商双活 11 节点/13 链路、经典企业网络 18 节点/20 链路）：无关节点/卡片穿越 **0**（经典模板旧算法基线为 8 条链路 / 24 个采样命中）、共享起点/终点 **0**（旧基线 9 / 1）、标签重叠 **0**（旧基线 5）。 |

### v1.3.4 新增能力

| 需求 | 实现 |
|---|---|
| 修复长按图标拖拽引线偏移（从图标左侧出现、未连接端也停在左侧） | 根因与 v1.3.3 修掉的链路层错位同类：草稿层 `#linkDraftSvg` 原先仍挂在 `#world` 合成层内（1×1 + `overflow:visible` 的 SVG），Android WebView 合成层会把溢出路径栅格到错误位置（图标左侧/旧坐标）。现改为 `#canvas` 直接子元素的**整幅屏幕坐标覆盖层**（`width:100%; height:100%; overflow:hidden; z-index:26`，无 transform、不随 `#world` 平移缩放）；`lpDrawDraft` 先把世界坐标经 `x*zoom+panX`、`y*zoom+panY` 换算为画布内屏幕坐标再写路径与终点圆，视图变化（平移/双指缩放）时 `writeWorldTransform` 末尾会按最后世界坐标 `lpRedrawDraft()` 重绘。长按拖拽与连线模式共用同一套图标壳轮廓锚点，松手建出的正式链路仍精确贴合图标。 |
| 右侧详情栏展开逻辑改为「单点聚焦、再点展开」 | 新增 `state.focusNodeId` 表示当前聚焦图标；节点 `.selected` 高亮在桌面/移动端、普通/密集模式统一由聚焦态驱动。单击未聚焦图标只做聚焦：高亮图标并在画布展示其相邻链路的流量细节与动效，右侧保持监控总览（移动端不弹抽屉）；**再点同一个已聚焦图标**才展开节点详情（桌面常驻检查器 / 移动端抽屉）。点空白、Esc / Android 返回键（先关抽屉再取消聚焦）、进入连线模式、长按拖线、删除节点都会清除聚焦；点链路/分区仍单击展开并清除节点聚焦；监控面板/告警/分区节点列表里的节点行仍直接展开详情。从节点库新增节点或长按拖线松手不会自动弹详情。 |
| 流量显示改为聚焦图标才展示关联链路的流量详情与动态特效 | 默认所有链路只画静态中性灰基线（统一细线、无标签、无虚线流动、无粒子）；仅当前聚焦节点的相邻链路（或当前选中链路）加 `.traffic-live`：按利用率着色/加粗、显示「协议 · 实时速率 · 利用率%」标签（中断显示「协议 · 中断」）、流动虚线 + 沿曲线运动的流量粒子（粒子按仿真速率决定数量与速度，此前一直休眠）；聚焦时无关链路进一步变淡，但中断链路仍保留故障虚线可见。移动端概览缩放（zoomed-out）下普通链路继续隐藏动效，聚焦节点的少量关联链路仍保留流动虚线与粒子；手势交互期间仍按性能策略隐藏粒子。DDoS 攻击模拟在未选中对象时自动聚焦被攻击节点，直接呈现相邻恶意链路的红色动效与标签；链路故障模拟聚焦中断链路端点会看到「中断」标签且不播放流动动效。密集模式（≥48 节点）仍保持精简链路与关闭动画，聚焦时高亮关联基线并在非 LOD 缩放下显示标签。 |

### v1.3.3 新增能力
- **修复链路整体错位/不贴图标**：链路 SVG 层不再使用 1×1 + `overflow:visible` 的绘制方式（Android WebView 合成层下易出现栅格/平移不同步），改为跟随视口与链路包围盒的真实尺寸 SVG 框，内部 `<g>` 以 `translate` 抵消原点；平移、双指缩放、适应画布、100% 重置、切换连线模式、节点拖拽后都会强制重算链路并触发 SVG 图层重栅格，同时把节点 DOM 位置重新对齐到状态坐标。
- **竖直成对节点走同侧锚点绕卡**：竖排/近竖排节点不再从侧边锚点硬绕到对方顶部锚点，改为两枚图标同侧锚点平滑绕开名称卡片，曲线只轻贴卡片外侧（约 35–40px），不会甩出大弧线。
- **空白画布自动落点更稳定**：新增节点始终落在当前视口中心附近，同距离候选优先向下/向右排布；`viewportCenterWorld` 不再对首个节点硬编码 `(600,360)`。
- **全新应用图标**：按参考图重做启动图标——白底 6×6 黑色网格、灰色同心双环、黑色脉冲主形、右侧上下两个灰色圆环节点与连线；自适应图标背景/前景均为矢量，另导出方形/圆角 1024 与 512 PNG。
### v1.3.2 新增能力

| 需求 | 实现 |
|---|---|
| 修复链路端点仍与图标边缘不对齐 / 留缝 | 根因是旧版统一用半径 38.2px 的圆做锚点：线框风格图标壳是 72px 圆（真实半径 36），会出现约 2px 缝隙；白底经典风格图标壳是 72×72、圆角 18 的圆角方形，对角方向外沿到圆心约 43.5px，圆锚点不是藏在图标壳底下（线看起来从瓦片边缘冒出）就是离线框留缝；加上图标壳圆心比 `node.y` 高 1px，使垂直/水平端点偏移。现改为按节点风格求**图标壳真实轮廓交点**：线框风格取半径 36 的圆，白底经典风格取圆角方形（直边取 36，四角与半径 18 的圆弧求交），圆心使用实际图标壳圆心 `(x, y-1)`，端点再向内收 0.9px 藏在图标壳下面，线与图标外沿无缝相接。自动生成的链路线、绕名称卡片后的侧缘锚点、长按拖拽草稿线、密集图预渲染几何全部共用同一套轮廓锚点；极近距离/绕卡回退路径也裁到图标壳轮廓（障碍圆半径 35.1px）。同时把绕卡重试放宽到 4 档（外推 90→222px、侧向 28→100px），并优化曲线-卡片相交检测（控制点包围盒剔除 + 12 点采样），避免竖直链路退回卡片边缘。 |

### v1.3.1 新增能力

| 需求 | 实现 |
|---|---|
| 修复链路没有真正连到设备图标 | 链路端点改为锚定在**节点图标的圆形轮廓**（`NODE_ANCHOR_R = 38.2`）上，不再裁到名称卡片边缘。若从图标边缘指向对方中心的直线会穿过本节点的名称卡片，则自动从图标左/右侧缘引出，沿卡片外侧以三次贝塞尔绕行后再接入目标图标边缘；两端都连在各自的图标上。链路速率标签沿曲线在候选位置中挑选避开节点卡片的位置，减少标签压住图标。长按拖拽草稿线同样从图标边缘出发，向下拖动时绕开自己的名称卡片；修改节点系统/权限使卡片变高后自动重算全部链路几何。 |
| 减少设备图标外框留白、放大内部图标与官方系统标志 | 节点图标容器 48→**60 px**，白底经典图标 56→**66 px**，预渲染位图同步为 66 px（节点与图标库卡片更饱满）；PC / 笔记本 / 手机平板外壳重新排版并扩大内部绘图区；白底设备插画整体再放大 **6%**；官方 OS 标志去掉原先的内缩减边距直接铺满屏幕区域，右下角系统徽标 26×26 且官方标志放大；Kali 龙形标志等此前偏小的系统标志明显变大；屏幕内版本标签按字数自动缩放并限制在屏幕范围内。 |
| 导出软件图标 | 按 Android 自适应启动图标的矢量源（`android/res/drawable/ic_launcher_background.xml` + `ic_launcher_foreground.xml`）导出 1024×1024 PNG：圆角启动图标 `CyrilInfo-icon.png`、方版 `CyrilInfo-icon-square.png`，源码 `docs/icon-512.png` 同步更新。 |

### v1.3.0 新增能力

| 需求 | 实现 |
|---|---|
| 核心性能引擎改用 C/Rust，避开 Python 级慢速 | 新增 **Rust → WebAssembly 性能内核**（`engine/src/lib.rs`，`wasm32-unknown-unknown` 目标，约 4.3 KB），导出 `cyril_layout_run`（力导向自动布局）与 `cyril_sim_run`（批量流量仿真计算）两个入口；经 base64 内嵌进单文件 `js0a_wasm.js`，主线程通过 WebAssembly 实例调用。WASM 不可用时自动回退到同公式 JS 实现，界面「自动整理」Toast 会注明使用的是「Rust/WASM 内核」还是「JS 回退」。 |
| 后台多线程加载节点/链路渲染 | 新增 Blob Web Worker 池（按 `hardwareConcurrency` 创建 1–2 个线程，失败自动回退主线程），节点按 8 个/片、链路按 12 个/片在 Worker 中后台生成标记，主线程按帧预算（5.5 ms）分片插入 DOM；非密集图保持一次性渲染。配合视口裁剪（视口外 35% 边距）、低缩放 LOD、节点/链路局部增量 patch。 |
| 完善预渲染，防止节点多卡顿 | 23 类图标基础位图（经典动态 / 经典静态 / 暗色，共 69 张）在启动后台按 4 张/批栅格化为 128px PNG，节点改用 `.art-pre` 共享位图背景；当前工程用到的 OS/容器/存储变体图标在挂载后按需补齐（扫描去抖 80 ms、记录失败键避免死循环重试、挂载与栅格化并行时挂载结束后二次补贴位图）。密集阈值 48 节点，密集图启用精简节点/链路模板。 |
| 连线新增「长按图标拖拽引出线」 | 节点按下后 420 ms 且位移 <4 px 进入长按引出线：自动进入连线态并绘制 `#linkDraftSvg` 草稿曲线，拖动经过目标节点时目标高亮，松手在源与目标之间创建链路；重复链路提示；位移超过阈值仍按普通节点拖动处理。桌面鼠标与移动端触摸都支持。 |
| 连线模式持久化 + 修复连完线弹详情 | 连线模式下依次点击起点/目标创建链路后**保持在连线模式**、不自动选中新链路、不展开链路详情，可直接继续下一条；`Esc` / Android 返回键两级取消（先取消起点，再退出连线模式）；点击画布空白只取消起点不退出模式。 |
| 笔记本 / 台式机图标随系统自动切换 | 操作系统档案扩至 **53 个**（下拉 54 项 = 1 占位 + 53 档案，分 8 组）：新增「容器平台」4 个（Kubernetes 1.27、Docker Engine 24、Podman 5、containerd 2.0），离线历史漏洞库扩至 **47 条**（新增 CVE-2023-5528、CVE-2023-2431、CVE-2022-3172、CVE-2024-21626）。经典白底风格的 PC / 笔记本 / 手机平板 / 终端组 / 服务器图标内置**屏幕系统区**：切换系统时屏幕内自动替换对应系统官方标志、主题色底与版本角标（Windows 7/10/11、Server 2012 R2–2022、Ubuntu / Debian / Kali / CentOS / RHEL / Fedora / Rocky / Alma / Arch / Alpine / openSUSE / Mint / Deepin / openEuler / UOS / 麒麟、macOS 12–15、iOS 16/17、Android 12–14，以及 OpenWrt / pfSense / RouterOS / Cisco / FortiOS / PAN-OS / F5 / VMware / Proxmox / K8s / Docker / Podman / containerd 等）；其他类型图标使用右下角 24×24 白底徽标展示系统标志，暗色线框风格同样带徽标。 |
| 图标尽量用官方标志 + 台式机/笔记本外壳 | 采用 **Simple Icons（CC0-1.0）39 个官方品牌 SVG 路径**与官方配色（`js2a_logos.js`），覆盖 Windows、Ubuntu、Debian、Kali、CentOS、RHEL、Fedora、Rocky、Alma、Arch、Alpine、openSUSE、Mint、Deepin、Apple、Android、OpenWrt、pfSense、MikroTik、Cisco、Fortinet、Palo Alto、F5、VMware、Proxmox、Kubernetes、Docker、Podman、containerd、Synology、TrueNAS、QNAP、Ceph、NetApp 等；桌面/笔记本/手机/服务器/终端组外面保留设备外壳，官方标志画在屏幕内。少数 Simple Icons 没有官方 slug 的条目（如 Windows 7 旧版四色旗、Windows Server 盾牌条、openEuler / UOS / 银河麒麟）保留独立手绘徽标 + 版本角标。 |
| 容器集群显示具体类型 | 节点类型库扩至 **23 类**，新增 `Kubernetes 集群`（k8s）、`Docker 集群`（docker）；图标内显示对应官方标志与外壳。容器类型节点会根据型号/名称/所选系统自动推断并在次级说明显示 `K8S` / `DOCKER` / `PODMAN` / `CONTAINERD` / `OPENSHIFT`，显式集群类型节点不重复叠加右下角徽标。 |
| 存储阵列细化并显示详细信息 | 新增 `NAS 存储阵列`（nas）、`SAN 存储阵列`（san）、`对象存储`（objectstore，S3 兼容）三类；原有 `storage` 类型也会按名称/型号自动识别为 NAS / SAN / 对象存储，图标机箱上直接标注 `NAS` / `SAN` / `S3`，次级说明显示 `NAS` / `SAN` / `OBJECT / S3`；兼容模板中的「备份存储 NAS-01」「对象存储 OSS-01」等旧节点无需手动改类型即可生效。 |
| 整块画布改为无边界 | 移除所有世界坐标限制：节点规范化（导入/持久化）、节点放置、空白处自动寻位、节点拖动、分区新建/拖动/缩放、自动布局全部不再 clamp 到 60..3900 / 60..2900 / 20..4000 等范围；`#linksSvg` 与 `#linkDraftSvg` 去掉 4000×3000 固定 `viewBox`，`.links-layer` / `.zones-layer` / 草稿层采用 1×1 或 0×0 尺寸 + `overflow:visible`，负坐标与超远坐标的节点、分区、链路、草稿线均可正常绘制；平移本身无边界，可在任意方向持续拖动。 |

### v1.2.0 新增能力（历史）

| 需求 | 实现 |
|---|---|
| 各级权限使用不同图标 | **7 级权限上下文各有独立线框 SVG 图标**：未标注（虚线问号）、访客·低权限（证件卡）、普通用户（人像）、服务账号（服务齿轮）、管理员（钥匙）、系统 / root（终端窗口）、网络设备特权（三节点拓扑）。图标同步出现在画布节点徽标、检查器权限胶囊 / 下拉图标 / 说明、系统档案卡「典型权限」以及分区检查器的节点列表；切换权限时所有位置实时同步。 |
| 扩展系统档案（Linux 各发行版、macOS、iOS、Android） | 操作系统档案由 25 个扩展至 **49 个**：Linux **23 个**（Ubuntu 18.04–24.04、Debian 11/12、CentOS 7、RHEL 8/9、Fedora 38/39/40、Rocky 9、Alma 9、Arch、Kali 2024、Alpine 3.20、openSUSE 15、Linux Mint 22、Deepin 20、openEuler 22.03、UOS 20、银河麒麟 V10 SP3）、Windows 8 个、**macOS 4 个**（12/13/14/15）、网关 / 路由 4 个、安全网关 / 防火墙 3 个、虚拟化 2 个、移动终端 5 个（Android 12/13/14、iOS 16/17）。每个系统档案均至少匹配 1 条离线历史漏洞；切换系统时若权限未标注或仍为旧系统默认权限，会自动套用新系统默认权限并按权限重新排序候选。 |
| 持续扩充历史漏洞知识库 | 离线历史漏洞知识库由 37 条扩充至 **43 条**：新增 Looney Tunables（CVE-2023-4911）、nf_tables UAF（CVE-2024-1086）、WebKit / Safari CVE-2022-22620 / CVE-2023-28205 / CVE-2024-23222、CVE-2024-44308 / CVE-2024-44309，并把 PwnKit、Baron Samedit、regreSSHion、Dirty Pipe、蓝牙 HID 等既有条目扩展到新增加的 Linux 发行版与 Android 版本；界面与报告仍注明为离线候选线索，需结合具体小版本 / 补丁核验。 |
| 新增白色主题背景 | 顶栏新增主题按钮（太阳 / 月亮），一键在深色与**白色浅色主题**间切换。白色主题覆盖顶栏、图标库、画布网格与链路标签、节点与分区、KPI / 工具条 / 缩放条、检查器、系统档案卡 / 知识库面板、弹窗、Toast 与报告外壳；主题写入项目 `ui.theme`，随 JSON 导入导出，并通过 IndexedDB 与 localStorage 持久化，重载或切换模板后保持。 |
| 优化画布平移 / 缩放 / 拖拽流畅度 | 重写视口变换与链路渲染：手势期间用 rAF 合并更新且只写 `translate3d` 与缩放文本，松手后再落网格变量；节点拖拽用 `translate3d` 并只重算相连链路，取消每帧强制回流；链路几何缓存复用、以估算标签宽度替代 `getComputedTextLength`；粒子限 30fps 并在交互 / 隐藏 / 低缩放时跳过；`tick()` 在交互时挂起，毛玻璃与辉光在交互期间降载。390×844 移动端经典模板 90 步拖画布基准由 v1.1 的约 **3.2 fps / 315 ms** 提升到 **57.6 fps / 17.4 ms**（p95 16.8 ms，>33 ms 仅 3 帧，>50 ms 0 帧）。 |
| 分区触控改为点击才展开详情 | 分区改为**手指抬起才选中**：按下（pointerdown）只登记手势，不选中分区、不弹出右侧详情，也不再给分区加拖动样式；位移小于 4px 的轻点抬起（pointerup）才选中并展开分区详情，pointercancel 不触发；拖标题移动与拖右下角缩放都不触发展开，解决手指刚碰上去右侧就弹开的问题。 |

### v1.1.0 新增能力（历史）

| 需求 | 实现 |
|---|---|
| 新增空白画布，自己添加节点 | 顶栏新增「空白画布」快捷按钮（项目菜单也可切换）；一键清空为 0 节点 / 0 分区 / 0 链路的真空画布，之后可从节点库点击或拖入节点、添加分区并自行连线。空白画布会保留当前图标风格；切换前有确认提示，可随时撤销回模板。 |
| 新增一套白底图标风格 | 图标库新增「图标风格」切换：**暗色线框**（原深色 SOC 风格）/ **白底图示**（白底彩绘设备图标，贴近经典网络拓扑图示）。白底风格提供 **18 类**设备图标，每类同时有静态与动态两个版本：默认终端类（PC、笔记本、手机/平板）静态、网络设备/服务器/安全设备/云动态，可在图标库「混合 / 静态 / 动态」间切换预览；每个节点还可在检查器「图标外观」里单独覆盖为暗色/白底、自动/静态/动态。自定义上传图标不受风格切换影响。 |
| 图标体现不同系统与不同权限 | 首批 **25 个操作系统档案**（Windows 7/10/10 1909/11、Server 2012 R2/2016/2019/2022、Ubuntu 18.04–24.04、CentOS 7、Debian 11、OpenWrt 19.07、pfSense 2.7、RouterOS 6、Cisco IOS XE 17、FortiOS 7.0、PAN-OS 10.2、F5 BIG-IP 16、vCenter 7.0、ESXi 7.0、Android 13、iOS 16；**v1.2.0 已扩充至 49 个，见上表**）与 **7 级权限上下文**（未标注 / 访客·低权限 / 普通用户 / 服务账号 / 管理员 / 系统·root / 网络设备特权；**v1.2.0 起每级权限配有独立图标**）。画布节点底部自动显示「系统 + 权限」徽标，图标库卡片副标题显示该类型默认系统与动效；切换操作系统时，若权限未标注或仍为旧系统默认权限，会自动切换为新系统默认权限。 |
| 支持分区、DMZ 区等 | 新增独立分区图层，共 **8 类分区**：DMZ 隔离区、互联网出口区、内网业务区、核心服务器区、办公终端区、运维管理区、安全防护区、自定义分区。左侧分区快捷条或节点库底部可一键添加；分区可拖标题移动、拖右下角缩放、在检查器改名称/类型/备注/删除，自动统计落在矩形内的节点数；删除分区不会删除其中的节点与链路。分区随项目 JSON 导入导出，并写入评估报告。 |
| 把网关/防火墙/服务器具体到系统并自动寻找历史漏洞 | 节点检查器新增「系统档案与权限」：选择操作系统档案后展示供应商、系统族、典型服务、默认权限与说明；下方「历史漏洞自动匹配」会按当前系统档案从**内置离线历史漏洞知识库（v1.2.0 已扩充至 43 条公开历史 CVE 摘要，见上表）**中筛出候选，显示 CVE、严重等级、CVSS、利用入口（未认证远程 / 邻近·中间人 / 需登录·交互 / 本地提权）与摘要，支持单条或一键全部加入该节点的漏洞记录（自动补齐标题、CVSS、组件、描述、影响与修复建议，并标记来源为离线知识库）。模板中的经典企业网络已预置 OpenSSH regreSSHion（CVE-2024-6387）、PwnKit（CVE-2021-4034）、Zerologon（CVE-2020-1472）三条示例。 |

---

## 3. 功能对照（累计）

| 需求 | 实现 |
|---|---|
| 绘制网络拓扑图 | 无限画布（4000×3000 世界坐标），支持鼠标/触屏拖拽、双指缩放、平移、连线模式、删除链路/节点、自动整理布局（力导向）、适应画布（含分区范围）、缩放按钮；内置 4 种起点：总部园区 · 核心业务网（13 节点）、电商双活数据中心（11 节点）、经典企业网络 · 白底图示（18 节点 / 6 分区 / 20 链路，贴近白底经典拓扑与内外网分区参考图）、空白画布（0 节点）。 |
| 每个图标都可拖拽 | 内置 **39 类**拓扑图标：路由器、出口网关、交换机、无线 AP、负载均衡、防火墙、WAF 防护、入侵检测、应用服务器、虚拟化平台、容器集群（K8s / Docker）、数据库、存储阵列（NAS / SAN / 对象存储）、台式 PC、笔记本电脑、手机/平板、办公终端组、云/互联网，以及 v1.3.5 新增的 VPN 网关、API 网关、DNS 服务器、蜜罐、堡垒机、漏洞扫描、日志审计、邮件服务器、域控 AD、缓存服务、消息队列、备份服务器、网络打印机、IoT 终端、网络摄像头、CDN 节点；每类有「暗色线框」与「白底图示」两套 SVG（白底含 LED、信号扇区、脉冲、防火墙火焰、扫描、旋转等动效），画布节点整体可自由拖拽，链路与粒子实时跟随。 |
| 动态查看流量 | 应用内**流量仿真引擎**：平稳运行 / 业务高峰 / DDoS 攻击模拟 / 链路故障模拟 4 种场景；链路上有按吞吐量变化的脉冲粒子流，链路标签实时显示吞吐/利用率/时延/丢包，顶部 KPI 条汇总全网指标，右侧实时监控展示近 60 秒吞吐波形、入站/出站估算、热点链路 TOP5 与实时告警，选中节点可看流量趋势与相邻链路；可暂停/恢复仿真。 |
| 自定义图标 | 支持上传 SVG / PNG / JPG / WebP / GIF（≤1.5 MB），自定义名称、分类与主色，5 种动态效果（脉冲 / 涟漪 / 扫描 / 浮动 / 旋转）或无动效；保存后进入左侧图标库「自定义」分类，点击或拖到画布即可创建自定义节点；删除自定义图标时，已放置节点自动保留外观快照（`customSnapshot`）。 |
| 每个目标上传对应 PoC | 选中任意节点，在「PoC 与漏洞」标签页点击/拖入上传（支持一次多选），单文件 ≤10 MB；自动计算 SHA-256、大小与类型，归档到本机 IndexedDB，并自动建立漏洞草稿；可继续编辑漏洞标题/严重等级/CVSS/CVE/组件/状态/描述/证据/影响/修复建议，可追加/移除/下载 PoC，可删除记录；内置示例漏洞附带演示用 PoC 说明文件（非可执行攻击代码）。 |
| 写出漏洞报告 | 每个节点顶部「生成漏洞报告」按钮生成单目标报告；顶栏「生成评估报告」生成全局报告；实时 A4 报告预览，可切换报告对象、填写标题/单位/评估人员/日期/保密级别，勾选 6 个章节（执行摘要、资产概况、漏洞详情、风险评估、修复路线图、PoC 附件清单）并追加自定义说明；自动按关键词成稿，计算综合风险评分（0.7×最高 CVSS + 0.3×平均 CVSS）、严重等级、按 SLA 的修复路线图与 PoC SHA-256 清单；资产表含「系统 · 权限」列，资产概况前附「网络分区」表（分区名称/类型/说明/包含资产），漏洞详情标注记录来源；支持导出 HTML、导出 Markdown、系统打印/另存为 PDF。 |
| 数据保存 | 拓扑、节点、链路、分区、图标风格、**界面主题（深色 / 白色）**、节点系统/权限与自定义图标保存在 WebView 的 localStorage；PoC 原始文件保存在 IndexedDB（库名 `cyrilinfo_db`）；页面隐藏或修改后自动保存；项目 JSON（version 2）导入/导出包含分区、图标风格、主题（`ui.theme`）、节点 OS/权限/漏洞来源、PoC 原文件 Base64 与自定义图标，可在另一台设备完整恢复。 |
| 手机适配 | ≤1180 px 左右面板变为抽屉，底部出现「节点库 / 监控」移动坞；≤820 px 报告弹窗改为上下布局；≤520 px 报告风险卡简化；顶栏保留紧凑的空白画布按钮与**主题切换按钮**（≤430 px 两者均 32×32，不溢出 390 px 宽屏）；**v1.2.0 起分区轻点抬起才展开详情，拖动分区不会误触**；支持 Android 返回键/手势返回：优先关闭弹窗、项目菜单、连线模式、抽屉，再取消选中，最后才退出应用。 |

---

## 4. Android 原生能力与文件位置

APK 采用**单 Activity + WebView**（纯 Java，无 AndroidX / 无 Gradle 依赖），原生层只提供 4 个 WebView 无法独立完成的能力：

| 能力 | 原生实现 | 返回 / 保存位置 |
|---|---|---|
| 文件选择（PoC、自定义图标、项目 JSON） | `WebChromeClient.onShowFileChooser` → 系统 SAF 文件选择器（`ACTION_GET_CONTENT`，支持多选） | 返回 URI 数组给 `<input type="file">`；不申请存储权限 |
| 保存文件（报告 HTML/Markdown、PoC 下载、项目导出、自定义图标下载） | JS 调用 `window.CyrilNative.saveBase64(fileName, mime, base64)` | Android 10+：系统「**下载/CyrilInfo/**」目录（MediaStore Downloads，无需权限）；Android 8/9：应用专属目录 `Android/data/com.cyril.info/files/Download/CyrilInfo/`（系统文件管理器可访问）。成功后界面 Toast 显示实际保存路径 |
| 系统打印 / PDF | JS 调用 `window.CyrilNative.printReport(html, jobName)`；离屏 WebView 加载独立报告 HTML → `PrintManager.print()`（A4、300 dpi、彩色、无边距，由报告自身 `@page` 控制页边距） | 在系统打印面板选择「保存为 PDF」或打印机；服务不可用时界面提示错误并仍可「导出 HTML」后打印 |
| 系统返回键 / 手势返回 | `onBackPressed()` → `evaluateJavascript("window.handleAndroidBack()")`；Manifest 设置 `android:enableOnBackInvokedCallback="false"` 兼容 Android 13+ 预测性返回 | 页面返回 `true` 表示已处理，否则退出应用 |

**页面载入方式**：`assets/index.html` 为单文件自包含页面（v1.3.5 约 814 KB / 814,341 字节，CSS/JS/图标全部内联，无外链资源），通过 `loadDataWithBaseURL("https://appassets.androidplatform.net/", html, "text/html", "utf-8", "https://appassets.androidplatform.net/")` 载入。固定 HTTPS 源可确保 IndexedDB、localStorage 与 `crypto.subtle.digest`（PoC SHA-256）拥有稳定的同源安全上下文，数据可跨重启持久化。

**权限**：`AndroidManifest.xml` 中**没有声明任何 `<uses-permission>`**（无 INTERNET、无存储、无相机/麦克风）。文件选择通过系统 SAF 授权完成，保存通过 MediaStore 写入公共下载目录。

---

## 5. 安全、真实性与使用边界（重要）

- **流量是仿真，不是抓包**：所有吞吐、时延、丢包、告警与粒子流均由应用内 JavaScript 仿真引擎按拓扑链路参数（带宽、基准流量、时延、协议）与场景模式计算得出，界面标注「流量仿真 / 模拟」，不读取也不监听真实网络流量。
- **历史漏洞匹配是离线线索，不是在线扫描**：知识库内置 43 条公开历史 CVE 的离线摘要，仅按节点所选「操作系统档案」做粗粒度匹配，不联网查询、不探测目标、不执行任何利用代码，也**不判断具体小版本、补丁级别、角色开关或配置是否实际受影响**。界面与报告均注明「实际是否受影响需结合具体小版本/补丁核验」。必须由评估人员复核后再写入正式报告；报告中的「记录来源」会标明来自离线历史漏洞知识库。
- **PoC 只归档、不执行**：上传的 PoC / 验证脚本仅保存为附件，计算 SHA-256 并写入报告；应用不会运行任何 PoC 代码，也不会向目标发包或发起网络访问（APK 甚至没有 INTERNET 权限）。
- **仅限已授权目标**：请只对你拥有或已获得书面授权的资产进行测试并归档材料。上传区、报告尾部与独立导出的报告均包含「仅限已授权测试」提示与授权声明栏。
- **数据只在设备本地**：不联网、不上传、无遥测；卸载应用会清除本机 IndexedDB(WebView) 与工作区数据，请先用「项目 → 导出项目 JSON」或导出报告自行备份。
- **示例漏洞**：模板内置漏洞记录用于展示报告与流程，其 PoC 为演示用 Markdown 说明文件，不是可直接利用的攻击载荷。
- **分区是视觉与报告分组**：分区仅按矩形范围统计并展示其中的节点，不自动修改节点属性或链路，也不代表真实网络隔离策略已生效。

---

## 6. 使用速览

1. **选起点与主题**：顶栏「空白画布」一键从零开始；或点项目名切换经典企业网络（白底 / DMZ / 内网分区）与原有两套深色模板；顶栏右侧的太阳 / 月亮按钮一键切换**白色主题 / 深色主题**（随项目保存与导出）。
2. **配风格**：节点库（左侧图标库）顶部「图标风格」切换暗色线框 / 白底图示，并在「混合 / 静态 / 动态」间预览；画布上所有白底节点即按对应动效运行。
3. **放分区**：在左侧分区快捷条或图标库底部点击 DMZ / 内网 / 服务器区等类型，分区自动落在画布并打开分区检查器；触屏上**轻点分区标题、手指抬起后才打开详情**，拖标题移动、拖右下角缩放不会误触；可改名称、类型与备注。
4. **添加并具体化节点**：从图标库点击或拖入节点；选中后在检查器「系统档案与权限」选择操作系统档案（49 个，含 Linux 各发行版 / macOS / iOS / Android）与权限级别（7 级各有独立图标），画布节点会显示系统与权限徽标。
5. **匹配历史漏洞**：同一面板下方查看「历史漏洞自动匹配」候选，逐条「加入漏洞记录」或「全部加入」；再切到「PoC 与漏洞」上传对应的验证材料并补齐状态。
6. **连线与看流量**：点击画布工具栏「连线」→ 依次点击起点、终点；选中链路可改名称、协议、带宽（Mbps）、基准流量、时延或删除。顶栏「流量仿真」下拉切换 平稳运行 / 业务高峰 / DDoS 攻击模拟 / 链路故障模拟；右侧实时监控展示全网与选中节点趋势。
7. **生成报告**：选中节点后点「生成漏洞报告」（单目标），或顶栏「生成评估报告」（全局）；在报告弹窗左侧调整字段与章节，右侧实时预览（含网络分区表、资产「系统 · 权限」列与漏洞来源）；底部导出 HTML / Markdown 或「打印 / 导出 PDF」。
8. **自定义图标与项目管理**：左下角「自定义图标」上传图片、命名、选颜色与动效 → 保存后在图标库「自定义」分类使用；顶栏项目名按钮 → 重命名、切换模板、导出/导入项目 JSON。
---

## 7. 从源码重新构建

目录结构：

```
CyrilInfo/
├── README.md
├── docs/icon-512.png
├── web/                          # 单文件前端源码（拼装为 android/assets/index.html）
│   ├── shell.html                # 页面骨架、弹窗、主题按钮与控件
│   ├── style.css / extra.css     # 深色 SOC 工作台 + 白色主题、白底图标/分区/检查器/预渲染位图/响应式与交互降载样式
│   ├── js0_catalog.js            # 分区类型、7 级权限与 7 个权限图标、53 个操作系统档案（8 组）、47 条离线历史漏洞知识库
│   ├── js0a_wasm.js              # 内嵌 Rust/WASM 性能内核（构建产物，可由 build_engine.sh 重新生成）
│   ├── js2a_logos.js             # 39 个 Simple Icons 官方品牌 SVG 路径与官方配色（CC0-1.0，商标归各自权利人）
│   ├── js1_core.js               # 常量、39 类节点、模板（含 classic / blank）、状态、无边界坐标规范化与持久化
│   ├── js2a_classic.js           # 39 类白底静态/动态 SVG 图标、OS 屏幕内嵌/徽标叠加系统、存储类型推断、节点 meta 文本
│   ├── js2_canvas.js             # 图标库与风格切换、画布平移缩放、rAF 视口合并、拖拽、长按引出线/连线模式/持久连线、四侧出线低弯曲纯路由 `cyrilPureRouteAll` + 签名缓存 + 拖拽轻量更新、节点徽标、自动布局
│   ├── js2b_perf.js              # WASM 封装、Blob Worker 池（后台完整路由 + 分片挂载）、路由调度/缓存、图标 toDataURL 快速预渲染、LOD、视口裁剪、局部 patch、调试快照 window.__cyrilPerf
│   ├── js2z_zones.js             # 无边界分区图层、拖拽/缩放、轻点抬起才展开的分区检查器、空白画布
│   ├── js3_metrics.js            # 流量仿真、KPI、监控面板、告警、节点/分区检查器、OS/权限图标、历史漏洞匹配
│   ├── js4_findings.js          # PoC 上传/下载/编辑、漏洞记录
│   ├── js5_report.js             # 报告自动成稿、章节、分区表、资产系统列、导出 HTML/Markdown、打印/PDF
│   ├── js6_project.js            # 模板切换、项目导入导出、主题切换与持久化、图标风格恢复、快捷键、返回键、启动
│   ├── assemble.py               # 拼装脚本（按顺序内嵌上述 JS/CSS 到单文件）
│   ├── build_web.sh              # 拼装 + node --check
│   ├── build_engine.sh           # 重新编译 Rust/WASM 内核并生成 js0a_wasm.js
│   └── engine/                   # Cargo.toml、src/lib.rs、cyril_engine.wasm（不含 target/）
├── android/
│   ├── AndroidManifest.xml
│   ├── build.sh                  # 手工 aapt2 / javac / d8 / zipalign / apksigner 构建脚本（默认 versionCode 10 / 1.3.6）
│   ├── assets/index.html         # 已拼装的单文件前端（与最终预览页 SHA-256 一致）
│   ├── java/com/cyril/info/MainActivity.java
│   ├── res/                      # 主题、颜色、字符串、自适应图标（矢量）
│   └── signing/                  # 本地开发签名目录（已 .gitignore，不随仓库分发）
└── tests/                        # Playwright 浏览器回归脚本 + 测试夹具
    ├── test_flow1.py             # 节点/流量标签/PoC 上传/报告/导出自定义图标/拖拽
    ├── test_flow2.py             # 暂停/四种模式/自动整理/持久连线模式/链路编辑/删除/模板/导入导出/重载持久化
    ├── test_flow3.py             # 原生桥 stub/浏览器打印回退/项目含自定义图标与 PoC 导入恢复
    ├── test_mobile.py            # 390×844 移动端布局、抽屉、返回键、报告预览
    ├── test_v11_smoke.py         # 经典白底模板/OS 匹配/分区增删改/空白画布/持久化/移动端（图标库 39 类）
    ├── test_v11_full.py          # 风格切换/OS 与权限联动/漏洞加入/报告分区与来源/导入导出/移动端空白画布
    ├── test_v12_full.py          # 白色主题与持久化/7 权限图标/54 项 OS 下拉与 47 条 KB/分区按压不展开而轻点才展开/移动端
    ├── test_v13_links.py         # 长按拖拽引出线（鼠标/触摸）、持久连线模式、连完不弹详情、Esc/返回两级取消
    ├── test_v13_dense.py         # 160 节点/294 链路密集挂载、变体位图 160/160、WASM 自动布局、视口裁剪、局部 patch、增量连线
    ├── test_v13_icons.py         # 39 类图标库、K8s/Docker/NAS/SAN/对象存储 meta 推断、官方品牌路径、OS 切换联动图标
    ├── test_v135_icons_routes.py # 16 个新图标两套风格渲染/添加、三套模板走线避障/共享端点/标签重叠/端点轮廓
    ├── test_v136_routes_perf.py  # 四侧出线/低弯曲度/避障、路由缓存命中、拖拽轻量路由与松手 full 补齐、启动预渲染完成/无挂起
    ├── test_v13_unbounded.py     # 负世界坐标节点/分区/链路、连续无边界平移、远景落点新增节点、节点拖出原有限制
    ├── bench_view.py             # 390×844 经典模板 90 步拖画布帧率基准
    ├── bench_dense.py            # 160 节点/294 链路密集夹具平移帧率基准（桌面 1440×900 / 移动 390×844）
    └── fixtures/
```

### 7.1 前端与 Rust/WASM 内核

```bash
cd web
./build_engine.sh                   # 可选：重新编译 Rust/WASM 内核并生成 js0a_wasm.js（需 rustup + wasm32-unknown-unknown 目标）
./build_web.sh                      # 生成 web/CyrilInfo.html 与 app.bundle.js（需 python3，可选 node 做语法检查）
cp CyrilInfo.html ../android/assets/index.html
```

### 7.2 Android APK

依赖：JDK 11+、Android SDK（Platform `android-34`、Build-Tools `34.0.0`，含 `aapt2`、`d8`、`zipalign`、`apksigner`）、`zip`、`keytool`。

```bash
export ANDROID_SDK_ROOT=/path/to/android-sdk     # 默认 $HOME/android-sdk
export JAVA_HOME=/path/to/jdk-17                 # 若 javac 不在 PATH，脚本会尝试常见 JDK 路径
cd android
./build.sh                                       # 默认 versionCode 10 / versionName 1.3.6，输出 ../CyrilInfo.apk
```

脚本步骤：`aapt2 compile` 资源 → `aapt2 link`（Manifest + 资源 + `-A assets`，写入版本号）→ `javac`（`-source 8 -target 8`，bootclasspath 为 `android-34/android.jar`）→ `d8 --release --min-api 26` → 将 `classes.dex` 加入 APK → `zipalign -p 4` → `apksigner sign`（v2 + v3）→ `apksigner verify`。

可用环境变量覆盖：`OUT_APK`、`ANDROID_SDK_ROOT`、`BUILD_TOOLS_DIR`、`ANDROID_PLATFORM`、`VERSION_CODE`、`VERSION_NAME`、`KEYSTORE`、`KS_PASS`、`KEY_ALIAS`。

### 7.3 浏览器回归测试

```bash
# 在 web/ 下启动静态服务（把拼装好的 CyrilInfo.html 放在服务根目录）
cd web && ./build_web.sh && python3 -m http.server 8866 --bind 127.0.0.1
# 另开终端
cd tests
CYRILINFO_URL=http://127.0.0.1:8866/CyrilInfo.html CHROMIUM_PATH=/usr/local/bin/chromium python3 test_v13_links.py
# 其余 test_flow2.py / test_flow3.py / test_mobile.py / test_v11_smoke.py / test_v11_full.py / test_v12_full.py /
# test_v13_dense.py / test_v13_icons.py / test_v13_unbounded.py / test_v133_align.py / test_v134_draft_align.py /
# test_v134_focus_traffic.py / test_v135_icons_routes.py / test_v136_routes_perf.py / bench_view.py 同理（需要 Python playwright）
# 密集桌面基准：python3 bench_dense.py；移动基准：BENCH_MOBILE=1 BENCH_WIDTH=390 BENCH_HEIGHT=844 python3 bench_dense.py
```

---

## 8. 验证情况（如实说明）

已在构建环境（Linux x86_64、Chromium 146、Node v22.24.0、Python Playwright）对各版本最终拼装页与 APK 完成以下自动化回归（最新为 v1.3.6，见下文「v1.3.6 验证」与「APK 静态校验（v1.3.6）」），全部通过且无 console / page error：

- **v1.3.2 增量回归（最终拼装页全部通过，无 console / page error）**：
  - 新增 `test_v13_anchor.py`：逐一解析画布上每条链路 SVG 路径的起止点，与最近节点图标壳的真实轮廓求差（线框圆 r36 / 白底圆角方形 72×72 r18）。总部园区深色模板 13 条链路 26 个端点差值 `-0.97 .. -0.86 px`；白底经典模板 18 节点 20 条链路 40 个端点 `-0.96 .. -0.85 px`；放大到 100% 复测同样 `-0.96 .. -0.85 px`——全部贴合在图标外沿（向内藏 0.85–0.97px），无一停在名称卡片或留出缝隙。桌面 / 移动端截图人工核对：核心交换机、核心虚拟化、堡垒机等向下的线都从图标侧缘绕开名称卡片并接回目标图标。
  - `test_v13_links.py`（长按拖拽引出线、持久连线、不弹详情、移动端触摸）、`test_v13_icons.py`、`test_v13_unbounded.py`、`test_v13_dense.py`、`test_flow2.py`、`test_flow3.py`、`test_mobile.py`、`test_v11_smoke.py`、`test_v11_full.py`、`test_v12_full.py` 全部重跑通过。
- **v1.3.1 增量回归（最终拼装页全部通过，无 console / page error）**：
  - `test_v13_links.py`：桌面 + 移动端长按 420 ms 引出线草稿从图标边缘出发、拖到目标高亮、松手建链 20→21；取消 / 重复提示 / 持久连线模式连续两次建链 20→22→23 且不展开详情；空白只取消起点、Esc / 返回键退出；移动端触摸长按建链、持久连线与点击节点仍正常；连线改为图标边缘起止、向下连线绕卡片外侧，已用桌面与移动端截图人工核对。
  - `test_v13_icons.py`：图标库 23 张卡片及 k8s / docker / nas / san / objectstore 细分；OS 切换 Windows 10 → Kali 2024 后图标 SVG、屏幕内官方龙形路径与系统徽标同步切换；视觉截图核对 Kali 龙形官方标志已明显放大、节点图标留白缩小。
  - `test_v13_dense.py`：160 节点 / 294 链路密集夹具挂载完成（wall 1872.9 ms，firstNode 82.3 ms / allNodes 1006.6 ms / allLinks 1542 ms），预渲染变体位图 160/160（iconsPre 113），LOD / 密集裁剪 / 局部 patch / Rust/WASM 自动布局 20 ms / 密集连线 295 条仍持久模式且不弹详情均通过。
  - `test_v13_unbounded.py`（负坐标与无限平移/节点拖动）、`test_flow2.py`、`test_flow3.py`、`test_mobile.py`、`test_v11_smoke.py`、`test_v11_full.py`、`test_v12_full.py` 全部通过。
- **v1.3.0 新增回归**：
  - `test_v13_links.py`：桌面 + 移动端经典模板；长按 420 ms 移动 <4 px 进入引出线并绘制草稿线、拖到目标高亮、松手新增链路（20→21），快速拖动仍为节点拖动；取消不建链；重复链路提示原有链路已存在；连线模式连续两次点击均在保持 active 的前提下建链（20→22→23）、不展开详情、不选中链路；空白点只取消起点不退出模式；`Esc` 退出模式后可正常点击链路标签打开链路检查器；移动端触摸长按引出线、持久模式两次连线、系统返回键退出模式，点击节点仍正常打开检查器。
  - `test_v13_dense.py`：启动预渲染就绪后导入 160 节点 / 294 链路密集夹具；挂载耗时约 1.4 s（firstNodeMs 82 ms / allNodesMs 405 ms / allLinksMs 1007 ms），`nodesPending=false`、`linksPending=false`；OS/容器/存储变体位图异步补齐到 `.node-icon.art-pre` 160/160（iconsPre 由 69 基础 + 变体共 113）；dense 模式与 LOD 生效、低缩放隐藏链路标签；点击「自动整理」走 Rust/WASM 内核（layoutMs 约 29 ms），Toast 含「Rust/WASM」；放大后视口裁剪 50 节点 / 66 链路、fitView 后恢复 0 裁剪；节点改名走局部 patch 且 160 节点 / 294 链路保持；密集连线模式新增链路 295 条且仍保持连线模式、无详情弹出。
  - `test_v13_icons.py`：图标库 23 张卡片，含 k8s / docker / nas / san / objectstore（经典与暗色切换均 23 张）；导入夹具后验证：容器节点自动识别 `K8S` / `DOCKER` 且使用官方 Kubernetes / Docker 路径徽标；`storage` 按名称自动识别 `NAS` / `SAN` / `OBJECT / S3`，图标机箱内直接出现 `NAS` / `SAN` / `S3` 文字标签；显式 K8s / Docker 集群图标内置官方标志且不重复叠加 `os-badge`；PC 节点从 Windows 10 切换为 Kali 2024 后图标 SVG 与系统徽标同步切换（含 Kali 官方路径）。
  - `test_v13_unbounded.py`：导入世界坐标为负（节点 -900,-650 等、分区 -1180,-760）的工程后，节点 / 分区 / 链路均正确显示；连续 6 次向下拖 620 px 平移量持续增加（787→4484 px，无停住）；在远景区域点击图标库新增节点落在 `left=-792px / top=-5187px`；把节点向上拖后 `top=-5847px`，突破旧 clamp 限制。
- **旧功能回归（在 v1.3.0 最终页全部重跑通过）**：`test_v11_smoke.py`（23 类经典卡片、模板、分区、空白画布、持久化、移动端无横向溢出）、`test_v11_full.py`（OS/权限联动、漏洞加入、报告、导出导入、23 静态/23 动态卡片、移动端）、`test_v12_full.py`（白色主题及持久化、7 级权限图标互不相同、OS 下拉 54 项 / 8 组 = Linux 23 / macOS 4 / 容器 4 / 移动终端 5、所有选项 ≥1 条漏洞、Kylin V10 / Fedora 39 / macOS 15 / iOS 17 / Android 14 / Debian 12 / OpenWrt 19.07 权限与 CVE 匹配、分区按下不展开轻点才展开、拖分区不误触、移动端）、`test_flow2.py`（暂停/四种仿真模式/自动整理/持久连线与不弹详情/新链路拖开节点后可点选/链路字段编辑/删除/模板切换/导出导入/重载持久化）、`test_flow3.py`（原生桥桩、打印回退、含自定义图标与 PoC 的项目导入恢复）、`test_mobile.py`（移动端布局、KPI/工具条不重叠、报告预览、返回键两级关闭）。
- **性能复测**：
  - `bench_dense.py` v1.3.2 160 节点 / 294 链路、全部 `.art-pre` 位图、连续拖画布 3.5 s：桌面 1440×900 实测 `188 帧 / avg_fps 56.1 / avg_frame_ms 17.81 / p95 16.8 / max 116.6 / >33ms 3 帧 / >50ms 3 帧`；移动 390×844 实测 `193 帧 / avg_fps 57.8 / avg_frame_ms 17.29 / p95 16.8 / max 100.1 / >33ms 3 帧 / >50ms 1 帧`（v1.3.1 同一基准实测；v1.3.2 只改链路几何端点，图形拖拽路径未变）。`test_v13_dense.py` v1.3.2 密集挂载 wall 约 2.4 s（allNodesMs 992 / allLinksMs 1777，Rust/WASM 自动布局 21.4 ms，iconsPre 113），比 v1.3.1 的 1.87 s 略慢，主要来自轮廓求交与卡片绕行重试，仍保持原有 Rust/WASM + Worker + 预渲染架构。
  - `bench_view.py` 经典模板 390×844@2x 90 步拖画布：`192 帧 / avg_fps 59.5 / avg_frame_ms 16.8 / p95 16.8 / max 33.4 / >33ms 1 帧 / >50ms 0 帧`。
- **APK 静态校验（v1.3.2）**：`aapt2 dump badging` 显示 package `com.cyril.info`、versionCode 6、versionName 1.3.2、minSdk 26、targetSdk 34、label `CyrilInfo`、launchable-activity `com.cyril.info.MainActivity`，无任何 `uses-permission`；`zipalign -c -p 4` 通过；`apksigner verify` 通过 v2 + v3，证书 SHA-256 仍为 `cc2f96e4d4b73be0f6251754b6df93c2851c0e1d0c98c80e85175181758255dc`（与 v1.3.1 / v1.3.0 / v1.2.0 / v1.1.0 / v1.0.0 相同，可直接覆盖升级）；`unzip -p CyrilInfo.apk assets/index.html | sha256sum` 与最终拼装页一致（SHA-256 `31778df6d3fda6a2d540139c6307537f18e3788c32d66149cb18f0f5986501e6`）；APK 大小 234,194 字节，SHA-256 `ae21c504cba0fc9f755663b07451a046b936671643d35968d5d3fceb424059b1`。
- **数据与拼装自检**：`OS_PROFILES` 53 个（Windows 8 / Linux 23 / macOS 4 / 网关·路由 4 / 安全网关·防火墙 3 / 虚拟化 2 / 容器平台 4 / 移动终端 5）、`VULN_KB` 47 条，53 个系统档案均至少匹配 1 条历史漏洞；`NODE_TYPES` / `TYPE_ORDER` 23 类；`PRIV_ICONS` 7 个 SVG 互不相同；拼装页 757,329 字节并通过 `node --check app.bundle.js`。

- **v1.3.3 验证**：`test_v133_align.py`（桌面 1440×900 / 移动 390×844，深色+白底经典，空白画布建链→拖开两个节点→切回连线模式→适应画布→100%→平移）全部通过：链路两端屏幕坐标始终贴合图标壳轮廓（误差约 -0.54 ~ -1.02 CSS px），竖直成对链路横向弯幅约 34–40px，SVG 视口框尺寸正常；原有 `test_v13_anchor.py`、`test_v13_links.py`、`test_v13_icons.py`、`test_v13_unbounded.py`、`test_v13_dense.py`、`test_mobile.py`、`test_flow2.py`、`test_flow3.py`、`test_v11_smoke.py`、`test_v12_full.py` 全部重跑通过，无 console / pageerror。
- **v1.3.4 验证（最终拼装页与 APK，全部通过，无 console / page error）**：
  - 新增 `test_v134_draft_align.py`：桌面 1440×900 + 移动 390×844、深色 + 白底经典、100% / 适应画布 / 平移后、向右下/向左/竖直绕卡拖动及长按松手建链，草稿 SVG 尺寸等于画布（390×788）、为 `#canvas` 屏幕坐标覆盖层；草稿终点跟随误差 0.00–1.00 px，起点贴图标壳轮廓（gap -0.76 ~ -0.85 px），松手建出的正式链路端点贴合图标。
  - 新增 `test_v134_focus_traffic.py`：桌面与移动端验证默认 0 条 `.traffic-live`、所有标签隐藏/无虚线无粒子且基线中性；首击 Web 网关只聚焦（`.node.selected`=1、无 `#npName`、右侧仍为监控总览），关联链路 1 条显示标签「TCP/443 · 381 Mbps · 38%」、`flowDash` 流动动画与 4 个运动粒子（cx 314.8→318.0），其余链路标签隐藏、中性灰、无动效；再点同一节点展开节点详情（`#npName=Web 网关 WEB-01`）；点空白后归零；点链路仅该链路 1 条 live；故障模式聚焦中断链路端点显示「TCP/8080 · 中断」且无流动/粒子；攻击模式无选中对象时自动聚焦被攻击节点（1 条恶意链路 live、保持监控总览）；移动端 36% 概览缩放下首击同样只聚焦不弹抽屉、关联链路 `flowDash` + 4 粒子仍可见运动（cx 295.5→313.5），再点打开抽屉，关闭清空聚焦。
  - 全量回归（16 个脚本）：`test_flow1/2/3`、`test_mobile`、`test_ui`、`test_v11_smoke`、`test_v11_full`、`test_v12_full`、`test_v133_align`、`test_v134_draft_align`、`test_v134_focus_traffic`、`test_v13_anchor`、`test_v13_dense`（160 节点 / 294 链路，首击聚焦 `selected=1, insp=false, live=2`，再点编辑名称，密集连线 295 条）、`test_v13_icons`、`test_v13_links`、`test_v13_unbounded` 全部通过，无 console / page error；依赖旧「单击直接展开详情 / 标签常显」的用例已按 v1.3.4 新交互更新（首击断言聚焦，再点展开；链路通过 `.link-hit` 路径或可见标签命中）。
- **APK 静态校验（v1.3.4）**：`aapt2 dump badging` 显示 package `com.cyril.info`、versionCode 8、versionName 1.3.4、minSdk 26、targetSdk 34、label `CyrilInfo`、launchable-activity `com.cyril.info.MainActivity`，无任何 `uses-permission`；`zipalign -c -p 4` 通过；`apksigner verify` 通过 v2 + v3，证书 SHA-256 仍为 `cc2f96e4d4b73be0f6251754b6df93c2851c0e1d0c98c80e85175181758255dc`；`unzip -p CyrilInfo.apk assets/index.html | sha256sum` 与最终拼装页一致（SHA-256 `e2e50cf45ff545ff02c50d65b65164922efce8d1bf7852458143f59d811280e9`）；APK 238,201 字节，SHA-256 `483128d20b77fc0601c7b6a75a33546c10f515256b641bbfd2804364a7019c91`。
- **v1.3.5 验证（最终拼装页与 APK，全部通过，无 console / page error）**：
  - 新增 `test_v135_icons_routes.py`：图标库 39 张卡片（暗色与白底经典切换后均为 39 张），16 个新图标在两种风格下均渲染出 SVG 且两套图形互不相同；空白画布分别添加 vpngw / honeypot / printer / cdn / mail / backup 六个新设备，深色与白底经典节点均出现 `.node-icon svg`（图标 HTML 长度 788–937 字节）；走线指标：总部园区 13 节点 / 13 链路与经典企业网络 18 节点 / 20 链路，无关节点/卡片穿越 0、共享起点/终点 0、标签重叠 0；端点轮廓误差 campus -0.92 .. -0.86 px、classic -0.95 .. -0.85 px。另用只读脚本实测电商双活模板（11 节点 / 13 链路）同为 0 / 0 / 0 / 0。
  - 全量回归（17 个脚本）：`test_flow1/2/3`、`test_mobile`、`test_ui`、`test_v11_smoke`、`test_v11_full`、`test_v12_full`、`test_v13_anchor`、`test_v13_icons`、`test_v13_links`、`test_v13_unbounded`、`test_v13_dense`（160 节点 / 294 链路，启动预渲染 `iconsPre` 161 = 39×3 基础位图 117 + 变体，Rust/WASM 自动布局 33.4 ms，首击聚焦 `selected=1, insp=false, live=2`，密集连线 295 条）、`test_v133_align`、`test_v134_draft_align`、`test_v134_focus_traffic`、`test_v135_icons_routes` 全部通过，无 console / page error；旧用例中硬编码的图标库/预渲染数量已从 23 类（69 张）同步更新为 39 类（117 张）。
  - 顺带修复：`test_v133_align.py` 在白底经典模板新建链路时发现回退裁切仍按内切圆 35.1px 计算、圆角对角方向端点缩进 2.69px（阈值 2.6px）；将 `nodeObstacleFor` / `pointInNodeObstacle` 对白底经典节点改为向内收 0.9px 的圆角方形（直边 35.1px、圆角半径 17.1px）后，`test_v133_align.py` 全部通过（桌面/移动端深色与白底经典端点误差约 -1.47 .. -0.87 px）。
- **APK 静态校验（v1.3.5）**：`aapt2 dump badging` 显示 package `com.cyril.info`、versionCode 9、versionName 1.3.5、minSdk 26、targetSdk 34、label `CyrilInfo`、launchable-activity `com.cyril.info.MainActivity`，无任何 `uses-permission`；`zipalign -c -p 4` 通过；`apksigner verify` 通过 v2 + v3，证书 DN `CN=CyrilInfo, OU=CyrilInfo, O=CyrilInfo, L=Shenzhen, ST=Guangdong, C=CN`，证书 SHA-256 仍为 `cc2f96e4d4b73be0f6251754b6df93c2851c0e1d0c98c80e85175181758255dc`（与 v1.3.4 及更早版本相同，可直接覆盖升级）；`unzip -p CyrilInfo.apk assets/index.html | sha256sum` 与最终拼装页一致（SHA-256 `89a461ee1be298d0b105b5fe16c3abc241ae918119b314993ea93e25f3936e2a`，814,341 字节）；APK 250,489 字节，SHA-256 `14850e94057973d8537ba1e13dcafcb807cbfbf7c279c6ca3d5f1fd006dc8437`。
- **v1.3.6 验证（最终拼装页与 APK，全部通过，无 console / page error）**：
  - 新增 `test_v136_routes_perf.py`：启动后 119 个基础预渲染键全部完成（`iconsPre=119 / iconCacheCount=119 / iconPending=0`，本环境 Chromium 146 Worker 不支持 `createImageBitmap(SVG Blob)`，`iconFailures=4` 后自动切主线程预渲染）；三套模板走线指标：总部园区 13 节点/13 链路 `sides=[3,10,3,10]`、`maxBend=22.9`、`avgBend=12.96`，经典企业网络 18 节点/20 链路 `sides=[10,10,9,11]`、`maxBend=104`、`avgBend=26.47`，电商双活 11 节点/13 链路 `sides=[3,10,3,10]`、`maxBend=21.3`、`avgBend=13.94`；三模板 `obstacleHits=0 / shared=0/0 / labelOv=0 / midOv=0`；Worker 后台完整路由 `routeQuality='full'`、`routeLastMode='worker-full'`、`routeWorkerRuns>=1`；切工具 link→select 后 `routeComputes` 不变、`routeCacheHits` +1 且保持 full；拖拽 35 步 `routeDragAvgMs=5.85`（campus）/ `6.04`（classic），松手后 Worker `routeWorkerRuns` +1，每条链路 hit / base / flow 三条路径完全一致。
  - 全量回归（18 个脚本）：`test_flow1`、`test_flow2`、`test_flow3`、`test_mobile`、`test_ui`、`test_v11_smoke`、`test_v11_full`、`test_v12_full`、`test_v13_anchor`、`test_v13_icons`、`test_v13_links`、`test_v13_unbounded`、`test_v13_dense`（160 节点 / 294 链路，启动预渲染 119 键完成，变体位图 160/160）、`test_v133_align`、`test_v134_draft_align`、`test_v134_focus_traffic`、`test_v135_icons_routes`、`test_v136_routes_perf` 全部通过，无 console / page error。
  - 顺带修复：`test_v133_align.py` / `test_v134_draft_align.py` 在本环境暴露出 `style.css` 的 `.node:hover .node-orb{transform:translateY(-2px)}`（含经典与连线模式放大 1.05 规则）会让悬停时图标 CSS 盒偏离路由锚点 2px（端点 gap -2.90px，旧 v1.3.5 备份页同样复现）；已移除三处 hover `transform`，仅保留边框/阴影反馈，两项对齐回归重跑通过（端点误差回到约 -0.99 ~ -0.90 px）。
  - 实测环境说明：本环境无 GPU（软件渲染），白底经典模板 headless 页面 idle 帧本身约 35–43 ms，拖拽帧约 46–50 ms 接近渲染下限；`test_v136` campus 拖拽 `avgFrameMs=23.46`、classic `avgFrameMs=50.77`，路由层本身每帧约 6 ms；真机表现需以 Android WebView 为准。
- **APK 静态校验（v1.3.6）**：`aapt2 dump badging` 显示 package `com.cyril.info`、versionCode 10、versionName 1.3.6、minSdk 26、targetSdk 34、label `CyrilInfo`、launchable-activity `com.cyril.info.MainActivity`，无任何 `uses-permission`；`zipalign -c -p 4` 通过；`apksigner verify` 通过 v2 + v3，证书 DN `CN=CyrilInfo, OU=CyrilInfo, O=CyrilInfo, L=Shenzhen, ST=Guangdong, C=CN`，证书 SHA-256 仍为 `cc2f96e4d4b73be0f6251754b6df93c2851c0e1d0c98c80e85175181758255dc`（与 v1.3.5 及更早版本相同，可直接覆盖升级）；`unzip -p CyrilInfo.apk assets/index.html | sha256sum` 与最终拼装页一致（SHA-256 `ade245432f73dcd3e4f511f4d1c7d2c93c114d71f04c237ad3f9998b27a3906a`，852,348 字节）；APK 258,681 字节，SHA-256 `4746e1233555b243bdd3f5efc6eced7759fe1331c3c674c33b610f4444c23a19`。
**未在本环境执行的验证（限制）**：本构建机没有 Android 设备/模拟器（`adb devices` 为空、无 system image），因此 **APK v1.3.6 未在真实 Android 系统上做端上启动、四侧出线低弯曲路由、拖拽重算、Worker 后台路由与预渲染提速的 WebView 实机回归**（v1.3.5 / v1.3.4 / v1.3.3 / v1.3.2 同样未做真机回归）。Android WebView 在 `file://` 资产下是否允许 Blob Worker 尚未在真机验证，代码内置了 Worker 创建失败时回退主线程分片挂载的路径，功能不依赖 Worker；性能数字来自 Chromium 桌面模拟 / 软件渲染，真机 WebView 会因 SoC 与系统 WebView 版本不同而存在差异。

---

## 9. 已知边界

- 历史漏洞匹配基于内置离线摘要，只按「操作系统档案」粗粒度匹配，**不代表目标一定受影响**；需结合具体小版本、补丁级别、角色开关与配置人工核验后再形成结论。离线知识库不包含 0day / 未公开漏洞，也不提供在线更新或自动联网查询。
- 流量细节、链路标签与动态特效默认不显示，只在画布聚焦某图标（或选中某条链路）时展示对应链路；聚焦其他图标时无关链路会变淡（中断链路仍保留故障虚线）。全局流量仍可通过顶部 KPI 与右侧实时监控面板查看。
- 流量为仿真数据，不代表真实设备吞吐或真实攻击；「DDoS 攻击模拟」优先作用于当前聚焦/选中的节点，未选中任何对象时自动聚焦选定的攻击目标（使用模板默认或候选节点），便于立即看到相邻链路的恶意流量动效；「链路故障模拟」优先作用于当前选中的链路，未选中时使用模板默认链路。
- 报告正文的「自动成稿」为基于关键词的模板化生成，保存前请在弹窗中复核并按实际证据补充；报告风险评分只计入未闭环状态（待验证 / 待修复 / 修复中）的漏洞，知识库加入的漏洞默认按知识库严重等级与 CVSS 写入记录，状态默认「待验证」。
- 分区仅按矩形范围统计包含的节点，不改变节点属性或链路，也不代表真实网络隔离策略；单目标报告只列出包含该目标的分区，全局报告列出全部分区。
- 本地持久化依赖 WebView 的 IndexedDB/localStorage；清除应用数据或卸载会清空本机工作区，请提前导出项目 JSON 或报告。v1.0.0 的旧项目 JSON 可导入，缺失的 zones / osId / privilege / findings.source 会以默认值补齐。
- 图标中的品牌标识来自 Simple Icons（CC0-1.0），商标归各自权利人所有，仅用于标识对应系统 / 平台；Simple Icons 未收录的少数系统（如 Windows 7 旧版旗标、openEuler、UOS、银河麒麟）使用独立手绘徽标与版本角标，Windows Server 使用盾牌 + 官方 Windows 标志。
- 无边界画布下节点 / 分区可放到任意正负坐标，适合自由延展，但不再有软件边界自动挡回；若不慎拖远可用「适应画布」找回全部内容。
- 密集模式（≥48 节点）为性能考虑会使用精简节点/链路结构与 LOD，并在 0.56 / 0.62 等低缩放下隐藏标签与徽标；放大或减少节点后会恢复完整样式。
- 新走线算法仅在「节点 ≤72 且链路 ≤140」时启用；更密集的图（如 160 节点 / 294 链路夹具）自动沿用 v1.3.4 的旧几何以保证挂载与拖拽性能。算法保证的是不穿越无关节点图标壳/名称卡片、枢纽端口不重叠、标签互不压盖，允许链路之间交叉；局部极端布局下可能选择跨度较大的弧形绕行，这是以可读性与避障为先的取舍。拖动非密集图的节点时，由于其他链路可能正绕过被拖节点，会全量重算链路几何。
- Android 8/9 上文件保存到应用专属外部下载目录（`Android/data/com.cyril.info/files/Download/CyrilInfo/`），而非公共「下载」目录；Android 10+ 保存到公共「下载/CyrilInfo/」。

---

## 10. 开源协议

- 本项目代码采用 [MIT License](LICENSE) 开源，Copyright (c) 2026 Cyril-caibao。
- 图标中的品牌标识来自 [Simple Icons](https://simpleicons.org/)（CC0-1.0），相关商标归各自权利人所有；详见上文「已知边界」。
