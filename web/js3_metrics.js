/* ============================================================
 * 03 · 流量仿真引擎、KPI、监控面板与右侧检查器
 * ============================================================ */
function degree(node) { return state.links.filter(l => l.from === node.id || l.to === node.id).length; }
function rateParts(mbps) {
  mbps = Math.max(0, Number(mbps) || 0);
  if (mbps >= 1000) return { v: (mbps / 1000).toFixed(mbps >= 10000 ? 1 : 2), u: 'Gbps' };
  return { v: String(Math.round(mbps)), u: 'Mbps' };
}
function rateHTML(mbps) { const p = rateParts(mbps); return `${p.v}<small>${p.u}</small>`; }
function ratePlain(mbps) { const p = rateParts(mbps); return `${p.v} ${p.u}`; }

function chooseSimTargets(mode) {
  if (mode === 'attack') {
    if (!state.nodes.length) return null;
    if (state.focusNodeId && findNode(state.focusNodeId)) return state.focusNodeId;
    if (state.selectedKind === 'node' && findNode(state.selectedId)) return state.selectedId;
    if (state.simulation.attackTarget && findNode(state.simulation.attackTarget)) return state.simulation.attackTarget;
    const cand = state.nodes.filter(n => ['server', 'cloud', 'container', 'waf', 'database'].includes(n.type));
    const pool = cand.length ? cand : state.nodes;
    const withCritical = pool.find(n => openFindings(n).some(f => ['critical', 'high'].includes(f.severity)));
    const chosen = withCritical || pool.slice().sort((a, b) => degree(b) - degree(a))[0];
    return chosen ? chosen.id : null;
  }
  if (mode === 'outage') {
    if (!state.links.length) return null;
    if (state.selectedKind === 'link' && findLink(state.selectedId)) return state.selectedId;
    if (state.simulation.failedLinkId && findLink(state.simulation.failedLinkId)) return state.simulation.failedLinkId;
    const pref = state.links.find(l => l.id === 'l-swa-app') || state.links.find(l => l.id === 'l-appa-dbm') || state.links.slice().sort((a, b) => b.baseTraffic - a.baseTraffic)[0];
    return pref ? pref.id : null;
  }
  return null;
}

function computeSimJS(clock) {
  const mode = state.simulation.mode;
  const nm = nodeMap();
  const linkSim = {}, nodeFlows = {};
  state.nodes.forEach(n => { nodeFlows[n.id] = { in: 0, out: 0 }; });
  let total = 0, malicious = 0, active = 0;
  const failed = mode === 'outage' ? findLink(state.simulation.failedLinkId) : null;
  state.links.forEach(link => {
    const a = nm.get(link.from), b = nm.get(link.to);
    const bandwidth = Math.max(10, Number(link.bandwidth) || 1000);
    const base = Math.max(0, Number(link.baseTraffic) || 0);
    const p = hashStr(link.id) * Math.PI * 2;
    let down = false, flow = 0, isMal = false, attackDir = 1;
    if (!a || !b || effectiveNodeStatus(a) === 'offline' || effectiveNodeStatus(b) === 'offline') down = true;
    else if (mode === 'outage' && link.id === state.simulation.failedLinkId) down = true;
    else {
      const wave = 1 + Math.sin(clock * 0.55 + p) * 0.055 + Math.sin(clock * 1.7 + p * 1.7) * 0.03;
      flow = base * wave;
      if (mode === 'peak') flow *= 1.68 + 0.1 * Math.sin(clock * 0.42 + p);
      else if (mode === 'attack') {
        const target = state.simulation.attackTarget;
        if (target && (link.from === target || link.to === target)) {
          isMal = true; attackDir = link.to === target ? 1 : -1;
          flow = Math.max(flow * 2.8, bandwidth * (0.85 + 0.1 * Math.sin(clock * 2.1 + p)));
        } else flow *= 1.12;
      } else if (mode === 'outage' && failed) {
        if ([link.from, link.to].some(id => id === failed.from || id === failed.to)) flow *= 1.26;
      }
      flow = Math.max(0, flow);
      const cap = bandwidth * 0.985;
      if (flow > cap) flow = cap;
    }
    const util = down ? 0 : flow / bandwidth;
    const loss = down ? 100 : util > 0.85 ? Math.min(16, (util - 0.85) * 72 + 1.0 + 0.7 * Math.sin(clock * 3 + p)) : Math.max(0, (util - 0.62) * 2.2);
    const latency = down ? 0 : Math.max(0.2, Number(link.latency) || 2) * (1 + Math.pow(util, 3) * 2.3) + (util > 0.85 ? (util - 0.85) * 95 : 0) + (isMal ? 6 : 0);
    const count = down ? 0 : clamp(Math.round(2 + util * 6 + (isMal ? 1 : 0) + (mode === 'peak' ? 0.5 : 0)), 2, 8);
    const sim = { flow, util, loss, latency, malicious: isMal, down, attackDir, count, phase: hashStr(link.id + 'p'), bandwidth, base };
    linkSim[link.id] = sim;
    if (!down) {
      total += flow; if (isMal) malicious += flow; active++;
      const split = 0.48 + (hashStr(link.id + 'f') - 0.5) * 0.14;
      const fa = nodeFlows[link.from], fb = nodeFlows[link.to];
      if (fa) { fa.out += flow * split; fa.in += flow * (1 - split); }
      if (fb) { fb.out += flow * (1 - split); fb.in += flow * split; }
    }
  });
  state._linkSim = linkSim; state._nodeFlows = nodeFlows;
  state._total = total; state._malicious = malicious; state._activeLinks = active;
  return { total, malicious, active };
}

/* 流量仿真入口：优先走 Rust/WASM 内核（超限或初始化失败自动回退 JS） */
function computeSim(clock) {
  if (typeof perfComputeSim === 'function') {
    const r = perfComputeSim(clock);
    if (r) return r;
  }
  return computeSimJS(clock);
}

function primeHistory() {
  state._history = []; state._nodeHist = {};
  state.nodes.forEach(n => { state._nodeHist[n.id] = []; });
  const N = 36; let last = { total: 0 };
  for (let i = 0; i < N; i++) {
    const t = computeSim(-N * 1.2 + i * 1.2);
    state._history.push(t.total);
    state.nodes.forEach(n => { const f = state._nodeFlows[n.id] || { in: 0, out: 0 }; state._nodeHist[n.id].push(f.in + f.out); });
    last = t;
  }
  state._prevTotal = last.total; state._lastTickTotal = last.total; state._deltaPct = 0;
}

function computeAlerts() {
  const alerts = [], mode = state.simulation.mode, t = nowClock();
  if (mode === 'attack') {
    const target = findNode(state.simulation.attackTarget);
    if (target) {
      let peak = 0, malCount = 0;
      state.links.forEach(l => { const s = state._linkSim[l.id]; if (s && s.malicious) { peak = Math.max(peak, s.flow); malCount++; } });
      alerts.push({ sev: 'critical', icon: 'attack', text: `DDoS 流量持续冲击「${target.name}」，${malCount} 条相邻链路出现恶意拥塞`, meta: `恶意流量峰值 ${fmtRate(peak)} · ${t}`, kind: 'node', id: target.id });
    }
  }
  if (mode === 'outage') {
    const l = findLink(state.simulation.failedLinkId);
    if (l) {
      const a = findNode(l.from), b = findNode(l.to);
      alerts.push({ sev: 'critical', icon: 'link', text: `链路「${a ? a.name : '?'} ↔ ${b ? b.name : '?'}」中断，周边链路流量已重新收敛`, meta: `中断链路 ${l.protocol} · ${t}`, kind: 'link', id: l.id });
    }
  }
  state.links.map(l => ({ l, s: state._linkSim[l.id] }))
    .filter(x => x.s && !x.s.down && !x.s.malicious && x.s.util >= 0.86)
    .sort((a, b) => b.s.util - a.s.util).slice(0, 2)
    .forEach(({ l, s }) => {
      const a = findNode(l.from), b = findNode(l.to);
      alerts.push({ sev: 'warning', icon: 'hot', text: `「${a ? a.name : '?'} ↔ ${b ? b.name : '?'}」利用率 ${(s.util * 100).toFixed(0)}%，出现${s.util >= 0.95 ? '严重拥塞' : '拥塞'}`, meta: `${l.protocol} · ${fmtRate(s.flow)} / ${fmtRate(l.bandwidth)} · ${t}`, kind: 'link', id: l.id });
    });
  state.nodes.filter(n => effectiveNodeStatus(n) === 'offline').slice(0, 2).forEach(n => {
    alerts.push({ sev: 'warning', icon: 'offline', text: `节点「${n.name}」处于离线状态，关联链路流量已归零`, meta: `${n.ip || '未填写 IP'} · 资产状态`, kind: 'node', id: n.id });
  });
  state.nodes.map(n => ({ n, open: openFindings(n) }))
    .filter(x => x.open.length && x.open.some(f => ['critical', 'high'].includes(f.severity)))
    .sort((a, b) => Math.max(...b.open.map(f => sevRank(f.severity))) - Math.max(...a.open.map(f => sevRank(f.severity))))
    .slice(0, 2).forEach(({ n, open }) => {
      const top = open.slice().sort((a, b) => sevRank(b.severity) - sevRank(a.severity))[0];
      alerts.push({ sev: 'warning', icon: 'shield', text: `「${n.name}」存在 ${open.length} 项未闭环漏洞，最高等级为${SEVERITIES[top.severity].label}`, meta: `${top.title.slice(0, 26)}${top.title.length > 26 ? '…' : ''} · 资产风险`, kind: 'node', id: n.id });
    });
  if (!alerts.length) alerts.push({ sev: 'info', icon: 'ok', text: '所有链路运行平稳，未检测到异常流量', meta: `总吞吐 ${fmtRate(state._total)} · ${t}`, kind: null, id: null });
  return alerts.slice(0, 6);
}

