/* ============================================================
 * 02 · 图标渲染、图标库、自定义图标与画布交互
 * ============================================================ */
const SVG_PLUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6.5 7l.8 13h9.4l.8-13M10 11v5M14 11v5"/></svg>`;
const SVG_X = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
const SVG_SHIELD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/></svg>`;
const SVG_FILE = `<svg class="pfile" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>`;
const SVG_POC_UPLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>`;
const SVG_SPARK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/></svg>`;
const SVG_PRINT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9V4h10v5M7 18H5a2 2 0 0 1-2-2v-4h18v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/></svg>`;
const SVG_EDIT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="m13 7 4 4"/></svg>`;
const SVG_DOWNLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>`;

/* ---------- 轻提示 ---------- */
function toast(msg, type = 'info', ms = 2800) {
  const root = $('#toastRoot'); if (!root) return;
  const icons = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>`,
    error: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.2h.01"/></svg>`,
    warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 2.8 20h18.4z"/><path d="M12 10v5M12 17.5h.01"/></svg>`,
    info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/></svg>`
  };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icons[type] || icons.info}<span>${esc(msg)}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
}

/* ---------- 确认弹窗 ---------- */
let confirmResolve = null;
function confirmDialog({ title = '确认操作', message = '', warn = '', okText = '确认', cancelText = '取消', danger = false } = {}) {
  if (confirmResolve) settleConfirm(false);
  $('#confirmTitle').textContent = title;
  $('#confirmMsg').textContent = message;
  const w = $('#confirmWarn'); w.hidden = !warn; w.textContent = warn || '';
  const ok = $('#confirmOkBtn'); ok.textContent = okText; ok.classList.toggle('danger-fill', !!danger);
  $('#confirmCancelBtn').textContent = cancelText;
  $('#confirmModal').hidden = false;
  return new Promise(resolve => { confirmResolve = resolve; });
}
function settleConfirm(val) {
  if (!confirmResolve) return;
  const fn = confirmResolve; confirmResolve = null; $('#confirmModal').hidden = true; fn(val);
}

/* ---------- 图标解析 ---------- */
function findNode(id) { return state.nodes.find(n => n.id === id) || null; }
function findLink(id) { return state.links.find(l => l.id === id) || null; }
function customIconFor(node) {
  if (!node || node.type !== 'custom') return null;
  return state.customIcons.find(c => c.id === node.iconId) || node.customSnapshot || null;
}
function nodeAccent(node) {
  if (!node) return '#22d3ee';
  if (node.type === 'custom') { const c = customIconFor(node); return (c && /^#[0-9a-fA-F]{6}$/.test(c.color || '')) ? c.color : '#22d3ee'; }
  return (NODE_TYPES[node.type] || NODE_TYPES.server).color;
}
function builtinArt(type, opts = {}) {
  const style = opts.style === 'classic' ? 'classic' : 'dark';
  const osId = opts.osId || '';
  if (style === 'classic') return classicArt(type, opts.motion || 'auto', osId);
  const color = (NODE_TYPES[type] || NODE_TYPES.server).color;
  return `<div class="ico" style="color:${color}">${darkSvgRaw(type, osId)}</div>`;
}
function customArt(icon) {
  if (!icon || !icon.dataUrl) return builtinArt('server');
  const color = /^#[0-9a-fA-F]{6}$/.test(icon.color || '') ? icon.color : '#22d3ee';
  const anim = ANIM_OPTIONS.some(a => a.key === icon.anim) ? icon.anim : 'pulse';
  return `<div class="cust-ico anim-${anim}" style="color:${color};--accent:${color}"><img src="${esc(icon.dataUrl)}" alt="" draggable="false"></div>`;
}
function nodeArtHTML(node) {
  if (node.type === 'custom') { const c = customIconFor(node); return c ? customArt(c) : builtinArt('container', { style: node.iconStyle }); }
  const v = cyrilVisualForNode(node);
  if (node.iconStyle === 'classic') return classicArt(v.type, resolveNodeMotion(node), v.osId);
  return builtinArt(v.type, { osId: v.osId });
}
function syncLibStyleUI() {
  $$('#libStyleSwitch [data-lib-style]').forEach(b => b.classList.toggle('active', b.dataset.libStyle === state.libStyle));
  const mr = $('#libMotionRow'); if (mr) mr.hidden = state.libStyle !== 'classic';
  $$('#libMotionSwitch [data-lib-motion]').forEach(b => b.classList.toggle('active', b.dataset.libMotion === state.libMotion));
  const switchEl = $('#libStyleSwitch'); if (switchEl) switchEl.dataset.style = state.libStyle;
}
function setLibStyle(style) {
  state.libStyle = style === 'classic' ? 'classic' : 'dark';
  syncLibStyleUI(); renderLibrary(); persistSoon();
}
function setLibMotion(motion) {
  state.libMotion = ['auto', 'static', 'dynamic'].includes(motion) ? motion : 'auto';
  syncLibStyleUI(); renderLibrary(); persistSoon();
}
function sevRank(sev) { return (SEVERITIES[sev] || SEVERITIES.info).rank; }
function openFindings(node) { return (node.findings || []).filter(f => !CLOSED_STATUSES.includes(f.status)); }
function nodeRiskInfo(node) {
  const open = openFindings(node);
  if (!open.length) return null;
  const top = open.slice().sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || (Number(b.cvss) || 0) - (Number(a.cvss) || 0))[0];
  return { count: open.length, sev: top.severity };
}
function isAttacked(node) { return state.simulation.mode === 'attack' && state.simulation.attackTarget === node.id; }
function effectiveNodeStatus(node) { return isAttacked(node) ? 'critical' : node.status; }

/* ---------- 图标库 ---------- */
let libDragKey = null;
function allLibraryItems() {
  const items = [];
  const style = state.libStyle === 'classic' ? 'classic' : 'dark';
  TYPE_ORDER.forEach(k => {
    const t = NODE_TYPES[k];
    const osHintId = t.defaultOs || (k === 'pc' ? 'win-10' : k === 'laptop' ? 'win-11' : k === 'mobile' ? 'android-13' : '');
    const art = style === 'classic'
      ? classicArt(k, state.libMotion, osHintId)
      : builtinArt(k, { osId: /^(k8s|docker|nas|san|objectstore)$/.test(k) ? '' : (t.defaultOs || '') });
    items.push({ key: k, kind: 'builtin', name: t.label, sub: t.sub, cat: t.cat, groupCat: t.cat, accent: t.color, html: art, style, osHint: t.defaultOs ? (findOsProfile(t.defaultOs) || {}).short || '' : '' });
  });
  state.customIcons.forEach(c => {
    items.push({ key: `custom:${c.id}`, kind: 'custom', id: c.id, name: c.name, sub: CUSTOM_CATS[c.cat] || '自定义', cat: 'custom', groupCat: c.cat, accent: c.color, html: customArt(c), style: 'custom' });
  });
  return items;
}
function syncCatTabs() {
  $$('#catTabs .cat-tab').forEach(b => b.classList.toggle('active', b.dataset.cat === state.libCategory));
}
function renderLibrary() {
  const items = allLibraryItems();
  const total = items.length;
  const cat = state.libCategory;
  const q = state.libSearch.trim().toLowerCase();
  let list = items.filter(it => {
    if (cat === 'custom') { if (it.kind !== 'custom') return false; }
    else if (cat !== 'all') { if (it.kind === 'custom' ? it.groupCat !== cat : it.cat !== cat) return false; }
    if (q) { const hay = `${it.name} ${it.sub} ${it.kind === 'custom' ? '自定义 custom' : it.key} ${it.kind === 'custom' ? 'custom' : ''}`.toLowerCase(); if (!hay.includes(q)) return false; }
    return true;
  });
  const count = $('#libCount'); if (count) count.textContent = String(total);
  const grid = $('#libGrid'); if (!grid) return;
  const cards = [];
  if (cat === 'custom') {
    cards.push(`<button class="lib-card add-card" data-add-custom="1" title="上传自定义动态图标">
      <span class="add-circle">${SVG_PLUS}</span><span class="lib-name">上传自定义图标</span><span class="lib-sub">SVG / PNG / GIF</span>
    </button>`);
  }
  list.forEach(it => {
    const isCustom = it.kind === 'custom';
    const classic = it.style === 'classic';
    const sub = classic
      ? `${it.osHint || '终端'} · ${classicMotionFor(it.key) === 'static' ? '静态' : '动态'}`
      : it.sub;
    const libTitle = classic ? `白底图示 · ${it.osHint ? '默认系统 ' + it.osHint : '通用设备'} · 拖入画布或点击添加` : '拖入画布，或点击添加到画布中央';
    cards.push(`<div class="lib-card ${isCustom ? 'custom' : ''} ${classic ? 'classic' : ''}" draggable="true" data-lib-key="${esc(it.key)}" style="--accent:${it.accent}" title="${esc(libTitle)}">
      ${isCustom ? `<span class="lib-tag">自定义</span><button class="lib-del" data-del-icon="${esc(it.id)}" title="删除自定义图标">${SVG_TRASH}</button>` : ''}
      <span class="lib-icon">${it.html}</span>
      <span class="lib-name">${esc(it.name)}</span>
      <span class="lib-sub">${esc(sub)}</span>
      <span class="lib-add">${SVG_PLUS}</span>
    </div>`);
  });
  if (!cards.length) cards.push(`<div class="lib-empty">没有匹配的图标${q ? `：试试其它关键词` : ''}<br>也可以点击左下角上传自定义图标</div>`);
  grid.innerHTML = cards.join('');
}

function viewportCenterWorld() {
  const c = $('#canvas'); if (!c) return { x: 600, y: 360 };
  const cw = c.clientWidth || 800, ch = c.clientHeight || 600;
  return { x: (cw / 2 - state.view.panX) / state.view.zoom, y: (ch / 2 + 24 - state.view.panY) / state.view.zoom };
}
function findFreeSpot(bx, by) {
  /* 以节点外接卡片（约 150×112）为避让范围，从视口中心向外按环搜索空位 */
  const KEEP_X = 168, KEEP_Y = 132, STEP_X = 172, STEP_Y = 136;
  /* 无边界画布：不限制视野与落点，可在任意方向无限延展 */
  const cx = x => x, cy = y => y;
  const isFree = (x, y) => !state.nodes.some(n => Math.abs(n.x - x) < KEEP_X && Math.abs(n.y - y) < KEEP_Y);
  const cands = [{ x: cx(bx), y: cy(by), d: 0 }];
  for (let ring = 1; ring <= 7; ring++) {
    for (let gy = -ring; gy <= ring; gy++) {
      for (let gx = -ring; gx <= ring; gx++) {
        if (Math.max(Math.abs(gx), Math.abs(gy)) !== ring) continue;
        const x = cx(bx + gx * STEP_X), y = cy(by + gy * STEP_Y);
        cands.push({ x, y, d: Math.hypot(x - bx, y - by) + ring * 0.5 + (gy < 0 ? 0.25 : 0) + (gx < 0 ? 0.1 : 0) });
      }
    }
  }
  cands.sort((a, b) => a.d - b.d);
  for (const c of cands) if (isFree(c.x, c.y)) return { x: c.x, y: c.y };
  for (let i = 0; i < 80; i++) {
    const x = cx(bx + (hashStr(uid()) - 0.5) * 1400), y = cy(by + (hashStr(uid()) - 0.5) * 900);
    if (isFree(x, y)) return { x, y };
  }
  return { x: cx(bx), y: cy(by) };
}
function nextNodeName(base) {
  let i = 1;
  while (state.nodes.some(n => n.name === `${base}-${pad2(i)}`)) i++;
  return `${base}-${pad2(i)}`;
}
function nextNodeIP() {
  for (let i = 1; i < 250; i++) {
    const ip = `10.10.0.${i}`;
    if (!state.nodes.some(n => n.ip === ip)) return ip;
  }
  return '10.10.0.250';
}
function addNodeFromKey(key, pos = null) {
  if (!key) return null;
  let type = key, icon = null, snapshot = null, baseName = '';
  if (key.startsWith('custom:')) {
    icon = state.customIcons.find(c => c.id === key.slice(7));
    if (!icon) { toast('该自定义图标已不存在', 'error'); return null; }
    type = 'custom'; snapshot = { name: icon.name, color: icon.color, anim: icon.anim, dataUrl: icon.dataUrl }; baseName = icon.name;
  } else {
    if (!NODE_TYPES[key]) return null;
    baseName = NODE_TYPES[key].base;
  }
  let x, y;
  if (pos) { x = pos.x; y = pos.y; }
  else { const c = viewportCenterWorld(); const free = findFreeSpot(c.x, c.y); x = free.x; y = free.y; }
  const tInfo = type === 'custom' ? null : NODE_TYPES[type];
  const defOs = (tInfo && tInfo.defaultOs && OS_PROFILE_MAP[tInfo.defaultOs]) ? tInfo.defaultOs : '';
  const osProf = findOsProfile(defOs);
  const node = normalizeNode({
    id: uid('n'), type, iconId: icon ? icon.id : null, customSnapshot: snapshot,
    iconStyle: state.libStyle === 'classic' ? 'classic' : 'dark', iconMotion: 'auto',
    osId: defOs, privilege: (tInfo && tInfo.defaultPriv) || 'unknown',
    name: nextNodeName(baseName), ip: nextNodeIP(),
    model: type === 'custom' ? `${icon.name} · 自定义节点` : (osProf ? `${tInfo.model} · ${osProf.name}` : tInfo.model),
    status: 'online', tags: [], notes: '', x, y, findings: []
  });
  state.nodes.push(node);
  renderNodes();
  renderLinks();
  primeHistory();
  tick();
  focusNode(node.id);
  if (isMobileLayout()) { state.mobileLibraryOpen = false; state.mobileInspectorOpen = false; syncDrawers(); }
  persistSoon();
  toast(`已添加「${node.name}」，可直接拖拽调整位置`, 'success', 2200);
  return node;
}
function getWorldPointFromEvent(e) {
  const rect = $('#canvas').getBoundingClientRect();
  return { x: (e.clientX - rect.left - state.view.panX) / state.view.zoom, y: (e.clientY - rect.top - state.view.panY) / state.view.zoom };
}

/* ---------- 自定义图标 ---------- */
let customDraft = { dataUrl: '', name: '', cat: 'compute', color: CUSTOM_COLORS[0], anim: 'pulse' };
function openCustomModal() {
  customDraft = { dataUrl: '', name: '', cat: 'compute', color: CUSTOM_COLORS[0], anim: 'pulse' };
  const nameEl = $('#customNameInput'); if (nameEl) nameEl.value = '';
  const catEl = $('#customCategoryInput'); if (catEl) catEl.value = 'compute';
  const fileEl = $('#customIconFile'); if (fileEl) fileEl.value = '';
  $('#customUploadText').textContent = '选择图标图片';
  $$('#customAnimOptions .anim-opt').forEach(b => b.classList.toggle('active', b.dataset.anim === 'pulse'));
  $$('#customColorSwatches .color-swatch').forEach(b => b.classList.toggle('active', b.dataset.color === CUSTOM_COLORS[0]));
  renderCustomPreview();
  state.mobileLibraryOpen = false; syncDrawers();
  $('#customIconModal').hidden = false;
}
function closeCustomModal() { $('#customIconModal').hidden = true; }
function renderCustomPreview() {
  const stage = $('#customPreviewStage'); if (!stage) return;
  if (!customDraft.dataUrl) {
    stage.innerHTML = `<div class="preview-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3" stroke-dasharray="3 3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="m4 17 5-4.5 3.4 3 3.1-2.6L20 17"/></svg><span>上传图标后在此实时预览<br>可叠加脉冲、光环、扫描等动态效果</span></div>`;
    return;
  }
  const c = customDraft.color;
  stage.innerHTML = `<div class="preview-orb" style="--accent:${c};--accent-soft:${hexToRgba(c, 0.34)}"><div class="pv-ring"></div><div class="pv-art">${customArt({ dataUrl: customDraft.dataUrl, color: c, anim: customDraft.anim, name: customDraft.name || 'preview' })}</div></div>`;
}
async function handleCustomFile(file) {
  if (!file) return;
  const okExt = /\.(svg|png|jpe?g|webp|gif)$/i.test(file.name || '');
  const okMime = /^image\/(svg\+xml|png|jpeg|webp|gif)$/i.test(file.type || '');
  if (!okExt && !okMime) { toast('仅支持 SVG、PNG、JPG、WebP 或 GIF 图片', 'error'); return; }
  if (file.size > 1.5 * 1024 * 1024) { toast('图标文件不能超过 1.5 MB，请压缩后重试', 'error'); return; }
  try {
    const dataUrl = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || '')); r.onerror = () => reject(r.error || new Error('read failed')); r.readAsDataURL(file); });
    if (!dataUrl.startsWith('data:image/')) { toast('无法识别为有效图片文件', 'error'); return; }
    customDraft.dataUrl = dataUrl;
    const nameEl = $('#customNameInput');
    if (nameEl && !nameEl.value.trim()) { nameEl.value = (file.name || '自定义图标').replace(/\.[^.]+$/, '').slice(0, 16); customDraft.name = nameEl.value; }
    $('#customUploadText').textContent = '更换图标图片';
    renderCustomPreview();
    toast('已载入图标，可调整动态效果与主题色', 'info', 1800);
  } catch (e) { toast('读取图片失败，请重试', 'error'); }
}
function saveCustomIcon() {
  if (!customDraft.dataUrl) { toast('请先选择一张图标图片', 'warn'); return; }
  const nameEl = $('#customNameInput');
  const name = (nameEl ? nameEl.value : customDraft.name).trim().slice(0, 16) || '自定义图标';
  const icon = {
    id: uid('ci'), name, cat: CUSTOM_CATS[customDraft.cat] ? customDraft.cat : 'compute',
    color: customDraft.color, anim: customDraft.anim, dataUrl: customDraft.dataUrl, createdAt: Date.now()
  };
  state.customIcons.push(icon);
  state.libCategory = 'custom'; state.libSearch = '';
  const s = $('#libSearch'); if (s) s.value = ''; const cb = $('#clearSearchBtn'); if (cb) cb.hidden = true;
  syncCatTabs(); renderLibrary();
  const newCard = $(`#libGrid .lib-card[data-lib-key="custom:${icon.id}"]`); if (newCard) newCard.classList.add('new-glow');
  closeCustomModal();
  if (isMobileLayout()) { state.mobileLibraryOpen = true; syncDrawers(); }
  persistSoon();
  toast('自定义图标已加入图标库，可拖入画布或点击添加', 'success');
}
async function deleteCustomIcon(id) {
  const icon = state.customIcons.find(c => c.id === id); if (!icon) return;
  const used = state.nodes.filter(n => n.type === 'custom' && n.iconId === id).length;
  const ok = await confirmDialog({
    title: '删除自定义图标', message: `将从图标库移除「${icon.name}」。`,
    warn: used ? `画布上已有 ${used} 个节点正在使用它，删除后这些节点会保留当前外观快照，不受影响。` : '',
    okText: '删除图标', danger: true
  });
  if (!ok) return;
  state.nodes.forEach(n => { if (n.iconId === id) { if (!n.customSnapshot || !n.customSnapshot.dataUrl) n.customSnapshot = { name: icon.name, color: icon.color, anim: icon.anim, dataUrl: icon.dataUrl }; n.iconId = null; } });
  state.customIcons = state.customIcons.filter(c => c.id !== id);
  renderLibrary(); renderNodes(); renderLinks(); syncSelectionClasses();
  if (state.selectedKind === 'node') renderInspector();
  persistSoon(); toast('已从图标库移除', 'success');
}

