/* ============================================================
 * 06 · 项目模板、导入导出、全局事件与启动初始化
 * ============================================================ */
const TEMPLATE_LABELS = { campus: '总部园区 · 核心业务网', ecommerce: '电商双活数据中心', classic: '经典企业网络 · 白底图示（DMZ / 内网分区）', blank: '空白画布' };

function syncProjectNameUI() {
  const name = state.projectName || '未命名拓扑';
  const label = $('#projectNameLabel'); if (label) label.textContent = name;
  const inp = $('#projNameInput'); if (inp && document.activeElement !== inp) inp.value = state.projectName || '';
  document.title = `CyrilInfo · ${name}`;
}
function closeProjectMenu() {
  const menu = $('#projectMenu'); if (menu) menu.hidden = true;
  const btn = $('#projectBtn'); if (btn) btn.setAttribute('aria-expanded', 'false');
}
function toggleProjectMenu() {
  const menu = $('#projectMenu'); if (!menu) return;
  const show = menu.hidden;
  menu.hidden = !show;
  const btn = $('#projectBtn'); if (btn) btn.setAttribute('aria-expanded', String(show));
  if (show) { const inp = $('#projNameInput'); if (inp) inp.value = state.projectName || ''; }
}
function centerWorldPoint(x, y, z = 1) {
  const c = $('#canvas'); const cw = c.clientWidth || 360, ch = c.clientHeight || 720;
  state.view.zoom = z; state.view.panX = cw / 2 - x * z; state.view.panY = ch / 2 - y * z;
  applyTransform();
}
function closeAllModalsSilent() {
  ['#customIconModal', '#findingModal', '#reportModal'].forEach(sel => { const el = $(sel); if (el) el.hidden = true; });
  if (typeof findingModal !== 'undefined') findingModal = null;
  if (typeof reportState !== 'undefined') reportState = null;
}

function collectPocIds() {
  const ids = [];
  state.nodes.forEach(n => (n.findings || []).forEach(f => (f.pocs || []).forEach(p => { if (p && p.id) ids.push(p.id); })));
  return [...new Set(ids)];
}