function tick() {
  if (!state.nodes) return;
  /* 手势交互期间不刷新面板 / 链路指标，松手后补跑一次，避免卡顿 */
  if (state._interacting) { state._tickPending = true; return; }
  const clock = state._simClock / 1000;
  const res = computeSim(clock);
  const prev = Number(state._lastTickTotal) || 0;
  state._deltaPct = prev > 0 ? ((res.total - prev) / prev) * 100 : 0;
  state._lastTickTotal = res.total;
  state._history.push(res.total); while (state._history.length > 48) state._history.shift();
  state._nodeHist = state._nodeHist || {};
  state.nodes.forEach(n => { const f = state._nodeFlows[n.id] || { in: 0, out: 0 }; if (!state._nodeHist[n.id]) state._nodeHist[n.id] = []; state._nodeHist[n.id].push(f.in + f.out); while (state._nodeHist[n.id].length > 48) state._nodeHist[n.id].shift(); });
  state._alerts = computeAlerts();
  state._tickCount++;
  applyLinkMetricsDOM();
  updateKpiUI();
  const drawerVisible = !isMobileLayout() || state.mobileInspectorOpen;
  if (drawerVisible) {
    updateMonitorUI();
    updateNodeTrafficUI();
    updateLinkInspectorUI();
  }
  updateModeBanner();
}

function updateKpiUI() {
  if (!$('#kpiTotal')) return;
  const total = state._total || 0;
  const tp = rateParts(total);
  $('#kpiTotal').textContent = tp.v; $('#kpiTotalUnit').textContent = tp.u;
  const dEl = $('#kpiDelta');
  const d = state.simulation.paused ? 0 : (Number(state._deltaPct) || 0);
  dEl.textContent = `${d >= 0.05 ? '▲' : d <= -0.05 ? '▼' : '•'} ${Math.abs(d).toFixed(1)}%`;
  dEl.className = 'trend ' + (d >= 0.05 ? 'up' : d <= -0.05 ? 'down' : 'flat');
  $('#kpiLinks').textContent = String(state._activeLinks || 0);
  $('#kpiLinksTotal').textContent = `/ ${state.links.length}`;
  let utilSum = 0, latSum = 0, lossSum = 0, flowSum = 0, active = 0;
  state.links.forEach(l => { const s = state._linkSim[l.id]; if (s && !s.down) { utilSum += s.util; latSum += s.latency * s.flow; lossSum += s.loss * s.flow; flowSum += s.flow; active++; } });
  $('#kpiAvgUtil').textContent = `平均利用率 ${active ? Math.round((utilSum / active) * 100) : 0}%`;
  $('#kpiLatency').textContent = (flowSum > 0 ? latSum / flowSum : 0).toFixed(1);
  $('#kpiLoss').textContent = `丢包率 ${(flowSum > 0 ? lossSum / flowSum : 0).toFixed(2)}%`;
  let openTotal = 0, countCrit = 0, countHigh = 0;
  state.nodes.forEach(n => openFindings(n).forEach(f => { openTotal++; if (f.severity === 'critical') countCrit++; if (f.severity === 'high') countHigh++; }));
  $('#kpiVulns').textContent = String(openTotal);
  $('#kpiCrit').innerHTML = (countCrit + countHigh) > 0 ? `<span class="danger-text">严重 ${countCrit} · 高危 ${countHigh}</span>` : '暂无未闭环漏洞';
}

function updateModeBanner() {
  const el = $('#modeBanner'); if (!el) return;
  const mode = state.simulation.mode;
  if (mode === 'normal') { el.hidden = true; el.innerHTML = ''; return; }
  const icons = {
    peak: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l5-6 4 3 6-8"/><path d="M15 6h4v4"/></svg>`,
    attack: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 14H4z"/><path d="M12 9v4M12 16h.01"/></svg>`,
    outage: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h5M15 12h5M9 7l6 10M15 7 9 17"/></svg>`
  };
  let text = '', cls = mode;
  if (mode === 'peak') text = `业务高峰场景：全网流量约提升至 <strong>1.7×</strong>，请重点关注利用率超过 72% 的链路`;
  else if (mode === 'attack') {
    const n = findNode(state.simulation.attackTarget);
    text = n ? `DDoS 攻击模拟：<strong>${esc(n.name)}</strong> 正遭受流量冲击，相邻链路已标记为恶意拥塞` : 'DDoS 攻击模拟：当前拓扑没有可注入流量的目标，请先添加节点';
  } else if (mode === 'outage') {
    const l = findLink(state.simulation.failedLinkId); const a = l && findNode(l.from), b = l && findNode(l.to);
    text = l ? `链路故障模拟：<strong>${esc(a ? a.name : '?')} ↔ ${esc(b ? b.name : '?')}</strong> 中断，周边链路流量上升` : '链路故障模拟：当前拓扑没有可中断的链路';
  }
  el.className = `mode-banner ${cls}`;
  el.innerHTML = `<span class="mb-icon">${icons[mode] || ''}</span><span>${text}</span>`;
  el.hidden = false;
}

function updatePauseUI() {
  const btn = $('#pauseBtn'), icon = $('#pauseIcon'), c = $('#canvas');
  if (!btn || !icon) return;
  const paused = state.simulation.paused;
  btn.classList.toggle('paused', paused);
  btn.title = paused ? '继续流量仿真' : '暂停流量仿真';
  icon.innerHTML = paused ? `<path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/>` : `<rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/>`;
  if (c) c.classList.toggle('paused', paused);
}
function updateSimControls() {
  const mode = state.simulation.mode;
  const sel = $('#modeSelect'); if (sel && sel.value !== mode) sel.value = mode;
  const sc = $('#simControl'); if (sc) sc.className = 'sim-control mode-' + mode;
  updatePauseUI(); updateModeBanner();
}
function togglePause(showToast = true) {
  state.simulation.paused = !state.simulation.paused;
  updatePauseUI();
  if (!state.simulation.paused) { state._lastFrame = performance.now(); tick(); }
  if (showToast) toast(state.simulation.paused ? '流量仿真已暂停，画面与指标已冻结' : '流量仿真已继续', 'info', 1700);
}
function setSimMode(mode, opts = {}) {
  if (!SIM_MODES[mode]) mode = 'normal';
  const prev = state.simulation.mode;
  state.simulation.mode = mode; state.simulation.paused = false;
  state.simulation.attackTarget = mode === 'attack' ? chooseSimTargets('attack') : null;
  state.simulation.failedLinkId = mode === 'outage' ? chooseSimTargets('outage') : null;
  /* 攻击模拟：若当前没有选中任何对象，自动聚焦被攻击节点，直接展示其相邻链路的恶意流量动效 */
  const autoFocusAttack = mode === 'attack' && state.simulation.attackTarget && findNode(state.simulation.attackTarget) &&
    !state.selectedKind && state.focusNodeId !== state.simulation.attackTarget;
  if (autoFocusAttack) state.focusNodeId = state.simulation.attackTarget;
  updateSimControls();
  primeHistory(); tick(); updateNodeStates();
  if (autoFocusAttack) syncSelectionClasses();
  if (state.selectedKind) renderInspector(); else updateMonitorUI();
  persistSoon();
  if (!opts.silent) {
    if (mode === 'attack') { const n = findNode(state.simulation.attackTarget); toast(n ? `DDoS 流量已注入目标「${n.name}」` : '当前拓扑没有可注入流量的目标', 'warn'); }
    else if (mode === 'outage') { const l = findLink(state.simulation.failedLinkId); const a = l && findNode(l.from), b = l && findNode(l.to); toast(l ? `已模拟链路中断：${a.name} ↔ ${b.name}` : '当前拓扑没有可中断的链路', 'warn'); }
    else if (mode === 'peak') toast('已切换至业务高峰：全网流量约提升至 1.7 倍', 'info', 2200);
    else if (prev !== 'normal') toast('已恢复正常流量仿真', 'success', 1800);
  }
}