/* ---------- 画布视图 ---------- */
function isMobileLayout() { return window.innerWidth <= 1180; }
function syncDrawers() {
  const lib = $('#library'), insp = $('#inspector'), bd = $('#drawerBackdrop');
  if (!lib || !insp || !bd) return;
  lib.classList.toggle('open', !!state.mobileLibraryOpen);
  insp.classList.toggle('open', !!state.mobileInspectorOpen);
  const show = isMobileLayout() && (state.mobileLibraryOpen || state.mobileInspectorOpen);
  bd.classList.toggle('show', show);
  const ml = $('#mobileLibBtn'), mm = $('#mobileMonitorBtn');
  if (ml) ml.classList.toggle('active', !!state.mobileLibraryOpen);
  if (mm) mm.classList.toggle('active', !!state.mobileInspectorOpen);
}
/* ---------- 交互流畅度：手势期间暂停重动画 / 合并 rAF 写样式 ---------- */
let _activeGestures = 0, _interactTail = 0, _transformRaf = 0;
function setInteractingUI(on) {
  state._interacting = !!on;
  /* 密集图：交互态所需的降级样式已由 .dense / body.dense-mode 常驻生效，避免每次手势切换 body class 触发全量重绘 */
  const dense = !!(typeof perfIsDense === 'function' && perfIsDense());
  const c = $('#canvas'); if (c) c.classList.toggle('interacting', !!on && !dense);
  if (document.body) document.body.classList.toggle('interacting', !!on && !dense);
}
function beginCanvasInteraction() {
  _activeGestures++;
  clearTimeout(_interactTail);
  setInteractingUI(true);
}
function endCanvasInteraction() {
  _activeGestures = Math.max(0, _activeGestures - 1);
  clearTimeout(_interactTail);
  if (_activeGestures > 0) return;
  _interactTail = setTimeout(() => {
    if (_activeGestures > 0) return;
    setInteractingUI(false);
    flushCanvasTransform();
    if (state._tickPending) {
      state._tickPending = false;
      try { if (!state.simulation.paused) tick(); } catch (e) {}
    }
    if (typeof perfOnViewportSettled === 'function') perfOnViewportSettled();
  }, 60);
}
function writeWorldTransform() {
  const w = $('#world'); if (!w) return;
  const { zoom, panX, panY } = state.view;
  w.style.transform = `translate3d(${panX.toFixed(2)}px, ${panY.toFixed(2)}px, 0) scale(${zoom.toFixed(4)})`;
  /* 视图变化时同步重绘长按拖拽草稿线（屏幕坐标覆盖层） */
  if (typeof lpRedrawDraft === 'function') lpRedrawDraft();
}
function writeCanvasChrome() {
  const canvas = $('#canvas'); if (!canvas) return;
  const { zoom, panX, panY } = state.view;
  canvas.style.setProperty('--grid-size', (28 * zoom).toFixed(2) + 'px');
  canvas.style.setProperty('--grid-x', panX.toFixed(1) + 'px');
  canvas.style.setProperty('--grid-y', panY.toFixed(1) + 'px');
  const zv = $('#zoomValue'); if (zv) zv.textContent = Math.round(zoom * 100) + '%';
  canvas.classList.toggle('zoomed-out', zoom < 0.62 && isMobileLayout());
  /* 低缩放 LOD：密集图下隐藏链路标签与非关键徽标，显著减少绘制量 */
  const wasLow = canvas.classList.contains('lod-low');
  const isLow = zoom < (isMobileLayout() ? 0.62 : 0.56);
  if (wasLow !== isLow) {
    canvas.classList.toggle('lod-low', isLow);
    if (typeof perfIsDense === 'function' && perfIsDense() && typeof applyLinkMetricsDOM === 'function') setTimeout(applyLinkMetricsDOM, 0);
  }
}
function flushCanvasTransform() {
  if (_transformRaf) { cancelAnimationFrame(_transformRaf); _transformRaf = 0; }
  writeWorldTransform(); writeCanvasChrome();
  if (typeof ensureLinksFrame === 'function') ensureLinksFrame(false);
  if (typeof perfScheduleCull === 'function') perfScheduleCull(160);
}
function applyTransform(force) {
  /* 手势中仅按 rAF 写 world 位移 + 缩放百分比；网格瓦片与缩放态 class 等手势结束再统一刷新 */
  if (!force && state._interacting) {
    if (!_transformRaf) _transformRaf = requestAnimationFrame(() => {
      _transformRaf = 0;
      writeWorldTransform();
      if (typeof ensureLinksFrame === 'function') ensureLinksFrame(false);
      const zv = $('#zoomValue'); if (zv) zv.textContent = Math.round(state.view.zoom * 100) + '%';
    });
    return;
  }
  flushCanvasTransform();
}
function zoomAt(sx, sy, factor, defer) {
  const z0 = state.view.zoom; const z1 = clamp(z0 * factor, 0.3, 2.3);
  if (Math.abs(z1 - z0) < 0.0001) return;
  const wx = (sx - state.view.panX) / z0, wy = (sy - state.view.panY) / z0;
  state.view.zoom = z1; state.view.panX = sx - wx * z1; state.view.panY = sy - wy * z1;
  applyTransform(!defer); persistSoon();
}
function zoomBy(factor) {
  const c = $('#canvas'); zoomAt(c.clientWidth / 2, c.clientHeight / 2, factor);
}
function resetZoom100() {
  const c = $('#canvas'); zoomAt(c.clientWidth / 2, c.clientHeight / 2, 1 / state.view.zoom);
  if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
}
function fitView(showMsg = false) {
  const canvas = $('#canvas'); if (!canvas) return;
  const cw = canvas.clientWidth || 360, ch = canvas.clientHeight || 720;
  if (!state.nodes.length && !state.zones.length) {
    state.view = { zoom: 1, panX: cw / 2 - 600, panY: ch / 2 - 360 };
    applyTransform(); persistSoon();
    if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
    if (showMsg) toast('画布为空，已恢复默认视图', 'info'); return;
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  state.nodes.forEach(n => { minX = Math.min(minX, n.x - 76); maxX = Math.max(maxX, n.x + 76); minY = Math.min(minY, n.y - 52); maxY = Math.max(maxY, n.y + 70); });
  state.zones.forEach(z => { minX = Math.min(minX, z.x); maxX = Math.max(maxX, z.x + z.w); minY = Math.min(minY, z.y); maxY = Math.max(maxY, z.y + z.h); });
  const mobile = isMobileLayout();
  const padL = mobile ? 22 : 58, padR = mobile ? 22 : 48, padT = mobile ? 112 : 90, padB = mobile ? 68 : 58;
  const availW = Math.max(160, cw - padL - padR), availH = Math.max(160, ch - padT - padB);
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  let z = Math.min(availW / bw, availH / bh);
  z = clamp(z, mobile ? 0.36 : 0.34, mobile ? 0.96 : 1.08);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const tcx = padL + availW / 2, tcy = padT + availH / 2;
  state.view.zoom = z; state.view.panX = tcx - cx * z; state.view.panY = tcy - cy * z;
  applyTransform(); persistSoon();
  if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
  if (showMsg) toast('已适应画布', 'info', 1400);
}

/* ---------- 节点与链路渲染 ---------- */
const nodeMap = () => { const m = new Map(); state.nodes.forEach(n => m.set(n.id, n)); return m; };
const linkGeomCache = new Map();
const linkEls = new Map();
const nodeEls = new Map();

function nodeMarkup(node) {
  const accent = nodeAccent(node), eff = effectiveNodeStatus(node), attacked = isAttacked(node);
  const risk = nodeRiskInfo(node);
  const selected = state.focusNodeId === node.id;
  const src = state.linkSource === node.id;
  const meta = nodeMetaText(node);
  const osP = findOsProfile(node.osId);
  const priv = findPrivilege(node.privilege);
  let badges = '';
  if (osP || priv.id !== 'unknown') {
    badges = `<div class="node-badges">${osP ? `<span class="node-badge nb-os" style="--bc:${osP.color}" title="操作系统档案：${esc(osP.name)}"><i class="nb-dot"></i>${esc(osP.short)}</span>` : ''}${priv.id !== 'unknown' ? `<span class="node-badge nb-priv priv-${esc(priv.id)}" style="--bc:${priv.color}" title="权限级别：${esc(priv.label)}">${privIconSvg(priv.id)}${esc(priv.short)}</span>` : ''}</div>`;
  }
  const styleCls = node.type === 'custom' ? '' : (node.iconStyle === 'classic' ? 'style-classic' : 'style-dark');
  return `<div class="node status-${eff} ${styleCls} ${attacked ? 'under-attack' : ''} ${selected ? 'selected' : ''} ${src ? 'link-source' : ''}" data-id="${esc(node.id)}" style="left:${(node.x - 66).toFixed(1)}px;top:${(node.y - 37).toFixed(1)}px;--accent:${accent};--accent-soft:${hexToRgba(accent, 0.3)}">
    <span class="node-attack-tag" ${attacked ? '' : 'hidden'}>DDoS 攻击</span>
    ${risk ? `<span class="node-vuln-badge sev-${risk.sev}" title="${risk.count} 项待处置漏洞">${SVG_SHIELD.replace('<svg ', '<svg ')}${risk.count}</span>` : ''}
    <div class="node-orb">
      <div class="node-ring"></div><div class="node-ring rev"></div>
      <div class="node-icon">${nodeArtHTML(node)}</div>
      <span class="node-status-dot" title="${STATUS_LABEL[eff] || ''}"></span>
    </div>
    <div class="node-label"><div class="node-name">${esc(node.name)}</div><div class="node-meta">${esc(meta)}</div>${badges}</div>
  </div>`;
}
function syncEmptyState() { const es = $('#emptyState'); if (es) es.hidden = state.nodes.length > 0 || state.zones.length > 0; }
function renderNodes() {
  const layer = $('#nodesLayer'); if (!layer) return;
  perfSyncCanvasDense();
  if (perfIsDense()) {
    /* 密集图：已完整挂载时仅局部替换变化的节点；否则由 Worker 后台分片、主线程按帧预算挂载 */
    if (perfCanPatchNodes()) {
      perfPatchNodes();
    } else {
      perfStartNodesMount();
    }
    syncEmptyState();
    if (typeof syncZoneCounts === 'function') syncZoneCounts();
    return;
  }
  perfCancelKind('nodes');
  layer.innerHTML = state.nodes.map(nodeMarkup).join('');
  nodeEls.clear();
  $$('.node', layer).forEach(el => nodeEls.set(el.dataset.id, el));
  syncEmptyState();
  if (typeof syncZoneCounts === 'function') syncZoneCounts();
}
function updateNodeStates() {
  state.nodes.forEach(node => {
    const el = nodeEls.get(node.id); if (!el) return;
    const eff = effectiveNodeStatus(node), attacked = isAttacked(node);
    el.classList.remove('status-online', 'status-warning', 'status-critical', 'status-offline');
    el.classList.add('status-' + eff);
    el.classList.toggle('under-attack', attacked);
    const tag = $('.node-attack-tag', el); if (tag) tag.hidden = !attacked;
    const dot = $('.node-status-dot', el); if (dot) dot.title = STATUS_LABEL[eff] || '';
  });
}
function bezierPoint(g, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * g.a.x + b * g.c1.x + c * g.c2.x + d * g.b.x, y: a * g.a.y + b * g.c1.y + c * g.c2.y + d * g.b.y };
}
/* 直线走线（折线）按弧长取点；曲线几何没有 pts 时返回 null，由调用方走三次贝塞尔公式 */
function linkGeomPointAt(g, t) {
  if (!g || !g.pts || g.pts.length < 2) return null;
  let cum = g._pcum, len = g._plen;
  if (!cum) {
    cum = [0]; let L = 0;
    for (let i = 1; i < g.pts.length; i++) { L += Math.hypot(g.pts[i].x - g.pts[i - 1].x, g.pts[i].y - g.pts[i - 1].y); cum.push(L); }
    g._pcum = cum; g._plen = L; len = L;
  }
  if (!(len > 0)) return { x: g.pts[0].x, y: g.pts[0].y };
  const target = Math.max(0, Math.min(1, t)) * len;
  for (let i = 1; i < g.pts.length; i++) {
    if (cum[i] >= target || i === g.pts.length - 1) {
      const f = Math.max(0, Math.min(1, (target - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
      return { x: g.pts[i - 1].x + (g.pts[i].x - g.pts[i - 1].x) * f, y: g.pts[i - 1].y + (g.pts[i].y - g.pts[i - 1].y) * f };
    }
  }
  return { x: g.pts[0].x, y: g.pts[0].y };
}
/* 链路锚点：严格落在 72px 图标壳的真实轮廓上（线框风格为半径 36 的圆，白底经典风格为 72×72 圆角 18 的圆角方形），
   并向内收 0.9px 藏在图标壳后面，避免出现 1–5px 的缝隙或压住卡片边缘。 */
const NODE_ANCHOR_R = 36;
const NODE_ORB_HALF = 36;
const NODE_ORB_CORNER_R = 18;
const NODE_ANCHOR_INSET = 0.9;
function nodeUsesClassicOrb(n) {
  return !!n && n.type !== 'custom' && n.iconStyle === 'classic';
}
/* 沿节点中心指向 (tx,ty) 的方向，求 72px 图标壳外轮廓上的交点，再向内收 inset 像素 */
function nodeOrbCenter(n) {
  /* 节点容器 top = node.y - 37，72px 图标壳贴在容器顶部，因此图标壳圆心比 node.y 高 1px */
  return { x: n.x, y: n.y - 1 };
}
function nodeOrbAnchorDir(n, ux, uy, inset) {
  const c = nodeOrbCenter(n);
  const d = Math.hypot(ux, uy) || 1; ux /= d; uy /= d;
  let r;
  if (!nodeUsesClassicOrb(n)) {
    r = NODE_ORB_HALF;
  } else {
    const half = NODE_ORB_HALF, rr = NODE_ORB_CORNER_R, s = half - rr;
    const m = Math.max(Math.abs(ux), Math.abs(uy)) || 1;
    const te = half / m;
    const px = ux * te, py = uy * te;
    if (Math.abs(px) <= s + 1e-6 || Math.abs(py) <= s + 1e-6) {
      r = te; /* 直线边（上/下/左/右中段） */
    } else {
      /* 圆角：射线与角部圆弧求交 */
      const cx = (ux >= 0 ? 1 : -1) * s, cy = (uy >= 0 ? 1 : -1) * s;
      const dot = ux * cx + uy * cy;
      r = dot + Math.sqrt(Math.max(0, dot * dot - (cx * cx + cy * cy - rr * rr)));
    }
  }
  const t = Math.max(0, r - (inset == null ? NODE_ANCHOR_INSET : inset));
  return { x: c.x + ux * t, y: c.y + uy * t };
}
function nodeOrbAnchor(n, tx, ty, inset) {
  const c = nodeOrbCenter(n);
  const vx = tx - c.x, vy = ty - c.y, d = Math.hypot(vx, vy);
  const ux = d ? vx / d : 1, uy = d ? vy / d : 0;
  return nodeOrbAnchorDir(n, ux, uy, inset);
}
function nodeOrbAnchorAngle(n, ang, inset) {
  return nodeOrbAnchorDir(n, Math.cos(ang), Math.sin(ang), inset);
}
/* 从图标左/右侧缘引出的绕卡起止点（同样贴在图标壳边缘） */
function nodeOrbSideAnchor(n, side, inset) {
  return nodeOrbAnchor(n, n.x + side * 100, n.y + 17, inset);
}
/* 侧缘锚点 + 俯仰角（tiltDeg>0 向下偏，0~10° 与原侧缘点一致），用于枢纽多条绕卡链路分散起点 */
function nodeOrbSideAnchorTilt(n, side, tiltDeg, inset) {
  const base = side > 0 ? 0 : Math.PI;
  return nodeOrbAnchorAngle(n, base + side * (tiltDeg * Math.PI / 180), inset);
}
/* 名称卡片位于图标正下方，端口角度若落入卡片遮挡扇区则压回扇区外（右侧→略向下，左侧→略向下左），
   让连线从图标侧缘引出，不再穿过自己的名称卡片 */
function nodeSafePortAngle(n, ang) {
  const c = nodeOrbCenter(n), card = nodeCardRect(n);
  const dy = card.y0 - c.y, dx = card.x1 - c.x;
  if (dy <= 0 || dx <= 0) return ang;
  const lo = Math.atan2(dy, dx), hi = Math.PI - lo, m = 0.09;
  let a = ang % (Math.PI * 2); if (a < 0) a += Math.PI * 2;
  if (a > lo - m && a < hi + m) return a <= Math.PI / 2 ? lo - m : hi + m;
  return ang;
}
function nodeHasBadgeRow(n) {
  if (!n) return false;
  if (n.osId && typeof findOsProfile === 'function' && findOsProfile(n.osId)) return true;
  const pr = (typeof findPrivilege === 'function') ? findPrivilege(n.privilege) : { id: 'unknown' };
  return pr && pr.id !== 'unknown';
}
function nodeObstacleFor(n) {
  const c = nodeOrbCenter(n);
  return { cx: c.x, cy: c.y, r: NODE_ANCHOR_R - NODE_ANCHOR_INSET, classic: nodeUsesClassicOrb(n),
    half: NODE_ORB_HALF - NODE_ANCHOR_INSET, corner: NODE_ORB_CORNER_R - NODE_ANCHOR_INSET,
    x0: n.x - 66.5, x1: n.x + 66.5, y0: n.y + 42.4, y1: n.y + (nodeHasBadgeRow(n) ? 102.6 : 88.2) };
}
function pointInNodeObstacle(p, o) {
  const dx = p.x - o.cx, dy = p.y - o.cy;
  if (!o.classic) {
    if (dx * dx + dy * dy <= o.r * o.r) return true;
  } else {
    /* 白底经典图标壳为 72×72、圆角 18 的圆角方形：回退裁切同样按向内收 0.9px 的圆角方形计算，
       避免只按内切圆 35.1px 裁切导致对角方向端点缩进图标里 2~3px 以上 */
    const ax = Math.abs(dx), ay = Math.abs(dy), h = o.half, cr = o.corner;
    if (ax <= h && ay <= h) {
      if (ax <= h - cr || ay <= h - cr) return true;
      const qx = ax - (h - cr), qy = ay - (h - cr);
      if (qx * qx + qy * qy <= cr * cr) return true;
    }
  }
  return p.x >= o.x0 && p.x <= o.x1 && p.y >= o.y0 && p.y <= o.y1;
}
function cubicPointPts(p0, p1, p2, p3, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}
function splitCubicPts(p0, p1, p2, p3, t) {
  const lerp = (q, r) => ({ x: q.x + (r.x - q.x) * t, y: q.y + (r.y - q.y) * t });
  const p01 = lerp(p0, p1), p12 = lerp(p1, p2), p23 = lerp(p2, p3);
  const p012 = lerp(p01, p12), p123 = lerp(p12, p23);
  const p = lerp(p012, p123);
  return [[p0, p01, p012, p], [p, p123, p23, p3]];
}
function cubicObstacleExitT(p0, p1, p2, p3, o, fromEnd) {
  const STEPS = 28;
  let prevT = fromEnd ? 1 : 0;
  if (!pointInNodeObstacle(cubicPointPts(p0, p1, p2, p3, prevT), o)) return prevT;
  for (let i = 1; i <= STEPS; i++) {
    const t = fromEnd ? 1 - i / STEPS : i / STEPS;
    if (!pointInNodeObstacle(cubicPointPts(p0, p1, p2, p3, t), o)) {
      let lo = prevT, hi = t;
      for (let k = 0; k < 12; k++) {
        const m = (lo + hi) / 2;
        if (pointInNodeObstacle(cubicPointPts(p0, p1, p2, p3, m), o)) lo = m; else hi = m;
      }
      return hi;
    }
    prevT = t;
  }
  return null;
}
function bezierPoint(g, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * g.a.x + b * g.c1.x + c * g.c2.x + d * g.b.x, y: a * g.a.y + b * g.c1.y + c * g.c2.y + d * g.b.y };
}
/* 直线走线（折线）按弧长取点；曲线几何没有 pts 时返回 null，由调用方走三次贝塞尔公式 */
function linkGeomPointAt(g, t) {
  if (!g || !g.pts || g.pts.length < 2) return null;
  let cum = g._pcum, len = g._plen;
  if (!cum) {
    cum = [0]; let L = 0;
    for (let i = 1; i < g.pts.length; i++) { L += Math.hypot(g.pts[i].x - g.pts[i - 1].x, g.pts[i].y - g.pts[i - 1].y); cum.push(L); }
    g._pcum = cum; g._plen = L; len = L;
  }
  if (!(len > 0)) return { x: g.pts[0].x, y: g.pts[0].y };
  const target = Math.max(0, Math.min(1, t)) * len;
  for (let i = 1; i < g.pts.length; i++) {
    if (cum[i] >= target || i === g.pts.length - 1) {
      const f = Math.max(0, Math.min(1, (target - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
      return { x: g.pts[i - 1].x + (g.pts[i].x - g.pts[i - 1].x) * f, y: g.pts[i - 1].y + (g.pts[i].y - g.pts[i - 1].y) * f };
    }
  }
  return { x: g.pts[0].x, y: g.pts[0].y };
}
/* 标签沿曲线选择不压住节点卡片的位置，避免多条链路的速率标签堆在节点图标上 */
function nodeLabelRects(nm) {
  const rects = [];
  if (nm) nm.forEach(n => { const o = nodeObstacleFor(n); rects.push([o.x0 - 2, o.cy - o.r - 2, o.x1 + 2, Math.max(o.y1, o.cy + o.r) + 2]); });
  return rects;
}
function linkLabelMid(g, rects, ctx) {
  const ts = [0.5, 0.56, 0.44, 0.62, 0.38, 0.68, 0.32, 0.26, 0.74];
  const offs = [0, 26, -26, 46, -46];
  rects = rects || [];
  const prev = (ctx && ctx.labelPts && ctx.labelPts.length) ? ctx.labelPts : null;
  const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, dd = Math.hypot(dx, dy) || 1;
  const nx = -dy / dd, ny = dx / dd;
  let bestP = null, bestScore = Infinity;
  for (let oi = 0; oi < offs.length; oi++) {
    const off = offs[oi];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i], bp = bezierPoint(g, t);
      const p = off ? { x: bp.x + nx * off, y: bp.y + ny * off } : bp;
      let hits = 0, overlaps = 0;
      for (let j = 0; j < rects.length; j++) {
        const r = rects[j];
        if (p.x + 52 > r[0] && p.x - 52 < r[2] && p.y + 12 > r[1] && p.y - 12 < r[3]) hits++;
      }
      if (prev) for (let j = 0; j < prev.length; j++) {
        const lp = prev[j];
        if (Math.abs(p.x - lp.x) < 104 && Math.abs(p.y - lp.y) < 22) overlaps++;
      }
      const score = hits * 120 + overlaps * 55 + Math.abs(t - 0.5) * 20 + Math.abs(off) * 0.35;
      if (score < bestScore) { bestScore = score; bestP = p; if (!hits && !overlaps && !off && t === 0.5) return p; }
    }
  }
  return bestP || { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 };
}
function nodeCardRect(n) {
  return { x0: n.x - 66.5, x1: n.x + 66.5, y0: n.y + 42.4, y1: n.y + (nodeHasBadgeRow(n) ? 102.6 : 88.2) };
}
function pointInCard(p, r, pad) {
  pad = pad || 0;
  return p.x > r.x0 - pad && p.x < r.x1 + pad && p.y > r.y0 - pad && p.y < r.y1 + pad;
}
/* 线段与卡片矩形相交检测（slab 法），用于判断从图标边缘出发的直线是否会被名称卡片挡住 */
function segHitsRect(p, q, r, pad) {
  pad = pad || 0;
  const x0 = r.x0 - pad, x1 = r.x1 + pad, y0 = r.y0 - pad, y1 = r.y1 + pad;
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  if (Math.abs(dx) < 1e-9) { if (p.x < x0 || p.x > x1) return false; }
  else {
    let a = (x0 - p.x) / dx, b = (x1 - p.x) / dx;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-9) { if (p.y < y0 || p.y > y1) return false; }
  else {
    let a = (y0 - p.y) / dy, b = (y1 - p.y) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  return true;
}
function curveHitsCard(sa, c1, c2, sb, r) {
  /* 先用控制点包围盒快速剔除（三次贝塞尔完全落在控制点凸包内），再做 11 点采样 */
  const minX = Math.min(sa.x, c1.x, c2.x, sb.x), maxX = Math.max(sa.x, c1.x, c2.x, sb.x);
  const minY = Math.min(sa.y, c1.y, c2.y, sb.y), maxY = Math.max(sa.y, c1.y, c2.y, sb.y);
  if (maxX < r.x0 - 1 || minX > r.x1 + 1 || maxY < r.y0 - 1 || minY > r.y1 + 1) return false;
  for (let i = 1; i < 12; i++) {
    const p = cubicPointPts(sa, c1, c2, sb, i / 12);
    if (pointInCard(p, r, 1.0)) return true;
  }
  return false;
}
function linkDetourSide(a, b, link) {
  const ddx = b.x - a.x;
  if (ddx > 8) return 1;
  if (ddx < -8) return -1;
  let h = 0; const str = ((link && link.id) || '') + '|' + (a.id || '');
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return (h & 1) ? 1 : -1;
}
/* 极短 / 无法绕开卡片时的回退：沿中心曲线裁到节点可见轮廓（图标 + 卡片） */
function obstacleFallbackSeg(a, b, dx, dy, dist) {
  let nx = -dy / dist, ny = dx / dist;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const bend = clamp(dist * 0.075, 16, 52);
  const p0 = { x: a.x, y: a.y };
  const p1 = { x: a.x + dx * 0.26 + nx * bend, y: a.y + dy * 0.26 + ny * bend };
  const p2 = { x: a.x + dx * 0.74 + nx * bend, y: a.y + dy * 0.74 + ny * bend };
  const p3 = { x: b.x, y: b.y };
  if (dist > NODE_ANCHOR_R * 2 + 8) {
    const t0 = cubicObstacleExitT(p0, p1, p2, p3, nodeObstacleFor(a), false);
    const t1 = cubicObstacleExitT(p0, p1, p2, p3, nodeObstacleFor(b), true);
    if (t0 != null && t1 != null && t1 > t0 + 0.03) {
      const leftToEnd = splitCubicPts(p0, p1, p2, p3, t1)[0];
      return splitCubicPts(leftToEnd[0], leftToEnd[1], leftToEnd[2], leftToEnd[3], t0 / t1)[1];
    }
  }
  const s = nodeOrbAnchor(a, b.x, b.y, 0.2), e = nodeOrbAnchor(b, a.x, a.y, 0.2);
  return [s, { x: s.x + (e.x - s.x) / 3, y: s.y + (e.y - s.y) / 3 }, { x: s.x + (e.x - s.x) * 2 / 3, y: s.y + (e.y - s.y) * 2 / 3 }, e];
}
/* ============================================================
 * v1.3.5 · 链路路由优化
 *  · 全局避障：候选曲线评分，尽量不穿过无关节点的图标壳与名称卡片
 *  · 枢纽端口分散：同一节点多条链路按角度扇出，避免起点重叠成一束
 *  · 平行车道：同一对节点间的多条链路保持垂直车道间距
 *  · 交叉/曲率/标签代价：绕开已布线链路与已有标签，优先平缓最短路径
 *  · 密集图（>72 节点或 >140 链路）退回轻量旧算法，保障渲染帧率
 * ============================================================ */
function routeHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function routeAngleDiff(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function buildRouteContext(nm, links) {
  const arr = Array.isArray(links) ? links : ((typeof state !== 'undefined' && state.links) ? state.links : []);
  const nodes = [];
  if (nm) nm.forEach(n => {
    const c = nodeOrbCenter(n);
    nodes.push({ id: n.id, cx: c.x, cy: c.y, r: NODE_ANCHOR_R, card: nodeCardRect(n) });
  });
  const byId = new Map(); nodes.forEach(o => byId.set(o.id, o));
  const inc = new Map();
  arr.forEach(link => {
    if (!link || !nm || !nm.get(link.from) || !nm.get(link.to) || link.from === link.to) return;
    const a = nm.get(link.from), b = nm.get(link.to);
    const ca = nodeOrbCenter(a), cb = nodeOrbCenter(b);
    const aa = Math.atan2(cb.y - ca.y, cb.x - ca.x);
    const ab = Math.atan2(ca.y - cb.y, ca.x - cb.x);
    if (!inc.has(link.from)) inc.set(link.from, []);
    if (!inc.has(link.to)) inc.set(link.to, []);
    inc.get(link.from).push({ lid: link.id, end: 'a', nid: link.from, desired: aa, ang: aa });
    inc.get(link.to).push({ lid: link.id, end: 'b', nid: link.to, desired: ab, ang: ab });
  });
  const ports = new Map();
  inc.forEach(list => {
    const deg = list.length;
    if (deg > 1) {
      const minSepDeg = deg >= 5 ? 19 : (deg >= 3 ? 23 : 26);
      const minSep = minSepDeg * Math.PI / 180;
      const maxOff = Math.min(72, Math.max(22, (deg - 1) * minSepDeg * 0.62)) * Math.PI / 180;
      for (let it = 0; it < 32; it++) {
        let moved = false;
        for (let i = 0; i < deg; i++) for (let j = i + 1; j < deg; j++) {
          const d = routeAngleDiff(list[j].ang - list[i].ang);
          const ad = Math.abs(d);
          if (ad < minSep - 1e-4) {
            const push = (minSep - ad) / 2;
            const dir = d >= 0 ? 1 : -1;
            list[i].ang -= dir * push;
            list[j].ang += dir * push;
            moved = true;
          }
        }
        for (const itm of list) {
          const off = routeAngleDiff(itm.ang - itm.desired);
          if (off > maxOff) itm.ang = itm.desired + maxOff;
          else if (off < -maxOff) itm.ang = itm.desired - maxOff;
          else itm.ang = itm.desired + off;
        }
        if (!moved) break;
      }
    }
    for (const itm of list) ports.set(itm.lid + '|' + itm.end, itm.ang);
  });
  /* 同一对节点间存在多条链路时，分配全局一致的垂直车道偏移（反向链路也分开） */
  const pairs = new Map();
  arr.forEach(link => {
    if (!link || !nm || !nm.get(link.from) || !nm.get(link.to) || link.from === link.to) return;
    const key = link.from < link.to ? link.from + '|' + link.to : link.to + '|' + link.from;
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(link.id);
  });
  const lanes = new Map();
  pairs.forEach((ids, key) => {
    if (ids.length < 2) return;
    const sorted = ids.slice().sort();
    const parts = key.split('|'); const na = byId.get(parts[0]), nb = byId.get(parts[1]);
    let nx = 0, ny = -1;
    if (na && nb) {
      const vx = nb.cx - na.cx, vy = nb.cy - na.cy, d = Math.hypot(vx, vy) || 1;
      nx = -vy / d; ny = vx / d;
      if (ny > 0) { nx = -nx; ny = -ny; }
    }
    const gap = sorted.length === 2 ? 18 : 22;
    sorted.forEach((id, idx) => lanes.set(id, { lane: (idx - (sorted.length - 1) / 2) * gap, nx, ny }));
  });
  const heavy = nodes.length <= 72 && arr.length <= 140;
  return { nm, nodes, byId, ports, lanes, routed: [], labelPts: [], heavy };
}
function routeSegmentScore(seg, a, b, ctx, labelRects) {
  const p0 = seg[0], c1 = seg[1], c2 = seg[2], p3 = seg[3];
  const cardA = nodeCardRect(a), cardB = nodeCardRect(b);
  let own = 0, obs = 0;
  const samples = [];
  for (let i = 1; i <= 30; i++) {
    const p = cubicPointPts(p0, c1, c2, p3, i / 31);
    samples.push(p);
    if (pointInCard(p, cardA, 3.5) || pointInCard(p, cardB, 3.5)) own++;
    if (i >= 2 && i <= 29) {
      for (let k = 0; k < ctx.nodes.length; k++) {
        const o = ctx.nodes[k];
        if (o.id === a.id || o.id === b.id) continue;
        const dx = p.x - o.cx, dy = p.y - o.cy, rr = o.r + 4.5;
        if (dx * dx + dy * dy <= rr * rr) obs += 2;
        else if (pointInCard(p, o.card, 4.5)) obs += 1;
      }
    }
  }
  let close = 0, anchorShare = 0;
  if (ctx.routed.length) {
    const cs = [samples[4], samples[8], samples[14], samples[15], samples[21], samples[27]];
    for (let r = 0; r < ctx.routed.length; r++) {
      const rt = ctx.routed[r], rp = rt.pts;
      let m = Infinity;
      for (let i = 0; i < cs.length; i++) for (let j = 0; j < rp.length; j++) {
        const dx = cs[i].x - rp[j].x, dy = cs[i].y - rp[j].y, d = dx * dx + dy * dy;
        if (d < m) m = d;
      }
      if (m < 81) close += (m < 16 ? 2 : 1);
      const sameA = (rt.a && (p0.x - rt.a.x) * (p0.x - rt.a.x) + (p0.y - rt.a.y) * (p0.y - rt.a.y) < 25) || (rt.b && (p0.x - rt.b.x) * (p0.x - rt.b.x) + (p0.y - rt.b.y) * (p0.y - rt.b.y) < 25);
      const sameB = (rt.a && (p3.x - rt.a.x) * (p3.x - rt.a.x) + (p3.y - rt.a.y) * (p3.y - rt.a.y) < 25) || (rt.b && (p3.x - rt.b.x) * (p3.x - rt.b.x) + (p3.y - rt.b.y) * (p3.y - rt.b.y) < 25);
      if (sameA) anchorShare++;
      if (sameB) anchorShare++;
    }
  }
  let len = 0, prev = p0;
  for (let i = 0; i < samples.length; i++) { len += Math.hypot(samples[i].x - prev.x, samples[i].y - prev.y); prev = samples[i]; }
  len += Math.hypot(p3.x - prev.x, p3.y - prev.y);
  const vx = p3.x - p0.x, vy = p3.y - p0.y, vlen = Math.hypot(vx, vy) || 1;
  const d1 = Math.abs((c1.x - p0.x) * vy - (c1.y - p0.y) * vx) / vlen;
  const d2 = Math.abs((c2.x - p3.x) * vy - (c2.y - p3.y) * vx) / vlen;
  const dev = (d1 + d2) / vlen;
  let labelPen = Infinity;
  for (const t of [0.5, 0.56, 0.44]) {
    const p = cubicPointPts(p0, c1, c2, p3, t);
    let hits = 0, ov = 0;
    for (let i = 0; i < labelRects.length; i++) {
      const r = labelRects[i];
      if (p.x + 52 > r[0] && p.x - 52 < r[2] && p.y + 12 > r[1] && p.y - 12 < r[3]) hits++;
    }
    if (ctx.labelPts.length) for (let i = 0; i < ctx.labelPts.length; i++) {
      const lp = ctx.labelPts[i];
      if (Math.abs(p.x - lp.x) < 104 && Math.abs(p.y - lp.y) < 22) ov++;
    }
    const s = hits * 45 + ov * 30;
    if (s < labelPen) labelPen = s;
  }
  if (labelPen === Infinity) labelPen = 0;
  const score = obs * 80 + own * 150 + close * 16 + anchorShare * 42 + Math.max(0, len / vlen - 1) * 30 + dev * 4 + labelPen;
  return { score, own, obs, close, anchorShare };
}
function buildRouteCandidates(link, a, b, ctx) {
  const ca = nodeOrbCenter(a), cb = nodeOrbCenter(b);
  let angA = ctx.ports.get(link.id + '|a');
  let angB = ctx.ports.get(link.id + '|b');
  if (angA == null) angA = nodeSafePortAngle(a, Math.atan2(cb.y - ca.y, cb.x - ca.x));
  if (angB == null) angB = nodeSafePortAngle(b, Math.atan2(ca.y - cb.y, ca.x - cb.x));
  const sa = nodeOrbAnchorAngle(a, angA);
  const sb = nodeOrbAnchorAngle(b, angB);
  const cands = [];
  const add = (s1, c1, c2, s2) => cands.push([s1, c1, c2, s2]);
  const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
  const vx = sb.x - sa.x, vy = sb.y - sa.y, vd = Math.hypot(vx, vy) || 1;
  let nx = -vy / vd, ny = vx / vd; if (ny > 0) { nx = -nx; ny = -ny; }
  const base = clamp(dist * 0.065, 12, 38);
  const laneInfo = ctx.lanes.get(link.id);
  const lx = laneInfo ? laneInfo.nx * laneInfo.lane : 0;
  const ly = laneInfo ? laneInfo.ny * laneInfo.lane : 0;
  const offsetPair = (coef, coef2) => {
    const c1 = { x: sa.x + vx * 0.28 + nx * base * coef + lx, y: sa.y + vy * 0.28 + ny * base * coef + ly };
    const c2 = { x: sb.x - vx * 0.28 + nx * base * coef2 + lx, y: sb.y - vy * 0.28 + ny * base * coef2 + ly };
    return [c1, c2];
  };
  /* 1) 端口柔和弧线（直线、上/下侧弯、绕障碍强弯及近端偏弯） */
  add(sa, ...offsetPair(0, 0), sb);
  for (const coef of [0.85, -0.85, 1.9, -1.9, 3.0, -3.0]) add(sa, ...offsetPair(coef, coef), sb);
  for (const coef of [1.9, -1.9]) {
    add(sa, ...offsetPair(coef, coef * 0.22), sb);
    add(sa, ...offsetPair(coef * 0.22, coef), sb);
  }
  /* 2) 同侧绕卡（两节点同为竖直排列或卡片遮挡时贴卡片外侧平滑绕行）
        多个俯仰角让同一枢纽的多条绕卡链路也拥有不同的图标边缘起点 */
  for (const side of [1, -1]) {
    for (const tilt of [-18, -6, 6, 17, 26]) {
      const s1 = nodeOrbSideAnchorTilt(a, side, tilt), s2 = nodeOrbSideAnchorTilt(b, side, tilt);
      for (const out of [62, 98, 142, 186]) {
        add(s1,
          { x: s1.x + side * out, y: s1.y + (s2.y - s1.y) * 0.28 },
          { x: s2.x + side * out, y: s2.y - (s2.y - s1.y) * 0.28 }, s2);
      }
    }
  }
  /* 3) 单侧绕卡：源/目标一侧受自身卡片遮挡时，仅从被挡节点侧边引出 */
  const rayA = nodeOrbAnchor(a, b.x, b.y), rayB = nodeOrbAnchor(b, a.x, a.y);
  const detA = segHitsRect(rayA, { x: b.x, y: b.y }, nodeCardRect(a), 2);
  const detB = segHitsRect(rayB, { x: a.x, y: a.y }, nodeCardRect(b), 2);
  if (detA) for (const side of [1, -1]) {
    for (const tilt of [-16, -4, 8, 19]) {
      const s1 = nodeOrbSideAnchorTilt(a, side, tilt);
      for (const out of [82, 128]) {
        add(s1,
          { x: s1.x + side * out, y: s1.y + (sb.y - s1.y) * 0.05 },
          { x: sb.x + side * out * 0.38, y: sb.y - (sb.y - s1.y) * 0.30 }, sb);
      }
    }
  }
  if (detB) for (const side of [1, -1]) {
    for (const tilt of [-16, -4, 8, 19]) {
      const s2 = nodeOrbSideAnchorTilt(b, side, tilt);
      for (const out of [82, 128]) {
        add(sa,
          { x: sa.x + side * out * 0.38, y: sa.y + (s2.y - sa.y) * 0.30 },
          { x: s2.x + side * out, y: s2.y + (sa.y - s2.y) * 0.05 }, s2);
      }
    }
  }
  return cands;
}
/* 二阶曲线等效的三次控制点：让曲线中点精确经过指定偏移点，用于在密集节点群中绕出通道 */
function buildWaypointCandidates(sa, sb) {
  const out = [];
  const dx = sb.x - sa.x, dy = sb.y - sa.y, vd = Math.hypot(dx, dy) || 1;
  let nx = -dy / vd, ny = dx / vd; if (ny > 0) { nx = -nx; ny = -ny; }
  const mx = (sa.x + sb.x) / 2, my = (sa.y + sb.y) / 2;
  for (const t of [0.5, 0.36, 0.64]) {
    for (const off of [72, -72, 124, -124, 188, -188, 268, -268]) {
      const bx = sa.x + dx * t, by = sa.y + dy * t;
      const px = bx + nx * off, py = by + ny * off;
      const wx = 2 * px - mx, wy = 2 * py - my;
      out.push([sa,
        { x: sa.x + (wx - sa.x) * 2 / 3, y: sa.y + (wy - sa.y) * 2 / 3 },
        { x: sb.x + (wx - sb.x) * 2 / 3, y: sb.y + (wy - sb.y) * 2 / 3 }, sb]);
    }
  }
  return out;
}
function routeRegister(g, ctx) {
  if (!g || !ctx) return;
  const pts = [];
  for (let i = 0; i <= 6; i++) pts.push(bezierPoint(g, 0.15 + 0.70 * i / 6));
  ctx.routed.push({ pts, a: g.a, b: g.b });
  ctx.labelPts.push({ x: g.mid.x, y: g.mid.y });
}
function finalizeLinkGeom(seg, link, nm, labelRects, ctx) {
  const sa = seg[0], c1 = seg[1], c2 = seg[2], sb = seg[3];
  const dx = sb.x - sa.x, dy = sb.y - sa.y;
  const path = `M ${sa.x.toFixed(1)} ${sa.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${sb.x.toFixed(1)} ${sb.y.toFixed(1)}`;
  const g = { a: sa, b: sb, c1, c2, path, dist: Math.hypot(dx, dy) || 1 };
  g.mid = linkLabelMid(g, labelRects || nodeLabelRects(nm), ctx);
  routeRegister(g, ctx);
  return g;
}
function computeLinkGeom(link, nm, labelRects, ctx) {
  if (!nm) nm = nodeMap();
  const a = nm.get(link.from), b = nm.get(link.to);
  if (!a || !b) return null;
  if (!labelRects) labelRects = nodeLabelRects(nm);
  if (typeof isStraightRoute === 'function' && isStraightRoute()) {
    const snodes = [];
    nm.forEach(n => { if (n) snodes.push(cyrilRouteNodeSnap(n)); });
    const out = cyrilPureRouteAll({ nodes: snodes, links: [{ id: link.id, from: link.from, to: link.to }], straight: true, fast: false, lite: false });
    const r0 = out && out.links && out.links[0];
    if (r0) return cyrilGeomFromPureRoute(r0);
  }
  if (!ctx) {
    if (nm.size > 72) return computeLinkGeomLegacy(link, nm, labelRects);
    ctx = buildRouteContext(nm, [link]);
  }
  if (!ctx.heavy) return computeLinkGeomLegacy(link, nm, labelRects);
  const R = NODE_ANCHOR_R;
  const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
  if (dist <= R * 2 + 10) {
    let angA = ctx.ports.get(link.id + '|a'), angB = ctx.ports.get(link.id + '|b');
    const ca = nodeOrbCenter(a), cb = nodeOrbCenter(b);
    if (angA == null) angA = nodeSafePortAngle(a, Math.atan2(cb.y - ca.y, cb.x - ca.x));
    if (angB == null) angB = nodeSafePortAngle(b, Math.atan2(ca.y - cb.y, ca.x - cb.x));
    const s = nodeOrbAnchorAngle(a, angA, 0.2), e = nodeOrbAnchorAngle(b, angB, 0.2);
    const seg = [s, { x: s.x + (e.x - s.x) / 3, y: s.y + (e.y - s.y) / 3 }, { x: s.x + (e.x - s.x) * 2 / 3, y: s.y + (e.y - s.y) * 2 / 3 }, e];
    return finalizeLinkGeom(seg, link, nm, labelRects, ctx);
  }
  const cands = buildRouteCandidates(link, a, b, ctx);
  const tieBase = (routeHash(String(link.id || '') + '|' + a.id + '|' + b.id) % 997) / 997 * 0.4;
  let best = null, bestScore = Infinity, bestOwn = 0, bestObs = 0, nScored = 0;
  const consider = (list) => {
    for (let i = 0; i < list.length; i++) {
      const res = routeSegmentScore(list[i], a, b, ctx, labelRects);
      const total = res.score + tieBase + nScored * 1e-4; nScored++;
      if (total < bestScore) { bestScore = total; best = list[i]; bestOwn = res.own; bestObs = res.obs; }
    }
  };
  consider(cands);
  if (best && (bestOwn > 0 || bestObs > 0)) {
    /* 基础候选仍压到节点/卡片时，追加“过路点”候选：沿垂直方向大跨度绕出节点群 */
    consider(buildWaypointCandidates(best[0], best[3]));
  }
  if (!best || bestOwn > 0) {
    /* 极端布局兜底：保持端点严格落在图标轮廓上的旧算法 */
    const legacy = computeLinkGeomLegacy(link, nm, labelRects);
    if (legacy) { routeRegister(legacy, ctx); return legacy; }
  }
  return finalizeLinkGeom(best, link, nm, labelRects, ctx);
}
function computeLinkGeomLegacy(link, nm, labelRects) {
  const a = nm ? nm.get(link.from) : findNode(link.from), b = nm ? nm.get(link.to) : findNode(link.to);
  if (!a || !b) return null;
  const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
  const R = NODE_ANCHOR_R;
  const cardA = nodeCardRect(a), cardB = nodeCardRect(b);
  let seg = null;
  if (dist <= R * 2 + 10) {
    const s = nodeOrbAnchor(a, b.x, b.y, 0.2), e = nodeOrbAnchor(b, a.x, a.y, 0.2);
    seg = [s, { x: s.x + (e.x - s.x) / 3, y: s.y + (e.y - s.y) / 3 }, { x: s.x + (e.x - s.x) * 2 / 3, y: s.y + (e.y - s.y) * 2 / 3 }, e];
  } else {
    const sa = nodeOrbAnchor(a, b.x, b.y), sb = nodeOrbAnchor(b, a.x, a.y);
    /* 判断从图标边缘指向对方中心的直线是否会被自己的名称卡片挡住：被挡则从图标侧边绕开卡片 */
    const detA = segHitsRect(sa, { x: b.x, y: b.y }, cardA, 2);
    const detB = segHitsRect(sb, { x: a.x, y: a.y }, cardB, 2);
    if (!detA && !detB) {
      const vx = sb.x - sa.x, vy = sb.y - sa.y, vd = Math.hypot(vx, vy) || 1;
      let nx = -vy / vd, ny = vx / vd; if (ny > 0) { nx = -nx; ny = -ny; }
      const bend = clamp(dist * 0.075, 14, 44);
      let c1 = { x: sa.x + vx * 0.28 + nx * bend, y: sa.y + vy * 0.28 + ny * bend };
      let c2 = { x: sb.x - vx * 0.28 + nx * bend, y: sb.y - vy * 0.28 + ny * bend };
      if (curveHitsCard(sa, c1, c2, sb, cardA) || curveHitsCard(sa, c1, c2, sb, cardB)) {
        c1 = { x: sa.x + vx / 3, y: sa.y + vy / 3 };
        c2 = { x: sa.x + vx * 2 / 3, y: sa.y + vy * 2 / 3 };
        if (curveHitsCard(sa, c1, c2, sb, cardA) || curveHitsCard(sa, c1, c2, sb, cardB)) seg = null;
      }
      if (!seg && !(curveHitsCard(sa, c1, c2, sb, cardA) || curveHitsCard(sa, c1, c2, sb, cardB))) seg = [sa, c1, c2, sb];
    } else if (detA !== detB) {
      const srcDet = detA;
      /* 竖直/近竖直成对节点：优先走两枚图标的同侧锚点，贴着卡片外侧平滑绕行，
         避免“侧边锚点 → 对方顶部锚点”造成的大弧度偏移、看起来像没连上图标。 */
      if (Math.abs(dy) > Math.abs(dx) * 0.8) {
        const side0 = linkDetourSide(a, b, link) || -1;
        const sides = [side0, -side0];
        for (let si = 0; si < sides.length && !seg; si++) {
          const side = sides[si];
          const s1 = nodeOrbSideAnchor(a, side), s2 = nodeOrbSideAnchor(b, side);
          const vx = s2.x - s1.x, vy = s2.y - s1.y;
          for (let k = 0; k < 4 && !seg; k++) {
            const out = 54 + k * 22;
            const c1 = { x: s1.x + side * out + vx * 0.05, y: s1.y + vy * 0.32 };
            const c2 = { x: s2.x + side * out - vx * 0.05, y: s2.y - vy * 0.32 };
            if (!curveHitsCard(s1, c1, c2, s2, cardA) && !curveHitsCard(s1, c1, c2, s2, cardB)) seg = [s1, c1, c2, s2];
          }
        }
      }
      if (!seg) {
        const side = srcDet ? linkDetourSide(a, b, link) : linkDetourSide(b, a, link);
        const lift = Math.max(52, Math.min(150, dist * 0.38));
        for (let k = 0; k < 4 && !seg; k++) {
          const out = 90 + k * 44, lat = 28 + k * 24;
          let s1, c1, c2, s2;
          if (srcDet) {
            s1 = nodeOrbSideAnchor(a, side);
            s2 = sb;
            c1 = { x: s1.x + side * out, y: s1.y + 4 };
            c2 = { x: s2.x + side * lat, y: s2.y - lift };
          } else {
            s1 = sa;
            s2 = nodeOrbSideAnchor(b, side);
            c1 = { x: s1.x + side * lat, y: s1.y - lift };
            c2 = { x: s2.x + side * out, y: s2.y + 4 };
          }
          if (!curveHitsCard(s1, c1, c2, s2, cardA) && !curveHitsCard(s1, c1, c2, s2, cardB)) seg = [s1, c1, c2, s2];
        }
      }
    }
    if (!seg) {
      /* 两节点挨得很近，绕卡片会无处落点：回退为贴着图标/卡片轮廓的短接线 */
      seg = obstacleFallbackSeg(a, b, dx, dy, dist);
    }
  }
  const sa = seg[0], c1 = seg[1], c2 = seg[2], sb = seg[3];
  const path = `M ${sa.x.toFixed(1)} ${sa.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${sb.x.toFixed(1)} ${sb.y.toFixed(1)}`;
  const g = { a: sa, b: sb, c1, c2, path, dist };
  g.mid = linkLabelMid(g, labelRects || nodeLabelRects(nm));
  return g;
}
/* ============================================================
 * v1.3.6 · 四侧出线 + 低弯曲 + 多线程/缓存路由
 *  · 纯函数 cyrilPureRouteAll：不依赖 DOM / 全局状态，可整体序列化进 Worker 后台执行
 *  · 图标上/下/左/右四侧均可出线，同侧按其它端点切向坐标分配独立端口槽位
 *  · 三次贝塞尔控制柄沿出线侧法线并叠加少量横向弯曲：默认 27 个低弯候选；
 *    受阻链路才启用非对称网格精修与端口槽位/换侧搜索，避免每帧昂贵搜索
 *  · 24 等弧长采样的避障口径与验收一致；fast 模式跳过受阻搜索用于拖拽预览，
 *    lite 模式仅画低弯基础曲线用于超大密集图
 * ============================================================ */
function cyrilPureRouteAll(job) {
  const R = 36, HALF = 36, CORNER = 18, INSET = 0.9;
  const SIDES = [
    { nx: 0, ny: -1, base: -Math.PI / 2, sign: 1 },   // 0 top
    { nx: 1, ny: 0, base: 0, sign: 1 },                // 1 right
    { nx: 0, ny: 1, base: Math.PI / 2, sign: -1 },     // 2 bottom
    { nx: -1, ny: 0, base: Math.PI, sign: -1 }         // 3 left
  ];
  const MAX_LAT_CLASSIC = 17.0, MAX_LAT_CIRCLE = 26.0;
  const ORB_SAFE = 34.05, CARD_SAFE = 1.02;
  const BASE_C = [], ALT_C = [], REFINE_C = [];
  for (const hs of [1, 0.68, 1.35]) for (const b of [0, 1, -1, 2.2, -2.2, 3.6, -3.6, 5.2, -5.2]) BASE_C.push([hs, b, b]);
  for (const hs of [1, 1.3]) for (const b of [0, 1, -1, 2.2, -2.2, 3.6, -3.6]) ALT_C.push([hs, b, b]);
  for (const hs of [1]) for (let b1 = -4; b1 <= 4; b1++) for (let b2 = -4; b2 <= 4; b2++) REFINE_C.push([hs, b1, b2]);
  const SMALL_C = [];
  for (let b1 = -2; b1 <= 2; b1++) for (let b2 = -2; b2 <= 2; b2++) SMALL_C.push([1, b1, b2]);
  SMALL_C.push([1, 3.4, 3.4], [1, -3.4, -3.4], [1, 3.4, 0], [1, 0, 3.4], [1, -3.4, 0], [1, 0, -3.4]);
  const COARSE_C = [[1, 0, 0], [0.85, 1, 1], [0.85, -1, -1], [1, 1, -2], [1, -2, 1]];
  const FINE_C = [];
  for (const hs of [0.85, 1, 1.15]) for (let b1 = -4; b1 <= 4; b1++) for (let b2 = -4; b2 <= 4; b2++) FINE_C.push([hs, b1, b2]);
  const fast = !!job.fast || !!job.lite;
  const lite = !!job.lite;
  const nodes = [], byId = new Map();
  (job.nodes || []).forEach((raw, idx) => {
    const n = {
      idx: idx, id: raw.id, x: raw.x, y: raw.y, cx: raw.x, cy: raw.y - 1,
      classic: !!raw.classic, pc: !!raw.pc, zone: raw.zone || '',
      card: { x0: raw.x - 66.5, x1: raw.x + 66.5, y0: raw.y + 42.4, y1: raw.y + (raw.hasBadge ? 102.6 : 88.2) }
    };
    nodes.push(n); byId.set(n.id, n);
  });
  function sideAnchor(n, side, lat) {
    const S = SIDES[side];
    let x, y, ax = S.nx, ay = S.ny;
    if (!n.classic) {
      const rr = R - INSET, a = S.base + S.sign * (lat / rr);
      x = n.cx + Math.cos(a) * rr; y = n.cy + Math.sin(a) * rr;
      ax = Math.cos(a); ay = Math.sin(a);
    } else {
      const h = HALF - INSET, s = HALF - CORNER, cr = CORNER - INSET;
      const al = Math.abs(lat), sg = lat < 0 ? -1 : 1;
      if (side === 0) {
        if (al <= s) { x = n.cx + lat; y = n.cy - h; }
        else { const q = Math.min(cr - 1e-4, al - s), d = Math.sqrt(cr * cr - q * q); x = n.cx + sg * (s + q); y = n.cy - (s + d); }
      } else if (side === 2) {
        if (al <= s) { x = n.cx + lat; y = n.cy + h; }
        else { const q = Math.min(cr - 1e-4, al - s), d = Math.sqrt(cr * cr - q * q); x = n.cx + sg * (s + q); y = n.cy + (s + d); }
      } else if (side === 1) {
        if (al <= s) { x = n.cx + h; y = n.cy + lat; }
        else { const q = Math.min(cr - 1e-4, al - s), d = Math.sqrt(cr * cr - q * q); x = n.cx + (s + d); y = n.cy + sg * (s + q); }
      } else {
        if (al <= s) { x = n.cx - h; y = n.cy + lat; }
        else { const q = Math.min(cr - 1e-4, al - s), d = Math.sqrt(cr * cr - q * q); x = n.cx - (s + d); y = n.cy + sg * (s + q); }
      }
    }
    return { x: x, y: y, nx: ax, ny: ay };
  }
  function desiredSide(a, b) {
    const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx);
    let s = (Math.round(ang / (Math.PI / 2)) + 1) % 4;
    if (s < 0) s += 4;
    return s;
  }
  /* 四侧出线方向偏好：纵向链路优先上下、横向链路优先左右，接近 45° 对角时两侧均可 */
  function preferredSide(from, to) {
    const dx = to.cx - from.cx, dy = to.cy - from.cy, adx = Math.abs(dx), ady = Math.abs(dy);
    if (ady > adx * 1.1) return dy > 0 ? 2 : 0;
    if (adx > ady * 1.1) return dx > 0 ? 1 : 3;
    return -1;
  }
  function boundarySide(n, p) {
    const dx = p.x - n.cx, dy = p.y - n.cy;
    if (Math.abs(dx) > Math.abs(dy) + 2) return dx > 0 ? 1 : 3;
    return dy > 0 ? 2 : 0;
  }
  const links = [], inc = nodes.map(() => []);
  (job.links || []).forEach((raw, li) => {
    const a = byId.get(raw.from), b = byId.get(raw.to);
    if (!a || !b || a === b) return;
    const rec = { idx: li, id: raw.id, a: a, b: b, sideA: desiredSide(a, b), sideB: desiredSide(b, a), latA: 0, latB: 0 };
    links.push(rec);
    inc[a.idx].push({ rec: rec, end: 0, side: rec.sideA, other: b });
    inc[b.idx].push({ rec: rec, end: 1, side: rec.sideB, other: a });
  });
  const usedLats = nodes.map(() => [[], [], [], []]);
  nodes.forEach((n, ni) => {
    const groups = [[], [], [], []];
    inc[ni].forEach(it => groups[it.side].push(it));
    groups.forEach((group, side) => {
      if (!group.length) return;
      const maxLat = n.classic ? MAX_LAT_CLASSIC : MAX_LAT_CIRCLE;
      const horiz = (side === 0 || side === 2);
      group.sort((p, q) => (horiz ? (p.other.cx - q.other.cx) : (p.other.cy - q.other.cy)) || (p.rec.id < q.rec.id ? -1 : 1));
      const m = group.length;
      const spacing = m > 1 ? Math.min(9.5, (2 * maxLat) / (m - 1)) : 0;
      group.forEach((it, i) => {
        const lat = (i - (m - 1) / 2) * spacing;
        if (it.end === 0) it.rec.latA = lat; else it.rec.latB = lat;
        usedLats[ni][side].push(lat);
      });
    });
  });
  function cubicPoint(p0, c1, c2, p3, t) {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return { x: a * p0.x + b * c1.x + c * c2.x + d * p3.x, y: a * p0.y + b * c1.y + c * c2.y + d * p3.y };
  }
  function pointInCard(p, r, pad) {
    return p.x > r.x0 - pad && p.x < r.x1 + pad && p.y > r.y0 - pad && p.y < r.y1 + pad;
  }

  function segRect(x0, y0, x1, y1, r, pad) {
    const rx0 = r.x0 - pad, rx1 = r.x1 + pad, ry0 = r.y0 - pad, ry1 = r.y1 + pad;
    if ((x0 < rx0 && x1 < rx0) || (x0 > rx1 && x1 > rx1) || (y0 < ry0 && y1 < ry0) || (y0 > ry1 && y1 > ry1)) return false;
    const dx = x1 - x0, dy = y1 - y0;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-9) { if (x0 < rx0 || x0 > rx1) return false; }
    else { let a = (rx0 - x0) / dx, b = (rx1 - x0) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
    if (Math.abs(dy) < 1e-9) { if (y0 < ry0 || y0 > ry1) return false; }
    else { let a = (ry0 - y0) / dy, b = (ry1 - y0) / dy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
    return true;
  }
  function segCircle(x0, y0, x1, y1, cx, cy, r) {
    const dx = x1 - x0, dy = y1 - y0;
    let t = 0;
    const l2 = dx * dx + dy * dy;
    if (l2 > 1e-9) { t = ((cx - x0) * dx + (cy - y0) * dy) / l2; if (t < 0) t = 0; else if (t > 1) t = 1; }
    const px = x0 + dx * t - cx, py = y0 + dy * t - cy;
    return px * px + py * py <= r * r;
  }
  function inObstacle(p, n, pad) {
    const dx = p.x - n.cx, dy = p.y - n.cy, rr = pad;
    if (dx * dx + dy * dy <= rr * rr) return 2;
    if (pointInCard(p, n.card, pad)) return 1;
    return 0;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function evaluate(rec, sideA, latA, sideB, latB, combos, extraPen) {
    const a = rec.a, b = rec.b;
    const sa = sideAnchor(a, sideA, latA), sb = sideAnchor(b, sideB, latB);
    const dx = sb.x - sa.x, dy = sb.y - sa.y, vd = Math.hypot(dx, dy) || 1;
    let nx = -dy / vd, ny = dx / vd;
    if (ny > 0) { nx = -nx; ny = -ny; }
    if (lite) {
      const h = clamp(vd * 0.23, 9, 44);
      const c = [sa, { x: sa.x + sa.nx * h, y: sa.y + sa.ny * h }, { x: sb.x + sb.nx * h, y: sb.y + sb.ny * h }, sb];
      const chordX = dx / vd, chordY = dy / vd;
      const d1 = Math.abs((c[1].x - sa.x) * chordY - (c[1].y - sa.y) * chordX);
      const d2 = Math.abs((c[2].x - sb.x) * chordY - (c[2].y - sb.y) * chordX);
      const bend = (d1 + d2) / 2;
      return { seg: c, obs: 0, own: 0, bend: bend, score: bend, sideA: sideA, latA: latA, sideB: sideB, latB: latB, pen: extraPen };
    }
    const hBase = clamp(vd * 0.23, 9, 44);
    const unit = clamp(vd * 0.04, 5, 20);
    const nSamp = clamp(Math.ceil(vd / 18), 18, 48);
    let best = null, bestScore = Infinity, bestObs = 0, bestOwn = 0, bestBend = 0, cIdx = 0;
    for (let ci = 0; ci < combos.length; ci++, cIdx++) {
      const hs = combos[ci][0], b1 = combos[ci][1], b2 = combos[ci][2];
      const h = hBase * hs, o1 = unit * b1, o2 = unit * b2;
      const c = [sa,
        { x: sa.x + sa.nx * h + nx * o1, y: sa.y + sa.ny * h + ny * o1 },
        { x: sb.x + sb.nx * h + nx * o2, y: sb.y + sb.ny * h + ny * o2 },
        sb];
      let obs = 0, own = 0, len = 0;
      const NRAW = 32;
      const rawPts = [c[0]], cum = [0];
      let prev = c[0];
      for (let i = 1; i <= NRAW; i++) {
        const p = i === NRAW ? c[3] : cubicPoint(c[0], c[1], c[2], c[3], i / NRAW);
        const dd = Math.hypot(p.x - prev.x, p.y - prev.y);
        len += dd; cum.push(len); rawPts.push(p); prev = p;
      }
      // 自身名称卡片（视觉质量）
      if (sideA !== 2 || sideB !== 2) {
        for (let i = 1; i < NRAW && !own; i++) {
          const p = rawPts[i];
          if (sideA !== 2 && pointInCard(p, a.card, 1.8)) own = 1;
          else if (sideB !== 2 && pointInCard(p, b.card, 1.8)) own = 1;
        }
      }
      // 对齐验收口径：沿曲线 24 等弧长采样，取 i=2..22 检查无关节点的图标圆与卡片
      let segJ = 1;
      for (let k = 2; k <= 22; k++) {
        const target = len * k / 24;
        while (segJ < NRAW && cum[segJ] < target) segJ++;
        const cj0 = cum[segJ - 1], cj1 = cum[segJ], f = (target - cj0) / ((cj1 - cj0) || 1);
        const p = { x: rawPts[segJ - 1].x + (rawPts[segJ].x - rawPts[segJ - 1].x) * f, y: rawPts[segJ - 1].y + (rawPts[segJ].y - rawPts[segJ - 1].y) * f };
        for (let k2 = 0; k2 < nodes.length; k2++) {
          const o = nodes[k2];
          if (o === a || o === b) continue;
          const ox = p.x - o.cx, oy = p.y - o.cy;
          if (ox * ox + oy * oy <= ORB_SAFE * ORB_SAFE) { obs += 2; break; }
          if (p.x > o.card.x0 - CARD_SAFE && p.x < o.card.x1 + CARD_SAFE && p.y > o.card.y0 - CARD_SAFE && p.y < o.card.y1 + CARD_SAFE) { obs += 1; break; }
        }
      }
      const chordX = dx / vd, chordY = dy / vd;
      const d1 = Math.abs((c[1].x - sa.x) * chordY - (c[1].y - sa.y) * chordX);
      const d2 = Math.abs((c[2].x - sb.x) * chordY - (c[2].y - sb.y) * chordX);
      const bend = (d1 + d2) / 2;
      const score = obs * 150 + own * 80 + Math.max(0, len / vd - 1) * 50 + bend * 1.5 + extraPen + cIdx * 0.001;
      if (score < bestScore) { bestScore = score; best = c; bestObs = obs; bestOwn = own; bestBend = bend; }
    }
    return { seg: best, obs: bestObs, own: bestOwn, bend: bestBend, score: bestScore, sideA: sideA, latA: latA, sideB: sideB, latB: latB, pen: extraPen };
  }
  function freeLat(n, side) {
    const maxLat = n.classic ? MAX_LAT_CLASSIC : MAX_LAT_CIRCLE;
    const used = usedLats[n.idx][side];
    if (!used.length) return 0;
    let best = 0, bestCov = -1;
    for (let v = 0; v <= maxLat + 1e-6; v += 1) {
      for (const sg of (v === 0 ? [0] : [1, -1])) {
        const lat = sg * v;
        let md = Infinity;
        for (let i = 0; i < used.length; i++) { const d = Math.abs(lat - used[i]); if (d < md) md = d; }
        if (md >= 7.2) return lat;
        const cov = md - Math.abs(lat) * 0.03;
        if (cov > bestCov) { bestCov = cov; best = lat; }
      }
    }
    return best;
  }
  function latOptions(n, side, rec, end) {
    const curSide = end === 0 ? rec.sideA : rec.sideB;
    const curLat = end === 0 ? rec.latA : rec.latB;
    const maxLat = n.classic ? MAX_LAT_CLASSIC : MAX_LAT_CIRCLE;
    const others = usedLats[n.idx][side].slice();
    if (side === curSide) {
      for (let i = 0; i < others.length; i++) if (Math.abs(others[i] - curLat) < 1e-6) { others.splice(i, 1); break; }
    }
    const raw = [0, -maxLat * 0.94, maxLat * 0.94, -maxLat * 0.47, maxLat * 0.47];
    if (side === curSide) raw.unshift(curLat);
    const valid = [];
    for (const v of raw) {
      if (Math.abs(v) > maxLat + 1e-6) continue;
      let ok = true;
      for (let i = 0; i < others.length; i++) if (Math.abs(v - others[i]) < 4.6) { ok = false; break; }
      if (!ok) continue;
      if (valid.every(x => Math.abs(x - v) > 0.6)) valid.push(v);
    }
    return valid;
  }
  function setPorts(rec, sideA, latA, sideB, latB) {
    usedLats[rec.a.idx][rec.sideA] = usedLats[rec.a.idx][rec.sideA].filter(v => Math.abs(v - rec.latA) > 1e-6);
    usedLats[rec.b.idx][rec.sideB] = usedLats[rec.b.idx][rec.sideB].filter(v => Math.abs(v - rec.latB) > 1e-6);
    rec.sideA = sideA; rec.latA = latA; rec.sideB = sideB; rec.latB = latB;
    usedLats[rec.a.idx][sideA].push(latA); usedLats[rec.b.idx][sideB].push(latB);
  }
  function labelMid(g, ctx) {
    if (lite) return cubicPoint(g.a, g.c1, g.c2, g.b, 0.5);
    const ts = [0.5, 0.56, 0.44, 0.62, 0.38, 0.68, 0.32, 0.26, 0.74];
    const offs = [0, 24, -24, 42, -42];
    const dd = g.vd || Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) || 1;
    const nx = -(g.b.y - g.a.y) / dd, ny = (g.b.x - g.a.x) / dd;
    let best = null, bestS = Infinity;
    for (const off of offs) for (const t of ts) {
      const bp = cubicPoint(g.a, g.c1, g.c2, g.b, t);
      const p = off ? { x: bp.x + nx * off, y: bp.y + ny * off } : bp;
      let hits = 0, ov = 0;
      for (let i = 0; i < ctx.rects.length; i++) {
        const r = ctx.rects[i];
        if (p.x + 52 > r[0] && p.x - 52 < r[2] && p.y + 12 > r[1] && p.y - 12 < r[3]) hits++;
      }
      for (let i = 0; i < ctx.labelPts.length; i++) {
        const lp = ctx.labelPts[i];
        if (Math.abs(p.x - lp.x) < 104 && Math.abs(p.y - lp.y) < 22) ov++;
      }
      const s = hits * 120 + ov * 55 + Math.abs(t - 0.5) * 20 + Math.abs(off) * 0.35;
      if (s < bestS) { bestS = s; best = p; }
    }
    return best;
  }
  /* ============================================================
   * v1.3.9 · 直线走线（横 / 竖 / 45° 斜）：线段方向仅限 0° / 90° / 45°，
   * 在直接连线、正交折线、侧向/上方绕行中评分选优：
   * 优先避开图标与名称卡片，其次尽量不与已布链路交叉（交叉仅作保底）。
   * 纯函数、不依赖 DOM，随 cyrilPureRouteAll 一起序列化进 Worker。
   * ============================================================ */
  function straightRouteAll() {
    const INS = 0.9;
    function h32(s) { let h = 2166136261; const str = String(s == null ? '' : s); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function insideOrb(n, x, y) {
      const dx = x - n.cx, dy = y - n.cy, h = HALF - INS;
      if (!n.classic) return dx * dx + dy * dy < h * h;
      const adx = Math.abs(dx), ady = Math.abs(dy);
      if (adx >= h || ady >= h) return false;
      const s = HALF - CORNER, cr = CORNER - INS;
      if (adx > s && ady > s) { const qx = adx - s, qy = ady - s; return qx * qx + qy * qy < cr * cr; }
      return true;
    }
    function simplify(pts) {
      const o = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!o.length || Math.abs(p.x - o[o.length - 1].x) + Math.abs(p.y - o[o.length - 1].y) > 0.55) o.push({ x: p.x, y: p.y });
      }
      if (o.length < 3) return o.length >= 2 ? o : null;
      const r = [o[0]];
      for (let i = 1; i < o.length - 1; i++) {
        const a = r[r.length - 1], b = o[i], c = o[i + 1];
        const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
        const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
        if (Math.abs(cr) < 1e-3 && dot > 0) continue;
        r.push(b);
      }
      r.push(o[o.length - 1]);
      return r.length >= 2 ? r : null;
    }
    function metrics(pts) {
      const lens = [0];
      for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      return { lens: lens, total: lens[lens.length - 1] || 0 };
    }
    function atArc(pts, m, s) {
      const lens = m.lens;
      if (s <= 0) return { x: pts[0].x, y: pts[0].y };
      for (let i = 1; i < pts.length; i++) {
        if (s <= lens[i] || i === pts.length - 1) {
          const seg = lens[i] - lens[i - 1] || 1;
          const f = Math.max(0, Math.min(1, (s - lens[i - 1]) / seg));
          return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
        }
      }
      return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
    }
    /* 以两枚图标中心连线为原线，在图标真实轮廓（圆 / 圆角方形）处裁掉两端 */
    function clipDirect(raw, a, b) {
      const pts = simplify(raw); if (!pts) return null;
      const m = metrics(pts); if (m.total < 2) return null;
      const NS = 48;
      let s0 = -1, lo = 0, prevS = 0;
      for (let i = 1; i <= NS; i++) {
        const s = m.total * i / NS, p = atArc(pts, m, s);
        if (!insideOrb(a, p.x, p.y)) {
          lo = prevS; let hi = s;
          for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2, q = atArc(pts, m, mid); if (insideOrb(a, q.x, q.y)) lo = mid; else hi = mid; }
          s0 = hi; break;
        }
        prevS = s;
      }
      if (s0 < 0) return null;
      let s1 = -1; prevS = m.total;
      for (let i = 1; i <= NS; i++) {
        const s = m.total * (NS - i) / NS, p = atArc(pts, m, s);
        if (!insideOrb(b, p.x, p.y)) {
          let low = s, high = prevS;
          for (let k = 0; k < 14; k++) { const mid = (low + high) / 2, q = atArc(pts, m, mid); if (insideOrb(b, q.x, q.y)) high = mid; else low = mid; }
          s1 = low; break;
        }
        prevS = s;
      }
      if (s1 < 0 || s1 - s0 < 1) return null;
      const out = [atArc(pts, m, s0)];
      for (let i = 1; i < pts.length - 1; i++) { if (m.lens[i] > s0 + 0.45 && m.lens[i] < s1 - 0.45) out.push(pts[i]); }
      out.push(atArc(pts, m, s1));
      return simplify(out);
    }
    function inRect(p, c, pad) {
      return p.x > c.x0 - pad && p.x < c.x1 + pad && p.y > c.y0 - pad && p.y < c.y1 + pad;
    }
    function nearEnd(x, y, s) {
      const d1x = x - s.x1, d1y = y - s.y1, d2x = x - s.x2, d2y = y - s.y2;
      return (d1x * d1x + d1y * d1y) < 9 || (d2x * d2x + d2y * d2y) < 9;
    }
    function segCross(s, r) {
      const d1x = s.x2 - s.x1, d1y = s.y2 - s.y1, d2x = r.x2 - r.x1, d2y = r.y2 - r.y1;
      const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
      if (l1 < 0.5 || l2 < 0.5) return null;
      if (Math.max(s.x1, s.x2) < Math.min(r.x1, r.x2) - 0.5 || Math.max(r.x1, r.x2) < Math.min(s.x1, s.x2) - 0.5 || Math.max(s.y1, s.y2) < Math.min(r.y1, r.y2) - 0.5 || Math.max(r.y1, r.y2) < Math.min(s.y1, s.y2) - 0.5) return null;
      const den = d1x * d2y - d1y * d2x;
      if (Math.abs(den) < 1e-4 * l1 * l2) {
        const dist = Math.abs((r.x1 - s.x1) * d1y - (r.y1 - s.y1) * d1x) / (l1 || 1);
        if (dist > 1.4) return null;
        const ax = Math.abs(d1x) >= Math.abs(d1y);
        const a1 = ax ? s.x1 : s.y1, a2 = ax ? s.x2 : s.y2, b1 = ax ? r.x1 : r.y1, b2 = ax ? r.x2 : r.y2;
        const ov = Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2));
        if (ov > 8) return { x: ax ? (Math.max(Math.min(a1, a2), Math.min(b1, b2)) + ov / 2) : s.x1, y: ax ? s.y1 : (Math.max(Math.min(a1, a2), Math.min(b1, b2)) + ov / 2), t: 0.5, overlap: true, ov: ov };
        return null;
      }
      const t = ((r.x1 - s.x1) * d2y - (r.y1 - s.y1) * d2x) / den;
      const u = ((r.x1 - s.x1) * d1y - (r.y1 - s.y1) * d1x) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) return null;
      const x = s.x1 + d1x * t, y = s.y1 + d1y * t;
      return { x: x, y: y, t: t, overlap: false };
    }
    let routed = [];
    const nodeBoxes = nodes.map(n => [n.card.x0 - 2, n.cy - R - 2, n.card.x1 + 2, Math.max(n.card.y1, n.cy + R) + 2]);
    let gMinX = Infinity, gMaxX = -Infinity, gMinY = Infinity, gMaxY = -Infinity;
    nodes.forEach(n => { if (n.card.x0 < gMinX) gMinX = n.card.x0; if (n.card.x1 > gMaxX) gMaxX = n.card.x1; if (n.cy - R < gMinY) gMinY = n.cy - R; if (Math.max(n.card.y1, n.cy + R) > gMaxY) gMaxY = Math.max(n.card.y1, n.cy + R); });
    const ctx = { rects: nodeBoxes, labelPts: [] };

    function labelMidStraight(pts, lm) {
      const total = lm.total || 1;
      const ts = [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.68];
      const offs = [0, 20, -20, 32, -32];
      function local(s) {
        for (let i = 1; i < pts.length; i++) {
          if (s <= lm.lens[i] || i === pts.length - 1) {
            const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, l = Math.hypot(dx, dy) || 1;
            const f = Math.max(0, Math.min(1, (s - lm.lens[i - 1]) / (lm.lens[i] - lm.lens[i - 1] || 1)));
            return { x: pts[i - 1].x + dx * f, y: pts[i - 1].y + dy * f, nx: -dy / l, ny: dx / l };
          }
        }
        return { x: pts[0].x, y: pts[0].y, nx: 0, ny: 0 };
      }
      let best = null, bestS = Infinity;
      for (let oi = 0; oi < offs.length; oi++) {
        const off = offs[oi];
        for (let ti = 0; ti < ts.length; ti++) {
          const t = ts[ti], lp = local(total * t);
          const p = off ? { x: lp.x + lp.nx * off, y: lp.y + lp.ny * off } : { x: lp.x, y: lp.y };
          let hits = 0, ov = 0;
          for (let i = 0; i < ctx.rects.length; i++) {
            const r = ctx.rects[i];
            if (p.x + 52 > r[0] && p.x - 52 < r[2] && p.y + 12 > r[1] && p.y - 12 < r[3]) hits++;
          }
          for (let i = 0; i < ctx.labelPts.length; i++) {
            const q = ctx.labelPts[i];
            if (Math.abs(p.x - q.x) < 104 && Math.abs(p.y - q.y) < 22) ov++;
          }
          const sc = hits * 120 + ov * 55 + Math.abs(t - 0.5) * 22 + Math.abs(off) * 0.35;
          if (sc < bestS) { bestS = sc; best = p; }
        }
      }
      return best;
    }

    /* ---------- 自由走廊网格（正交 A* / Dijkstra）：小中型图走“电路板”式折线 ----------
       走廊 = 所有节点/卡片包围盒并集之外的整条竖线/横线，沿走廊行走天然不穿过任何节点与卡片；
       端口经水平/垂直短接线并入最近走廊，在走廊网格上带转向代价与已布链路交叉代价求最短路。 */
    const GRID_PAD = 7;
    function segRectHit(x1, y1, x2, y2, r) {
      const dx = x2 - x1, dy = y2 - y1;
      let t0 = 0, t1 = 1;
      const p = [-dx, dx, -dy, dy], q = [x1 - r[0], r[2] - x1, y1 - r[1], r[3] - y1];
      for (let i = 0; i < 4; i++) {
        if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; }
        else {
          const t = q[i] / p[i];
          if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
          else { if (t < t0) return false; if (t < t1) t1 = t; }
        }
      }
      return t0 <= t1;
    }
    const gridObs = nodes.map(n => [Math.min(n.card.x0, n.cx - R) - GRID_PAD, Math.min(n.cy - R, n.card.y0) - GRID_PAD, Math.max(n.card.x1, n.cx + R) + GRID_PAD, Math.max(n.card.y1, n.cy + R) + GRID_PAD]);
    function buildFreeLanes(loArr, hiArr, outerCount) {
      const iv = loArr.map((lo, i) => [lo, hiArr[i]]).sort((a, b) => a[0] - b[0]);
      if (!iv.length) return [];
      const merged = [];
      for (let i = 0; i < iv.length; i++) {
        const lo = iv[i][0], hi = iv[i][1];
        if (!merged.length || lo > merged[merged.length - 1][1] + 2) merged.push([lo, hi]);
        else if (hi > merged[merged.length - 1][1]) merged[merged.length - 1][1] = hi;
      }
      const lanes = [];
      for (let k = 1; k <= outerCount; k++) { const off = 16 + (k - 1) * 18; lanes.push(merged[0][0] - off); }
      for (let i = 1; i < merged.length; i++) {
        const a = merged[i - 1][1], b = merged[i][0], w = b - a;
        if (w <= 10) continue;
        let cnt = 1;
        if (w >= 150) cnt = Math.min(6, Math.floor(w / 24));
        else if (w >= 88) cnt = 4;
        else if (w >= 52) cnt = 3;
        else if (w >= 28) cnt = 2;
        for (let ci = 1; ci <= cnt; ci++) lanes.push(a + w * ci / (cnt + 1));
      }
      for (let k = 1; k <= outerCount; k++) { const off = 16 + (k - 1) * 18; lanes.push(merged[merged.length - 1][1] + off); }
      return lanes.sort((a, b) => a - b);
    }
    const useGrid = !fast && nodes.length <= 80 && links.length <= 100 && nodes.length >= 2;
    const gridCtx = (function () {
      if (!useGrid) return null;
      const XL = buildFreeLanes(gridObs.map(r => r[0]), gridObs.map(r => r[2]), 5);
      const YL = buildFreeLanes(gridObs.map(r => r[1]), gridObs.map(r => r[3]), 5);
      if (XL.length < 2 || YL.length < 2) return null;
      return { XL: XL, YL: YL, nx: XL.length, ny: YL.length };
    })();
    let nodePortsCache = null;
    function getNodePorts() {
      if (nodePortsCache) return nodePortsCache;
      nodePortsCache = nodes.map(n => {
        const recs = [];
        if (!gridCtx) return recs;
        const XL = gridCtx.XL, YL = gridCtx.YL, nx = gridCtx.nx, ny = gridCtx.ny;
        const free = (x1, y1, x2, y2) => {
          for (let oi = 0; oi < gridObs.length; oi++) { if (oi === n.idx) continue; if (segRectHit(x1, y1, x2, y2, gridObs[oi])) return false; }
          return true;
        };
        const spread = n.classic ? 13.5 : 22.5;
        const lats = [0, -0.55 * spread, 0.55 * spread];
        const sides = [1, 3, 0, 2];
        /* 底部出线：底部锚点直接竖降穿过自身名称卡片（链路层位于卡片之下，视觉上被卡片遮挡），在卡片下方进入走线 */
        const eyBottom = Math.max(n.card.y1, n.cy + HALF - INS) + 2.5;
        for (let si = 0; si < sides.length; si++) {
          const side = sides[si];
          for (let li = 0; li < lats.length; li++) {
            const a = sideAnchor(n, side, lats[li]);
            if (side === 1 || side === 3) {
              const sx = side === 1 ? 1 : -1;
              const opts = [];
              for (let i = 0; i < nx; i++) { const d = (XL[i] - a.x) * sx; if (d > 6) opts.push([d, i]); }
              opts.sort((p1, p2) => p1[0] - p2[0]);
              let added = 0;
              for (let oi = 0; oi < opts.length && added < 3; oi++) {
                const lane = opts[oi][1];
                if (!free(a.x, a.y, XL[lane], a.y)) continue;
                recs.push({ kind: 'side', lane: lane, x: a.x, y: a.y, sx: sx, side: side });
                added++;
              }
            } else if (side === 0) {
              const opts = [];
              for (let j = 0; j < ny; j++) { const d = a.y - YL[j]; if (d > 6) opts.push([d, j]); }
              opts.sort((p1, p2) => p1[0] - p2[0]);
              let added = 0;
              for (let oi = 0; oi < opts.length && added < 3; oi++) {
                const lane = opts[oi][1];
                if (!free(a.x, a.y, a.x, YL[lane])) continue;
                recs.push({ kind: 'top', lane: lane, x: a.x, y: a.y, sx: 0, side: side });
                added++;
              }
            } else {
              const opts = [];
              for (let i = 0; i < nx; i++) { const d = Math.abs(XL[i] - a.x); if (d > 6) opts.push([d, i]); }
              opts.sort((p1, p2) => p1[0] - p2[0]);
              let added = 0;
              for (let oi = 0; oi < opts.length && added < 3; oi++) {
                const lane = opts[oi][1], vx = XL[lane];
                if (!free(a.x, a.y, a.x, eyBottom) || !free(a.x, eyBottom, vx, eyBottom)) continue;
                recs.push({ kind: 'bottom', lane: lane, x: a.x, y: a.y, ey: eyBottom, sx: 0, side: side });
                added++;
              }
            }
          }
        }
        return recs;
      });
      return nodePortsCache;
    }
    function bracketIdx(arr, v) {
      let lo = -1, hi = -1;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] <= v + 1e-6) lo = i;
        if (arr[i] >= v - 1e-6 && hi < 0) hi = i;
      }
      if (lo === hi) return lo >= 0 ? [lo] : [];
      const out = [];
      if (lo >= 0) out.push(lo);
      if (hi >= 0 && hi !== lo) out.push(hi);
      return out;
    }
    function gridSolve(rec, base, occ) {
      if (!gridCtx) return null;
      occ = occ || routed;
      const portsA = getNodePorts()[rec.a.idx], portsB = getNodePorts()[rec.b.idx];
      if (!portsA || !portsA.length || !portsB || !portsB.length) return null;
      const XL = gridCtx.XL, YL = gridCtx.YL, nx = gridCtx.nx, ny = gridCtx.ny;
      const N = nx * ny * 4;
      const dist = new Float64Array(N); dist.fill(Infinity);
      const prev = new Int32Array(N); prev.fill(-1);
      const startKey = new Int32Array(N); startKey.fill(-1);
      const startPts = [];
      const hK = [], hV = [];
      function pushH(k, v) {
        let i = hK.length; hK.push(k); hV.push(v);
        while (i > 0) { const p = (i - 1) >> 1; if (hK[p] <= hK[i]) break; const tk = hK[p], tv = hV[p]; hK[p] = hK[i]; hV[p] = hV[i]; hK[i] = tk; hV[i] = tv; i = p; }
      }
      function popH() {
        const topCost = hK[0], topState = hV[0];
        const lk = hK.pop(), lv = hV.pop();
        if (hK.length) {
          hK[0] = lk; hV[0] = lv; let i = 0;
          for (;;) {
            let l = i * 2 + 1, r = l + 1, m = i;
            if (l < hK.length && hK[l] < hK[m]) m = l;
            if (r < hK.length && hK[r] < hK[m]) m = r;
            if (m === i) break;
            const tk = hK[m], tv = hV[m]; hK[m] = hK[i]; hV[m] = hV[i]; hK[i] = tk; hV[i] = tv; i = m;
          }
        }
        return { key: topState, val: topCost };
      }
      /* v1.3.13：允许适当交叉，不再为了零交叉绕到外围大圈；交叉/转向/侧向偏好只作温和代价 */
      const crossEq = 100, turnEq = 4.0;
      const prefA = preferredSide(rec.a, rec.b), prefB = preferredSide(rec.b, rec.a);
      const sidePenPx = 0.3 * base;
      function ptsHitCost(pts) {
        let n = 0;
        for (let i = 1; i < pts.length; i++) {
          const seg = { x1: pts[i - 1].x, y1: pts[i - 1].y, x2: pts[i].x, y2: pts[i].y };
          if (Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) < 2.5) continue;
          for (let ri = 0; ri < occ.length; ri++) {
            const rs = occ[ri], hit = segCross(seg, rs);
            if (!hit) continue;
            if (hit.overlap) { n += 1.05; continue; }
            if (nearEnd(hit.x, hit.y, seg) || nearEnd(hit.x, hit.y, rs)) continue;
            n++;
          }
        }
        return n * crossEq;
      }
      function addStart(state, cost, pts) {
        cost += ptsHitCost(pts);
        if (cost < dist[state] - 1e-9) {
          dist[state] = cost; prev[state] = -2;
          const k = startPts.length; startPts.push(pts); startKey[state] = k;
          pushH(cost, state);
        }
      }
      for (let pi = 0; pi < portsA.length; pi++) {
        const p = portsA[pi];
        const portPenA = (prefA >= 0 && p.side !== prefA) ? sidePenPx : 0;
        if (p.kind === 'side') {
          const vx = XL[p.lane], exitDir = p.sx > 0 ? 0 : 2;
          const ys = bracketIdx(YL, p.y);
          for (let yi = 0; yi < ys.length; yi++) {
            const j = ys[yi], hy = YL[j], dy = Math.abs(hy - p.y);
            const dir = dy < 0.5 ? exitDir : (hy > p.y ? 1 : 3);
            const cost = Math.abs(vx - p.x) + dy + (dy >= 0.5 ? turnEq : 0);
            const pts = dy < 0.5 ? [{ x: p.x, y: p.y }, { x: vx, y: p.y }] : [{ x: p.x, y: p.y }, { x: vx, y: p.y }, { x: vx, y: hy }];
            addStart((j * nx + p.lane) * 4 + dir, cost + portPenA, pts);
          }
        } else if (p.kind === 'top') {
          const hy = YL[p.lane], xs = bracketIdx(XL, p.x);
          for (let xi = 0; xi < xs.length; xi++) {
            const i = xs[xi], vx = XL[i], dx = Math.abs(vx - p.x);
            const dir = dx < 0.5 ? 3 : (vx > p.x ? 0 : 2);
            const cost = Math.abs(p.y - hy) + dx + (dx >= 0.5 ? turnEq : 0);
            const pts = dx < 0.5 ? [{ x: p.x, y: p.y }, { x: p.x, y: hy }] : [{ x: p.x, y: p.y }, { x: p.x, y: hy }, { x: vx, y: hy }];
            addStart((p.lane * nx + i) * 4 + dir, cost + portPenA, pts);
          }
        } else {
          /* 底部端口：底部锚点 → 短竖降到卡片上沿间隙 → 横向到自由竖向走廊 → 竖向走廊向下接入第一条下方横向走廊 */
          const vx = XL[p.lane], ey = p.ey, dx = Math.abs(vx - p.x), stub = Math.max(0, ey - p.y);
          const hDir = vx >= p.x ? 0 : 2;
          let added = 0;
          for (let j = 0; j < ny && added < 2; j++) {
            const hy = YL[j], dy = hy - ey;
            if (dy <= 6) continue;
            const dir = 1;
            const turns = dx < 0.5 ? 0 : (stub >= 0.5 ? 2 : 1);
            const cost = dx + stub + dy + turns * turnEq;
            let pts;
            if (dx < 0.5) pts = [{ x: p.x, y: p.y }, { x: p.x, y: hy }];
            else if (stub < 0.5) pts = [{ x: p.x, y: p.y }, { x: vx, y: p.y }, { x: vx, y: hy }];
            else pts = [{ x: p.x, y: p.y }, { x: p.x, y: ey }, { x: vx, y: ey }, { x: vx, y: hy }];
            addStart((j * nx + p.lane) * 4 + dir, cost + portPenA, pts);
            added++;
          }
        }
      }
      const edgeCache = new Map();
      function edgeCrossEq(key, x1, y1, x2, y2) {
        let cached = edgeCache.get(key);
        if (cached !== undefined) return cached;
        let cross = 0;
        const seg = { x1: x1, y1: y1, x2: x2, y2: y2 };
        for (let ri = 0; ri < occ.length; ri++) {
          const rs = occ[ri];
          const hit = segCross(seg, rs);
          if (!hit) continue;
          if (hit.overlap) { cross += 1.05; continue; }
          if (nearEnd(hit.x, hit.y, rs)) continue;
          cross++;
        }
        const val = cross * crossEq; edgeCache.set(key, val); return val;
      }
      while (hK.length) {
        const top = popH();
        if (top.val > dist[top.key] + 1e-7) continue;
        const u = top.key, dir = u & 3, cell = u >> 2, ix = cell % nx, iy = (cell / nx) | 0;
        const du = dist[u];
        if (ix > 0) {
          const v = ((iy * nx + (ix - 1)) * 4 + 2), w = (XL[ix] - XL[ix - 1]) + (dir !== 2 ? turnEq : 0) + edgeCrossEq('h' + ix + '_' + iy, XL[ix], YL[iy], XL[ix - 1], YL[iy]);
          if (du + w < dist[v] - 1e-9) { dist[v] = du + w; prev[v] = u; startKey[v] = startKey[u]; pushH(dist[v], v); }
        }
        if (ix < nx - 1) {
          const v = ((iy * nx + (ix + 1)) * 4 + 0), w = (XL[ix + 1] - XL[ix]) + (dir !== 0 ? turnEq : 0) + edgeCrossEq('h' + (ix + 1) + '_' + iy, XL[ix], YL[iy], XL[ix + 1], YL[iy]);
          if (du + w < dist[v] - 1e-9) { dist[v] = du + w; prev[v] = u; startKey[v] = startKey[u]; pushH(dist[v], v); }
        }
        if (iy > 0) {
          const v = (((iy - 1) * nx + ix) * 4 + 3), w = (YL[iy] - YL[iy - 1]) + (dir !== 3 ? turnEq : 0) + edgeCrossEq('v' + ix + '_' + iy, XL[ix], YL[iy], XL[ix], YL[iy - 1]);
          if (du + w < dist[v] - 1e-9) { dist[v] = du + w; prev[v] = u; startKey[v] = startKey[u]; pushH(dist[v], v); }
        }
        if (iy < ny - 1) {
          const v = (((iy + 1) * nx + ix) * 4 + 1), w = (YL[iy + 1] - YL[iy]) + (dir !== 1 ? turnEq : 0) + edgeCrossEq('v' + ix + '_' + (iy + 1), XL[ix], YL[iy], XL[ix], YL[iy + 1]);
          if (du + w < dist[v] - 1e-9) { dist[v] = du + w; prev[v] = u; startKey[v] = startKey[u]; pushH(dist[v], v); }
        }
      }
      function turnAngle(a, b) {
        if (a === b) return 0;
        if (((a + 2) & 3) === b) return 2;
        return 1;
      }
      let bestCost = Infinity, bestState = -1, bestGoal = null;
      for (let pi = 0; pi < portsB.length; pi++) {
        const p = portsB[pi];
        const goalPenB = (prefB >= 0 && p.side !== prefB) ? sidePenPx : 0;
        if (p.kind === 'side') {
          const lane = p.lane, vx = XL[lane], hIn = p.x > vx ? 0 : 2;
          for (let j = 0; j < ny; j++) {
            const hy = YL[j], dy = Math.abs(hy - p.y);
            for (let dir = 0; dir < 4; dir++) {
              const u = (j * nx + lane) * 4 + dir, du = dist[u];
              if (!isFinite(du)) continue;
              let extra, gpts;
              if (dy < 0.5) {
                extra = Math.abs(p.x - vx) + turnAngle(dir, hIn) * turnEq;
                gpts = [{ x: vx, y: p.y }, { x: p.x, y: p.y }];
              } else {
                const vDir = p.y > hy ? 1 : 3;
                extra = dy + Math.abs(p.x - vx) + (turnAngle(dir, vDir) + turnAngle(vDir, hIn)) * turnEq;
                gpts = [{ x: vx, y: hy }, { x: vx, y: p.y }, { x: p.x, y: p.y }];
              }
              extra += goalPenB + ptsHitCost(gpts);
              if (du + extra < bestCost) { bestCost = du + extra; bestState = u; bestGoal = gpts; }
            }
          }
        } else if (p.kind === 'top') {
          const lane = p.lane, hy = YL[lane];
          for (let i = 0; i < nx; i++) {
            const vx = XL[i], dx = Math.abs(p.x - vx), hDir = p.x > vx ? 0 : 2;
            for (let dir = 0; dir < 4; dir++) {
              const u = (lane * nx + i) * 4 + dir, du = dist[u];
              if (!isFinite(du)) continue;
              let extra, gpts;
              if (dx < 0.5) {
                extra = Math.abs(p.y - hy) + turnAngle(dir, 1) * turnEq;
                gpts = [{ x: p.x, y: hy }, { x: p.x, y: p.y }];
              } else {
                extra = dx + Math.abs(p.y - hy) + (turnAngle(dir, hDir) + turnAngle(hDir, 1)) * turnEq;
                gpts = [{ x: vx, y: hy }, { x: p.x, y: hy }, { x: p.x, y: p.y }];
              }
              extra += goalPenB + ptsHitCost(gpts);
              if (du + extra < bestCost) { bestCost = du + extra; bestState = u; bestGoal = gpts; }
            }
          }
        } else {
          /* 底部端口终点：从下方横向走廊沿竖向走廊上到卡片上沿间隙，再横向到端口下方，最后短竖升回底部锚点 */
          const vx = XL[p.lane], ey = p.ey, dx = Math.abs(p.x - vx), stub = Math.max(0, ey - p.y);
          const hIn = p.x >= vx ? 0 : 2;
          for (let j = 0; j < ny; j++) {
            const hy = YL[j], dy = hy - ey;
            if (dy <= 6) continue;
            const uBase = (j * nx + p.lane) * 4;
            for (let dir = 0; dir < 4; dir++) {
              const u = uBase + dir, du = dist[u];
              if (!isFinite(du)) continue;
              const turns = 1 + turnAngle(dir, 3) + (stub >= 0.5 ? 1 : 0);
              let extra = dx + stub + dy + turns * turnEq;
              const gpts = stub >= 0.5
                ? [{ x: vx, y: hy }, { x: vx, y: ey }, { x: p.x, y: ey }, { x: p.x, y: p.y }]
                : [{ x: vx, y: hy }, { x: vx, y: ey }, { x: p.x, y: p.y }];
              extra += goalPenB + ptsHitCost(gpts);
              if (du + extra < bestCost) { bestCost = du + extra; bestState = u; bestGoal = gpts; }
            }
          }
        }
      }
      if (bestState < 0) return null;
      const chain = [];
      let cur = bestState;
      let safety = 0;
      while (cur >= 0 && safety++ < N + 5) {
        const cell = cur >> 2, ix = cell % nx, iy = (cell / nx) | 0;
        chain.push({ x: XL[ix], y: YL[iy] });
        const pr = prev[cur];
        if (pr === -2) break;
        cur = pr;
      }
      chain.reverse();
      const sp = startPts[startKey[bestState]] || [];
      const full = sp.concat(chain, bestGoal);
      const simple = simplify(full);
      if (!simple || simple.length < 2) return null;
      return simple;
    }

    function buildCandidates(rec, idStr) {
      const a = rec.a, b = rec.b, cx0 = a.cx, cy0 = a.cy, cx1 = b.cx, cy1 = b.cy;
      const dx = cx1 - cx0, dy = cy1 - cy0, adx = Math.abs(dx), ady = Math.abs(dy), sx = dx >= 0 ? 1 : -1, sy = dy >= 0 ? 1 : -1;
      const cands = [];
      const raw = [];
      if (adx >= ady) {
        raw.push([[cx0, cy0], [cx0 + sx * (adx - ady), cy0], [cx1, cy1]]);       // 横 → 斜
        raw.push([[cx0, cy0], [cx0 + sx * ady, cy0 + sy * ady], [cx1, cy1]]);       // 斜 → 横
      } else {
        raw.push([[cx0, cy0], [cx0, cy0 + sy * (ady - adx)], [cx1, cy1]]);           // 竖 → 斜
        raw.push([[cx0, cy0], [cx0 + sx * adx, cy0 + sy * adx], [cx1, cy1]]);        // 斜 → 竖
      }
      raw.push([[cx0, cy0], [cx1, cy0], [cx1, cy1]]);                               // 横 → 竖
      raw.push([[cx0, cy0], [cx0, cy1], [cx1, cy1]]);                               // 竖 → 横
      for (let i = 0; i < raw.length; i++) {
        const pts = clipDirect([{ x: raw[i][0][0], y: raw[i][0][1] }, { x: raw[i][1][0], y: raw[i][1][1] }, { x: raw[i][2][0], y: raw[i][2][1] }], a, b);
        if (pts) cands.push({ pts: pts, kind: i });
      }
      /* 侧向 / 上方正交绕行：从图标侧面水平离开，绕开自身卡片与节点群；
       满量候选含多组端口槽位 + 全局外围绕行（避开终点附近其它节点卡片），fast 仅保留 1 组 */
      const lanes = fast ? 1 : 4;
      const latSpreadA = a.classic ? 13.5 : 22.5, latSpreadB = b.classic ? 13.5 : 22.5;
      /* 上下出线的并行车道：同一图标底/顶有多条链路时，各自从偏左/偏右的端口竖降/竖升再 45° 斜接或直角接目标，
         避免都挤在中线 x=中心 上互相重叠，被挤走的链路被迫绕远 */
      if (!fast) {
        const laneFs = [-0.72, 0.72];
        for (let li = 0; li < laneFs.length; li++) {
          const la = laneFs[li] * latSpreadA;
          if (b.cy > a.cy + 8) {
            const sLane = sideAnchor(a, 2, la);
            if (sLane) {
              const bdx = Math.abs(b.cx - sLane.x), bendY = b.cy - bdx;
              if (bendY > sLane.y + 6) {
                const p1 = clipDirect([{ x: sLane.x, y: a.cy }, { x: sLane.x, y: bendY }, { x: b.cx, y: b.cy }], a, b);
                if (p1) cands.push({ pts: p1, kind: 4 + li * 2 });
              }
              const p2 = clipDirect([{ x: sLane.x, y: a.cy }, { x: sLane.x, y: b.cy }, { x: b.cx, y: b.cy }], a, b);
              if (p2) cands.push({ pts: p2, kind: 5 + li * 2 });
            }
          } else if (b.cy < a.cy - 8) {
            const sLane = sideAnchor(a, 0, la);
            if (sLane) {
              const bdx = Math.abs(b.cx - sLane.x), bendY = b.cy + bdx;
              if (bendY < sLane.y - 6) {
                const p1 = clipDirect([{ x: sLane.x, y: a.cy }, { x: sLane.x, y: bendY }, { x: b.cx, y: b.cy }], a, b);
                if (p1) cands.push({ pts: p1, kind: 4 + li * 2 });
              }
              const p2 = clipDirect([{ x: sLane.x, y: a.cy }, { x: sLane.x, y: b.cy }, { x: b.cx, y: b.cy }], a, b);
              if (p2) cands.push({ pts: p2, kind: 5 + li * 2 });
            }
          }
        }
      }
      const chA = [-0.92, 0.92, -0.38, 0.38], chB = [-0.92, 0.92, 0.38, -0.38];
      /* 底部出线辅助：底部锚点竖降穿过自身名称卡片（链路在卡片下层，被卡片自然遮挡）到卡片下方，再进入走线 */
      const eyA = Math.max(a.card.y1, a.cy + HALF - INS) + 2.5;
      const eyB = Math.max(b.card.y1, b.cy + HALF - INS) + 2.5;
      for (let k = 0; k < lanes; k++) {
        const gap = 16 + k * 9;
        const saR = sideAnchor(a, 1, chA[k] * latSpreadA), sbR = sideAnchor(b, 1, chB[k] * latSpreadB);
        const txR = Math.max(a.card.x1, b.card.x1) + gap + (h32(idStr + 'gR' + k) % 5);
        cands.push({ pts: simplify([saR, { x: txR, y: saR.y }, { x: txR, y: sbR.y }, sbR]), kind: 10 + k });
        const saL = sideAnchor(a, 3, chA[(k + 1) % 4] * latSpreadA), sbL = sideAnchor(b, 3, chB[(k + 1) % 4] * latSpreadB);
        const txL = Math.min(a.card.x0, b.card.x0) - gap - (h32(idStr + 'gL' + k) % 5);
        cands.push({ pts: simplify([saL, { x: txL, y: saL.y }, { x: txL, y: sbL.y }, sbL]), kind: 20 + k });
        const saU = sideAnchor(a, 0, chA[(k + 2) % 4] * latSpreadA), sbU = sideAnchor(b, 0, chB[(k + 2) % 4] * latSpreadB);
        const tyU = Math.min(a.cy - HALF, b.cy - HALF) - gap - (h32(idStr + 'gU' + k) % 5);
        cands.push({ pts: simplify([saU, { x: saU.x, y: tyU }, { x: sbU.x, y: tyU }, sbU]), kind: 30 + k });
        const saD = sideAnchor(a, 2, chA[(k + 3) % 4] * latSpreadA), sbD = sideAnchor(b, 2, chB[(k + 3) % 4] * latSpreadB);
        const tyD = Math.max(a.cy + HALF, b.cy + HALF, a.card.y1, b.card.y1) + gap + (h32(idStr + 'gD' + k) % 5);
        if (Math.abs(saD.x - sbD.x) > 2) cands.push({ pts: simplify([saD, { x: saD.x, y: tyD }, { x: sbD.x, y: tyD }, sbD]), kind: 35 + k });
      }
      /* 左右对侧出线的显式斜线候选：从图标左右锚点水平出线，再以 45° 斜线/水平段接入对端锚点 */
      {
        const pA = preferredSide(a, b), pB = preferredSide(b, a);
        const horizPair = (pA === 1 || pA === 3) && (pB === 1 || pB === 3) && pA !== pB;
        if (horizPair) {
          const sgn = pA === 1 ? 1 : -1;
          const combos = fast ? 1 : 2;
          for (let hi = 0; hi < combos; hi++) {
            const latA = hi === 0 ? 0 : 0.32 * latSpreadA;
            const latB = hi === 0 ? 0 : -0.32 * latSpreadB;
            const saS = sideAnchor(a, pA, latA), sbS = sideAnchor(b, pB, latB);
            const hdx = sbS.x - saS.x, hdy = sbS.y - saS.y, hadx = Math.abs(hdx), hady = Math.abs(hdy);
            if (hadx + 1 >= hady) {
              const hh = hadx - hady;
              cands.push({ pts: simplify([saS, { x: saS.x + sgn * hh, y: saS.y }, sbS]), kind: 90 + hi });
              cands.push({ pts: simplify([saS, { x: saS.x + sgn * hady, y: sbS.y }, sbS]), kind: 92 + hi });
            }
          }
        }
      }
      /* 底部出线 → 顶部入线的显式候选：底部锚点竖降穿过自身卡片后，以直线 / 45° 斜线直接接入目标顶部（优先用于纵向链路） */
      {
        const yA2 = Math.max(a.card.y1, a.cy + HALF) + 2.5;
        const bSign = a.cx >= b.cx ? 1 : -1;
        const combos = fast ? 1 : 2;
        for (let bi = 0; bi < combos; bi++) {
          const latA = bi === 0 ? 0 : (b.cx >= a.cx ? 1 : -1) * 0.42 * latSpreadA;
          const latB = bi === 0 ? 0 : bSign * 0.42 * latSpreadB;
          const saD = sideAnchor(a, 2, latA);
          const tbT = sideAnchor(b, 0, latB);
          if (!saD || !tbT) continue;
          const vdx = tbT.x - saD.x, vdy = tbT.y - saD.y;
          if (vdy <= 2) continue;
          if (Math.abs(vdx) < 0.15) {
            /* 图标上下对齐：直接一条竖线连到目标顶部，途中仅从自身名称卡片下方穿过 */
            cands.push({ pts: [{ x: saD.x, y: saD.y }, { x: tbT.x, y: tbT.y }], kind: 86 + bi });
          } else if (yA2 < tbT.y - 2 && Math.abs(vdx) <= (tbT.y - yA2) * 0.9) {
            const adx = Math.abs(vdx);
            const p1 = { x: saD.x, y: yA2 };
            const p2 = { x: tbT.x, y: yA2 + adx };
            cands.push({ pts: simplify([saD, p1, p2, tbT]), kind: 80 + bi });
            cands.push({ pts: simplify([saD, p1, { x: tbT.x, y: yA2 }, tbT]), kind: 82 + bi });
          }
        }
      }
      if (!fast) {
        /* 全局外围：主干完全落在全部节点/卡片包围盒之外，供长距离链路绕开节点群 */
        const lats = [-0.72, 0.72];
        for (let oi = 0; oi < 2; oi++) {
          const gap = 12 + oi * 14 + (h32(idStr + 'oG') % 5);
          const la = lats[oi];
          const oR = sideAnchor(a, 1, la * latSpreadA), pR = sideAnchor(b, 1, lats[1 - oi] * latSpreadB);
          const txR = gMaxX + gap;
          cands.push({ pts: simplify([oR, { x: txR, y: oR.y }, { x: txR, y: pR.y }, pR]), kind: 40 + oi });
          const oL = sideAnchor(a, 3, la * latSpreadA), pL = sideAnchor(b, 3, lats[1 - oi] * latSpreadB);
          const txL = gMinX - gap;
          cands.push({ pts: simplify([oL, { x: txL, y: oL.y }, { x: txL, y: pL.y }, pL]), kind: 50 + oi });
          const oU = sideAnchor(a, 0, la * latSpreadA), pU = sideAnchor(b, 0, lats[1 - oi] * latSpreadB);
          const tyU = gMinY - gap;
          cands.push({ pts: simplify([oU, { x: oU.x, y: tyU }, { x: pU.x, y: tyU }, pU]), kind: 60 + oi });
          const oD = sideAnchor(a, 2, la * latSpreadA), pD = sideAnchor(b, 2, lats[1 - oi] * latSpreadB);
          const tyD = gMaxY + gap;
          if (Math.abs(oD.x - pD.x) > 2) cands.push({ pts: simplify([oD, { x: oD.x, y: tyD }, { x: pD.x, y: tyD }, pD]), kind: 70 + oi });
        }
      }
      return cands.filter(c => c.pts && c.pts.length >= 2);
    }

    function ptSegDist2(px, py, x1, y1, x2, y2) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      let t = l2 > 1e-9 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const qx = x1 + dx * t - px, qy = y1 + dy * t - py;
      return qx * qx + qy * qy;
    }
    function segSegDist2(ax, ay, bx, by, cx, cy, dx, dy) {
      const o = (ux, uy, vx, vy, wx, wy) => (vx - ux) * (wy - uy) - (vy - uy) * (wx - ux);
      const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by);
      const d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
      return Math.min(ptSegDist2(ax, ay, cx, cy, dx, dy), ptSegDist2(bx, by, cx, cy, dx, dy), ptSegDist2(cx, cy, ax, ay, bx, by), ptSegDist2(dx, dy, ax, ay, bx, by));
    }
    function segOrbHit(n, s) {
      if (!n.classic) {
        const h = HALF - INS;
        return ptSegDist2(n.cx, n.cy, s.x1, s.y1, s.x2, s.y2) <= h * h;
      }
      const sq = HALF - CORNER, cr = CORNER - INS;
      const x0 = n.cx - sq, x1 = n.cx + sq, y0 = n.cy - sq, y1 = n.cy + sq;
      if (segRectHit(s.x1, s.y1, s.x2, s.y2, [x0, y0, x1, y1])) return true;
      const cr2 = cr * cr;
      const edges = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
      for (let i = 0; i < 4; i++) {
        const e = edges[i];
        if (segSegDist2(s.x1, s.y1, s.x2, s.y2, e[0], e[1], e[2], e[3]) <= cr2) return true;
      }
      return false;
    }
    function scoreCandidate(rec, pts, occ) {
      const a = rec.a, b = rec.b;
      const lm = metrics(pts);
      if (!lm.total) return null;
      let ownHits = 0, obsHits = 0;
      const ca = [a.card.x0 - 1.3, a.card.y0 - 1.3, a.card.x1 + 1.3, a.card.y1 + 1.3];
      const cb = [b.card.x0 - 1.3, b.card.y0 - 1.3, b.card.x1 + 1.3, b.card.y1 + 1.3];
      /* 底部端点允许从自身名称卡片下方（卡片不透明且链路在下层）直接穿过：竖直、45° 斜线或斜接后继续在卡片后穿出均可，避免为了躲自身卡片绕大弯 */
      const lastI = pts.length - 1;
      const aBottomExit = boundarySide(a, pts[0]) === 2 && pts[1] && pts[1].y > pts[0].y + 0.5;
      const bBottomEntry = boundarySide(b, pts[lastI]) === 2 && pts[lastI - 1] && pts[lastI - 1].y > pts[lastI].y + 0.5;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1], p1 = pts[i];
        const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        if (segLen < 2.5) continue;
        const hitA = !aBottomExit && segRectHit(p0.x, p0.y, p1.x, p1.y, ca);
        const hitB = !bBottomEntry && segRectHit(p0.x, p0.y, p1.x, p1.y, cb);
        if (hitA || hitB) ownHits++;
        const minX = Math.min(p0.x, p1.x), maxX = Math.max(p0.x, p1.x), minY = Math.min(p0.y, p1.y), maxY = Math.max(p0.y, p1.y);
        const seg = { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y };
        for (let oi = 0; oi < nodes.length; oi++) {
          const o = nodes[oi];
          if (o === a || o === b) continue;
          const bx = nodeBoxes[oi];
          if (maxX < bx[0] || minX > bx[2] || maxY < bx[1] || minY > bx[3]) continue;
          if (segOrbHit(o, seg) || segRectHit(p0.x, p0.y, p1.x, p1.y, [o.card.x0 - 1.3, o.card.y0 - 1.3, o.card.x1 + 1.3, o.card.y1 + 1.3])) obsHits++;
        }
      }
      let cross = 0;
      for (let i = 1; i < pts.length; i++) {
        const seg = { x1: pts[i - 1].x, y1: pts[i - 1].y, x2: pts[i].x, y2: pts[i].y };
        if (Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) < 2.5) continue;
        if (occ) for (let ri = 0; ri < occ.length; ri++) {
          const rs = occ[ri];
          const hit = segCross(seg, rs);
          if (!hit) continue;
          if (hit.overlap) { cross += 1.05; continue; }
          if (nearEnd(hit.x, hit.y, seg) || nearEnd(hit.x, hit.y, rs)) continue;
          cross++;
        }
      }
      let turnPen = 0, bends = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const ux = pts[i].x - pts[i - 1].x, uy = pts[i].y - pts[i - 1].y, vx = pts[i + 1].x - pts[i].x, vy = pts[i + 1].y - pts[i].y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (lu < 0.5 || lv < 0.5) continue;
        let cosv = (ux * vx + uy * vy) / (lu * lv);
        cosv = Math.max(-1, Math.min(1, cosv));
        turnPen += (Math.acos(cosv) / (Math.PI / 4)) * 1.7;
        bends++;
      }
      const dx = b.cx - a.cx, dy = b.cy - a.cy, base = Math.hypot(dx, dy) || 1;
      const lenRatio = lm.total / base;
      const excess = Math.max(0, lm.total - base);
      /* 220px 内的绕行视为正常避让（保留低交叉观感）；超出后按平方递增惩罚，禁止为躲交叉绕整圈 */
      const detour = Math.max(0, excess - 220);
      const detourCost = detour * 0.9 + detour * detour * 0.003;
      const prefA = preferredSide(a, b), prefB = preferredSide(b, a);
      const sideMis = ((prefA >= 0 && boundarySide(a, pts[0]) !== prefA) ? 1 : 0)
        + ((prefB >= 0 && boundarySide(b, pts[pts.length - 1]) !== prefB) ? 1 : 0);
      /* v1.3.13：交叉只作为温和代价（约等于 80px 绕行），绕远每 px 成本明确增加，避免为躲交叉绕整圈 */
      return { lm: lm, own: ownHits, obs: obsHits, cross: cross, bends: bends, sideMis: sideMis, score: obsHits * 6000 + ownHits * 3000 + cross * 95 + sideMis * 4 + turnPen + detourCost + lenRatio * 8.5 };
    }

    /* v1.3.13 局域网电脑“串联总线”：同一分区内多台电脑之间的互连链路，共用一条贯穿电脑图标中心的串联干线
       （每个电脑像串联电路里的灯泡，线从左侧进、右侧出，共同落在同一条干线上），不再各自绕远 */
    function buildLanSeriesRoutes() {
      const busMap = new Map();
      const groups = new Map();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n.pc || !n.zone) continue;
        if (!groups.has(n.zone)) groups.set(n.zone, []);
        groups.get(n.zone).push(n);
      }
      groups.forEach(function (members) {
        if (members.length < 2) return;
        const memberSet = new Set(members);
        const pcLinks = links.filter(function (r) { return memberSet.has(r.a) && memberSet.has(r.b); });
        if (!pcLinks.length) return;
        const active = members.filter(function (n) { return pcLinks.some(function (r) { return r.a === n || r.b === n; }); });
        if (active.length < 2) return;
        const xs = active.map(function (n) { return n.cx; }), ys = active.map(function (n) { return n.cy; });
        const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
        const spanX = maxX - minX, spanY = maxY - minY;
        let axis = '';
        if (spanX >= spanY * 1.35 && spanX >= 90) axis = 'h';
        else if (spanY >= spanX * 1.35 && spanY >= 90) axis = 'v';
        else return;
        const sorted = active.slice().sort(function (p, q) { return axis === 'h' ? (p.cx - q.cx) : (p.cy - q.cy); });
        const vals = sorted.map(function (n) { return axis === 'h' ? n.cy : n.cx; }).sort(function (a, b) { return a - b; });
        const mid = vals.length >> 1;
        const rail = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
        /* 干线需穿过/贴近每个图标中心，才能形成“灯泡在线上”的串联观感；偏差过大时退回普通走线 */
        if (sorted.some(function (n) { return Math.abs((axis === 'h' ? n.cy : n.cx) - rail) > 36; })) return;
        /* 干线段不得撞到同一分区内非电脑节点（电脑自身作为“灯泡”允许干线从图标中心穿过） */
        let blocked = false;
        for (let i = 1; i < sorted.length && !blocked; i++) {
          const p = sorted[i - 1], q = sorted[i];
          const seg = axis === 'h' ? { x1: p.cx, y1: rail, x2: q.cx, y2: rail } : { x1: rail, y1: p.cy, x2: rail, y2: q.cy };
          for (let oi = 0; oi < nodes.length; oi++) {
            const o = nodes[oi]; if (memberSet.has(o)) continue;
            if (segOrbHit(o, seg) || segRectHit(seg.x1, seg.y1, seg.x2, seg.y2, [o.card.x0 - 1.3, o.card.y0 - 1.3, o.card.x1 + 1.3, o.card.y1 + 1.3])) { blocked = true; break; }
          }
        }
        if (blocked) return;
        for (let li = 0; li < pcLinks.length; li++) {
          const rec = pcLinks[li];
          let p = rec.a, q = rec.b;
          const along = function (n) { return axis === 'h' ? n.cx : n.cy; };
          if (along(p) > along(q)) { const t = p; p = q; q = t; }
          let pts = null;
          if (axis === 'h') {
            const A = sideAnchor(p, 1, 0), B = sideAnchor(q, 3, 0);
            pts = simplify([{ x: A.x, y: A.y }, { x: A.x, y: rail }, { x: B.x, y: rail }, { x: B.x, y: B.y }]);
          } else {
            const A = sideAnchor(p, 2, 0), B = sideAnchor(q, 0, 0);
            pts = simplify([{ x: A.x, y: A.y }, { x: rail, y: A.y }, { x: rail, y: B.y }, { x: B.x, y: B.y }]);
          }
          if (pts && pts.length >= 2) busMap.set(rec, { pts: pts, kind: 200 });
        }
      });
      return busMap;
    }

    /* 走线顺序：优先布“直线/45° 直接可达且不穿any图标”的链路，且同组内先长后短；
       被图标挡住的链路放后面，让它绕已定型的直连链路，避免它先占位把同扇区其他链路逼成大绕路 */
    const directFree = links.map(rec => {
      const idStr = String(rec.id || '') + '|' + rec.a.id + '|' + rec.b.id;
      const cands = buildCandidates(rec, idStr);
      for (let ci = 0; ci < cands.length; ci++) {
        if (cands[ci].kind > 3) break;
        const res = scoreCandidate(rec, cands[ci].pts, []);
        if (res && res.obs === 0 && res.own === 0) return 1;
      }
      return 0;
    });
    const order = links.map((r, i) => i);
    order.sort((i, j) => {
      if (directFree[j] !== directFree[i]) return directFree[j] - directFree[i];
      const ri = links[i], rj = links[j];
      const di = Math.hypot(ri.b.cx - ri.a.cx, ri.b.cy - ri.a.cy), dj = Math.hypot(rj.b.cx - rj.a.cx, rj.b.cy - rj.a.cy);
      return (dj - di) || (ri.idx - rj.idx);
    });
    function tieOf(idStr) { return (h32(idStr) % 997) / 997 * 0.35; }
    function segsOf(pts) {
      const arr = [];
      for (let i = 1; i < pts.length; i++) {
        if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) >= 2.5) arr.push({ x1: pts[i - 1].x, y1: pts[i - 1].y, x2: pts[i].x, y2: pts[i].y });
      }
      return arr;
    }
    function pickRoute(rec, occ) {
      const a = rec.a, b = rec.b;
      const idStr = String(rec.id || '') + '|' + a.id + '|' + b.id;
      const tieBase = tieOf(idStr);
      const cands = buildCandidates(rec, idStr);
      let best = null, bestRes = null, bestScore = Infinity;
      for (let ci = 0; ci < cands.length; ci++) {
        const res = scoreCandidate(rec, cands[ci].pts, occ);
        if (!res) continue;
        const sc = res.score + tieBase + ci * 0.0007;
        if (sc < bestScore) { bestScore = sc; best = cands[ci]; bestRes = res; }
      }
      if (gridCtx && !fast) {
        const base = Math.hypot(b.cx - a.cx, b.cy - a.cy) || 1;
        let gpts = null;
        try { gpts = gridSolve(rec, base, occ); } catch (e) { gpts = null; }
        if (gpts) {
          const gres = scoreCandidate(rec, gpts, occ);
          if (gres) {
            const gsc = gres.score + tieBase + 0.00035;
            if (gsc < bestScore) { bestScore = gsc; best = { pts: gpts, kind: 99 }; bestRes = gres; }
          }
        }
      }
      let pts = best ? best.pts : null;
      if (!pts) {
        const sa = sideAnchor(a, desiredSide(a, b), 0), sb = sideAnchor(b, desiredSide(b, a), 0);
        pts = [{ x: sa.x, y: sa.y }, { x: sb.x, y: sb.y }];
        bestRes = scoreCandidate(rec, pts, occ) || { lm: metrics(pts), own: 0, obs: 0, cross: 0, bends: 0, score: 0 };
        bestScore = bestRes.score + tieBase + 0.0001;
        best = { pts: pts, kind: 999 };
      }
      return { pts: pts, res: bestRes, score: bestScore, kind: best ? best.kind : 999 };
    }
    function occExcept(skipRec, routes) {
      const arr = [];
      for (let li = 0; li < links.length; li++) {
        const rec = links[li];
        if (rec === skipRec) continue;
        const ch = routes.get(rec);
        if (!ch) continue;
        const ss = segsOf(ch.pts);
        for (let si = 0; si < ss.length; si++) arr.push(ss[si]);
      }
      return arr;
    }
    const routes = new Map();
    routed = [];
    const busRoutes = buildLanSeriesRoutes();
    busRoutes.forEach(function (v, rec) {
      routes.set(rec, { pts: v.pts, res: null, score: 0, kind: v.kind });
      const bs = segsOf(v.pts);
      for (let si = 0; si < bs.length; si++) routed.push(bs[si]);
    });
    for (let oi = 0; oi < order.length; oi++) {
      const rec = links[order[oi]];
      if (busRoutes.has(rec)) continue;
      const pick = pickRoute(rec, routed);
      routes.set(rec, pick);
      const ss = segsOf(pick.pts);
      for (let si = 0; si < ss.length; si++) routed.push(ss[si]);
    }
    /* 拆线重布：按反向（长链路优先）与正向各迭代一轮，消除可避免的交叉与重叠 */
    for (let pass = 0; pass < 2; pass++) {
      let changed = 0;
      const seq = pass === 0 ? order.slice().reverse() : order.slice();
      for (let k = 0; k < seq.length; k++) {
        const rec = links[seq[k]];
        if (busRoutes.has(rec)) continue;
        const cur = routes.get(rec);
        const occ = occExcept(rec, routes);
        const curRes = scoreCandidate(rec, cur.pts, occ);
        const idStr = String(rec.id || '') + '|' + rec.a.id + '|' + rec.b.id;
        const curTie = tieOf(idStr) + (cur.kind === 99 ? 0.00035 : 0);
        const curScore = curRes ? curRes.score + curTie : Infinity;
        const pick = pickRoute(rec, occ);
        if (pick.score + 0.08 < curScore) {
          routes.set(rec, pick);
          changed++;
        }
      }
      if (!changed) break;
    }
    const out = [];
    ctx.labelPts = [];
    for (let li = 0; li < links.length; li++) {
      const rec = links[li], a = rec.a, b = rec.b;
      const choice = routes.get(rec);
      const pts = choice.pts;
      const lm = metrics(pts);
      const finalRes = scoreCandidate(rec, pts, occExcept(rec, routes)) || choice.res;
      const mid = labelMidStraight(pts, lm);
      ctx.labelPts.push(mid);
      const sa = pts[0], sb = pts[pts.length - 1];
      const p1 = atArc(pts, lm, lm.total / 3), p2 = atArc(pts, lm, lm.total * 2 / 3);
      let path = 'M ' + sa.x.toFixed(1) + ' ' + sa.y.toFixed(1);
      const outPts = [[sa.x, sa.y]];
      for (let i = 1; i < pts.length; i++) { path += ' L ' + pts[i].x.toFixed(1) + ' ' + pts[i].y.toFixed(1); outPts.push([pts[i].x, pts[i].y]); }
      let bendDeg = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const ux = pts[i].x - pts[i - 1].x, uy = pts[i].y - pts[i - 1].y, vx = pts[i + 1].x - pts[i].x, vy = pts[i + 1].y - pts[i].y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); if (lu < 0.5 || lv < 0.5) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) * 180 / Math.PI;
        if (ang > bendDeg) bendDeg = ang;
      }
      out.push({
        id: rec.id, from: a.id, to: b.id, path: path,
        a: [sa.x, sa.y], b: [sb.x, sb.y], c1: [p1.x, p1.y], c2: [p2.x, p2.y], mid: [mid.x, mid.y],
        pts: outPts, straight: true, series: busRoutes.has(rec),
        sideA: rec.sideA, sideB: rec.sideB, latA: 0, latB: 0,
        obs: finalRes.obs, own: finalRes.own, cross: finalRes.cross, bend: bendDeg, score: finalRes.score
      });
    }
    return { links: out.filter(Boolean), nodeCount: nodes.length, linkCount: out.filter(Boolean).length, straight: true };
  }

  if (job.straight) return straightRouteAll();

  const rects = nodes.map(n => [n.card.x0 - 2, n.cy - R - 2, n.card.x1 + 2, Math.max(n.card.y1, n.cy + R) + 2]);
  const ctx = { rects: rects, labelPts: [] };
  const out = [];
  for (const rec of links) {
    let best = evaluate(rec, rec.sideA, rec.latA, rec.sideB, rec.latB, lite ? [BASE_C[0]] : BASE_C, 0);
    if (!fast && best.obs > 0) {
      let chosen = best;
      // 1) 保持端口，非对称网格精修
      const ref0 = evaluate(rec, rec.sideA, rec.latA, rec.sideB, rec.latB, REFINE_C, 0);
      if (ref0.score < chosen.score) chosen = ref0;
      if (chosen.obs > 0) {
        // 2) 端口槽位/换侧粗排
        const latsCache = {};
        const getLats = (n, side, end) => {
          const k = n.idx + '|' + side + '|' + end;
          if (!latsCache[k]) latsCache[k] = latOptions(n, side, rec, end);
          return latsCache[k];
        };
        const portCands = [];
        for (let sA = 0; sA < 4; sA++) {
          const lAs = getLats(rec.a, sA, 0);
          for (let sB = 0; sB < 4; sB++) {
            const lBs = getLats(rec.b, sB, 1);
            for (let ia = 0; ia < lAs.length; ia++) {
              const lA = lAs[ia];
              for (let ib = 0; ib < lBs.length; ib++) {
                const lB = lBs[ib];
                const pen = (sA !== rec.sideA ? 8 : 0) + (sB !== rec.sideB ? 8 : 0) + Math.abs(lA - rec.latA) * 0.12 + Math.abs(lB - rec.latB) * 0.12;
                const ev = evaluate(rec, sA, lA, sB, lB, COARSE_C, pen);
                portCands.push({ sA: sA, lA: lA, sB: sB, lB: lB, pen: pen, score: ev.score, obs: ev.obs });
              }
            }
          }
        }
        portCands.sort((p, q) => (p.obs - q.obs) || (p.score - q.score));
        let portBest = null;
        const lim = Math.min(portCands.length, 6);
        for (let i = 0; i < lim; i++) {
          const pc = portCands[i];
          const ev = evaluate(rec, pc.sA, pc.lA, pc.sB, pc.lB, FINE_C, pc.pen);
          if (!portBest || (ev.obs - portBest.obs) || (ev.obs === 0 && ev.score < portBest.score) || (portBest.obs > 0 && ev.obs <= portBest.obs && ev.score < portBest.score)) {
            if (!portBest || ev.obs < portBest.obs || (ev.obs === portBest.obs && ev.score < portBest.score)) portBest = ev;
          }
        }
        if (portBest && portBest.score < chosen.score) chosen = portBest;
        else if (portBest && portBest.obs < chosen.obs) chosen = portBest;
      }
      best = chosen;
      if (best.sideA !== rec.sideA || best.latA !== rec.latA || best.sideB !== rec.sideB || best.latB !== rec.latB) {
        setPorts(rec, best.sideA, best.latA, best.sideB, best.latB);
      }
    }
    const seg = best.seg;
    const sa = seg[0], c1 = seg[1], c2 = seg[2], sb = seg[3];
    const g = { a: sa, b: sb, c1: c1, c2: c2, vd: Math.hypot(sb.x - sa.x, sb.y - sa.y) || 1 };
    g.mid = labelMid(g, ctx);
    ctx.labelPts.push(g.mid);
    const path = 'M ' + sa.x.toFixed(1) + ' ' + sa.y.toFixed(1) + ' C ' + c1.x.toFixed(1) + ' ' + c1.y.toFixed(1) + ', ' + c2.x.toFixed(1) + ' ' + c2.y.toFixed(1) + ', ' + sb.x.toFixed(1) + ' ' + sb.y.toFixed(1);
    out.push({ id: rec.id, from: rec.a.id, to: rec.b.id, path: path, a: [sa.x, sa.y], b: [sb.x, sb.y], c1: [c1.x, c1.y], c2: [c2.x, c2.y], mid: [g.mid.x, g.mid.y], sideA: rec.sideA, sideB: rec.sideB, latA: rec.latA, latB: rec.latB, obs: best.obs, own: best.own, bend: best.bend, score: best.score });
  }
  return { links: out, nodeCount: nodes.length, linkCount: out.length };
}