/* ---------- 载入模板 ---------- */
async function applyTemplate(key, opts = {}) {
  const tplKey = key === 'blank' ? 'blank' : (TEMPLATES[key] ? key : 'campus');
  const label = TEMPLATE_LABELS[tplKey] || '拓扑模板';
  if (!opts.force && (state.nodes.length || state.links.length || (state.zones || []).length)) {
    const pocsCount = collectPocIds().length;
    const ok = await confirmDialog({
      title: tplKey === 'blank' ? '新建空白画布' : '切换拓扑模板',
      message: tplKey === 'blank' ? `将把当前拓扑「${state.projectName || '未命名拓扑'}」替换为空白画布。` : `将用「${label}」替换当前拓扑「${state.projectName || '未命名拓扑'}」。`,
      warn: `当前拓扑的 ${state.nodes.length} 个节点、${state.links.length} 条链路、${(state.zones || []).length ? (state.zones || []).length + ' 个分区、' : ''}全部漏洞记录${pocsCount ? `与 ${pocsCount} 个 PoC 附件` : ''}将被清空，且无法恢复；自定义图标库会保留。建议先通过「导出项目」备份。`,
      okText: tplKey === 'blank' ? '清空并新建' : '替换当前拓扑', danger: true
    });
    if (!ok) return false;
  }
  closeProjectMenu(); closeAllModalsSilent();
  let data;
  try { data = await buildTemplateData(tplKey); }
  catch (e) { toast('载入模板失败：' + (e && e.message ? e.message : '未知错误'), 'error', 3400); return false; }
  const oldPocs = collectPocIds();
  const oldIcons = state.customIcons.slice();
  state.projectName = data.projectName;
  state.nodes = data.nodes; state.links = data.links; state.customIcons = oldIcons;
  state.zones = Array.isArray(data.zones) ? data.zones.map(normalizeZone) : [];
  if (tplKey === 'classic') state.libStyle = 'classic';
  else if (tplKey === 'campus' || tplKey === 'ecommerce') state.libStyle = data.iconStyle || 'dark';
  state.selectedKind = null; state.selectedId = null; state.focusNodeId = null; state.nodeTab = 'props'; state._lastNodeTab = 'props';
  state.tool = 'select'; state.linkSource = null;
  state.simulation = { mode: 'normal', paused: false, attackTarget: null, failedLinkId: null };
  state.mobileLibraryOpen = false; state.mobileInspectorOpen = false;
  state.libCategory = 'all'; state.libSearch = '';
  state._simClock = 0; state._tickCount = 0; state._lastFrame = 0;
  const search = $('#libSearch'); if (search) search.value = '';
  const clearBtn = $('#clearSearchBtn'); if (clearBtn) clearBtn.hidden = true;
  syncCatTabs(); syncProjectNameUI();
  if (typeof syncLibStyleUI === 'function') syncLibStyleUI();
  renderLibrary(); renderNodes(); if (typeof renderZones === 'function') renderZones(); renderLinks(); syncSelectionClasses(); syncDrawers(); syncToolUI();
  updateSimControls();
  if (state.nodes.length || (state.zones || []).length) fitView(false); else centerWorldPoint(600, 360, 1);
  primeHistory(); tick(); renderInspector();
  for (const pid of oldPocs) await deleteFileBlob(pid);
  await persistNow();
  if (!opts.silent) {
    if (!state.nodes.length && tplKey === 'blank') toast('已新建空白画布：从左侧点选分区或图标开始绘制', 'success', 3000);
    else if (tplKey === 'classic') toast(`已载入「${label}」：${state.nodes.length} 个节点、${state.links.length} 条链路、${state.zones.length} 个分区`, 'success', 3200);
    else toast(state.nodes.length ? `已载入「${label}」：${state.nodes.length} 个节点、${state.links.length} 条链路` : '已新建空白画布，从左侧拖入图标开始绘制', 'success', 2600);
  }
  return true;
}

/* ---------- 界面主题（深色 / 白色） ---------- */
function updateThemeChrome(theme) {
  const dark = theme !== 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#07111f' : '#f2f6fb');
  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute('content', dark ? 'dark' : 'light');
  const btn = $('#themeBtn');
  if (btn) {
    const label = dark ? '切换白色主题' : '切换深色主题';
    btn.title = label; btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(!dark));
  }
}
function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  const root = document.documentElement;
  root.dataset.theme = state.theme;
  if (document.body) {
    document.body.classList.toggle('theme-light', state.theme === 'light');
    document.body.classList.toggle('theme-dark', state.theme === 'dark');
  }
  updateThemeChrome(state.theme);
  try { localStorage.setItem('cyril_theme', state.theme); } catch (e) {}
}
function toggleTheme() {
  const next = state.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
  try { persistSoon(); } catch (e) {}
  toast(next === 'light' ? '已切换为白色主题' : '已切换为深色主题', 'info', 1600);
}
function syncThemeUI() { applyTheme(state.theme || 'dark'); }