/* ---------- 折线路径生成 ---------- */
function sparkGeometry(values, w, h, padX = 6, padY = 8) {
  const vals = (values && values.length) ? values.slice() : [0];
  if (vals.length === 1) vals.unshift(vals[0]);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 1e-6) { max = min + Math.max(1, Math.abs(min) * 0.04); min = Math.min(0, min - Math.max(1, Math.abs(min) * 0.04)); }
  const n = vals.length;
  const pts = vals.map((v, i) => ({ x: padX + (i / (n - 1)) * (w - padX * 2), y: h - padY - ((v - min) / (max - min)) * (h - padY * 2) }));
  let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i], cx = ((a.x + b.x) / 2).toFixed(1);
    line += ` C ${cx} ${a.y.toFixed(1)}, ${cx} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const area = `${line} L ${pts[n - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;
  return { line, area, last: pts[n - 1], min, max };
}

/* ---------- 监控面板 ---------- */
const ALERT_ICONS = {
  attack: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 14H4z"/><path d="M12 9v4M12 16h.01"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h5M15 12h5M9 7l6 10M15 7 9 17"/></svg>`,
  hot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1.5 3 4 4.5 4 8a4 4 0 0 1-8 0c0-1.6.7-2.8 1.8-4 .3 1.2.9 1.8 1.6 2.2-.3-2.3-.2-4.4.6-6.2z"/></svg>`,
  offline: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v9M7 6.5a8 8 0 1 0 10 0"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M12 8v4M12 15.5h.01"/></svg>`,
  ok: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7L16 9"/></svg>`
};
function monitorHTML() {
  return `<div class="insp-head">
    <div class="insp-eyebrow"><span class="live-dot"></span>LIVE · 流量仿真观测</div>
    <h2 class="insp-title"><span class="title-main">实时流量监控</span></h2>
    <div class="insp-sub">动态查看全网吞吐、热点链路与资产风险</div>
    <button class="insp-close mobile-only" data-action="close-insp" aria-label="关闭监控面板">${SVG_X}</button>
  </div>
  <div class="insp-scroll" id="monScroll">
    <div class="mon-hero">
      <div class="mon-label"><span>网络总吞吐</span><span class="live-pill"><i></i>LIVE</span></div>
      <div class="mon-total"><b id="monTotal">0.00</b><small id="monUnit">Gbps</small><span class="mon-delta" id="monDelta">0.0%</span></div>
      <div class="mon-spark-wrap">
        <svg id="monSpark" viewBox="0 0 320 86" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="monGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#22d3ee" stop-opacity=".36"/><stop offset="100%" stop-color="#22d3ee" stop-opacity="0"/></linearGradient></defs>
          <path id="monArea" fill="url(#monGrad)" d=""></path>
          <path id="monLine" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d=""></path>
          <circle id="monDot" r="3.1" fill="#eaffff" stroke="#22d3ee" stroke-width="2"></circle>
        </svg>
      </div>
      <div class="mon-axis"><span>60 秒前</span><span>实时流量（仿真）</span></div>
    </div>
    <div class="mon-stats">
      <div class="mon-stat"><div class="ms-label">入站流量 · 估算</div><div class="ms-val" id="monIn">--</div></div>
      <div class="mon-stat"><div class="ms-label">出站流量 · 估算</div><div class="ms-val" id="monOut">--</div></div>
      <div class="mon-stat"><div class="ms-label">平均链路利用率</div><div class="ms-val" id="monUtil">--</div></div>
    </div>
    <div class="mon-section">
      <div class="mon-section-head"><h4><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.5-7 5 14 2.5-7h4"/></svg>热点链路 TOP 5</h4><span class="muted" style="font-size:10px">按实时吞吐排序</span></div>
      <div id="monTop"></div>
    </div>
    <div class="mon-section">
      <div class="mon-section-head"><h4><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 15H4z"/><path d="M12 9.5v4M12 16.3h.01"/></svg>实时告警与风险</h4><span class="muted" id="monAlertCount" style="font-size:10px"></span></div>
      <div id="monAlerts"></div>
    </div>
    <div class="mon-section">
      <div class="mon-section-head"><h4><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/></svg>资产漏洞概况</h4><button class="link-btn" data-action="open-report" data-target="__all__">生成全局报告 ›</button></div>
      <div id="monVulnSummary"></div>
      <div class="muted" style="font-size:10.5px;line-height:1.65">在画布上选中任意目标，可上传对应 PoC 并生成该目标的漏洞评估报告。</div>
    </div>
  </div>`;
}
function updateMonitorUI() {
  if (!$('#monTotal')) return;
  const total = state._total || 0, tp = rateParts(total);
  $('#monTotal').textContent = tp.v; $('#monUnit').textContent = tp.u;
  const d = state.simulation.paused ? 0 : (Number(state._deltaPct) || 0);
  const md = $('#monDelta'); md.textContent = `${d >= 0 ? '+' : ''}${d.toFixed(1)}%`; md.classList.toggle('down', d < -0.05);
  const geo = sparkGeometry(state._history, 320, 86, 5, 8);
  $('#monLine').setAttribute('d', geo.line); $('#monArea').setAttribute('d', geo.area);
  const dot = $('#monDot'); dot.setAttribute('cx', geo.last.x.toFixed(1)); dot.setAttribute('cy', geo.last.y.toFixed(1));
  $('#monIn').innerHTML = rateHTML(total * 0.52);
  $('#monOut').innerHTML = rateHTML(total * 0.48);
  let utilSum = 0, active = 0;
  state.links.forEach(l => { const s = state._linkSim[l.id]; if (s && !s.down) { utilSum += s.util; active++; } });
  $('#monUtil').innerHTML = `${active ? Math.round((utilSum / active) * 100) : 0}<small>%</small>`;
  /* 热点链路 */
  const hot = state.links.map(l => ({ l, s: state._linkSim[l.id] || { flow: 0, util: 0, down: true } })).sort((a, b) => b.s.flow - a.s.flow).slice(0, 5);
  const topEl = $('#monTop');
  if (!hot.length) topEl.innerHTML = `<div class="alert-empty">暂无可观测链路，点击工具栏「连线」创建链路</div>`;
  else topEl.innerHTML = hot.map(({ l, s }) => {
    const a = findNode(l.from), b = findNode(l.to);
    const cls = s.down ? '' : (s.malicious || s.util >= 0.88) ? 'hot' : s.util >= 0.72 ? 'warn' : '';
    return `<div class="hot-row" data-select-link="${esc(l.id)}" title="点击查看链路详情">
      <div class="hot-row-top"><span class="hot-names">${esc(a ? a.name : '?')} ↔ ${esc(b ? b.name : '?')}</span><span class="hot-val">${s.down ? '已中断' : fmtRate(s.flow)}</span></div>
      <div class="hot-bar"><i class="${cls}" style="width:${(s.down ? 0 : Math.min(100, s.util * 100)).toFixed(0)}%"></i></div>
      <div class="hot-row-sub"><span class="proto">${esc(l.protocol)}</span><span>${s.down ? '故障链路' : `利用率 ${(s.util * 100).toFixed(0)}%${s.malicious ? ' · 恶意流量' : ''}`}</span></div>
    </div>`;
  }).join('');
  /* 告警 */
  $('#monAlertCount').textContent = `${state._alerts.filter(a => a.sev !== 'info').length} 条动态`;
  $('#monAlerts').innerHTML = state._alerts.map(a => {
    const clickable = a.kind && a.id;
    return `<div class="alert-item sev-${a.sev} ${clickable ? '' : 'static'}" ${clickable ? `data-select-kind="${a.kind}" data-select-id="${esc(a.id)}"` : ''}>
      <span class="alert-ico">${ALERT_ICONS[a.icon] || ALERT_ICONS.ok}</span>
      <div class="alert-main"><div class="alert-text">${esc(a.text)}</div><div class="alert-meta">${esc(a.meta)}</div></div>
    </div>`;
  }).join('');
  /* 漏洞概况 */
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }; let closed = 0;
  state.nodes.forEach(n => (n.findings || []).forEach(f => { if (CLOSED_STATUSES.includes(f.status)) closed++; else counts[f.severity]++; }));
  const sumEl = $('#monVulnSummary');
  if (sumEl) sumEl.innerHTML = `<div class="vuln-summary">${SEV_ORDER.map(k => `<div class="vs-cell c-${k}"><b>${counts[k]}</b><span>${SEVERITIES[k].label}</span></div>`).join('')}</div>
    <div class="muted" style="font-size:10.5px;margin-bottom:11px">待处置 ${SEV_ORDER.reduce((a, k) => a + counts[k], 0)} 项 · 已修复 / 风险接受 ${closed} 项 · 覆盖 ${state.nodes.length} 个目标</div>`;
}