const CYRIL_PC_TYPES = new Set(['pc', 'laptop', 'mobile', 'client']);
function cyrilIsPcNode(n) { return !!(n && n.type && CYRIL_PC_TYPES.has(n.type)); }
function cyrilZoneKeyOfNode(n) {
  const zones = state.zones || []; let best = '', bestArea = Infinity;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]; if (!z) continue;
    if (n.x >= z.x && n.x <= z.x + z.w && n.y >= z.y && n.y <= z.y + z.h) {
      const area = (Number(z.w) || 0) * (Number(z.h) || 0);
      if (area < bestArea) { bestArea = area; best = z.id || ''; }
    }
  }
  return best;
}
function cyrilRouteNodeSnap(n) {
  return { id: n.id, x: n.x, y: n.y, classic: nodeUsesClassicOrb(n), hasBadge: nodeHasBadgeRow(n), pc: cyrilIsPcNode(n) ? 1 : 0, zone: cyrilZoneKeyOfNode(n) };
}
function cyrilRouteJobSnapshot(nm, linksArr) {
  const nodes = [];
  state.nodes.forEach(n => {
    if (!n) return;
    nodes.push(cyrilRouteNodeSnap(n));
  });
  const links = [];
  (linksArr || []).forEach(l => {
    if (!l || !nm || !nm.has(l.from) || !nm.has(l.to) || l.from === l.to) return;
    links.push({ id: l.id, from: l.from, to: l.to });
  });
  const straight = (typeof isStraightRoute === 'function' && isStraightRoute());
  return { nodes: nodes, links: links, straight: straight };
}
function cyrilRouteLayoutSig(nm, linksArr) {
  let s = (typeof isStraightRoute === 'function' && isStraightRoute()) ? 'S|' : 'C|';
  state.nodes.forEach(n => {
    if (!n) return;
    s += n.id + ',' + n.x.toFixed(1) + ',' + n.y.toFixed(1) + ',' + (nodeUsesClassicOrb(n) ? 1 : 0) + ',' + (nodeHasBadgeRow(n) ? 1 : 0) + ',' + (cyrilIsPcNode(n) ? 1 : 0) + ',' + cyrilZoneKeyOfNode(n) + ';';
  });
  s += '|';
  (linksArr || []).forEach(l => {
    if (!l) return;
    s += l.id + ',' + l.from + ',' + l.to + ';';
  });
  return s;
}
function cyrilRouteNeedsPure(nm, linksArr) {
  const n = nm ? nm.size : 0;
  const m = linksArr ? linksArr.length : 0;
  if (typeof isStraightRoute === 'function' && isStraightRoute()) return n <= 512 && m <= 1024;
  return n <= 72 && m <= 140;
}
function cyrilGeomFromPureRoute(r) {
  if (!r) return null;
  const a = { x: r.a[0], y: r.a[1] }, b = { x: r.b[0], y: r.b[1] };
  const c1 = { x: r.c1[0], y: r.c1[1] }, c2 = { x: r.c2[0], y: r.c2[1] };
  const pts = Array.isArray(r.pts) && r.pts.length >= 2 ? r.pts.map(p => ({ x: p[0], y: p[1] })) : null;
  return {
    a: a, b: b, c1: c1, c2: c2, path: r.path,
    dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
    mid: { x: r.mid[0], y: r.mid[1] },
    bend: r.bend, sideA: r.sideA, sideB: r.sideB,
    pts: pts, straight: !!r.straight, cross: r.cross, own: r.own, obs: r.obs,
    routeSrc: 'pure'
  };
}
function cyrilRouteRunLocal(nm, linksArr, quality) {
  const t0 = performance.now();
  const straight = (typeof isStraightRoute === 'function' && isStraightRoute());
  const job = cyrilRouteJobSnapshot(nm, linksArr);
  if (straight) { job.straight = true; job.fast = quality !== 'full'; job.lite = false; }
  else { job.fast = quality !== 'full'; job.lite = quality === 'lite'; }
  const out = cyrilPureRouteAll(job);
  const geoms = new Map();
  (out && out.links ? out.links : []).forEach(r => {
    const g = cyrilGeomFromPureRoute(r);
    if (g) geoms.set(r.id, g);
  });
  return { geoms: geoms, ms: performance.now() - t0, sig: cyrilRouteLayoutSig(nm, linksArr), quality: quality };
}