/* ---------- 导出项目 ---------- */
async function exportProject() {
  closeProjectMenu();
  if (!state.nodes.length && !state.customIcons.length && !(state.zones || []).length) { toast('当前项目为空，没有可导出的内容', 'info', 2000); return; }
  toast('正在打包项目与 PoC 附件…', 'info', 1600);
  const pocs = {}; let missing = 0;
  const ids = collectPocIds();
  for (const id of ids) {
    const blob = await getFileBlob(id);
    if (!blob) { missing++; continue; }
    try { pocs[id] = await blobToBase64(blob); } catch (e) { missing++; }
  }
  const payload = {
    format: 'cyrilinfo-project', version: 2, app: 'CyrilInfo', exportedAt: new Date().toISOString(),
    projectName: state.projectName || '未命名拓扑', nodes: state.nodes, links: state.links,
    zones: state.zones || [], ui: { libStyle: state.libStyle || 'dark', libMotion: state.libMotion || 'auto', theme: state.theme || 'dark', routeMode: state.routeMode === 'straight' ? 'straight' : 'curve' },
    customIcons: state.customIcons, pocs
  };
  let text;
  try { text = JSON.stringify(payload, null, 2); }
  catch (e) { toast('项目序列化失败：' + (e && e.message ? e.message : '未知错误'), 'error'); return; }
  const name = `CyrilInfo_Project_${safeFileBase(payload.projectName)}_${dateCompact()}.json`;
  const ok = await saveTextToDevice(name, text, 'application/json');
  if (ok) {
    if (missing > 0) toast(`有 ${missing} 个 PoC 附件内容缺失，未写入项目文件；其余内容已导出`, 'warn', 3600);
    else toast(`项目已导出：${state.nodes.length} 个节点、${state.links.length} 条链路${(state.zones || []).length ? `、${state.zones.length} 个分区` : ''}、${ids.length} 个 PoC 附件`, 'success', 3000);
  }
}