/* ---------- 节点检查器 ---------- */
function iconTypeOptions(node) {
  const cur = node.type === 'custom'
    ? (node.iconId && state.customIcons.some(c => c.id === node.iconId) ? 'custom:' + node.iconId : (node.customSnapshot ? 'snapshot' : ''))
    : node.type;
  const opts = [];
  if (!cur) opts.push(`<option value="" selected disabled>选择图标类型</option>`);
  TYPE_ORDER.forEach(k => opts.push(`<option value="${k}" ${cur === k ? 'selected' : ''}>内置 · ${esc(NODE_TYPES[k].label)}</option>`));
  if (state.customIcons.length) {
    opts.push(`<optgroup label="自定义图标">`);
    state.customIcons.forEach(c => { const v = 'custom:' + c.id; opts.push(`<option value="${v}" ${cur === v ? 'selected' : ''}>自定义 · ${esc(c.name)}</option>`); });
    opts.push(`</optgroup>`);
  }
  if (node.type === 'custom' && node.customSnapshot && cur === 'snapshot') {
    opts.push(`<option value="snapshot" selected>自定义 · ${esc(node.customSnapshot.name)}（外观快照）</option>`);
  }
  return opts.join('');
}
function findingCardHTML(node, f) {
  const sev = SEVERITIES[f.severity] || SEVERITIES.info;
  const desc = (f.description || '').trim() || autoDescription(f, node);
  const pocs = (f.pocs || []).map(p => `<button class="poc-chip" data-action="download-poc" data-poc-id="${esc(p.id)}" title="下载 / 导出 PoC 文件：${esc(p.name)}">
      ${SVG_FILE}<span class="pc-name">${esc(p.name)}</span><span class="pc-size">${fmtBytes(p.size)}</span>
      <svg class="pc-dl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>
    </button>`).join('');
  return `<div class="finding-card sev-${f.severity}" data-node-id="${esc(node.id)}" data-finding-id="${esc(f.id)}">
    <div class="fc-top"><span class="chip sev-${f.severity}">${sev.label}</span>${f.cve ? `<span class="cve">${esc(f.cve)}</span>` : ''}<span class="fc-status">${esc(f.status)}</span></div>
    <div class="fc-title">${esc(f.title)}</div>
    <div class="fc-desc">${esc(desc)}</div>
    ${pocs ? `<div class="fc-pocs">${pocs}</div>` : `<div class="fc-pocs"><div class="muted" style="font-size:10.5px;padding:1px 1px 3px">尚未上传 PoC / 验证材料</div></div>`}
    <div class="fc-foot">
      <span class="fc-meta">CVSS ${f.cvss !== '' ? (Number(f.cvss) || 0).toFixed(1) : '—'} · ${(f.pocs || []).length} 个 PoC</span>
      <div class="fc-actions">
        <button class="fc-btn" data-action="edit-finding" title="编辑漏洞记录">${SVG_EDIT}编辑</button>
        <button class="fc-btn" data-action="attach-poc" title="上传 / 关联 PoC">${SVG_POC_UPLOAD}上传 PoC</button>
        <button class="fc-btn danger" data-action="delete-finding" title="删除漏洞记录">${SVG_TRASH}</button>
      </div>
    </div>
  </div>`;
}
/* ---------- 系统档案、权限与历史漏洞自动匹配 ---------- */
function osOptionsHTML(node) {
  let html = `<option value="" ${!node.osId ? 'selected' : ''}>未指定系统档案（不自动匹配）</option>`;
  OS_GROUPS.forEach(g => {
    const list = OS_PROFILES.filter(o => o.group === g);
    if (!list.length) return;
    html += `<optgroup label="${esc(g)}">${list.map(o => `<option value="${esc(o.id)}" ${node.osId === o.id ? 'selected' : ''}>${esc(o.name)}（${osProfileCount(o.id)} 条）</option>`).join('')}</optgroup>`;
  });
  return html;
}
function privOptionsHTML(node) {
  return PRIVILEGES.map(p => `<option value="${esc(p.id)}" ${node.privilege === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
}
function osProfileCardHTML(node) {
  const p = findOsProfile(node.osId);
  if (!p) {
    return `<div class="os-card empty"><b>尚未指定操作系统档案</b><span>把「路由器 / 防火墙 / 网关 / 服务器」等宽泛概念具体到 OpenWrt、pfSense、RouterOS、IOS XE、FortiOS、PAN-OS、BIG-IP、vCenter、ESXi、Windows、Linux 等系统，CyrilInfo 会自动检索对应历史漏洞并按当前权限排序。</span></div>`;
  }
  const cnt = osProfileCount(p.id);
  const familyShort = String(p.family || p.short || 'OS').split(/[ ·\/]/)[0].slice(0, 4).toUpperCase();
  return `<div class="os-card" style="--oc:${p.color};--oc-soft:${hexToRgba(p.color, 0.12)};--oc-line:${hexToRgba(p.color, 0.38)}">
    <div class="os-card-top"><span class="os-avatar">${esc(familyShort)}</span><div class="os-card-main"><b>${esc(p.name)}</b><span>${esc(p.family)} · ${esc(p.vendor)} · 典型权限 <em class="os-priv-inline" style="--pc:${findPrivilege(p.defaultPriv).color}">${privIconSvg(p.defaultPriv)}${esc(findPrivilege(p.defaultPriv).short)}</em></span></div><span class="os-kb-count">${cnt} 条</span></div>
    <div class="os-services">${p.services.map(x => `<span>${esc(x)}</span>`).join('')}</div>
    <div class="os-tip">${esc(p.hint)}</div>
  </div>`;
}
function kbCandidateHTML(m) {
  const e = m.entry, sev = SEVERITIES[e.severity] || SEVERITIES.high, acc = ACCESS_LABELS[e.access] || ACCESS_LABELS.auth;
  return `<div class="kb-cand sev-${e.severity} ${m.already ? 'added' : ''}" data-kb-id="${esc(e.id)}">
    <div class="kb-cand-top"><span class="kb-sev" style="color:${sev.color}">${sev.label} ${Number(e.cvss).toFixed(1)}</span><code class="kb-cve">${esc(e.cve)}</code><span class="kb-access" style="--ac:${acc.color}">${esc(acc.label)}</span><button type="button" class="kb-add-btn" data-action="kb-add-one" data-kb-id="${esc(e.id)}" ${m.already ? 'disabled' : ''}>${m.already ? '✓ 已加入' : '＋ 加入'}</button></div>
    <div class="kb-cand-title">${esc(e.title)}</div>
    <div class="kb-cand-sum">${esc(e.summary)}</div>
    <div class="kb-cand-reason"><i></i>${esc(m.reason)}</div>
  </div>`;
}
function kbMatchPanelHTML(node) {
  const profile = findOsProfile(node.osId);
  if (!profile) {
    return `<div class="kb-panel kb-panel-empty" id="kbMatchPanel"><div class="kb-head"><span class="kb-title">历史漏洞自动匹配</span><span class="kb-badge">待指定系统</span></div><p>选择操作系统档案后，将自动检索内置离线历史漏洞库，并按当前权限上下文排序；可一键把候选条目写入本节点的漏洞记录与评估报告。</p></div>`;
  }
  const matches = matchVulnsForNode(node);
  if (!matches.length) {
    return `<div class="kb-panel kb-panel-empty" id="kbMatchPanel"><div class="kb-head"><span class="kb-title">历史漏洞自动匹配</span><span class="kb-badge">0 条</span></div><p>内置离线知识库暂未收录「${esc(profile.name)}」的专属历史漏洞条目；可切换相近系统档案，或在「PoC 与漏洞」中手动新增记录。</p></div>`;
  }
  const added = matches.filter(m => m.already).length;
  const pending = matches.filter(m => !m.already);
  const btn = pending.length
    ? `<button type="button" class="kb-addall" data-action="kb-add-all">全部加入（${pending.length}）</button>`
    : `<span class="kb-all-done">✓ 已全部加入</span>`;
  return `<div class="kb-panel" id="kbMatchPanel">
    <div class="kb-head"><div class="kb-title-wrap"><span class="kb-title">历史漏洞自动匹配</span><span class="kb-sub">${esc(profile.name)} · ${matches.length} 条候选${added ? ` · 已加入 ${added}` : ''}</span></div>${btn}</div>
    <div class="kb-cands">${matches.map(kbCandidateHTML).join('')}</div>
    <p class="kb-disclaimer">依据内置离线历史漏洞知识库按系统档案与权限自动匹配；实际是否受影响取决于具体小版本、角色开关与补丁级别，请核验后再写入报告。</p>
  </div>`;
}
function nodeSegHTML(node, field, options) {
  const cur = field === 'iconStyle' ? (node.iconStyle || 'dark') : (node.iconMotion || 'auto');
  const dis = node.type === 'custom' ? 'disabled' : '';
  return `<div class="seg-field" data-node-seg="${field}" ${dis} role="group">${options.map(o => `<button type="button" class="seg-btn ${cur === o.v ? 'active' : ''}" data-seg-value="${o.v}" ${dis} title="${esc(o.t || o.l)}">${esc(o.l)}</button>`).join('')}</div>`;
}

function nodeTabHTML(node) {
  const tab = state.nodeTab || 'props';
  if (tab === 'traffic') {
    return `<div class="insp-body">
      <div class="traffic-duo">
        <div class="traffic-tile in"><div class="tt-label"><i></i>入站流量</div><div class="tt-val" id="ntIn">--</div><div class="tt-sub">来自相连链路的仿真流量</div></div>
        <div class="traffic-tile out"><div class="tt-label"><i></i>出站流量</div><div class="tt-val" id="ntOut">--</div><div class="tt-sub">发往相连链路的仿真流量</div></div>
      </div>
      <div id="ntAlert" hidden></div>
      <div class="mini-chart-box">
        <div class="mini-chart-head"><b>节点吞吐趋势</b><span>最近 60 秒 · 仿真</span></div>
        <div class="mini-chart"><svg id="ntSpark" viewBox="0 0 320 62" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="ntGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#60a5fa" stop-opacity=".34"/><stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/></linearGradient></defs>
          <path id="ntArea" fill="url(#ntGrad)" d=""></path><path id="ntLine" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d=""></path>
        </svg></div>
      </div>
      <div class="mon-section-head" style="margin:2px 0 8px"><h4 style="margin:0;font-size:11.5px;display:flex;align-items:center;gap:6px">相连链路 <span class="muted" id="ntLinkCount" style="font-family:var(--font-mono);font-size:10px;font-weight:500"></span></h4><span class="muted" style="font-size:10px">点击查看详情</span></div>
      <div class="node-link-list" id="ntLinks"></div>
    </div>`;
  }
  if (tab === 'vuln') {
    const sorted = (node.findings || []).slice().sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || (Number(b.cvss) || 0) - (Number(a.cvss) || 0) || b.createdAt - a.createdAt);
    const pocsCount = node.findings.reduce((a, f) => a + (f.pocs || []).length, 0);
    const kbPending = matchVulnsForNode(node).filter(m => !m.already).length;
    const kbHint = (findOsProfile(node.osId) && kbPending > 0) ? `<button type="button" class="kb-vuln-hint" data-action="goto-kb-match"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/></svg><span>历史漏洞自动匹配发现 <b>${kbPending}</b> 条候选，前往「属性 → 系统档案」一键加入</span><i>查看</i></button>` : '';
    return `<div class="insp-body">
      ${kbHint}
      <div class="poc-dropzone" id="quickPocDrop" data-action="quick-poc" title="点击选择 PoC 文件，或将文件拖拽到此处">
        <div class="pd-ico">${SVG_POC_UPLOAD}</div>
        <div class="pd-title"><em>上传 PoC 文件</em> · 自动创建漏洞记录</div>
        <div class="pd-desc">点击选择或拖入文件，支持多选 · 单文件 ≤ 10 MB<br>.py / .sh / .yaml / .yml / .json / .txt / .md / .zip 等</div>
      </div>
      <div class="safe-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/></svg><span>PoC 仅作附件归档、SHA-256 校验与报告引用，不在应用内执行。请仅对已获授权的资产开展测试。</span></div>
      <div class="vuln-list-head"><h4>漏洞记录 <span>${node.findings.length} 项 · ${pocsCount} 个 PoC</span></h4><button class="link-btn-sm" data-action="add-finding">${SVG_PLUS}手动新增</button></div>
      <div id="findingList">${sorted.length ? sorted.map(f => findingCardHTML(node, f)).join('') : `<div class="vuln-empty"><div class="ve-ico">${SVG_SHIELD}</div><b>尚未上传 PoC 或记录漏洞</b><span>点击上方区域上传 PoC 文件，会自动为该目标创建漏洞记录草稿；也可以手动新增，由报告自动成稿。</span></div>`}</div>
    </div>`;
  }
  const eff = effectiveNodeStatus(node), accent = nodeAccent(node);
  const profile = findOsProfile(node.osId);
  const priv = findPrivilege(node.privilege);
  const styleOpts = [{ v: 'dark', l: '暗色线框' }, { v: 'classic', l: '白底图示' }];
  const motionOpts = [{ v: 'auto', l: '自动', t: '终端静态 / 设备动态' }, { v: 'static', l: '静态', t: '保持静态展示' }, { v: 'dynamic', l: '动态', t: '强制开启动效' }];
  const customHint = node.type === 'custom' ? `<p class="form-hint" style="margin-top:-4px">自定义图标始终使用上传的图片与自定义动效，不受图标风格切换影响。</p>` : '';
  return `<div class="insp-body">
    <div class="form-section-label">基础信息</div>
    <div class="field"><label for="npName">节点名称</label><input id="npName" data-node-field="name" maxlength="40" value="${esc(node.name)}" autocomplete="off" placeholder="给节点起个名字"></div>
    <div class="field-row">
      <div class="field"><label for="npIp">IP 地址 / 网段</label><input id="npIp" data-node-field="ip" maxlength="40" value="${esc(node.ip)}" autocomplete="off" placeholder="10.10.0.1" spellcheck="false"></div>
      <div class="field"><label for="npStatus">运行状态</label><select id="npStatus" data-node-field="status">${['online', 'warning', 'critical', 'offline'].map(k => `<option value="${k}" ${node.status === k ? 'selected' : ''}>${STATUS_LABEL[k]}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label for="npType">图标 / 设备类型</label><select id="npType" data-node-field="iconType">${iconTypeOptions(node)}</select></div>
    <div class="field"><label for="npModel">型号 / 角色 / 版本 <span class="opt">选填，写入资产表</span></label><input id="npModel" data-node-field="model" maxlength="80" value="${esc(node.model)}" autocomplete="off" placeholder="如 Nginx 1.20 · Ubuntu 20.04"></div>
    <div class="field"><label for="npTags">标签 <span class="opt">逗号分隔，最多 8 个</span></label><input id="npTags" data-node-field="tags" maxlength="120" value="${esc(node.tags.join('，'))}" autocomplete="off" placeholder="DMZ，对外业务"></div>
    <div class="field"><label for="npNotes">资产备注 <span class="opt">选填，仅保存在本机</span></label><textarea id="npNotes" data-node-field="notes" maxlength="500" placeholder="记录资产用途、负责人或授权范围。">${esc(node.notes)}</textarea></div>

    <div class="form-section-label">系统档案与权限</div>
    <div class="field"><label for="npOs">操作系统档案 <span class="opt">网关 / 防火墙 / 服务器具体到系统</span></label><select id="npOs" data-node-field="osId">${osOptionsHTML(node)}</select></div>
    ${osProfileCardHTML(node)}
    <div class="field" style="margin-top:11px"><label for="npPriv">当前权限级别 <span class="opt">影响历史漏洞匹配排序</span></label><div class="priv-select-wrap" style="--pc:${priv.color}"><span class="priv-select-ico priv-${esc(priv.id)}" id="npPrivIco" aria-hidden="true">${privIconSvg(priv.id)}</span><select id="npPriv" data-node-field="privilege">${privOptionsHTML(node)}</select></div></div>
    <div class="priv-desc priv-${esc(priv.id)}" style="--pc:${priv.color}"><span class="priv-desc-ico" aria-hidden="true">${privIconSvg(priv.id)}</span><span>${esc(priv.desc)}</span></div>
    ${kbMatchPanelHTML(node)}

    <div class="form-section-label" style="margin-top:16px">图标外观</div>
    <div class="field-row icon-style-row">
      <div class="field"><label>图标风格</label>${nodeSegHTML(node, 'iconStyle', styleOpts)}</div>
      <div class="field"><label>图示动效</label>${nodeSegHTML(node, 'iconMotion', motionOpts)}</div>
    </div>
    ${customHint}
    <p class="form-hint">节点坐标 (${Math.round(node.x)}, ${Math.round(node.y)}) · 相连 ${state.links.filter(l => l.from === node.id || l.to === node.id).length} 条链路 · 直接在画布中拖拽图标即可调整位置。</p>
  </div>`;
}
function nodeInspectorHTML(node) {
  const eff = effectiveNodeStatus(node), accent = nodeAccent(node), risk = nodeRiskInfo(node), tab = state.nodeTab || 'props';
  const openCount = openFindings(node).length;
  const osP = findOsProfile(node.osId), priv = findPrivilege(node.privilege);
  const orbCls = (node.type !== 'custom' && node.iconStyle === 'classic') ? ' style-classic' : '';
  const kbPending = matchVulnsForNode(node).filter(m => !m.already).length;
  return `<div class="node-insp-top">
    <div class="nit-row">
      <div class="nit-orb${orbCls}" style="--accent:${accent};--accent-soft:${hexToRgba(accent, 0.32)}">${nodeArtHTML(node)}</div>
      <div class="nit-main"><div class="nit-name" id="nitName">${esc(node.name)}</div><div class="nit-ip" id="nitIp">${esc(node.ip || '未填写 IP 地址')}</div></div>
      <button class="nit-close" data-action="close-insp" title="关闭 / 取消选择" aria-label="关闭详情">${SVG_X}</button>
    </div>
    <div class="nit-tags">
      <span class="chip status-${eff}">${STATUS_LABEL[eff]}</span>
      <span class="chip accent">${node.type === 'custom' ? esc((customIconFor(node) || {}).name || '自定义图标') : esc(NODE_TYPES[node.type].label)}</span>
      ${osP ? `<span class="chip os-chip" style="--oc:${osP.color};--oc-soft:${hexToRgba(osP.color, 0.13)};--oc-line:${hexToRgba(osP.color, 0.36)}"><i></i>${esc(osP.short)}</span>` : ''}
      ${priv.id !== 'unknown' ? `<span class="chip priv-chip priv-${esc(priv.id)}" style="--pc:${priv.color};--pc-soft:${hexToRgba(priv.color, 0.12)};--pc-line:${hexToRgba(priv.color, 0.34)}" title="权限级别：${esc(priv.desc)}">${privIconSvg(priv.id)}权限 · ${esc(priv.label)}</span>` : ''}
      ${kbPending > 0 ? `<button type="button" class="chip kb-chip" data-action="goto-kb-match" title="查看并加入历史漏洞候选"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/></svg>历史漏洞 ${kbPending} 条候选</button>` : ''}
      ${node.findings.length ? `<span class="chip sev-${risk ? risk.sev : 'low'}">${openCount} 项待处置 / 共 ${node.findings.length} 项</span>` : ''}
      ${isAttacked(node) ? `<span class="chip sev-critical">正遭受 DDoS 攻击</span>` : ''}
    </div>
    <div class="nit-actions">
      <button class="primary-btn sm" data-action="node-report">${SVG_SPARK}生成漏洞报告</button>
      <button class="ghost-btn sm" data-action="focus-node" title="在画布中定位该节点">定位</button>
    </div>
  </div>
  <div class="insp-tabs">
    <button class="insp-tab ${tab === 'props' ? 'active' : ''}" data-insp-tab="props">属性</button>
    <button class="insp-tab ${tab === 'traffic' ? 'active' : ''}" data-insp-tab="traffic">流量</button>
    <button class="insp-tab ${tab === 'vuln' ? 'active' : ''}" data-insp-tab="vuln">PoC 与漏洞 <span class="tab-count ${node.findings.length ? '' : 'zero'}">${node.findings.length}</span></button>
  </div>
  <div class="insp-scroll" id="nodeInspScroll">${nodeTabHTML(node)}</div>
  <div class="insp-foot"><span class="autosave"><i></i>属性修改会自动保存到本机</span><button class="ghost-btn sm danger" data-action="delete-node">${SVG_TRASH}删除节点</button></div>`;
}

/* ---------- 链路检查器 ---------- */
function linkInspectorHTML(link) {
  const a = findNode(link.from), b = findNode(link.to);
  return `<div class="insp-head">
    <div class="insp-eyebrow">LINK · 链路详情</div>
    <h2 class="insp-title"><span class="title-main" id="linkTitle">${esc(link.name || '网络链路')}</span></h2>
    <div class="insp-sub" id="linkSub">${esc(link.protocol)} · ${esc(a ? a.name : '?')} ↔ ${esc(b ? b.name : '?')}</div>
    <button class="insp-close" data-action="close-insp" aria-label="关闭链路详情">${SVG_X}</button>
  </div>
  <div class="insp-scroll"><div class="insp-body">
    <div class="link-live-card" id="linkLiveCard">
      <div class="llc-top"><div><div class="llc-label">实时吞吐（仿真）</div><div class="llc-val" id="linkLiveVal">--</div></div><span class="llc-state ok" id="linkLiveState">正常</span></div>
      <div class="llc-util"><div class="llc-util-top"><span>带宽利用率</span><span id="linkUtilText">0%</span></div><div class="llc-bar"><i id="linkUtilBar" style="width:0%"></i></div></div>
      <div class="llc-grid">
        <div class="llc-cell"><span>剩余带宽</span><b id="linkCap">--</b></div>
        <div class="llc-cell"><span>丢包率</span><b id="linkLoss">--</b></div>
        <div class="llc-cell"><span>当前时延</span><b id="linkLat">--</b></div>
      </div>
    </div>
    <div class="endpoint-row">
      <button class="endpoint" data-select-node="${esc(a ? a.id : '')}" title="查看起点节点"><span>起点</span><b>${esc(a ? a.name : '未知')}</b></button>
      <span class="endpoint-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/></svg></span>
      <button class="endpoint" data-select-node="${esc(b ? b.id : '')}" title="查看终点节点"><span>终点</span><b>${esc(b ? b.name : '未知')}</b></button>
    </div>
    <div class="form-section-label">链路属性</div>
    <div class="field"><label for="lfName">链路名称</label><input id="lfName" data-link-field="name" maxlength="40" value="${esc(link.name)}" autocomplete="off" placeholder="如 核心上联"></div>
    <div class="field"><label for="lfProtocol">协议 / 用途</label><input id="lfProtocol" data-link-field="protocol" maxlength="14" value="${esc(link.protocol)}" autocomplete="off" placeholder="TCP / HTTPS / TRUNK"></div>
    <div class="field-row">
      <div class="field"><label for="lfBandwidth">链路带宽</label><div class="input-with-unit"><input id="lfBandwidth" data-link-field="bandwidth" type="number" min="10" max="100000" step="10" inputmode="decimal" value="${link.bandwidth}"><span>Mbps</span></div></div>
      <div class="field"><label for="lfBase">基准流量</label><div class="input-with-unit"><input id="lfBase" data-link-field="baseTraffic" type="number" min="0" max="100000" step="10" inputmode="decimal" value="${link.baseTraffic}"><span>Mbps</span></div></div>
    </div>
    <div class="field"><label for="lfLatency">基准时延</label><div class="input-with-unit"><input id="lfLatency" data-link-field="latency" type="number" min="0.2" max="500" step="0.5" inputmode="decimal" value="${link.latency}"><span>ms</span></div></div>
    <button class="ghost-btn sm danger" data-action="delete-link" style="width:100%;margin-top:2px">${SVG_TRASH}删除这条链路</button>
    <p class="form-hint" id="linkLimitHint">修改带宽、基准流量或时延后会立即刷新仿真与链路颜色。</p>
  </div></div>`;
}

function renderInspector() {
  const insp = $('#inspector'); if (!insp) return;
  if (state.selectedKind === 'node') {
    const node = findNode(state.selectedId);
    if (node) { insp.innerHTML = nodeInspectorHTML(node); updateNodeTrafficUI(); return; }
    state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false;
  }
  if (state.selectedKind === 'link') {
    const link = findLink(state.selectedId);
    if (link) { insp.innerHTML = linkInspectorHTML(link); updateLinkInspectorUI(); return; }
    state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false;
  }
  if (state.selectedKind === 'zone' && typeof zoneInspectorHTML === 'function') {
    const zone = findZone(state.selectedId);
    if (zone) { insp.innerHTML = zoneInspectorHTML(zone); return; }
    state.selectedKind = null; state.selectedId = null; state.mobileInspectorOpen = false;
  }
  insp.innerHTML = monitorHTML();
  updateMonitorUI();
}

function updateNodeTrafficUI() {
  if (!$('#ntIn')) return;
  const node = findNode(state.selectedId); if (!node) return;
  const f = state._nodeFlows[node.id] || { in: 0, out: 0 };
  $('#ntIn').innerHTML = rateHTML(f.in); $('#ntOut').innerHTML = rateHTML(f.out);
  const alertEl = $('#ntAlert');
  let alertHtml = '';
  if (isAttacked(node)) alertHtml = `<div class="traffic-alert"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 15H4z"/><path d="M12 9.5v4M12 16.3h.01"/></svg><span>该节点正遭受 DDoS 流量冲击，${state.links.filter(l => { const s = state._linkSim[l.id]; return s && s.malicious; }).length} 条相邻链路处于恶意拥塞状态，入站流量显著抬升。</span></div>`;
  else if (node.status === 'offline') alertHtml = `<div class="traffic-alert"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v9M7 6.5a8 8 0 1 0 10 0"/></svg><span>节点当前设为离线状态，相连链路流量已归零；可在「属性」中恢复为在线。</span></div>`;
  else if (state.simulation.mode === 'peak') alertHtml = `<div class="traffic-alert info">${SVG_SPARK.replace('<svg ', '<svg ')}<span>业务高峰场景已生效：该节点相连链路流量较基线明显抬升，请关注带宽利用率与丢包率变化。</span></div>`;
  else if (openFindings(node).length) { const risk = nodeRiskInfo(node); if (risk && ['critical', 'high'].includes(risk.sev)) alertHtml = `<div class="traffic-alert info">${SVG_SHIELD.replace('<svg ', '<svg ')}<span>该目标存在 ${openFindings(node).length} 项未闭环漏洞，可切换到「PoC 与漏洞」上传对应 PoC，并生成漏洞评估报告。</span></div>`; }
  alertEl.innerHTML = alertHtml; alertEl.hidden = !alertHtml;
  const hist = (state._nodeHist && state._nodeHist[node.id]) || [f.in + f.out];
  const geo = sparkGeometry(hist, 320, 62, 4, 6);
  const ln = $('#ntLine'), ar = $('#ntArea');
  if (ln) ln.setAttribute('d', geo.line); if (ar) ar.setAttribute('d', geo.area);
  const inc = state.links.filter(l => l.from === node.id || l.to === node.id).map(l => ({ l, s: state._linkSim[l.id] || { flow: 0, util: 0, down: true } })).sort((a, b) => b.s.flow - a.s.flow);
  $('#ntLinkCount').textContent = `${inc.length} 条`;
  const list = $('#ntLinks');
  if (!inc.length) list.innerHTML = `<div class="vuln-empty" style="padding:18px 12px"><span>该节点还没有相连链路。<br>点击画布工具栏的「连线」按钮，把节点连接起来。</span></div>`;
  else list.innerHTML = inc.map(({ l, s }) => {
    const other = findNode(l.from === node.id ? l.to : l.from);
    const cls = s.down ? 'down' : (s.util >= 0.86 || s.malicious) ? 'hot' : '';
    return `<div class="node-link-row ${cls}" data-select-link="${esc(l.id)}" title="点击查看链路详情">
      <span class="nl-dot"></span><span class="nl-name">${esc(other ? other.name : '未知节点')}</span>
      <span class="nl-proto">${esc(l.protocol)}</span><span class="nl-val">${s.down ? '已中断' : fmtRate(s.flow)}</span>
    </div>`;
  }).join('');
}

function updateLinkInspectorUI() {
  if (!$('#linkLiveVal')) return;
  if (state.selectedKind !== 'link') return;
  const link = findLink(state.selectedId); if (!link) return;
  const s = state._linkSim[link.id] || { flow: 0, util: 0, loss: 0, latency: 0, down: true };
  $('#linkLiveVal').innerHTML = `${rateHTML(s.flow)}`;
  const st = $('#linkLiveState');
  let label = '正常', cls = 'ok';
  if (s.down) { label = '链路中断'; cls = 'down'; }
  else if (s.malicious) { label = '恶意拥塞'; cls = 'hot'; }
  else if (s.util >= 0.86) { label = '链路拥塞'; cls = 'hot'; }
  else if (s.util >= 0.72) { label = '高负载'; cls = 'warn'; }
  st.textContent = label; st.className = 'llc-state ' + cls;
  const pct = s.down ? 0 : Math.min(100, s.util * 100);
  $('#linkUtilText').textContent = `${pct.toFixed(1)}%`;
  const bar = $('#linkUtilBar'); bar.style.width = pct.toFixed(1) + '%'; bar.className = cls === 'warn' ? 'warn' : (cls === 'hot' || cls === 'down') ? 'hot' : '';
  $('#linkCap').textContent = fmtRate(Math.max(0, link.bandwidth - s.flow));
  $('#linkLoss').textContent = `${s.down ? '100.00' : s.loss.toFixed(2)}%`;
  $('#linkLat').textContent = `${s.latency.toFixed(1)} ms`;
  updateLinkLimitHint(link);
}
/* 解释「改了基准流量仍显示拥塞」的原因：链路带宽上限是否卡住了实时吞吐，并给出恢复阈值 */
function updateLinkLimitHint(link) {
  const hint = $('#linkLimitHint'); if (!hint || !link) return;
  const bw = clamp(Number(link.bandwidth) || 1000, 10, 100000);
  const base = clamp(Number(link.baseTraffic) || 0, 0, 100000);
  /* 与 computeSimJS 的流量波动一致：wave 峰值约 1.085，吞吐上限 0.985×带宽，util≥0.86 显示拥塞 */
  const peakRaw = base * 1.085 / bw;
  const peakPct = Math.min(98.5, peakRaw * 100);
  const suggestBw = base > 0 ? clamp(Math.ceil((base * 1.085 / 0.72) / 10) * 10, 10, 100000) : 10;
  const maxBase = Math.max(0, Math.floor((bw * 0.72) / 1.085));
  let cls = 'form-hint', html = '';
  if (base > 0 && peakRaw > 0.86) {
    cls = 'form-hint hot';
    const head = base > bw
      ? `当前基准流量 <b>${base}</b> Mbps 是链路带宽 <b>${bw}</b> Mbps 的 <b>${(base / bw).toFixed(1)} 倍</b>，实时吞吐被带宽上限限制为 ${fmtRate(bw * 0.985)}，最高利用率 ${peakPct.toFixed(1)}%，所以仍会显示拥塞。`
      : `当前基准流量 <b>${base}</b> Mbps 已接近链路带宽 <b>${bw}</b> Mbps，流量波动峰值利用率约 ${peakPct.toFixed(1)}%，仍会显示${peakRaw >= 0.95 ? '严重拥塞' : '拥塞'}。`;
    html = head + `<br>把「链路带宽」调到 ≥ <b>${suggestBw}</b> Mbps，或把「基准流量」降到 ≤ <b>${maxBase}</b> Mbps 才会恢复正常。<button type="button" class="ghost-btn sm" data-action="match-link-bandwidth" style="width:100%;margin-top:6px">一键匹配带宽（${suggestBw} Mbps）</button>`;
  } else if (base > 0 && peakRaw > 0.72) {
    cls = 'form-hint warn';
    html = `当前基准流量 <b>${base}</b> Mbps / 链路带宽 <b>${bw}</b> Mbps，流量波动峰值利用率约 ${peakPct.toFixed(1)}%，处于高负载。可把带宽调到 ≥ <b>${suggestBw}</b> Mbps 或基准流量降到 ≤ <b>${maxBase}</b> Mbps 回到正常。<button type="button" class="ghost-btn sm" data-action="match-link-bandwidth" style="width:100%;margin-top:6px">一键匹配带宽（${suggestBw} Mbps）</button>`;
  } else {
    html = base === 0
      ? `基准流量为 <b>0</b> Mbps，链路没有业务流量；修改带宽、基准流量或时延会立即刷新仿真与链路颜色。`
      : `修改带宽、基准流量或时延会立即刷新仿真与链路颜色；当前基准利用率约 <b>${Math.round(base / bw * 100)}%</b>，运行正常。`;
  }
  /* 内容未变时不重写 innerHTML：避免定时 tick 或输入框失焦触发 change 时把提示里的按钮节点换掉、吞掉点击 */
  const sig = cls + '|' + html;
  if (hint.dataset.sig === sig) return;
  hint.dataset.sig = sig;
  hint.className = cls;
  hint.innerHTML = html;
}
function matchLinkBandwidthToTraffic() {
  if (state.selectedKind !== 'link') return;
  const link = findLink(state.selectedId); if (!link) return;
  const base = clamp(Number(link.baseTraffic) || 0, 0, 100000);
  const bw = base > 0 ? clamp(Math.ceil((base * 1.085 / 0.72) / 10) * 10, 10, 100000) : 10;
  link.bandwidth = bw;
  const inp = $('#lfBandwidth'); if (inp) inp.value = String(bw);
  cancelLinkTrafficRefresh();
  primeHistory(); tick(); persistSoon();
  toast(`已将链路带宽调整为 ${bw} Mbps`, 'success', 1800);
}

/* ---------- 检查器事件处理 ---------- */
function focusSelectedNode() {
  const node = findNode(state.selectedId); if (!node) return;
  const c = $('#canvas'); const mobile = isMobileLayout();
  const z = Math.max(state.view.zoom, mobile ? 0.78 : 0.92);
  state.view.zoom = z;
  state.view.panX = c.clientWidth / 2 - node.x * z;
  state.view.panY = c.clientHeight * (mobile ? 0.46 : 0.52) - node.y * z;
  applyTransform(); persistSoon();
  if (mobile) { state.mobileInspectorOpen = false; syncDrawers(); }
}
function handleNodeSeg(field, value) {
  if (state.selectedKind !== 'node') return;
  const node = findNode(state.selectedId); if (!node || node.type === 'custom') return;
  if (field === 'iconStyle' && (value === 'dark' || value === 'classic')) node.iconStyle = value;
  else if (field === 'iconMotion' && ['auto', 'static', 'dynamic'].includes(value)) node.iconMotion = value;
  else return;
  renderNodes(); if (typeof updateAllLinkGeometry === 'function') updateAllLinkGeometry(); syncSelectionClasses(); syncNodeLinkSource();
  rerenderInspectorKeepScroll(); persistSoon();
}
function addKbFindingToNode(nodeId, kbId) {
  const node = findNode(nodeId); const entry = VULN_KB.find(v => v.id === kbId);
  if (!node || !entry) return false;
  if ((node.findings || []).some(f => isFindingFromKb(f, entry))) return false;
  const draft = kbFindingDraft(entry, findOsProfile(node.osId));
  node.findings.push(normalizeFinding({ ...draft, id: uid('f'), createdAt: Date.now(), updatedAt: Date.now() }));
  return true;
}
function refreshAfterKbChange(node) {
  renderNodes(); if (typeof updateAllLinkGeometry === 'function') updateAllLinkGeometry(); syncSelectionClasses(); syncNodeLinkSource();
  rerenderInspectorKeepScroll(); tick(); persistSoon();
  if (state.nodeTab === 'vuln') renderInspector();
}
function addAllKbFindingsToNode(nodeId) {
  const node = findNode(nodeId); if (!node) return;
  const matches = matchVulnsForNode(node).filter(m => !m.already);
  let added = 0;
  for (const m of matches) if (addKbFindingToNode(nodeId, m.entry.id)) added++;
  if (!added) { toast('该系统的历史漏洞候选已全部加入', 'info', 1800); return; }
  refreshAfterKbChange(node);
  toast(`已加入 ${added} 条历史漏洞记录，可在「PoC 与漏洞」补充证据或删除误报`, 'success', 3000);
}
function addKbFindingToNodeUI(nodeId, kbId) {
  const node = findNode(nodeId); const entry = VULN_KB.find(v => v.id === kbId);
  if (!node || !entry) return;
  if (!addKbFindingToNode(nodeId, kbId)) { toast('该条历史漏洞已在漏洞记录中', 'info', 1600); return; }
  refreshAfterKbChange(node);
  toast(`已加入「${entry.cve}」漏洞记录，将自动写入评估报告`, 'success', 2400);
}
function gotoKbMatchPanel() {
  if (state.selectedKind !== 'node') return;
  state.nodeTab = 'props'; state._lastNodeTab = 'props';
  renderInspector();
  const sc = $('#inspector .insp-scroll'), el = $('#kbMatchPanel');
  if (sc && el) {
    const top = el.offsetTop - sc.offsetTop - 12;
    if (sc.scrollTo) sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); else sc.scrollTop = Math.max(0, top);
  }
}
function handleNodeFieldInput(el, isChange) {
  const node = findNode(state.selectedId); if (!node) return;
  const field = el.dataset.nodeField; const value = el.value;
  const elNode = nodeEls.get(node.id);
  if (field === 'name') {
    const name = value.trim().slice(0, 40) || '未命名节点';
    node.name = name;
    const nn = elNode && elNode.querySelector('.node-name'); if (nn) nn.textContent = value.trim() ? name : (isChange ? name : '');
    const inh = $('#nitName'); if (inh) inh.textContent = value.trim() ? name : (isChange ? name : '输入名称…');
    if (isChange && !value.trim()) el.value = name;
    persistSoon(); return;
  }
  if (field === 'ip') {
    node.ip = value.trim().slice(0, 40);
    const nm = elNode && elNode.querySelector('.node-meta'); if (nm) nm.textContent = nodeMetaText(node);
    const iip = $('#nitIp'); if (iip) iip.textContent = node.ip || '未填写 IP 地址';
    persistSoon(); return;
  }
  if (field === 'model') { node.model = value.slice(0, 80); persistSoon(); return; }
  if (field === 'osId') {
    const prevProf = findOsProfile(node.osId);
    const prof = findOsProfile(value);
    node.osId = prof ? prof.id : '';
    if (prof && (!node.privilege || node.privilege === 'unknown' || (prevProf && node.privilege === prevProf.defaultPriv))) {
      node.privilege = prof.defaultPriv || node.privilege || 'unknown';
    }
    renderNodes(); if (typeof updateAllLinkGeometry === 'function') updateAllLinkGeometry(); syncSelectionClasses(); syncNodeLinkSource();
    rerenderInspectorKeepScroll(); primeHistory(); tick(); persistSoon();
    return;
  }
  if (field === 'privilege') {
    if (!PRIV_MAP[value]) return;
    node.privilege = value;
    renderNodes(); if (typeof updateAllLinkGeometry === 'function') updateAllLinkGeometry(); syncSelectionClasses(); syncNodeLinkSource();
    rerenderInspectorKeepScroll(); tick(); persistSoon();
    return;
  }
  if (field === 'notes') { node.notes = value.slice(0, 500); persistSoon(); return; }
  if (field === 'tags') {
    node.tags = [...new Set(value.split(/[,，;；]/).map(x => x.trim()).filter(Boolean).map(x => x.slice(0, 20)))].slice(0, 8);
    persistSoon(); return;
  }
  if (field === 'status') {
    if (!STATUS_LABEL[value]) return;
    node.status = value;
    updateNodeStates(); renderInspector(); primeHistory(); tick(); persistSoon();
    return;
  }
  if (field === 'iconType') {
    if (value === 'snapshot') { node.type = 'custom'; node.iconId = null; }
    else if (value.startsWith('custom:')) {
      const icon = state.customIcons.find(c => c.id === value.slice(7)); if (!icon) return;
      node.type = 'custom'; node.iconId = icon.id; node.customSnapshot = { name: icon.name, color: icon.color, anim: icon.anim, dataUrl: icon.dataUrl };
    } else if (NODE_TYPES[value]) {
      const oldType = node.type, oldDef = (NODE_TYPES[oldType] || {}).defaultOs || '';
      const nt = NODE_TYPES[value];
      node.type = value; node.iconId = null; node.customSnapshot = null;
      if (nt.defaultOs && (!node.osId || node.osId === oldDef)) {
        node.osId = nt.defaultOs;
        if (!node.privilege || node.privilege === 'unknown' || node.privilege === (NODE_TYPES[oldType] || {}).defaultPriv) node.privilege = nt.defaultPriv || 'unknown';
        const np = findOsProfile(nt.defaultOs); if (np && nt.model && (!node.model || node.model === (NODE_TYPES[oldType] || {}).model)) node.model = `${nt.model} · ${np.name}`;
      }
    }
    else return;
    renderNodes(); if (typeof updateAllLinkGeometry === 'function') updateAllLinkGeometry(); syncSelectionClasses(); syncNodeLinkSource(); rerenderInspectorKeepScroll(); tick(); persistSoon();
    return;
  }
}
/* 链路数值字段输入时即时刷新仿真与状态样式（rAF 合并），不再等 change/失焦或 1.2s 定时 tick；
   修复：将拥堵链路流量改回正常值后，未失焦（或仿真暂停）时仍残留「堵塞变红」的问题。 */
let linkTrafficRefreshRaf = 0;
function cancelLinkTrafficRefresh() {
  if (!linkTrafficRefreshRaf) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(linkTrafficRefreshRaf);
  else clearTimeout(linkTrafficRefreshRaf);
  linkTrafficRefreshRaf = 0;
}
/* 数值输入阶段直接同步 tick：不依赖失焦/回车/定时器，也不依赖 WebView 键盘弹出时的 rAF 调度 */
function scheduleLinkTrafficRefresh() {
  cancelLinkTrafficRefresh();
  try { tick(); } catch (e) {}
}
function handleLinkFieldInput(el, isChange) {
  const link = findLink(state.selectedId); if (!link) return;
  const field = el.dataset.linkField; const raw = el.value;
  if (field === 'name') {
    link.name = raw.trim().slice(0, 40) || (isChange ? '网络链路' : raw);
    if (isChange && !raw.trim()) el.value = link.name;
    const t = $('#linkTitle'); if (t) t.textContent = link.name || '输入链路名称…';
  } else if (field === 'protocol') {
    link.protocol = raw.trim().slice(0, 14) || (isChange ? 'TCP' : '');
    if (isChange && !raw.trim()) el.value = link.protocol;
    const s = $('#linkSub'); const a = findNode(link.from), b = findNode(link.to);
    if (s) s.textContent = `${link.protocol || '自定义'} · ${a ? a.name : '?'} ↔ ${b ? b.name : '?'}`;
    applyLinkMetricsDOM();
  } else if (field === 'bandwidth' || field === 'baseTraffic' || field === 'latency') {
    if (raw === '' && !isChange) return;
    let v = Number(raw);
    if (!isFinite(v)) return;
    if (field === 'bandwidth') link.bandwidth = clamp(v, 10, 100000);
    if (field === 'baseTraffic') link.baseTraffic = clamp(v, 0, 100000);
    if (field === 'latency') link.latency = clamp(v, 0.2, 500);
    if (isChange) {
      cancelLinkTrafficRefresh();
      el.value = link[field];
      primeHistory(); tick();
    } else {
      scheduleLinkTrafficRefresh();
    }
  }
  persistSoon();
}
function bindInspectorEvents() {
  const insp = $('#inspector');
  insp.addEventListener('click', e => {
    const tab = e.target.closest('[data-insp-tab]');
    if (tab) { switchNodeTab(tab.dataset.inspTab); return; }
    const actionEl = e.target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      if (action === 'close-insp') { clearSelection(); return; }
      if (action === 'node-report') { if (state.selectedId) openReport(state.selectedId); return; }
      if (action === 'focus-node') { focusSelectedNode(); return; }
      if (action === 'delete-node') { if (state.selectedId) deleteNode(state.selectedId); return; }
      if (action === 'add-finding') { if (state.selectedId) openFindingModal({ mode: 'new', nodeId: state.selectedId }); return; }
      if (action === 'quick-poc') {
        if (!state.selectedId) return;
        const inp = $('#quickPocInput'); inp.dataset.nodeId = state.selectedId; inp.value = ''; inp.click(); return;
      }
      if (action === 'download-poc') { downloadPocById(actionEl.dataset.pocId); return; }
      if (action === 'edit-finding') {
        const card = actionEl.closest('[data-finding-id]'); if (card) openFindingModal({ mode: 'edit', nodeId: card.dataset.nodeId, findingId: card.dataset.findingId }); return;
      }
      if (action === 'attach-poc') {
        const card = actionEl.closest('[data-finding-id]'); if (!card) return;
        const inp = $('#attachPocInput'); inp.dataset.nodeId = card.dataset.nodeId; inp.dataset.findingId = card.dataset.findingId; inp.value = ''; inp.click(); return;
      }
      if (action === 'delete-finding') {
        const card = actionEl.closest('[data-finding-id]'); if (card) deleteFinding(card.dataset.nodeId, card.dataset.findingId); return;
      }
      if (action === 'delete-link') { if (state.selectedId) deleteLink(state.selectedId); return; }
      if (action === 'match-link-bandwidth') { matchLinkBandwidthToTraffic(); return; }
      if (action === 'delete-zone') { if (state.selectedId) deleteZone(state.selectedId); return; }
      if (action === 'open-report') { openReport(actionEl.dataset.target || '__all__'); return; }
      if (action === 'kb-add-one') { if (state.selectedId) addKbFindingToNodeUI(state.selectedId, actionEl.dataset.kbId); return; }
      if (action === 'kb-add-all') { if (state.selectedId) addAllKbFindingsToNode(state.selectedId); return; }
      if (action === 'goto-kb-match') { gotoKbMatchPanel(); return; }
    }
    const segBtn = e.target.closest('[data-node-seg] [data-seg-value]');
    if (segBtn) { handleNodeSeg(segBtn.closest('[data-node-seg]').dataset.nodeSeg, segBtn.dataset.segValue); return; }
    const selLink = e.target.closest('[data-select-link]');
    if (selLink) { selectLink(selLink.dataset.selectLink); return; }
    const selNode = e.target.closest('[data-select-node]');
    if (selNode && selNode.dataset.selectNode) { selectNode(selNode.dataset.selectNode); return; }
    const selKind = e.target.closest('[data-select-kind]');
    if (selKind) {
      if (selKind.dataset.selectKind === 'node') selectNode(selKind.dataset.selectId);
      else if (selKind.dataset.selectKind === 'link') selectLink(selKind.dataset.selectId);
      return;
    }
  });
  const handler = e => {
    const nf = e.target.closest('[data-node-field]'); if (nf) { handleNodeFieldInput(nf, e.type === 'change'); return; }
    const lf = e.target.closest('[data-link-field]'); if (lf) { handleLinkFieldInput(lf, e.type === 'change'); return; }
    const zf = e.target.closest('[data-zone-field]'); if (zf) { handleZoneFieldInput(zf, e.type === 'change'); return; }
  };
  insp.addEventListener('input', handler);
  insp.addEventListener('change', handler);

  /* 拖拽 PoC 到快速上传区域 */
  insp.addEventListener('dragover', e => {
    const dz = e.target.closest('#quickPocDrop');
    if (dz) { e.preventDefault(); e.stopPropagation(); dz.classList.add('dragover'); }
  });
  insp.addEventListener('dragleave', e => { const dz = e.target.closest('#quickPocDrop'); if (dz) dz.classList.remove('dragover'); });
  insp.addEventListener('drop', e => {
    const dz = e.target.closest('#quickPocDrop'); if (!dz) return;
    e.preventDefault(); e.stopPropagation(); dz.classList.remove('dragover');
    const node = findNode(state.selectedId); if (!node) return;
    const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length) quickUploadPocs(node.id, files);
  });

  /* 全局拖拽 PoC 进浏览器时避免跳转 */
  window.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { if (e.target.closest('#quickPocDrop') || e.target.closest('#customUploadBtn')) e.preventDefault(); } });
  window.addEventListener('drop', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files') && !e.target.closest('#quickPocDrop') && !e.target.closest('#customUploadBtn')) e.preventDefault(); });
}