function renderLinks() {
  const root = $('#linksRoot'); if (!root) return;
  perfSyncCanvasDense();
  if (perfIsDense()) {
    /* 密集图：纯路由 lite 在主线程 1ms 内算完几何，后台分片生成 + 挂载 */
    perfStartLinksMount();
    return;
  }
  perfCancelKind('links');
  root.innerHTML = ''; linkEls.clear();
  const nm = nodeMap();
  if (typeof perfRoutePrepareForRender === 'function') {
    perfRoutePrepareForRender('links');
  } else {
    linkGeomCache.clear();
    const labelRects = nodeLabelRects(nm);
    const rctx = buildRouteContext(nm, state.links);
    state.links.forEach(link => { const g = computeLinkGeom(link, nm, labelRects, rctx); if (g) linkGeomCache.set(link.id, g); });
  }
  state.links.forEach(link => {
    const g = linkGeomCache.get(link.id); if (!g) return;
    let pk = '';
    for (let i = 0; i < 8; i++) pk += `<circle class="pkt" r="${i % 3 === 0 ? 3 : 2.3}" style="display:none"></circle>`;
    const selected = state.selectedKind === 'link' && state.selectedId === link.id;
    const live = (typeof linkTrafficLive === 'function') ? linkTrafficLive(link) : selected;
    const html = `<g class="link-group ${[selected ? 'selected' : '', live ? 'traffic-live' : ''].filter(Boolean).join(' ')}" data-id="${esc(link.id)}">
      <path class="link-hit" d="${g.path}"></path>
      <path class="link-base" d="${g.path}"></path>
      <path class="link-flow" d="${g.path}"></path>
      <g class="link-particles">${pk}</g>
      <g class="link-label" transform="translate(${g.mid.x.toFixed(1)},${g.mid.y.toFixed(1)})">
        <rect class="link-label-bg" x="-52" y="-11" width="104" height="22" rx="11"></rect>
        <text class="link-label-text" text-anchor="middle" dy="3.3">--</text>
      </g>
    </g>`;
    root.insertAdjacentHTML('beforeend', html);
    const el = root.lastElementChild;
    el._packets = Array.from(el.querySelectorAll('.pkt'));
    el._paths = Array.from(el.querySelectorAll('.link-hit,.link-base,.link-flow'));
    el._label = el.querySelector('.link-label');
    el._textEl = el.querySelector('.link-label-text');
    el._bg = el.querySelector('.link-label-bg');
    el._routePath = g.path;
    el._routeMid = g.mid.x.toFixed(1) + ',' + g.mid.y.toFixed(1);
    linkEls.set(link.id, el);
  });
  applyLinkMetricsDOM();
  ensureLinksFrame(false);
  if (typeof perfScheduleFullRouteUpgrade === 'function') perfScheduleFullRouteUpgrade('renderLinks');
}
function applyLinkGeometryToEl(el, g) {
  if (!el || !g) return false;
  const midKey = g.mid.x.toFixed(1) + ',' + g.mid.y.toFixed(1);
  if (el._routePath === g.path && el._routeMid === midKey) return false;
  if (!el._paths) el._paths = Array.from(el.querySelectorAll('.link-hit,.link-base,.link-flow'));
  for (const p of el._paths) p.setAttribute('d', g.path);
  if (!el._label) el._label = el.querySelector('.link-label');
  if (el._label) el._label.setAttribute('transform', 'translate(' + g.mid.x.toFixed(1) + ',' + g.mid.y.toFixed(1) + ')');
  el._routePath = g.path; el._routeMid = midKey;
  el._dragPath = ''; el._dragMidKey = '';
  return true;
}
/* 拖拽期间轻量写回：只更新可见的 .link-base 与标签位置；.link-hit/.link-flow 在松手后的完整路由中统一补齐 */
function applyLinkGeometryForDrag(el, g) {
  if (!el || !g) return false;
  let changed = false;
  if (el._dragPath !== g.path) {
    if (!el._basePath) el._basePath = el.querySelector('.link-base');
    if (el._basePath) el._basePath.setAttribute('d', g.path);
    el._dragPath = g.path;
    changed = true;
  }
  const midKey = g.mid.x.toFixed(1) + ',' + g.mid.y.toFixed(1);
  if (el._dragMidKey !== midKey) {
    if (!el._label) el._label = el.querySelector('.link-label');
    if (el._label) el._label.setAttribute('transform', 'translate(' + g.mid.x.toFixed(1) + ',' + g.mid.y.toFixed(1) + ')');
    el._dragMidKey = midKey;
    changed = true;
  }
  return changed;
}
function updateAllLinkGeometry() {
  const nm = nodeMap();
  if (typeof perfRouteEnsureAndApply === 'function') {
    perfRouteEnsureAndApply({ reason: 'updateAll', scheduleFull: true });
    return;
  }
  const labelRects = nodeLabelRects(nm);
  const rctx = buildRouteContext(nm, state.links);
  state.links.forEach(link => {
    const el = linkEls.get(link.id); if (!el) return;
    const g = computeLinkGeom(link, nm, labelRects, rctx);
    if (!g) { linkGeomCache.delete(link.id); return; }
    linkGeomCache.set(link.id, g);
    applyLinkGeometryToEl(el, g);
  });
}
/* 拖拽节点：走 fast/lite 纯路由（跳过受阻链路的昂贵搜索），只把发生变化的路径写回 DOM；
   松手后由 perfScheduleFullRouteUpgrade() 在 Worker 后台补齐完整低弯避障结果 */