/* ---------- 导入项目 ---------- */
function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  const bin = atob(clean); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function findPocMetaIn(nodes, id) {
  for (const n of nodes) for (const f of (n.findings || [])) for (const p of (f.pocs || [])) if (p && p.id === id) return p;
  return null;
}
async function importProjectFile(file) {
  if (!file) return;
  if (file.size > 120 * 1024 * 1024) { toast('项目文件超过 120 MB，无法导入', 'error', 3400); return; }
  let data;
  try { data = JSON.parse(await file.text()); }
  catch (e) { toast('项目文件解析失败：不是有效的 JSON 文件', 'error', 3400); return; }
  if (!data || data.format !== 'cyrilinfo-project' || !Array.isArray(data.nodes)) {
    toast('不是 CyrilInfo 项目文件（缺少 cyrilinfo-project 格式标识）', 'error', 3600); return;
  }
  if (data.nodes.length > 300) { toast('项目节点数量超过 300 个，暂不支持导入', 'warn', 3400); return; }
  const importedName = String(data.projectName || '导入的拓扑').slice(0, 28) || '导入的拓扑';
  if (state.nodes.length || state.links.length || (state.zones || []).length) {
    const ok = await confirmDialog({
      title: '导入项目',
      message: `将导入项目「${importedName}」（${data.nodes.length} 个节点${Array.isArray(data.links) ? `、${data.links.length} 条链路` : ''}${Array.isArray(data.zones) && data.zones.length ? `、${data.zones.length} 个分区` : ''}），并替换当前拓扑「${state.projectName || '未命名拓扑'}」。`,
      warn: `当前拓扑的 ${state.nodes.length} 个节点、${state.links.length} 条链路、${(state.zones || []).length ? (state.zones || []).length + ' 个分区、' : ''}漏洞记录与全部 PoC 附件将被替换且无法恢复；当前自定义图标库会保留并与导入的图标合并。`,
      okText: '导入并替换', danger: true
    });
    if (!ok) return;
  }
  /* 图标库合并：同 id 以导入版本为准 */
  const iconMap = new Map();
  (state.customIcons || []).forEach(c => { if (c && c.id) iconMap.set(c.id, c); });
  (Array.isArray(data.customIcons) ? data.customIcons : []).forEach(c => { if (c && c.id) iconMap.set(c.id, c); });
  /* 规范化节点 / 链路，去重 ID */
  const rawNodes = []; const seenN = new Set();
  for (const raw of data.nodes) {
    const n = normalizeNode(raw);
    if (seenN.has(n.id)) n.id = uid('n');
    seenN.add(n.id); rawNodes.push(n);
  }
  const rawLinks = []; const seenL = new Set();
  for (const raw of (Array.isArray(data.links) ? data.links : [])) {
    const l = normalizeLink(raw);
    if (l.from === l.to || !seenN.has(l.from) || !seenN.has(l.to)) continue;
    if (seenL.has(l.id)) l.id = uid('l');
    seenL.add(l.id); rawLinks.push(l);
  }
  const rawZones = [];
  for (const raw of (Array.isArray(data.zones) ? data.zones.slice(0, 40) : [])) {
    if (!raw || typeof raw !== 'object') continue;
    const z = normalizeZone(raw);
    if (rawZones.some(x => x.id === z.id)) z.id = uid('z');
    rawZones.push(z);
  }
  const savedUi = (data.ui && typeof data.ui === 'object') ? {
    libStyle: data.ui.libStyle === 'classic' ? 'classic' : 'dark',
    libMotion: ['auto', 'static', 'dynamic'].includes(data.ui.libMotion) ? data.ui.libMotion : 'auto',
    routeMode: data.ui.routeMode === 'straight' ? 'straight' : 'curve',
    ...((data.ui.theme === 'light' || data.ui.theme === 'dark') ? { theme: data.ui.theme } : {})
  } : { routeMode: 'curve' };
  const saved = {
    projectName: importedName, nodes: rawNodes, links: rawLinks, zones: rawZones, ui: savedUi,
    customIcons: Array.from(iconMap.values()), simulation: { mode: 'normal' },
    view: { zoom: 1, panX: 0, panY: 0 }, reportDefaults: state.reportDefaults
  };
  /* 导入 PoC 文件并清理旧项目附件 */
  const pocsMap = (data.pocs && typeof data.pocs === 'object') ? data.pocs : {};
  const referenced = new Set(); rawNodes.forEach(n => n.findings.forEach(f => f.pocs.forEach(p => referenced.add(p.id))));
  const oldPocs = collectPocIds();
  for (const id of oldPocs) { if (!referenced.has(id)) await deleteFileBlob(id); }
  let missing = 0;
  for (const id of referenced) {
    const b64 = pocsMap[id];
    if (typeof b64 !== 'string' || !b64) { missing++; continue; }
    try {
      const bytes = base64ToBytes(b64);
      const meta = findPocMetaIn(rawNodes, id);
      let mime = (meta && meta.type) ? meta.type : 'application/octet-stream';
      if (!/^[\w.+-]+\/[\w.+-]+$/.test(mime)) mime = 'application/octet-stream';
      await storeFile(id, new Blob([bytes], { type: mime }));
    } catch (e) { missing++; }
  }
  /* 应用状态 */
  closeAllModalsSilent(); closeProjectMenu();
  hydrateState(saved);
  applyTheme(state.theme || 'dark');
  state.selectedKind = null; state.selectedId = null; state.focusNodeId = null; state.nodeTab = 'props'; state._lastNodeTab = 'props';
  state.tool = 'select'; state.linkSource = null;
  state.simulation = { mode: 'normal', paused: false, attackTarget: null, failedLinkId: null };
  state.mobileLibraryOpen = false; state.mobileInspectorOpen = false;
  state.libCategory = 'all'; state.libSearch = '';
  state._simClock = 0; state._tickCount = 0; state._lastFrame = 0;
  const search = $('#libSearch'); if (search) search.value = '';
  const clearBtn = $('#clearSearchBtn'); if (clearBtn) clearBtn.hidden = true;
  syncProjectNameUI(); syncCatTabs();
  if (typeof syncLibStyleUI === 'function') syncLibStyleUI();
  renderLibrary(); renderNodes(); if (typeof renderZones === 'function') renderZones(); renderLinks();
  syncSelectionClasses(); syncDrawers(); syncToolUI(); updateSimControls();
  if (state.nodes.length || (state.zones || []).length) fitView(false); else centerWorldPoint(600, 360, 1);
  primeHistory(); tick(); renderInspector();
  await persistNow();
  const zc = (state.zones || []).length;
  if (missing > 0) toast(`项目已导入：${state.nodes.length} 个节点、${state.links.length} 条链路${zc ? `、${zc} 个分区` : ''}；有 ${missing} 个 PoC 附件内容缺失`, 'warn', 3800);
  else toast(`项目「${importedName}」已导入：${state.nodes.length} 个节点、${state.links.length} 条链路${zc ? `、${zc} 个分区` : ''}`, 'success', 3000);
}

