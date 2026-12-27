/* ============================================================
 * 02Z · 网络分区图层（DMZ / 内网 / 外网 / 服务器区 / 运维区 / 自定义）
 * ============================================================ */
function findZone(id) { return state.zones.find(z => z.id === id) || null; }
function zoneTypeOf(type) { return ZONE_TYPES[type] || ZONE_TYPES.custom; }
function zoneNodes(zone) {
  if (!zone) return [];
  return state.nodes.filter(n => n.x >= zone.x && n.x <= zone.x + zone.w && n.y >= zone.y && n.y <= zone.y + zone.h);
}
function zoneIconSvg(type) {
  const map = {
    dmz: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M12 9v5M12 16.4h.01"/>',
    ext: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-3 3-4.5 6-4.5 9s1.5 6 4.5 9M12 3c3 3 4.5 6 4.5 9s-1.5 6-4.5 9"/>',
    intranet: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4v5M16 4v5"/><path d="M9 15h6"/>',
    server: '<rect x="4" y="3" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="7" rx="2"/><path d="M8 6.5h.01M8 17.5h.01M12 6.5h5M12 17.5h5"/>',
    office: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
    ops: '<path d="M4 6h16v12H4z"/><path d="m7 10 3 2-3 2M12 14h5"/>',
    domain: '<circle cx="12" cy="6" r="2.4"/><circle cx="5.5" cy="17.5" r="2.4"/><circle cx="18.5" cy="17.5" r="2.4"/><path d="M10.7 8.2 6.8 15.2M13.3 8.2l3.9 7M8 17.5h8"/>',
    security: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    custom: '<rect x="3" y="3" width="18" height="18" rx="4" stroke-dasharray="3 3"/><path d="M12 8v8M8 12h8"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${map[type] || map.custom}</svg>`;
}
function zoneDomainLineHTML(zone) {
  const dv = String(zone.domain || '').trim(), iv = String(zone.ip || '').trim();
  return `<span class="zone-domain-line"><span class="zd-item${dv ? '' : ' empty'}"><em>域名</em><b class="zd-name">${esc(dv || '未填写')}</b></span><span class="zd-item${iv ? '' : ' empty'}"><em>IP</em><b class="zd-ip">${esc(iv || '未填写')}</b></span></span>`;
}
function zoneMarkup(zone) {
  const t = zoneTypeOf(zone.type);
  const selected = state.selectedKind === 'zone' && state.selectedId === zone.id;
  const isDomain = zone.type === 'domain';
  return `<div class="zone zone-${zone.type} ${selected ? 'selected' : ''}" data-zone-id="${esc(zone.id)}" style="left:${zone.x}px;top:${zone.y}px;width:${zone.w}px;height:${zone.h}px;--zc:${t.color};--zc-soft:${hexToRgba(t.color, 0.11)};--zc-line:${hexToRgba(t.color, 0.42)}">
    <div class="zone-head" title="拖拽移动分区；点击选中">
      <span class="zone-tag">${zoneIconSvg(zone.type)}<span class="zone-title-wrap"><b class="zone-name">${esc(zone.name)}</b>${isDomain ? zoneDomainLineHTML(zone) : ''}</span></span>
      <span class="zone-meta"><span class="zone-kind">${esc(t.label)}</span><span class="zone-count" data-zone-count="${esc(zone.id)}">0 节点</span></span>
    </div>
    <div class="zone-foot">${zone.notes ? esc(zone.notes) : esc(t.desc)}</div>
    <div class="zone-resize" data-zone-resize="${esc(zone.id)}" title="拖拽调整分区大小" aria-label="调整分区大小"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 13 13 6M9.5 13.5 13.5 9.5"/></svg></div>
  </div>`;
}
function renderZones() {
  const layer = $('#zonesLayer'); if (!layer) return;
  layer.innerHTML = (state.zones || []).map(zoneMarkup).join('');
  syncZoneCounts();
  syncZoneSelection();
  syncEmptyState();
}
function syncZoneCounts() {
  const layer = $('#zonesLayer'); if (!layer) return;
  state.zones.forEach(z => {
    const el = layer.querySelector(`.zone[data-zone-id="${CSS.escape ? CSS.escape(z.id) : z.id}"] .zone-count`);
    if (el) el.textContent = `${zoneNodes(z).length} 节点`;
  });
}
function syncZoneSelection() {
  const layer = $('#zonesLayer'); if (!layer) return;
  layer.querySelectorAll('.zone').forEach(el => el.classList.toggle('selected', state.selectedKind === 'zone' && el.dataset.zoneId === state.selectedId));
}
function selectZone(id) {
  const zone = findZone(id); if (!zone) return;
  if (state.selectedKind === 'zone' && state.selectedId === id && state.mobileInspectorOpen) { /* still refresh inspector */ }
  state.focusNodeId = null;
  state.selectedKind = 'zone'; state.selectedId = id;
  state.mobileInspectorOpen = true; state.mobileLibraryOpen = false;
  state.linkSource = null; closeProjectMenu();
  syncSelectionClasses(); syncNodeLinkSource(); syncDrawers(); renderInspector();
}
async function addZone(type) {
  const key = ZONE_TYPES[type] ? type : 'custom';
  const t = ZONE_TYPES[key];
  const c = viewportCenterWorld();
  let w = t.w || 440, h = t.h || 300;
  const mobile = isMobileLayout();
  if (mobile) { w = Math.min(w, 420); h = Math.min(h, 300); }
  let x = Math.round(c.x - w / 2);
  let y = Math.round(c.y - h / 2);
  /* 避免与已有分区完全重叠，依次错开（画布无边界，不做坐标限制） */
  const overlaps = (xx, yy) => state.zones.some(z => Math.abs(xx - z.x) < 90 && Math.abs(yy - z.y) < 70);
  let tries = 0;
  while (overlaps(x, y) && tries < 14) { x += 36; y += 28; tries++; }
  const zone = normalizeZone({ id: uid('z'), type: key, name: t.label, x, y, w, h, notes: '' });
  state.zones.push(zone);
  renderZones();
  selectZone(zone.id);
  primeHistory(); persistSoon();
  if (isMobileLayout()) { state.mobileLibraryOpen = false; state.mobileInspectorOpen = true; syncDrawers(); }
  toast(key === 'domain' ? `已添加「${zone.name}」：在右侧填写域名与 IP` : `已添加「${zone.name}」：拖拽标题移动，右下角可调整大小`, 'success', 2800);
  return zone;
}
async function deleteZone(id) {
  const zone = findZone(id); if (!zone) return;
  const inside = zoneNodes(zone).length;
  const ok = await confirmDialog({
    title: '删除分区', message: `将移除分区「${zone.name}」。`,
    warn: inside ? `分区内的 ${inside} 个节点不会被删除，仅移除分区边框与标签。` : '',
    okText: '删除分区', danger: true
  });
  if (!ok) return;
  state.zones = state.zones.filter(z => z.id !== id);
  if (state.selectedKind === 'zone' && state.selectedId === id) { state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false; }
  renderZones(); syncSelectionClasses(); syncDrawers();
  primeHistory(); persistSoon(); renderInspector();
  toast(`分区「${zone.name}」已删除，区内节点保持不变`, 'success');
}
function zoneInspectorHTML(zone) {
  const t = zoneTypeOf(zone.type);
  const inside = zoneNodes(zone);
  const typeOpts = ZONE_ORDER.map(k => `<option value="${k}" ${zone.type === k ? 'selected' : ''}>${esc(ZONE_TYPES[k].label)}</option>`).join('');
  const nodesHtml = inside.length
    ? inside.map(n => `<button class="zone-node-row" data-select-node="${esc(n.id)}" title="查看节点详情"><span class="zn-dot" style="background:${nodeAccent(n)}"></span><span class="zn-main"><b>${esc(n.name)}</b><span>${esc(n.ip || '未填写 IP')}${findOsProfile(n.osId) ? ' · ' + esc(findOsProfile(n.osId).short) : ''}</span></span><span class="zn-priv" style="--pc:${findPrivilege(n.privilege).color}" title="权限：${esc(findPrivilege(n.privilege).label)}">${privIconSvg(findPrivilege(n.privilege).id)}${esc(findPrivilege(n.privilege).short)}</span></button>`).join('')
    : `<div class="zone-empty-note">该分区内暂无节点。可从左侧图标库添加节点，或把已有节点拖进分区范围；分区仅用于视觉分组、拓扑说明与报告表述，不会改变节点属性或链路。</div>`;
  return `<div class="insp-head zone-insp-head">
    <div class="insp-eyebrow">ZONE · 分区图层</div>
    <h2 class="insp-title"><span class="title-main" id="zoneTitle">${esc(zone.name)}</span></h2>
    <div class="insp-sub" id="zoneSub">${esc(t.label)} · ${zone.w} × ${zone.h} px · ${inside.length} 个节点</div>
    <button class="insp-close" data-action="close-insp" aria-label="关闭分区详情">${SVG_X}</button>
  </div>
  <div class="insp-scroll"><div class="insp-body">
    <div class="zone-hero" style="--zc:${t.color};--zc-soft:${hexToRgba(t.color, 0.12)};--zc-line:${hexToRgba(t.color, 0.4)}">
      <div class="zh-icon">${zoneIconSvg(zone.type)}</div>
      <div class="zh-main"><b>${esc(zone.name)}</b><span>${esc(t.desc)}</span></div>
      <div class="zh-count"><b>${inside.length}</b><span>区内节点</span></div>
    </div>
    ${zone.type === 'domain' ? `<div class="zone-domain-card" aria-label="域名与 IP">
      <div class="zdc-item"><em>域名</em><b id="zoneDomainEcho" class="${zone.domain ? '' : 'empty'}">${esc(zone.domain || '未填写')}</b></div>
      <div class="zdc-item"><em>IP 地址</em><b id="zoneIpEcho" class="${zone.ip ? '' : 'empty'}">${esc(zone.ip || '未填写')}</b></div>
    </div>` : ''}
    <div class="form-section-label">分区属性</div>
    <div class="field"><label for="zoneNameInput">分区名称</label><input id="zoneNameInput" data-zone-field="name" maxlength="30" value="${esc(zone.name)}" autocomplete="off" placeholder="如 DMZ 隔离区"></div>
    <div class="field"><label for="zoneTypeSelect">分区类型</label><select id="zoneTypeSelect" data-zone-field="type">${typeOpts}</select></div>
    ${zone.type === 'domain' ? `<div class="zone-domain-fields">
      <div class="field"><label for="zoneDomainInput">域名 <span class="opt">显示在分区标题与评估报告中</span></label><input id="zoneDomainInput" data-zone-field="domain" maxlength="60" value="${esc(zone.domain)}" autocomplete="off" placeholder="如 corp.example.com"></div>
      <div class="field"><label for="zoneIpInput">IP 地址 <span class="opt">域控制器 / 域服务 IP</span></label><input id="zoneIpInput" data-zone-field="ip" maxlength="60" value="${esc(zone.ip)}" autocomplete="off" placeholder="如 10.10.60.5"></div>
    </div>` : ''}
    <div class="field"><label for="zoneNotesInput">分区说明 <span class="opt">选填，显示在分区底部并写入报告</span></label><textarea id="zoneNotesInput" data-zone-field="notes" maxlength="220" placeholder="如：对外发布 Web 与邮件服务，仅允许 443 从边界进入。">${esc(zone.notes)}</textarea></div>
    <p class="form-hint">位置 (${Math.round(zone.x)}, ${Math.round(zone.y)}) · 尺寸 ${zone.w} × ${zone.h} px · 在画布中拖拽分区标题移动，拖拽右下角手柄调整大小。</p>
    <div class="vuln-list-head" style="margin-top:14px"><h4>区内资产 <span>${inside.length} 个</span></h4></div>
    <div class="zone-node-list">${nodesHtml}</div>
    <button class="ghost-btn sm danger" data-action="delete-zone" style="width:100%;margin-top:14px">${SVG_TRASH}删除分区（保留节点）</button>
  </div></div>`;
}
function rerenderInspectorKeepScroll() {
  const sc = $('#inspector .insp-scroll');
  const top = sc ? sc.scrollTop : 0;
  renderInspector();
  const sc2 = $('#inspector .insp-scroll');
  if (sc2) sc2.scrollTop = top;
}
function handleZoneFieldInput(el, isChange) {
  const zone = findZone(state.selectedId); if (!zone) return;
  const field = el.dataset.zoneField;
  if (field === 'name') {
    const raw = el.value.trim().slice(0, 30);
    zone.name = raw || (isChange ? zoneTypeOf(zone.type).label : raw);
    if (isChange && !raw) el.value = zone.name;
    const zEl = document.querySelector(`.zone[data-zone-id="${CSS.escape ? CSS.escape(zone.id) : zone.id}"]`);
    if (zEl) { const nm = zEl.querySelector('.zone-name'); if (nm) nm.textContent = zone.name; }
    const et = $('#zoneTitle'); if (et) et.textContent = zone.name || '输入分区名称…';
    persistSoon(); return;
  }
  if (field === 'domain' || field === 'ip') {
    const raw = el.value.slice(0, 60), val = raw.trim();
    zone[field] = raw;
    const zEl = document.querySelector(`.zone[data-zone-id="${CSS.escape ? CSS.escape(zone.id) : zone.id}"]`);
    if (zEl) {
      const dv = zEl.querySelector(field === 'domain' ? '.zd-name' : '.zd-ip');
      if (dv) { dv.textContent = val || '未填写'; const it = dv.closest('.zd-item'); if (it) it.classList.toggle('empty', !val); }
    }
    const echo = $(field === 'domain' ? '#zoneDomainEcho' : '#zoneIpEcho');
    if (echo) { echo.textContent = val || '未填写'; echo.classList.toggle('empty', !val); }
    persistSoon(); return;
  }
  if (field === 'notes') {
    zone.notes = el.value.slice(0, 220);
    const zEl = document.querySelector(`.zone[data-zone-id="${CSS.escape ? CSS.escape(zone.id) : zone.id}"]`);
    if (zEl) { const ft = zEl.querySelector('.zone-foot'); if (ft) ft.textContent = zone.notes || zoneTypeOf(zone.type).desc; }
    persistSoon(); return;
  }
  if (field === 'type') {
    if (!ZONE_TYPES[el.value]) return;
    const oldDefault = zoneTypeOf(zone.type).label;
    zone.type = el.value;
    if (!zone.name || zone.name === oldDefault) zone.name = ZONE_TYPES[zone.type].label;
    renderZones(); syncSelectionClasses(); rerenderInspectorKeepScroll(); persistSoon();
    return;
  }
}
let zoneDrag = null;
function applyZoneDragMove(d) {
  if (!d || !d.moved) return;
  const zone = findZone(d.id); if (!zone) return;
  const dx = (d.lastX - d.sx) / state.view.zoom, dy = (d.lastY - d.sy) / state.view.zoom;
  if (d.mode === 'move') {
    zone.x = Math.round(d.ox + dx);
    zone.y = Math.round(d.oy + dy);
    d.el.style.left = zone.x + 'px'; d.el.style.top = zone.y + 'px';
  } else if (d.mode === 'resize') {
    zone.w = clamp(Math.round(d.ow + dx), 260, 1800);
    zone.h = clamp(Math.round(d.oh + dy), 180, 1300);
    d.el.style.width = zone.w + 'px'; d.el.style.height = zone.h + 'px';
  }
}
function bindZoneUI() {
  const layer = $('#zonesLayer');
  if (layer) {
    layer.addEventListener('pointerdown', e => {
      const zEl = e.target.closest('.zone'); if (!zEl) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const zone = findZone(zEl.dataset.zoneId); if (!zone) return;
      e.stopPropagation();
      const resizeHit = !!e.target.closest('[data-zone-resize]');
      const headHit = !resizeHit && !!e.target.closest('.zone-head');
      /* 触控/鼠标按下只登记手势，不立即选中分区；轻点抬起后才展开右侧详情 */
      e.preventDefault();
      if (zoneDrag && zoneDrag.pointerId !== e.pointerId) return;
      zoneDrag = { id: zone.id, el: zEl, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, lastX: e.clientX, lastY: e.clientY, ox: zone.x, oy: zone.y, ow: zone.w, oh: zone.h, mode: resizeHit ? 'resize' : (headHit ? 'move' : 'tap'), moved: false };
      try { zEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    layer.addEventListener('pointermove', e => {
      if (!zoneDrag || e.pointerId !== zoneDrag.pointerId) return;
      const zone = findZone(zoneDrag.id); if (!zone) return;
      zoneDrag.lastX = e.clientX; zoneDrag.lastY = e.clientY;
      const dx = (e.clientX - zoneDrag.sx) / state.view.zoom, dy = (e.clientY - zoneDrag.sy) / state.view.zoom;
      if (!zoneDrag.moved) {
        if (Math.hypot(dx, dy) < 4 / Math.max(0.5, state.view.zoom)) return;
        /* 分区空白处只响应点击选中；拖动阈值只在标题栏 / 缩放手柄上进入移动或缩放 */
        if (zoneDrag.mode === 'tap') {
          zoneDrag.mode = 'cancel';
        }
        zoneDrag.moved = true;
        if (zoneDrag.mode !== 'cancel') {
          zoneDrag.el.classList.add('dragging');
          zoneDrag._interacted = true;
          if (typeof beginCanvasInteraction === 'function') beginCanvasInteraction('zone');
        }
      }
      if (zoneDrag.mode === 'cancel' || zoneDrag.mode === 'tap') return;
      applyZoneDragMove(zoneDrag);
    });
    const endDrag = e => {
      if (!zoneDrag || (e && e.pointerId !== zoneDrag.pointerId)) return;
      const d = zoneDrag; zoneDrag = null;
      try { d.el.releasePointerCapture(d.pointerId); } catch (err) {}
      d.el.classList.remove('dragging');
      if (d.moved) {
        if (d.mode !== 'cancel' && d.mode !== 'tap') {
          applyZoneDragMove(d);
          syncZoneCounts();
          if (state.selectedKind === 'zone' && state.selectedId === d.id) rerenderInspectorKeepScroll();
          persistSoon();
        }
        if (d._interacted && typeof endCanvasInteraction === 'function') endCanvasInteraction('zone');
        return;
      }
      /* 仅轻点（未拖动）才选中并展开详情；pointercancel 不触发 */
      if (!e || e.type !== 'pointercancel') selectZone(d.id);
    };
    layer.addEventListener('pointerup', endDrag);
    layer.addEventListener('pointercancel', endDrag);
  }
  /* 左侧分区快捷条 */
  const chips = $('#zoneChips');
  if (chips) {
    chips.innerHTML = ZONE_ORDER.map(k => {
      const t = ZONE_TYPES[k];
      return `<button type="button" class="zone-chip" data-add-zone="${k}" style="--zc:${t.color};--zc-soft:${hexToRgba(t.color, 0.12)};--zc-line:${hexToRgba(t.color, 0.4)}" title="添加${esc(t.label)}：${esc(t.desc)}">${zoneIconSvg(k)}<span>${esc(t.short)}</span><i>＋</i></button>`;
    }).join('');
    chips.addEventListener('click', e => {
      const b = e.target.closest('[data-add-zone]'); if (!b) return;
      addZone(b.dataset.addZone);
    });
  }
  const blankBar = $('#blankCanvasBarBtn');
  if (blankBar) blankBar.addEventListener('click', () => { if (typeof newBlankCanvas === 'function') newBlankCanvas(); });
  const blankTop = $('#blankCanvasBtn');
  if (blankTop) blankTop.addEventListener('click', () => { if (typeof newBlankCanvas === 'function') newBlankCanvas(); });
  const mobileBlank = $('#mobileBlankBtn');
  if (mobileBlank) mobileBlank.addEventListener('click', () => { if (typeof newBlankCanvas === 'function') newBlankCanvas(); });
}
async function newBlankCanvas() {
  return applyTemplate('blank');
}