function updateLinksForNode(nodeId) {
  if (!nodeId) return;
  if (typeof perfRouteComputeForDrag === 'function') {
    perfRouteComputeForDrag();
    ensureLinksFrame(false);
    return;
  }
  const nm = nodeMap();
  const labelRects = nodeLabelRects(nm);
  for (const link of state.links) {
    if (link.from !== nodeId && link.to !== nodeId) continue;
    const el = linkEls.get(link.id); if (!el) continue;
    const g = computeLinkGeom(link, nm, labelRects);
    if (!g) continue;
    linkGeomCache.set(link.id, g);
    applyLinkGeometryToEl(el, g);
  }
  ensureLinksFrame(false);
}
/* ---------- 链路 SVG 视口框 ----------
   旧版把 <svg> 做成 1×1 并依赖 overflow:visible 承载整张图的曲线路径，在 Android WebView
   的合成层里容易出现 SVG 层栅格/偏移不同步（节点被平移或缩放后链路仍停在旧位置）。
   这里改为让 SVG 拥有一个跟随视口/链路包围盒的真实尺寸框，内部 <g> 用 translate 抵消原点，
   路径坐标仍保持世界坐标不变；每次视图变化按需扩展框，确保 WebView 必定重绘。 */
let linksFrame = { x: 0, y: 0, w: 0, h: 0 };
let linksFrameJitter = 0;
function linksGeomBBox() {
  if (typeof linkGeomCache === 'undefined' || !linkGeomCache.size) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y, pad) => { x0 = Math.min(x0, x - pad); y0 = Math.min(y0, y - pad); x1 = Math.max(x1, x + pad); y1 = Math.max(y1, y + pad); };
  linkGeomCache.forEach(g => {
    if (!g) return;
    add(g.a.x, g.a.y, 8); add(g.b.x, g.b.y, 8);
    add(g.c1.x, g.c1.y, 8); add(g.c2.x, g.c2.y, 8);
    if (g.pts) for (let i = 0; i < g.pts.length; i++) add(g.pts[i].x, g.pts[i].y, 8);
    if (g.mid) add(g.mid.x, g.mid.y, 72);
  });
  if (!isFinite(x0)) return null;
  /* 采样曲线，避免凸包外的控制点导致框估算过窄 */
  return { x0: x0 - 80, y0: y0 - 60, x1: x1 + 80, y1: y1 + 60 };
}
function ensureLinksFrame(force) {
  const svg = $('#linksSvg'), root = $('#linksRoot'), c = $('#canvas');
  if (!svg || !root || !c || typeof state === 'undefined' || !state.view) return;
  const cw = c.clientWidth || 360, ch = c.clientHeight || 720;
  const z = state.view.zoom || 1;
  const vx0 = -state.view.panX / z, vy0 = -state.view.panY / z;
  const vx1 = (cw - state.view.panX) / z, vy1 = (ch - state.view.panY) / z;
  const vw = Math.max(1, vx1 - vx0), vh = Math.max(1, vy1 - vy0);
  let x0 = vx0 - vw * 0.45 - 220, y0 = vy0 - vh * 0.45 - 220;
  let x1 = vx1 + vw * 0.45 + 220, y1 = vy1 + vh * 0.45 + 220;
  const bb = linksGeomBBox();
  if (bb) { x0 = Math.min(x0, bb.x0); y0 = Math.min(y0, bb.y0); x1 = Math.max(x1, bb.x1); y1 = Math.max(y1, bb.y1); }
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  let w = Math.max(1, Math.ceil(x1 - x0)), h = Math.max(1, Math.ceil(y1 - y0));
  if (!force && linksFrame.w > 0 &&
      linksFrame.x <= x0 + 96 && linksFrame.y <= y0 + 96 &&
      linksFrame.x + linksFrame.w >= x0 + w - 96 && linksFrame.y + linksFrame.h >= y0 + h - 96) return;
  /* 手势结束后强制触发一次 SVG 图层重栅格（0.02px 抖动由内部 <g> 抵消，视觉零位移） */
  if (force) { linksFrameJitter = linksFrameJitter ? 0 : 0.02; x0 += linksFrameJitter; w = Math.max(1, Math.ceil(x1 - x0)); }
  linksFrame = { x: x0, y: y0, w, h };
  svg.style.left = x0 + 'px'; svg.style.top = y0 + 'px';
  svg.style.width = w + 'px'; svg.style.height = h + 'px';
  root.setAttribute('transform', 'translate(' + (-x0) + ' ' + (-y0) + ')');
}
function resyncCanvasGeometry(syncDom) {
  if (syncDom) {
    state.nodes.forEach(n => {
      const el = nodeEls.get(n.id); if (!el) return;
      if (typeof nodeDrag !== 'undefined' && nodeDrag && nodeDrag.id === n.id) return;
      el.style.left = (n.x - 66).toFixed(1) + 'px';
      el.style.top = (n.y - 37).toFixed(1) + 'px';
      el.style.transform = '';
    });
  }
  updateAllLinkGeometry();
  ensureLinksFrame(true);
}
function linkColor(sim) {
  if (!sim || sim.down) return '#64748b';
  if (sim.malicious || sim.util >= 0.88) return '#fb7185';
  if (sim.util >= 0.72) return '#fbbf24';
  if (sim.util >= 0.4) return '#38bdf8';
  return '#2dd4bf';
}
function estimateLinkLabelWidth(label) {
  /* 离线估算等宽标签宽度，替代每帧 getComputedTextLength 强制布局 */
  let w = 0;
  for (let i = 0; i < label.length; i++) {
    const ch = label.charCodeAt(i);
    w += (ch > 0x2e80 ? 9.4 : 5.75);
  }
  return w;
}
/* ---------- 流量呈现聚焦规则（v1.3.4）----------
   默认所有链路只画静态基线（中性灰、统一细线、无标签/无动效）；
   只有“聚焦节点”的相邻链路，或当前在右侧展开详情的选中链路，才显示流量细节（协议/速率/利用率）
   与动态特效（流动虚线 + 沿曲线运动的流量粒子）。 */