/* ---------- Android 返回键回调 ---------- */
window.handleAndroidBack = function () {
  try {
    const open = sel => { const el = $(sel); return el && !el.hidden; };
    if (open('#confirmModal')) { settleConfirm(false); return true; }
    if (open('#customIconModal')) { closeCustomModal(); return true; }
    if (open('#reportModal')) { closeReportModal(); return true; }
    if (open('#findingModal')) { closeFindingModal(); return !open('#findingModal'); }
    if (open('#projectMenu')) { closeProjectMenu(); return true; }
    if (state.tool === 'link') { if (state.linkSource) cancelLinkSource(); else setTool('select'); return true; }
    if (state.mobileLibraryOpen || (isMobileLayout() && state.mobileInspectorOpen)) { state.mobileLibraryOpen = false; state.mobileInspectorOpen = false; syncDrawers(); return true; }
    if (state.selectedKind || state.focusNodeId) { clearSelection(); return true; }
    if (state.mobileInspectorOpen) { state.mobileInspectorOpen = false; syncDrawers(); return true; }
    return false;
  } catch (e) { return false; }
};

/* ---------- 全局事件绑定 ---------- */
function bindGlobalEvents() {
  /* 顶栏 */
  $('#modeSelect').addEventListener('change', e => setSimMode(e.target.value));
  $('#pauseBtn').addEventListener('click', () => togglePause(true));
  $('#openReportBtn').addEventListener('click', () => openReport('__all__'));

  /* 确认弹窗 */
  $('#confirmOkBtn').addEventListener('click', () => settleConfirm(true));
  $('#confirmCancelBtn').addEventListener('click', () => settleConfirm(false));

  /* 项目菜单 */
  $('#projectBtn').addEventListener('click', e => { e.stopPropagation(); toggleProjectMenu(); });
  $('#projectMenu').addEventListener('click', e => {
    const tplBtn = e.target.closest('[data-template]');
    if (tplBtn) { applyTemplate(tplBtn.dataset.template); return; }
    if (e.target.closest('#pmImport')) { closeProjectMenu(); const inp = $('#projectImportInput'); inp.value = ''; inp.click(); return; }
    if (e.target.closest('#pmExport')) { exportProject(); return; }
  });
  const nameInput = $('#projNameInput');
  nameInput.addEventListener('input', e => {
    state.projectName = e.target.value.slice(0, 28);
    const label = $('#projectNameLabel'); if (label) label.textContent = state.projectName.trim() || '未命名拓扑';
    document.title = `CyrilInfo · ${state.projectName.trim() || '未命名拓扑'}`;
    persistSoon();
  });
  nameInput.addEventListener('change', e => {
    const v = e.target.value.trim().slice(0, 28) || '未命名拓扑';
    state.projectName = v; e.target.value = v; syncProjectNameUI(); persistNow();
  });
  nameInput.addEventListener('click', e => e.stopPropagation());
  $('#projectImportInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (f) importProjectFile(f);
  });

  /* 弹窗关闭按钮与点击外部 */
  document.addEventListener('click', e => {
    const closer = e.target.closest('[data-close-modal]');
    if (closer) {
      const id = closer.dataset.closeModal;
      if (id === 'customIconModal') closeCustomModal();
      else if (id === 'findingModal') closeFindingModal();
      else if (id === 'reportModal') closeReportModal();
      else { const m = $('#' + id); if (m) m.hidden = true; }
      return;
    }
    if (!e.target.closest('.project-wrap')) closeProjectMenu();
  });
  $('#customIconModal').addEventListener('click', e => { if (e.target === $('#customIconModal')) closeCustomModal(); });

  /* 键盘快捷键 */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && window.handleAndroidBack) {
      const handled = window.handleAndroidBack();
      if (handled) { e.preventDefault(); }
      return;
    }
    const tag = (e.target && e.target.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const modalOpen = ['#customIconModal', '#findingModal', '#reportModal', '#confirmModal'].some(sel => { const el = $(sel); return el && !el.hidden; });
    if (modalOpen) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'backspace' || k === 'delete') {
      if (k === 'backspace') e.preventDefault();
      if (state.selectedKind || state.focusNodeId) { e.preventDefault(); deleteSelection(); }
      return;
    }
    if (k === 'v') { setTool('select'); }
    else if (k === 'l') { setTool('link'); }
    else if (k === 's') { toggleStraightRoute(); }
    else if (k === 'f') { fitView(true); }
    else if (k === 'n') { if (state.nodes.length || state.customIcons.length) addNodeFromKey('server'); }
  });

  /* 主题切换 */
  const themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

  /* 页面隐藏时保存一次 */
  document.addEventListener('visibilitychange', () => { if (document.hidden) persistNow(); });
  window.addEventListener('pagehide', () => { try { persistNow(); } catch (e) {} });
}

/* ---------- 流量粒子动画与定时刷新 ---------- */
let _lastParticleTs = 0;
function animateLinks(ts) {
  if (!state._linkSim || state._interacting || state.simulation.paused || document.hidden) return;
  /* 移动端缩放到概览比例时，普通链路粒子不可辨：仅保留聚焦节点关联链路的粒子动效 */
  const mobileZoomedOut = isMobileLayout() && state.view.zoom < 0.62;
  /* 全局限约 30fps，避免与屏幕刷新率重复写属性 */
  if (ts - _lastParticleTs < 30) return;
  _lastParticleTs = ts;
  linkEls.forEach((g, id) => {
    if (mobileZoomedOut && !g.classList.contains('traffic-live')) return;
    const sim = state._linkSim[id]; if (!sim || sim.down) return;
    const parts = g._packets || (g._packets = Array.from(g.querySelectorAll('.pkt')));
    if (!parts || !parts.length) return;
    const n = Math.min(parts.length, sim.count || 0); if (!n) return;
    /* 所有粒子当前均为隐藏状态（外观由 CSS 流量虚线承担）时直接跳过 */
    if (parts[0].style.display === 'none') return;
    const geom = linkGeomCache.get(id); if (!geom) return;
    const dur = 2200 / Math.max(0.45, Math.min(2.2, sim.util * 1.35 + 0.55));
    const polyline = !!(geom.pts && geom.pts.length >= 2);
    const a = geom.a, b = geom.c1, c = geom.c2, d = geom.b;
    for (let i = 0; i < n; i++) {
      let t = ((ts / dur) + i / n + sim.phase) % 1;
      if (t < 0) t += 1;
      if (sim.attackDir < 0) t = 1 - t;
      let x, y;
      if (polyline) {
        const pp = linkGeomPointAt(geom, t); x = pp.x; y = pp.y;
      } else {
        const u = 1 - t, u2 = u * u, t2 = t * t;
        x = u2 * u * a.x + 3 * u2 * t * b.x + 3 * u * t2 * c.x + t2 * t * d.x;
        y = u2 * u * a.y + 3 * u2 * t * b.y + 3 * u * t2 * c.y + t2 * t * d.y;
      }
      const part = parts[i];
      part.setAttribute('cx', x.toFixed(1)); part.setAttribute('cy', y.toFixed(1));
    }
  });
}