function linkTrafficLive(link) {
  if (!link) return false;
  if (state.focusNodeId && (link.from === state.focusNodeId || link.to === state.focusNodeId)) return true;
  return state.selectedKind === 'link' && state.selectedId === link.id;
}
function syncLinkParticles(g, sim, live) {
  const parts = g._packets || (g._packets = g.querySelectorAll ? Array.from(g.querySelectorAll('.pkt')) : []);
  if (!parts.length) return;
  const n = (live && sim && !sim.down) ? Math.min(parts.length, sim.count || 0) : 0;
  if (g._pktN === n) return;
  g._pktN = n;
  for (let i = 0; i < parts.length; i++) parts[i].style.display = i < n ? '' : 'none';
}
function syncTrafficFocusUI() {
  const c = $('#canvas'); if (c) c.classList.toggle('traffic-focus', !!state.focusNodeId);
  applyLinkMetricsDOM();
  if (typeof perfApplyCull === 'function') perfApplyCull();
}
function applyLinkMetricToEl(g, link, sim) {
  if (!g || !link) return;
  sim = sim || { flow: 0, util: 0, down: true, malicious: false };
  const live = linkTrafficLive(link);
  if (g._live !== live) { g._live = live; g.classList.toggle('traffic-live', live); }
  syncLinkParticles(g, sim, live);
  const canvasEl = $('#canvas');
  const lodLow = !!(g._lite && canvasEl && canvasEl.classList.contains('lod-low'));
  const color = live ? linkColor(sim) : (state.theme === 'light' ? '#8494a8' : '#64748b');
  if (g._color !== color) { g.style.color = color; g._color = color; }
  /* 密集概览（LOD）：链路宽度走 CSS 统一值，不逐 tick 改 294 个 --sw，避免整层 SVG 反复重绘 */
  if (!lodLow) {
    const swNum = live ? (1.45 + Math.min(1, sim.util || 0) * 2.15) : 1.7;
    const sw = (Math.round(swNum * 4) / 4).toFixed(2) + 'px';
    if (g._sw !== sw) { g.style.setProperty('--sw', sw); g._sw = sw; }
  }
  /* 精简链路没有流动虚线，不写无用的 --flow-dur */
  if (!g._lite) {
    const fd = Math.max(0.38, 1.75 - (sim.util || 0) * 1.25).toFixed(2) + 's';
    if (g._fd !== fd) { g.style.setProperty('--flow-dur', fd); g._fd = fd; }
  }
  if (g._down !== !!sim.down) { g._down = !!sim.down; g.classList.toggle('down', !!sim.down); }
  if (g._mal !== !!sim.malicious) { g._mal = !!sim.malicious; g.classList.toggle('malicious', !!sim.malicious); }
  const hot = !sim.down && sim.util >= 0.86;
  if (g._hot !== hot) { g._hot = hot; g.classList.toggle('hot', hot); }
  /* 未聚焦/未选中链路不渲染标签文本与宽度（标签默认隐藏），聚焦时 syncTrafficFocusUI 会立即补刷 */
  if (lodLow || !live) return;
  const textEl = g._textEl || (g._textEl = g.querySelector('.link-label-text'));
  const bg = g._bg || (g._bg = g.querySelector('.link-label-bg'));
  if (!textEl || !bg) return;
  const label = sim.down
    ? `${link.protocol} · 中断`
    : `${sim.malicious ? '! ' : ''}${link.protocol} · ${fmtRate(sim.flow || 0)} · ${Math.round(Math.min(1, sim.util || 0) * 100)}%`;
  if (textEl.textContent !== label) textEl.textContent = label;
  const w = clamp(estimateLinkLabelWidth(label) + 22, 62, 196);
  const wStr = w.toFixed(1);
  if (g._lw === wStr) return;
  g._lw = wStr;
  bg.setAttribute('x', (-w / 2).toFixed(1)); bg.setAttribute('width', wStr);
}
function applyLinkMetricsDOM() {
  const sims = state._linkSim || {};
  state.links.forEach(link => {
    const g = linkEls.get(link.id); if (!g) return;
    if (g._culled) return; /* 视口外裁剪的链路等重新进入视口时会由裁剪逻辑补刷 */
    applyLinkMetricToEl(g, link, sims[link.id]);
  });
}