/* ---------- 启动 ---------- */
async function initApp() {
  try {
    bindCanvasEvents();
    bindInspectorEvents();
    bindFindingEvents();
    bindReportEvents();
    bindGlobalEvents();
  } catch (e) { console.error('bind events failed', e); }

  /* 在异步读取 IndexedDB 前先应用上次主题，避免启动闪黑/闪白 */
  try { const preTheme = localStorage.getItem('cyril_theme'); if (preTheme === 'light' || preTheme === 'dark') applyTheme(preTheme); } catch (e) {}
  /* 初始化 Rust/WASM 性能内核（布局 + 流量仿真）；失败自动回退 JS 实现 */
  try { await perfInitEngine(); } catch (e) { console.warn('perf engine init failed', e); }

  let dbOk = false;
  try { await openDB(); dbOk = true; } catch (e) { console.warn('IndexedDB unavailable, running in memory mode', e); db = null; }

  let saved = null;
  if (dbOk) { try { saved = await idbGet('kv', 'workspace'); } catch (e) { saved = null; } }

  if (saved && Array.isArray(saved.nodes)) {
    hydrateState(saved);
    applyTheme(state.theme || 'dark');
    const savedMode = state.simulation.mode || 'normal';
    state.selectedKind = null; state.selectedId = null; state.focusNodeId = null; state.nodeTab = 'props'; state._lastNodeTab = 'props';
    state.tool = 'select'; state.linkSource = null;
    state.mobileLibraryOpen = false; state.mobileInspectorOpen = false;
    state.libCategory = 'all'; state.libSearch = '';
    state.simulation.paused = false;
    state.simulation.attackTarget = savedMode === 'attack' ? chooseSimTargets('attack') : null;
    state.simulation.failedLinkId = savedMode === 'outage' ? chooseSimTargets('outage') : null;
    state.simulation.mode = savedMode;
    syncCatTabs(); syncProjectNameUI();
    if (typeof syncLibStyleUI === 'function') syncLibStyleUI();
    renderLibrary(); renderNodes(); if (typeof renderZones === 'function') renderZones(); renderLinks(); syncSelectionClasses(); syncDrawers(); syncToolUI();
    const v = saved.view;
    const validView = v && isFinite(v.zoom) && isFinite(v.panX) && isFinite(v.panY) && (Math.abs(v.panX) > 0.5 || Math.abs(v.panY) > 0.5);
    if (state.nodes.length || (state.zones || []).length) { if (!validView) fitView(false); else applyTransform(); }
    else centerWorldPoint(600, 360, 1);
    primeHistory(); tick(); renderInspector(); updateSimControls();
    state._hasSaved = true;
  } else {
    applyTheme(state.theme || 'dark');
    await applyTemplate('campus', { silent: true, force: true });
  }

  /* 定时指标刷新 */
  setInterval(() => {
    try { if (!state.simulation.paused && state.nodes) tick(); } catch (e) { console.warn('tick failed', e); }
  }, 1200);

  /* rAF：仿真时钟 + 粒子位置 */
  state._lastFrame = performance.now();
  const frame = ts => {
    const dt = Math.min(90, Math.max(0, ts - (state._lastFrame || ts)));
    state._lastFrame = ts;
    try {
      if (!state.simulation.paused && dt > 0) {
        state._simClock += dt;
        if (!state._interacting) animateLinks(ts);
      }
    } catch (e) { /* 保持动画循环不中断 */ }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  /* 隐藏启动遮罩 */
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const boot = $('#bootOverlay');
  if (boot) { boot.classList.add('done'); setTimeout(() => { try { boot.remove(); } catch (e) {} }, 520); }
  /* 启动后台：预创建渲染 Worker、空闲时预光栅化节点图标（classic / 白底主题） */
  try { perfInitBackground(); } catch (e) { console.warn('perf background init failed', e); }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();