/* ---------- 选中与工具状态 ---------- */
function syncSelectionClasses() {
  /* .selected = 当前聚焦的节点（单点聚焦即高亮；再次点击同一图标才展开右侧详情） */
  nodeEls.forEach((el, id) => el.classList.toggle('selected', state.focusNodeId === id));
  linkEls.forEach((g, id) => {
    const on = state.selectedKind === 'link' && state.selectedId === id;
    g.classList.toggle('selected', on);
    if (on && g.parentNode) g.parentNode.appendChild(g);
  });
  if (typeof syncZoneSelection === 'function') syncZoneSelection();
  const del = $('#deleteSelBtn'); if (del) del.disabled = !(state.selectedKind || state.focusNodeId);
  syncTrafficFocusUI();
}
function syncNodeLinkSource() { nodeEls.forEach((el, id) => el.classList.toggle('link-source', state.linkSource === id)); }
function updateLinkHint() {
  const el = $('#linkHint'); if (!el) return;
  if (state.tool !== 'link') { el.hidden = true; return; }
  let txt = '连线模式：依次点击起点与目标（可连续连线）';
  if (state.linkSource) { const n = findNode(state.linkSource); txt = `已选起点「${esc(n ? n.name : '')}」，点击目标节点即可连线`; }
  el.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/><path d="M9 12h6"/></svg><span>${txt}</span><span class="kbd">Esc 退出</span>`;
  el.hidden = false;
}
function isStraightRoute() { return state.routeMode === 'straight'; }
function syncStraightModeUI() {
  const b = $('#straightModeBtn'); if (!b) return;
  const on = isStraightRoute();
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', String(on));
}
function toggleStraightRoute() { setStraightRoute(!isStraightRoute()); }
function setStraightRoute(enabled) {
  const next = enabled ? 'straight' : 'curve';
  if ((isStraightRoute() ? 'straight' : 'curve') === next) { syncStraightModeUI(); return; }
  state.routeMode = next;
  if (typeof perfState !== 'undefined' && perfState) {
    perfState.routeSig = ''; perfState.routeQuality = ''; perfState.routeGeoms = null;
    if (perfState.routePendingSig) { perfState.routeToken = (perfState.routeToken || 0) + 1; perfState.routePendingSig = ''; }
  }
  if (typeof linkGeomCache !== 'undefined') linkGeomCache.clear();
  syncStraightModeUI();
  renderLinks(); syncSelectionClasses(); ensureLinksFrame(true);
  if (typeof applyLinkMetricsDOM === 'function') applyLinkMetricsDOM();
  if (typeof renderInspector === 'function') renderInspector();
  persistSoon();
  toast(next === 'straight' ? '已切换为直线走线：横 / 竖 / 45° 斜线' : '已恢复曲线走线', 'info', 2000);
}
function syncToolUI() {
  $$('#canvasTools [data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === state.tool));
  const c = $('#canvas'); if (c) c.classList.toggle('tool-link', state.tool === 'link');
  syncStraightModeUI();
  syncNodeLinkSource(); updateLinkHint();
}
function setTool(tool) {
  tool = tool === 'link' ? 'link' : 'select';
  if (state.tool === tool) {
    if (tool === 'link') {
      state.linkSource = null; syncToolUI();
      if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
    }
    return;
  }
  state.tool = tool; state.linkSource = null;
  /* 进入连线模式时收起已选中的详情面板与聚焦节点，避免连完线看起来像被自动展开 */
  if (tool === 'link' && (state.selectedKind || state.focusNodeId)) clearSelection();
  syncToolUI();
  if (tool === 'link' && typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
}
function cancelLinkSource() { state.linkSource = null; syncNodeLinkSource(); updateLinkHint(); }
/* 单点聚焦图标：仅高亮该节点并让相邻链路显示流量详情/动效，右侧回到监控总览（移动端收起抽屉） */
function focusNode(id) {
  const node = findNode(id); if (!node) return;
  state.focusNodeId = id;
  state.selectedKind = null; state.selectedId = null;
  state.mobileInspectorOpen = false; state.mobileLibraryOpen = false;
  closeProjectMenu(); syncSelectionClasses(); syncDrawers(); renderInspector();
}
/* 再点同一个已聚焦图标：展开右侧节点详情（桌面端常驻检查器 / 移动端抽屉） */
function selectNode(id) {
  const node = findNode(id); if (!node) return;
  state.focusNodeId = id;
  state.selectedKind = 'node'; state.selectedId = id; state.nodeTab = state._lastNodeTab || 'props';
  state.mobileInspectorOpen = true; state.mobileLibraryOpen = false;
  closeProjectMenu(); syncSelectionClasses(); syncDrawers(); renderInspector();
}
function selectLink(id) {
  const link = findLink(id); if (!link) return;
  state.focusNodeId = null;
  state.selectedKind = 'link'; state.selectedId = id;
  state.mobileInspectorOpen = true; state.mobileLibraryOpen = false;
  closeProjectMenu(); syncSelectionClasses(); syncDrawers(); renderInspector();
}
function clearSelection() {
  state.selectedKind = null; state.selectedId = null; state.focusNodeId = null; state.mobileInspectorOpen = false;
  syncSelectionClasses(); syncDrawers(); renderInspector();
}
function switchNodeTab(tab) {
  if (!['props', 'traffic', 'vuln'].includes(tab)) return;
  state.nodeTab = tab; state._lastNodeTab = tab; renderInspector();
}
/* 创建链路公共入口：不切换工具、不自动选中链路、不打开详情 */
function createLinkBetween(a, b) {
  if (!a || !b || a.id === b.id) return { ok: false, reason: 'self' };
  if (state.links.some(l => (l.from === a.id && l.to === b.id) || (l.from === b.id && l.to === a.id))) {
    toast('这两个节点之间已经存在一条链路', 'warn'); return { ok: false, reason: 'duplicate' };
  }
  const link = normalizeLink({ id: uid('l'), from: a.id, to: b.id, name: `${a.name} ↔ ${b.name}`, protocol: 'TCP', bandwidth: 1000, baseTraffic: 160, latency: 2 });
  state.links.push(link);
  if (!(typeof perfAddLink === 'function' && perfAddLink(link))) renderLinks();
  primeHistory(); tick(); persistSoon();
  return { ok: true, link };
}
function handleLinkModeClick(id) {
  if (!state.linkSource) {
    state.linkSource = id; syncNodeLinkSource(); updateLinkHint();
    const n = findNode(id); toast(`连线起点：${n.name}，请点击目标节点`, 'info', 1500);
    return;
  }
  if (state.linkSource === id) { cancelLinkSource(); return; }
  const a = findNode(state.linkSource), b = findNode(id);
  if (!a || !b) { cancelLinkSource(); return; }
  const res = createLinkBetween(a, b);
  /* 连线模式持久化：连完不退出连线模式，也不自动选中新链路 / 展开右侧详情 */
  state.linkSource = null;
  state.tool = 'link';
  syncToolUI();
  if (res.ok) toast(`已创建链路：${a.name} ↔ ${b.name}（继续点击可连下一条）`, 'success', 1800);
}

/* ---------- 删除 ---------- */
async function deleteNode(id) {
  const node = findNode(id); if (!node) return;
  const rel = state.links.filter(l => l.from === id || l.to === id);
  const pocs = node.findings.flatMap(f => (f.pocs || []).map(p => p.id));
  const ok = await confirmDialog({
    title: '删除节点',
    message: `将删除节点「${node.name}」及其关联的 ${rel.length} 条链路。`,
    warn: node.findings.length ? `该节点包含 ${node.findings.length} 条漏洞记录和 ${pocs.length} 个 PoC 附件，删除后不可恢复，相关报告内容也会同步移除。` : '',
    okText: '删除节点', danger: true
  });
  if (!ok) return;
  state.nodes = state.nodes.filter(n => n.id !== id);
  state.links = state.links.filter(l => l.from !== id && l.to !== id);
  if (state.simulation.attackTarget === id) state.simulation.attackTarget = null;
  if (state.simulation.failedLinkId && !findLink(state.simulation.failedLinkId)) state.simulation.failedLinkId = null;
  if (state.focusNodeId === id) state.focusNodeId = null;
  if (state.selectedKind === 'node' && state.selectedId === id) { state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false; }
  renderNodes(); renderLinks(); syncSelectionClasses(); syncDrawers();
  if (typeof renderZones === 'function') renderZones();
  primeHistory(); tick(); renderInspector(); persistSoon();
  pocs.forEach(pid => deleteFileBlob(pid));
  toast(`节点「${node.name}」已删除`, 'success');
}
async function deleteLink(id) {
  const link = findLink(id); if (!link) return;
  const a = findNode(link.from), b = findNode(link.to);
  const ok = await confirmDialog({ title: '删除链路', message: `将移除「${a ? a.name : '?'} ↔ ${b ? b.name : '?'}」之间的链路。`, warn: '链路删除后，流量仿真会立即重新计算。', okText: '删除链路', danger: true });
  if (!ok) return;
  state.links = state.links.filter(l => l.id !== id);
  if (state.simulation.failedLinkId === id) state.simulation.failedLinkId = null;
  if (state.selectedKind === 'link' && state.selectedId === id) { state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false; }
  if (!(typeof perfRemoveLink === 'function' && perfRemoveLink(id))) renderLinks();
  syncSelectionClasses(); syncDrawers();
  primeHistory(); tick(); renderInspector(); persistSoon();
  toast('链路已删除', 'success');
}
function deleteSelection() {
  if (state.selectedKind === 'node' && state.selectedId) return deleteNode(state.selectedId);
  if (state.selectedKind === 'link' && state.selectedId) return deleteLink(state.selectedId);
  if (state.selectedKind === 'zone' && state.selectedId && typeof deleteZone === 'function') return deleteZone(state.selectedId);
  if (state.focusNodeId && findNode(state.focusNodeId)) return deleteNode(state.focusNodeId);
  toast('请先选中一个节点、链路或分区', 'info', 1500);
}

/* ---------- 画布交互：拖拽节点、长按拖拽连线、平移、双指缩放 ---------- */
let nodeDrag = null;
let panState = null;
let lpState = null;
const LP_LINK_DELAY = 420;
const pointers = new Map();

/* 长按节点并拖拽引出连线：草稿线画在 #canvas 层的整幅屏幕坐标 SVG 里，目标节点高亮，松开即建链 */
function lpEnsureLayer() {
  const canvas = $('#canvas'); if (!canvas) return null;
  let svg = document.getElementById('linkDraftSvg');
  if (svg && svg.parentNode !== canvas) { svg.remove(); svg = null; }
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('id', 'linkDraftSvg');
    svg.setAttribute('class', 'link-draft-layer');
    svg.setAttribute('aria-hidden', 'true');
    canvas.appendChild(svg);
  }
  return svg;
}
function lpClientToWorld(clientX, clientY) {
  const c = $('#canvas'); const r = c ? c.getBoundingClientRect() : { left: 0, top: 0 };
  const z = state.view.zoom || 1;
  return { x: (clientX - r.left - state.view.panX) / z, y: (clientY - r.top - state.view.panY) / z };
}
/* v1.3.4：草稿层改用 #canvas 的整幅屏幕坐标覆盖层（100%×100%），不再放进带 translate3d/scale
   的 #world，也不用 1×1 + overflow:visible；绘制时把世界坐标换算成画布内屏幕坐标
   （x*zoom + panX），从根上避免 Android WebView 合成层把草稿线栅格到图标左侧/旧位置。 */
function lpDrawDraft(wx, wy) {
  if (!lpState) return;
  const svg = lpEnsureLayer(); if (!svg) return;
  if (!lpState.path || lpState.path.parentNode !== svg) {
    svg.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    const path = document.createElementNS(ns, 'path'); path.setAttribute('class', 'link-draft-line');
    const end = document.createElementNS(ns, 'circle'); end.setAttribute('class', 'link-draft-end'); end.setAttribute('r', '5');
    svg.appendChild(path); svg.appendChild(end);
    lpState.path = path; lpState.end = end;
  }
  lpState.lastW = { x: wx, y: wy };
  const n = findNode(lpState.id); if (!n) return;
  const dx = wx - n.x, dy = wy - n.y, d = Math.hypot(dx, dy) || 1;
  const card = nodeCardRect(n);
  const anchor = nodeOrbAnchor(n, wx, wy, 0.8);
  let sx = anchor.x, sy = anchor.y;
  const mx = (sx + wx) / 2, my = (sy + wy) / 2;
  const bend = Math.min(38, d * 0.08);
  let cx = mx - (dy / d) * bend, cy = my + (dx / d) * bend;
  if (segHitsRect({ x: sx, y: sy }, { x: wx, y: wy }, card, 2)) {
    /* 向下拖到名称卡片后面时，从图标侧边绕出，始终连在图标上 */
    const side = dx >= 0 ? 1 : -1;
    const sideA = nodeOrbSideAnchor(n, side, 0.8);
    sx = sideA.x; sy = sideA.y;
    cx = sx + side * 90; cy = Math.min(wy, n.y + 20);
  }
  const z = state.view.zoom || 1, px = state.view.panX, py = state.view.panY;
  const sxS = sx * z + px, syS = sy * z + py;
  const cxS = cx * z + px, cyS = cy * z + py;
  const wSX = wx * z + px, wSY = wy * z + py;
  lpState.path.setAttribute('d', `M ${sxS.toFixed(1)} ${syS.toFixed(1)} Q ${cxS.toFixed(1)} ${cyS.toFixed(1)}, ${wSX.toFixed(1)} ${wSY.toFixed(1)}`);
  lpState.end.setAttribute('cx', wSX.toFixed(1)); lpState.end.setAttribute('cy', wSY.toFixed(1));
}
/* 草稿进行中若视图发生变化（如双指缩放），按最后的世界坐标重绘草稿线 */
function lpRedrawDraft() {
  if (typeof lpState === 'undefined' || !lpState || !lpState.lastW) return;
  lpDrawDraft(lpState.lastW.x, lpState.lastW.y);
}
function lpBegin(d) {
  if (!d || nodeDrag !== d || d.moved || !d.el) return;
  const node = findNode(d.id); if (!node) return;
  d.lpTimer = 0; d.lp = true;
  /* 长按进入拖拽连线时取消按下瞬间产生的聚焦/选中，避免手势结束后停留/弹出详情 */
  if (state.selectedKind || state.focusNodeId) clearSelection();
  d.el.classList.add('link-source');
  lpState = { id: node.id, pointerId: d.pointerId, sourceEl: d.el, targetId: null, targetEl: null, path: null, end: null, lastW: null };
  lpDrawDraft(node.x + 42, node.y);
  if (navigator && typeof navigator.vibrate === 'function') { try { navigator.vibrate(12); } catch (e) {} }
  if (typeof perfApplyCull === 'function') perfApplyCull();
  toast('拖到目标节点松开即可连线（松开空白取消）', 'info', 1500);
}
function lpUpdate(e) {
  if (!lpState) return;
  const w = lpClientToWorld(e.clientX, e.clientY);
  lpDrawDraft(w.x, w.y);
  let targetEl = null;
  try {
    const under = document.elementFromPoint(e.clientX, e.clientY);
    targetEl = under && under.closest ? under.closest('.node') : null;
  } catch (err) {}
  if (targetEl && (targetEl === lpState.sourceEl || targetEl.dataset.id === lpState.id)) targetEl = null;
  if (targetEl !== lpState.targetEl) {
    if (lpState.targetEl) lpState.targetEl.classList.remove('link-source');
    if (targetEl) targetEl.classList.add('link-source');
    lpState.targetEl = targetEl;
    lpState.targetId = targetEl ? targetEl.dataset.id : null;
  }
}
function lpClearDraft() {
  const svg = document.getElementById('linkDraftSvg');
  if (svg) svg.innerHTML = '';
  if (lpState && lpState.targetEl) lpState.targetEl.classList.remove('link-source');
  lpState = null;
  if (typeof syncNodeLinkSource === 'function') syncNodeLinkSource();
}
function lpFinish(d, e, cancelled) {
  const node = findNode(d.id);
  let target = null;
  if (!cancelled && lpState) {
    if (lpState.targetId) target = findNode(lpState.targetId);
    if (!target && e && typeof e.clientX === 'number') {
      try {
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const nEl = under && under.closest ? under.closest('.node') : null;
        if (nEl && nEl.dataset.id !== d.id) target = findNode(nEl.dataset.id);
      } catch (err) {}
    }
  }
  if (d.el) d.el.classList.remove('dragging', 'link-source');
  lpClearDraft();
  if (cancelled || !node || !target || target.id === node.id) return;
  const res = createLinkBetween(node, target);
  if (res.ok) toast(`已创建链路：${node.name} ↔ ${target.name}`, 'success', 1800);
}

function onNodePointerDown(e) {
  const el = e.target.closest('.node'); if (!el) return;
  const node = findNode(el.dataset.id); if (!node) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.stopPropagation();
  if (state.tool === 'link') { e.preventDefault(); handleLinkModeClick(node.id); return; }
  const mobile = isMobileLayout();
  /* 单击未聚焦的节点：只聚焦图标（高亮 + 相邻链路流量细节），不展开详情；已聚焦后再点才展开。
     聚焦延迟到 pointerup（未拖动时）执行：避免按下瞬间就触发大范围聚焦重绘拖慢拖拽/长按，也避免拖别的节点时误切换聚焦。 */
  const wasFocused = state.focusNodeId === node.id;
  nodeDrag = { id: node.id, el, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false, mobile, wasFocused, raf: 0, lp: false, lpTimer: 0 };
  try { el.setPointerCapture(e.pointerId); } catch (err) {}
  /* 按住 420ms 不动 → 进入拖拽引出连线；在这之前移动则按普通拖拽移动节点处理 */
  nodeDrag.lpTimer = setTimeout(() => { if (nodeDrag) lpBegin(nodeDrag); }, LP_LINK_DELAY);
  e.preventDefault();
}
function onNodePointerMove(e) {
  if (!nodeDrag || e.pointerId !== nodeDrag.pointerId) return;
  if (nodeDrag.lp) { e.preventDefault(); lpUpdate(e); return; }
  const dx = (e.clientX - nodeDrag.sx) / state.view.zoom, dy = (e.clientY - nodeDrag.sy) / state.view.zoom;
  if (!nodeDrag.moved && Math.hypot(dx, dy) < 4 / Math.max(0.5, state.view.zoom)) return;
  if (!nodeDrag.moved) {
    nodeDrag.moved = true;
    if (nodeDrag.lpTimer) { clearTimeout(nodeDrag.lpTimer); nodeDrag.lpTimer = 0; }
    nodeDrag.el.classList.add('dragging');
    beginCanvasInteraction();
  }
  const node = findNode(nodeDrag.id); if (!node) return;
  node.x = nodeDrag.ox + dx; node.y = nodeDrag.oy + dy;
  /* 拖拽期间只写合成层位移，松手后一次性落到 left/top，避免每帧触发布局 */
  nodeDrag.el.style.transform = `translate3d(${(node.x - nodeDrag.ox).toFixed(1)}px, ${(node.y - nodeDrag.oy).toFixed(1)}px, 0)`;
  if (!nodeDrag.raf) {
    const d = nodeDrag;
    d.raf = requestAnimationFrame(() => { d.raf = 0; updateLinksForNode(d.id); });
  }
}
function onNodePointerUp(e, cancelled) {
  if (!nodeDrag || (e && e.pointerId !== nodeDrag.pointerId)) return;
  const d = nodeDrag; nodeDrag = null;
  if (d.lpTimer) { clearTimeout(d.lpTimer); d.lpTimer = 0; }
  if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
  try { d.el.releasePointerCapture(d.pointerId); } catch (err) {}
  if (d.lp) { lpFinish(d, e, !!cancelled); return; }
  d.el.classList.remove('dragging');
  if (d.moved) {
    const node = findNode(d.id);
    if (node) {
      d.el.style.left = (node.x - 66).toFixed(1) + 'px';
      d.el.style.top = (node.y - 37).toFixed(1) + 'px';
    }
    d.el.style.transform = '';
    updateLinksForNode(d.id);
    /* 松手时把 fast 几何同步补齐到 link-hit / link-flow，避免指针对准旧命中路径；随后 Worker 后台再升级完整低弯结果 */
    if (typeof perfRouteApplyToDom === 'function') perfRouteApplyToDom();
    ensureLinksFrame(false);
    if (typeof perfScheduleFullRouteUpgrade === 'function') perfScheduleFullRouteUpgrade('dragEnd');
    endCanvasInteraction();
    if (typeof syncZoneCounts === 'function') syncZoneCounts();
    applyLinkMetricsDOM(); persistSoon();
    if (d.mobile) { const n = findNode(d.id); if (n) toast(`已移动「${n.name}」`, 'success', 1300); }
  } else {
    d.el.style.transform = '';
    /* 点击已聚焦的同一个图标 → 展开右侧详情栏；首次点击/轻触则只聚焦图标 */
    if (d.wasFocused) selectNode(d.id);
    else focusNode(d.id);
  }
}

function canvasPointFromEvent(e) { const r = $('#canvas').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function onCanvasPointerDown(e) {
  if (e.target.closest('.node,.zone,.link-group,.canvas-tools,.kpi-strip,.zoom-dock,.mobile-dock,.empty-state .es-card,.link-mode-hint,.drawer-backdrop')) return;
  if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
  const c = $('#canvas');
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { c.setPointerCapture(e.pointerId); } catch (err) {}
  if (pointers.size === 1) {
    const rect = c.getBoundingClientRect();
    panState = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, panX: state.view.panX, panY: state.view.panY, moved: false, pinch: false, rect, interacted: false };
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const rect = c.getBoundingClientRect();
    const local = { x: mid.x - rect.left, y: mid.y - rect.top };
    panState = { pinch: true, dist, zoom: state.view.zoom, panX: state.view.panX, panY: state.view.panY, local, moved: true, rect, interacted: true };
    c.classList.add('panning');
    beginCanvasInteraction();
  }
  e.preventDefault();
}
function onCanvasPointerMove(e) {
  if (!panState) return;
  if (panState.pinch) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size < 2) return;
    const pts = [...pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const local = { x: mid.x - panState.rect.left, y: mid.y - panState.rect.top };
    const z1 = clamp(panState.zoom * (dist / panState.dist), 0.3, 2.3);
    const wx = (panState.local.x - panState.panX) / panState.zoom, wy = (panState.local.y - panState.panY) / panState.zoom;
    state.view.zoom = z1; state.view.panX = local.x - wx * z1; state.view.panY = local.y - wy * z1;
    applyTransform();
    return;
  }
  if (e.pointerId !== panState.pointerId) return;
  const dx = e.clientX - panState.sx, dy = e.clientY - panState.sy;
  if (!panState.moved && Math.hypot(dx, dy) > 4) {
    panState.moved = true;
    $('#canvas').classList.add('panning');
    if (!panState.interacted) { panState.interacted = true; beginCanvasInteraction(); }
  }
  if (!panState.moved) return;
  state.view.panX = panState.panX + dx; state.view.panY = panState.panY + dy;
  applyTransform();
}
function onCanvasPointerUp(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (!panState) return;
  if (panState.pinch) {
    if (pointers.size === 0) {
      const d = panState; panState = null;
      $('#canvas').classList.remove('panning');
      if (d.interacted) endCanvasInteraction();
      persistSoon();
      if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
    } else if (pointers.size === 1) {
      const p = [...pointers.entries()][0];
      panState = { pointerId: p[0], sx: p[1].x, sy: p[1].y, panX: state.view.panX, panY: state.view.panY, moved: true, pinch: false, rect: panState.rect, interacted: panState.interacted };
    }
    return;
  }
  if (e.pointerId !== panState.pointerId) return;
  const d = panState; panState = null;
  $('#canvas').classList.remove('panning');
  if (d.moved) {
    if (d.interacted) endCanvasInteraction();
    persistSoon();
    if (typeof resyncCanvasGeometry === 'function') resyncCanvasGeometry(true);
    return;
  }
  if (state.tool === 'link' && state.linkSource) { cancelLinkSource(); return; }
  if (state.selectedKind || state.focusNodeId) clearSelection();
}

/* ---------- 画布事件绑定（在 init 中调用） ---------- */
function bindCanvasEvents() {
  const canvas = $('#canvas'), nodesLayer = $('#nodesLayer'), linksRoot = $('#linksRoot'), libGrid = $('#libGrid');
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerUp);
  canvas.addEventListener('pointercancel', onCanvasPointerUp);
  nodesLayer.addEventListener('pointerdown', onNodePointerDown);
  nodesLayer.addEventListener('pointermove', onNodePointerMove);
  nodesLayer.addEventListener('pointerup', e => onNodePointerUp(e, false));
  nodesLayer.addEventListener('pointercancel', e => onNodePointerUp(e, true));

  linksRoot.addEventListener('pointerdown', e => {
    const g = e.target.closest('.link-group'); if (!g) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.tool === 'link') return;
    e.stopPropagation(); e.preventDefault();
    selectLink(g.dataset.id);
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.008 : 0.0014));
    if (Math.abs(factor - 1) < 0.001) return;
    beginCanvasInteraction();
    zoomAt(e.clientX - r.left, e.clientY - r.top, factor, true);
    endCanvasInteraction();
  }, { passive: false });

  /* 从图标库拖入画布 */
  libGrid.addEventListener('dragstart', e => {
    const card = e.target.closest('.lib-card[data-lib-key]'); if (!card) return;
    libDragKey = card.dataset.libKey;
    try { e.dataTransfer.setData('application/x-cyril-lib', libDragKey); e.dataTransfer.setData('text/plain', libDragKey); e.dataTransfer.effectAllowed = 'copy'; } catch (err) {}
    card.classList.add('dragging');
  });
  libGrid.addEventListener('dragend', e => { const card = e.target.closest('.lib-card'); if (card) card.classList.remove('dragging'); libDragKey = null; document.body.classList.remove('lib-dragging'); });
  canvas.addEventListener('dragover', e => {
    if (!libDragKey) return;
    e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
    document.body.classList.add('lib-dragging');
  });
  canvas.addEventListener('dragleave', e => { if (e.target === canvas) document.body.classList.remove('lib-dragging'); });
  canvas.addEventListener('drop', e => {
    if (!libDragKey) return;
    e.preventDefault(); e.stopPropagation();
    let key = libDragKey; try { key = e.dataTransfer.getData('application/x-cyril-lib') || key; } catch (err) {}
    const pt = getWorldPointFromEvent(e);
    const node = addNodeFromKey(key, pt);
    libDragKey = null; document.body.classList.remove('lib-dragging');
    if (node) { /* addNodeFromKey 已提示 */ }
  });

  /* 图标库点击 */
  libGrid.addEventListener('click', e => {
    const del = e.target.closest('[data-del-icon]');
    if (del) { e.stopPropagation(); deleteCustomIcon(del.dataset.delIcon); return; }
    if (e.target.closest('[data-add-custom]')) { openCustomModal(); return; }
    const card = e.target.closest('.lib-card[data-lib-key]'); if (!card) return;
    addNodeFromKey(card.dataset.libKey);
  });

  /* 图标风格切换与白底图示动效预览 */
  const styleSwitch = $('#libStyleSwitch');
  if (styleSwitch) styleSwitch.addEventListener('click', e => {
    const b = e.target.closest('[data-lib-style]'); if (!b) return;
    setLibStyle(b.dataset.libStyle);
    toast(b.dataset.libStyle === 'classic' ? '已切换到白底经典图示，可预览静态终端与动态设备图标' : '已切换到暗色线框图标', 'info', 1800);
  });
  const motionSwitch = $('#libMotionSwitch');
  if (motionSwitch) motionSwitch.addEventListener('click', e => {
    const b = e.target.closest('[data-lib-motion]'); if (!b) return;
    setLibMotion(b.dataset.libMotion);
  });
  if (typeof bindZoneUI === 'function') bindZoneUI();

  /* 图标库搜索与分类 */
  const search = $('#libSearch');
  search.addEventListener('input', () => {
    state.libSearch = search.value;
    const cb = $('#clearSearchBtn'); if (cb) cb.hidden = !search.value;
    renderLibrary();
  });
  $('#clearSearchBtn').addEventListener('click', () => { search.value = ''; state.libSearch = ''; $('#clearSearchBtn').hidden = true; renderLibrary(); search.focus(); });
  $('#catTabs').addEventListener('click', e => {
    const b = e.target.closest('.cat-tab'); if (!b) return;
    state.libCategory = b.dataset.cat; syncCatTabs(); renderLibrary();
    const sc = $('#libScroll'); if (sc) sc.scrollTop = 0;
  });

  /* 画布工具 */
  $('#canvasTools').addEventListener('click', e => {
    const tb = e.target.closest('[data-tool]');
    if (tb) { setTool(tb.dataset.tool); return; }
    if (e.target.closest('#straightModeBtn')) { toggleStraightRoute(); return; }
    if (e.target.closest('#fitViewBtn')) { fitView(true); return; }
    if (e.target.closest('#deleteSelBtn')) { deleteSelection(); return; }
  });
  $('#zoomInBtn').addEventListener('click', () => zoomBy(1.18));
  $('#zoomOutBtn').addEventListener('click', () => zoomBy(1 / 1.18));
  $('#zoomValue').addEventListener('click', resetZoom100);
  $('#fitBtn2').addEventListener('click', () => fitView(true));

  /* 移动端按钮 */
  $('#mobileLibBtn').addEventListener('click', () => { state.mobileLibraryOpen = !state.mobileLibraryOpen; if (state.mobileLibraryOpen) state.mobileInspectorOpen = false; closeProjectMenu(); syncDrawers(); });
  $('#mobileMonitorBtn').addEventListener('click', () => {
    state.mobileInspectorOpen = !state.mobileInspectorOpen; state.mobileLibraryOpen = false; closeProjectMenu();
    if (state.mobileInspectorOpen && !state.selectedKind) renderInspector();
    syncDrawers();
  });
  /* 用 pointerdown 而非 click：触屏点选节点后浏览器派发的合成 click 会落在刚出现的遮罩上，若监听 click 会立刻把抽屉关掉 */
  $('#drawerBackdrop').addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    state.mobileLibraryOpen = false; state.mobileInspectorOpen = false; syncDrawers();
    e.preventDefault();
  });

  /* 空状态按钮 */
  $('#emptyAddBtn').addEventListener('click', () => {
    const c = viewportCenterWorld();
    const node = addNodeFromKey('router', c);
    if (node) { /* 产生节点 */ }
  });
  $('#emptyDemoBtn').addEventListener('click', () => applyTemplate('campus'));

  /* 自定义图标弹窗控件 */
  $('#customPromoBtn').addEventListener('click', openCustomModal);
  $('#customUploadBtn').addEventListener('click', () => $('#customIconFile').click());
  $('#customIconFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; handleCustomFile(f); e.target.value = ''; });
  const dropZone = $('#customUploadBtn');
  ['dragenter', 'dragover'].forEach(ev => dropZone.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('dragover'); }));
  ['dragleave', 'dragend'].forEach(ev => dropZone.addEventListener(ev, e => { e.preventDefault(); dropZone.classList.remove('dragover'); }));
  dropZone.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('dragover'); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handleCustomFile(f); });
  $('#customNameInput').addEventListener('input', e => { customDraft.name = e.target.value.slice(0, 16); });
  $('#customCategoryInput').addEventListener('change', e => { customDraft.cat = e.target.value; });
  $('#customAnimOptions').addEventListener('click', e => {
    const b = e.target.closest('.anim-opt'); if (!b) return;
    customDraft.anim = b.dataset.anim;
    $$('#customAnimOptions .anim-opt').forEach(x => x.classList.toggle('active', x === b));
    renderCustomPreview();
  });
  const sw = $('#customColorSwatches');
  sw.innerHTML = CUSTOM_COLORS.map((c, i) => `<button type="button" class="color-swatch ${i === 0 ? 'active' : ''}" data-color="${c}" style="background:${c};--c:${c}" title="${c}" aria-label="主题色 ${c}"></button>`).join('');
  sw.addEventListener('click', e => {
    const b = e.target.closest('.color-swatch'); if (!b) return;
    customDraft.color = b.dataset.color;
    $$('.color-swatch', sw).forEach(x => x.classList.toggle('active', x === b));
    renderCustomPreview();
  });
  $('#saveCustomIconBtn').addEventListener('click', saveCustomIcon);

  /* 窗口尺寸变化 */
  window.addEventListener('resize', () => {
    if (!isMobileLayout()) { state.mobileLibraryOpen = false; state.mobileInspectorOpen = false; }
    syncDrawers();
  });
}
