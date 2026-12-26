/* ============================================================
 * 02B · 性能层（v1.3.0）
 *  · Rust → WebAssembly 计算内核：力导向自动布局 + 流量仿真批量计算（JS 回退保留）
 *  · Web Worker 后台分片生成节点 / 链路标记，主线程按帧预算分批挂载
 *  · 预渲染：内置图标异步栅格化为共享位图；平移结束后视口裁剪；低缩放 LOD
 *  · 密集图节点局部增量更新，避免每次属性修改全量重建 DOM
 * ============================================================ */

/* ---------- Rust / WASM 引擎（js0a_wasm.js 内嵌 CYRIL_WASM_B64） ---------- */
const perfEngine = {
  ready: false, backend: 'js', ex: null, mem: null, layout: null, sim: null,
  layoutCalls: 0, layoutMs: 0, simCalls: 0, simMs: 0, lastError: ''
};

function perfB64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function perfInitEngine() {
  if (perfEngine.ready || perfEngine._tried) return Promise.resolve(perfEngine);
  perfEngine._tried = true;
  if (typeof CYRIL_WASM_B64 !== 'string' || typeof WebAssembly === 'undefined') {
    perfEngine.lastError = 'wasm unavailable';
    return Promise.resolve(perfEngine);
  }
  try {
    const bytes = perfB64ToBytes(CYRIL_WASM_B64);
    return WebAssembly.instantiate(bytes, {}).then(({ instance }) => {
      const ex = instance && instance.exports;
      if (!ex || typeof ex.cyril_layout_run !== 'function' || typeof ex.cyril_sim_run !== 'function') {
        throw new Error('wasm exports missing');
      }
      const buf = ex.memory.buffer;
      const lv = new Uint32Array(buf, ex.cyril_layout_view(), 3);
      const sv = new Uint32Array(buf, ex.cyril_sim_view(), 16);
      perfEngine.ex = ex;
      perfEngine.mem = buf;
      perfEngine.layout = {
        x: new Float32Array(buf, lv[0], 512),
        y: new Float32Array(buf, lv[1], 512),
        edges: new Uint32Array(buf, lv[2], 8192)
      };
      perfEngine.sim = {
        from: new Uint32Array(buf, sv[0], 4096), to: new Uint32Array(buf, sv[1], 4096),
        bw: new Float32Array(buf, sv[2], 4096), base: new Float32Array(buf, sv[3], 4096),
        lat: new Float32Array(buf, sv[4], 4096), phase: new Float32Array(buf, sv[5], 4096),
        hf: new Float32Array(buf, sv[6], 4096), offline: new Uint8Array(buf, sv[7], 512),
        flow: new Float32Array(buf, sv[8], 4096), util: new Float32Array(buf, sv[9], 4096),
        loss: new Float32Array(buf, sv[10], 4096), latout: new Float32Array(buf, sv[11], 4096),
        count: new Uint8Array(buf, sv[12], 4096), flags: new Uint8Array(buf, sv[13], 4096),
        nin: new Float32Array(buf, sv[14], 512), nout: new Float32Array(buf, sv[15], 512)
      };
      perfEngine.ready = true;
      perfEngine.backend = 'rust-wasm';
      return perfEngine;
    }).catch(e => { perfEngine.lastError = String(e && e.message ? e.message : e); return perfEngine; });
  } catch (e) {
    perfEngine.lastError = String(e && e.message ? e.message : e);
    return Promise.resolve(perfEngine);
  }
}

/* 流量仿真：与 computeSimJS 公式一致，批量数值交给 Rust 内核；失败返回 null 走 JS 回退 */
function perfComputeSim(clock) {
  const eng = perfEngine;
  if (!eng.ready || !eng.sim || !eng.ex) return null;
  const links = state.links || [], nodes = state.nodes || [];
  const m = links.length, nn = nodes.length;
  if (nn > 512 || m > 4096) return null;
  const linkSim = {}, nodeFlows = {};
  if (!m || !nn) {
    nodes.forEach(n => { nodeFlows[n.id] = { in: 0, out: 0 }; });
    state._linkSim = linkSim; state._nodeFlows = nodeFlows;
    state._total = 0; state._malicious = 0; state._activeLinks = 0;
    return { total: 0, malicious: 0, active: 0 };
  }
  const idx = new Map();
  for (let i = 0; i < nn; i++) idx.set(nodes[i].id, i);
  const S = eng.sim;
  for (let i = 0; i < nn; i++) S.offline[i] = effectiveNodeStatus(nodes[i]) === 'offline' ? 1 : 0;
  const mode = state.simulation.mode;
  const modeNum = mode === 'peak' ? 1 : mode === 'attack' ? 2 : mode === 'outage' ? 3 : 0;
  const failed = mode === 'outage' && state.simulation.failedLinkId ? findLink(state.simulation.failedLinkId) : null;
  const targetId = mode === 'attack' ? state.simulation.attackTarget : null;
  const targetIdx = (targetId && idx.has(targetId)) ? idx.get(targetId) : -1;
  const failedFrom = failed && idx.has(failed.from) ? idx.get(failed.from) : -1;
  const failedTo = failed && idx.has(failed.to) ? idx.get(failed.to) : -1;
  const outLinks = [];
  let failedIdx = -1, n = 0;
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    const a = idx.get(l.from), b = idx.get(l.to);
    if (a === undefined || b === undefined) continue;
    if (failed && l === failed) failedIdx = n;
    S.from[n] = a; S.to[n] = b;
    S.bw[n] = Math.max(10, Number(l.bandwidth) || 1000);
    S.base[n] = Math.max(0, Number(l.baseTraffic) || 0);
    S.lat[n] = Number(l.latency) || 2;
    S.phase[n] = hashStr(l.id) * Math.PI * 2;
    S.hf[n] = hashStr(l.id + 'f');
    outLinks.push(l);
    n++;
  }
  if (!n) {
    nodes.forEach(nd => { nodeFlows[nd.id] = { in: 0, out: 0 }; });
    state._linkSim = linkSim; state._nodeFlows = nodeFlows;
    state._total = 0; state._malicious = 0; state._activeLinks = 0;
    return { total: 0, malicious: 0, active: 0 };
  }
  if (modeNum === 3 && failedIdx < 0) { failedFrom = -1; failedTo = -1; }
  const t0 = performance.now();
  let ret = 0;
  try { ret = eng.ex.cyril_sim_run(clock, modeNum, n, failedIdx, failedFrom, failedTo, targetIdx, nn); }
  catch (e) { perfEngine.lastError = String(e && e.message ? e.message : e); return null; }
  perfEngine.simMs = performance.now() - t0;
  perfEngine.simCalls++;
  if (ret !== n) return null;
  for (let i = 0; i < nn; i++) nodeFlows[nodes[i].id] = { in: S.nin[i], out: S.nout[i] };
  let total = 0, malicious = 0, active = 0;
  for (let i = 0; i < n; i++) {
    const link = outLinks[i];
    const flags = S.flags[i];
    const down = (flags & 1) !== 0, mal = (flags & 2) !== 0;
    const sim = {
      flow: S.flow[i], util: S.util[i], loss: S.loss[i], latency: S.latout[i],
      malicious: mal, down: down,
      attackDir: (modeNum === 2 && targetId && link.to === targetId) ? 1 : -1,
      count: S.count[i], phase: S.phase[i], bandwidth: S.bw[i], base: S.base[i]
    };
    linkSim[link.id] = sim;
    if (!down) { total += sim.flow; if (mal) malicious += sim.flow; active++; }
  }
  state._linkSim = linkSim; state._nodeFlows = nodeFlows;
  state._total = total; state._malicious = malicious; state._activeLinks = active;
  return { total, malicious, active };
}

/* 力导向布局：xs / ys 为 Float64Array（原地更新），edges 为 Uint32Array(2m) */
function perfLayoutForceJS(n, xs, ys, edges) {
  const k = Math.sqrt((1120 * 640) / n) * 0.56;
  const dx = new Float64Array(n), dy = new Float64Array(n);
  const m = edges.length >> 1;
  for (let iter = 0; iter < 220; iter++) {
    dx.fill(0); dy.fill(0);
    for (let i = 0; i < n; i++) {
      const xi = xs[i], yi = ys[i];
      for (let j = i + 1; j < n; j++) {
        let ddx = xi - xs[j], ddy = yi - ys[j];
        let d = Math.hypot(ddx, ddy) || 0.01;
        const f = (k * k) / d;
        ddx /= d; ddy /= d;
        dx[i] += ddx * f; dy[i] += ddy * f;
        dx[j] -= ddx * f; dy[j] -= ddy * f;
      }
    }
    for (let q = 0; q < m; q++) {
      const a = edges[q * 2], b = edges[q * 2 + 1];
      let ddx = xs[a] - xs[b], ddy = ys[a] - ys[b];
      let d = Math.hypot(ddx, ddy) || 0.01;
      const f = (d * d) / k * 0.9;
      ddx /= d; ddy /= d;
      dx[a] -= ddx * f; dy[a] -= ddy * f;
      dx[b] += ddx * f; dy[b] += ddy * f;
    }
    const temp = Math.max(1.5, 44 * (1 - iter / 220));
    for (let i = 0; i < n; i++) {
      dx[i] -= xs[i] * 0.05; dy[i] -= ys[i] * 0.07;
      const len = Math.hypot(dx[i], dy[i]) || 0.01;
      const step = Math.min(len, temp);
      xs[i] += (dx[i] / len) * step;
      ys[i] += (dy[i] / len) * step;
    }
  }
}

function perfLayoutForce(n, xs, ys, edges) {
  const m = edges.length >> 1;
  const eng = perfEngine;
  if (eng.ready && eng.layout && n >= 2 && n <= 512 && m <= 8192) {
    try {
      eng.layout.x.set(xs); eng.layout.y.set(ys); eng.layout.edges.set(edges);
      const t0 = performance.now();
      const it = eng.ex.cyril_layout_run(n, m);
      const ms = performance.now() - t0;
      if (it > 0) {
        xs.set(eng.layout.x.subarray(0, n)); ys.set(eng.layout.y.subarray(0, n));
        perfEngine.layoutCalls++; perfEngine.layoutMs = ms;
        return { backend: 'rust-wasm', ms, iters: it };
      }
    } catch (e) { perfEngine.lastError = String(e && e.message ? e.message : e); }
  }
  const t0 = performance.now();
  perfLayoutForceJS(n, xs, ys, edges);
  return { backend: 'js', ms: performance.now() - t0, iters: 220 };
}

/* ---------- 纯函数：主线程局部更新与 Worker 后台生成共用同一份节点 / 链路模板 ---------- */
function cyrilEscHTML(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
  });
}

function cyrilBuildNodeHTML(it, ctx) {
  var artUrl = it.artUrl || '';
  var artHTML = artUrl ? '' : ((ctx && ctx.arts && ctx.arts[it.artKey]) || '');
  var badges = '';
  if (it.os || it.priv) {
    badges = '<div class="node-badges">'
      + (it.os ? '<span class="node-badge nb-os" style="--bc:' + cyrilEscHTML(it.os.color) + '" title="操作系统档案：' + cyrilEscHTML(it.os.name) + '"><i class="nb-dot"></i>' + cyrilEscHTML(it.os.short) + '</span>' : '')
      + (it.priv ? '<span class="node-badge nb-priv priv-' + cyrilEscHTML(it.priv.id) + '" style="--bc:' + cyrilEscHTML(it.priv.color) + '" title="权限级别：' + cyrilEscHTML(it.priv.label) + '">' + ((ctx && ctx.privs && ctx.privs[it.priv.id]) || '') + cyrilEscHTML(it.priv.short) + '</span>' : '')
      + '</div>';
  }
  var vuln = it.risk ? '<span class="node-vuln-badge sev-' + cyrilEscHTML(it.risk.sev) + '" title="' + it.risk.count + ' 项待处置漏洞">' + ((ctx && ctx.shield) || '') + it.risk.count + '</span>' : '';
  var iconCls = 'node-icon' + (artUrl ? ' art-pre' : '');
  var iconStyle = artUrl ? ' style="background-image:url(' + artUrl + ')"' : '';
  return '<div class="node ' + it.cls + '" data-id="' + cyrilEscHTML(it.id) + '" style="left:' + it.left + 'px;top:' + it.top + 'px;--accent:' + cyrilEscHTML(it.accent) + ';--accent-soft:' + cyrilEscHTML(it.accentSoft) + '">'
    + (it.attacked ? '<span class="node-attack-tag">DDoS 攻击</span>' : '<span class="node-attack-tag" hidden>DDoS 攻击</span>')
    + vuln
    + '<div class="node-orb">'
    + '<div class="' + iconCls + '"' + iconStyle + '>' + artHTML + '</div>'
    + '<span class="node-status-dot" title="' + cyrilEscHTML(it.statusTitle || '') + '"></span>'
    + '</div>'
    + '<div class="node-label"><div class="node-name">' + cyrilEscHTML(it.name) + '</div><div class="node-meta">' + cyrilEscHTML(it.meta) + '</div>' + badges + '</div>'
    + '</div>';
}

function cyrilBuildLinkHTML(it) {
  return '<g class="link-group ' + (it.cls || '') + '" data-id="' + cyrilEscHTML(it.id) + '">'
    + '<path class="link-hit" d="' + it.path + '"></path>'
    + '<path class="link-base" d="' + it.path + '"></path>'
    + '<g class="link-label" transform="translate(' + it.midX + ',' + it.midY + ')">'
    + '<rect class="link-label-bg" x="-52" y="-11" width="104" height="22" rx="11"></rect>'
    + '<text class="link-label-text" text-anchor="middle" dy="3.3">--</text>'
    + '</g></g>';
}

async function cyrilPerfWorkerMain() {
  'use strict';
  var CTX = { arts: {}, privs: {}, shield: '' };
  self.onmessage = async function (ev) {
    var m = ev.data;
    if (!m) return;
    if (m.type === 'ctx') { CTX = m.ctx || CTX; return; }
    if (m.type === 'route') {
      var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
      var res = null, err = '';
      try { res = cyrilPureRouteAll(m.job || {}); } catch (e) { err = String(e && e.message ? e.message : e); }
      var ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : 0) - t0;
      self.postMessage({ kind: 'route', token: m.token, sig: m.sig, result: res, error: err, ms: ms });
      return;
    }
    if (m.type === 'icon') {
      var url = '', ierr = '';
      try {
        if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') throw new Error('offscreen unsupported');
        var size = m.size || 128;
        var blob = new Blob([m.svg], { type: 'image/svg+xml' });
        var bmp = await createImageBitmap(blob);
        var cv = new OffscreenCanvas(size, size);
        var ctx2 = cv.getContext('2d');
        ctx2.drawImage(bmp, 0, 0, size, size);
        if (bmp.close) bmp.close();
        var outBlob = await cv.convertToBlob({ type: 'image/png' });
        if (typeof FileReaderSync !== 'undefined') {
          url = new FileReaderSync().readAsDataURL(outBlob);
        } else {
          url = await new Promise(function (resolve) {
            var fr = new FileReader();
            fr.onload = function () { resolve(String(fr.result || '')); };
            fr.onerror = function () { resolve(''); };
            fr.readAsDataURL(outBlob);
          });
        }
      } catch (e) { ierr = String(e && e.message ? e.message : e); }
      self.postMessage({ kind: 'icon', id: m.id, url: url, error: ierr });
      return;
    }
    if (m.type === 'job') {
      var items = m.items || [], html = '', i;
      if (m.kind === 'nodes') {
        for (i = 0; i < items.length; i++) html += cyrilBuildNodeHTML(items[i], CTX);
      } else {
        for (i = 0; i < items.length; i++) html += cyrilBuildLinkHTML(items[i]);
      }
      self.postMessage({ kind: m.kind, gen: m.gen, html: html, ids: m.ids || null });
    }
  };
}

/* ---------- 性能层运行态 ---------- */
const PERF_DENSE_NODES = 48;
const PERF_DENSE_WORK = 110;
const PERF_NODE_CHUNK = 8;
const PERF_LINK_CHUNK = 12;
const PERF_MOUNT_BUDGET_MS = 5.5;

const perfState = {
  inited: false, workerBroken: false, ctxVersion: 0, workerCtxVersion: -1,
  nodesGen: 0, linksGen: 0,
  nodesPend: null, linksPend: null,
  nodesMounted: 0, linksMounted: 0,
  queue: [], drainRaf: 0,
  firstNodeMs: 0, allNodesMs: 0, allLinksMs: 0, lastMountMs: 0,
  cullTimer: 0, lastCullHidden: 0,
  artUrls: new Map(), iconsPre: 0, iconsStarted: false,
  variantScanTimer: 0, variantScanBusy: false, variantFailed: new Set(),
  ctxCache: null, ctxSig: '',
  /* v1.3.6 路由缓存 / 后台路由 / 图标多线程栅格化统计 */
  routeSig: '', routeQuality: '', routeGeoms: null, routeComputes: 0, routeCacheHits: 0,
  routeMs: 0, routeWorkerMs: 0, routeWorkerRuns: 0, routeWorkerPending: 0, routePendingSig: '',
  routeToken: 0, routeWorkerNext: 0, routeLastError: '', routeScheduleTimer: 0, routeDragApplies: 0,
  routeLastMode: '', routeRequestedAt: 0, routeDragMs: 0, routeDragCalls: 0, routeUpgradeCalls: 0, routeUpgradeReasons: {},
  iconPending: new Map(), iconSeq: 0, iconNext: 0, iconWorkerRuns: 0, iconMainRuns: 0,
  iconFailures: 0, iconWorkerUnsupported: false
};
let perfWorkers = null;
let perfWorkerSeq = 0;

function perfIsDense() {
  const n = state && state.nodes ? state.nodes.length : 0;
  const l = state && state.links ? state.links.length : 0;
  return n >= PERF_DENSE_NODES || (n + l) >= PERF_DENSE_WORK;
}

function perfSyncCanvasDense() {
  const c = $('#canvas'); if (!c) return;
  const dense = perfIsDense();
  c.classList.toggle('dense', dense);
  if (document.body) document.body.classList.toggle('dense-mode', dense);
  if (!dense) c.classList.remove('lod-low');
}
/* 缓存画布尺寸：避免 tick 改写 DOM 后立刻读 clientWidth 触发强制同步布局 */
function perfViewportSize() {
  const c = $('#canvas');
  if (perfState.cw > 0 && perfState.ch > 0) return { w: perfState.cw, h: perfState.ch };
  const w = (c && c.clientWidth) || 800, h = (c && c.clientHeight) || 600;
  perfState.cw = w; perfState.ch = h;
  return { w: w, h: h };
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', function () { perfState.cw = 0; perfState.ch = 0; });
}

/* ---------- 图标预渲染（内置经典 / 暗色图标 + OS 变体异步栅格化为共享位图） ---------- */
function perfClassicSvgFor(type, osId) {
  const svg = (typeof classicSvgRaw === 'function') ? classicSvgRaw(type, osId || '') : (CLASSIC_ICONS[type] || CLASSIC_ICONS.server);
  return svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
}
function perfDarkSvgFor(type, osId) {
  const svg = (typeof darkSvgRaw === 'function') ? darkSvgRaw(type, osId || '') : (ICONS[type] || ICONS.server);
  const color = (NODE_TYPES[type] || NODE_TYPES.server).color;
  return svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" style="color:' + color + '" ');
}
function perfSvgToPngUrlMain(svgStr, size) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v || ''); } };
    try {
      const img = new Image();
      img.onload = function () {
        try {
          const cv = document.createElement('canvas');
          cv.width = size; cv.height = size;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, size, size);
          /* 实测 canvas.toBlob(PNG) 在本环境会触发 60~300ms 的异步编码排队，而 toDataURL(PNG) 仅 ~1ms；
             位图仅作为密集图 CSS background-image 缓存，4.8KB data URL 与 blob URL 等价且可同步取得 */
          finish(cv.toDataURL('image/png'));
        } catch (e) { finish(''); }
      };
      img.onerror = function () { finish(''); };
      /* 补全显式宽高：缺少 width/height 的 SVG 会按 150×150 默认尺寸解码，慢 3~5 倍 */
      let src = svgStr;
      if (!/^<svg[^>]*\swidth=/.test(src)) src = src.replace('<svg ', '<svg width="' + size + '" height="' + size + '" ');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
    } catch (e) { finish(''); }
  });
}
function perfHandleIconWorkerResult(m) {
  const spec = perfState.iconPending.get(m.id);
  if (!spec) return;
  if (m.url && !m.error) { spec.resolve(m.url); return; }
  perfState.iconFailures++;
  /* 当前 Chromium Worker 的 createImageBitmap 不支持解码 SVG Blob：探测到一次失败后，
     后续预渲染直接走主线程异步 Image + Canvas 栅格化，避免每个图标都浪费时间重试 */
  perfState.iconWorkerUnsupported = true;
  spec.fallback();
}
function perfSvgToPngUrl(svgStr, size) {
  if (typeof Image === 'undefined') return Promise.resolve('');
  let workers = perfWorkers;
  if (!workers && !perfState.workerBroken && typeof Worker !== 'undefined') workers = perfEnsureWorkers();
  if (workers && workers.length && !perfState.iconWorkerUnsupported && typeof OffscreenCanvas !== 'undefined') {
    const id = 'ic' + (++perfState.iconSeq);
    return new Promise(resolve => {
      let done = false;
      const spec = { timer: 0, worker: null, resolve: null, fallback: null };
      const finish = (v, fromWorker) => {
        if (done) return;
        done = true;
        const cur = perfState.iconPending.get(id);
        if (cur) { clearTimeout(cur.timer); perfState.iconPending.delete(id); }
        if (v) { if (fromWorker) perfState.iconWorkerRuns++; else perfState.iconMainRuns++; }
        resolve(v || '');
      };
      const worker = workers[(perfState.iconNext = (perfState.iconNext || 0) + 1) % workers.length];
      spec.worker = worker;
      spec.resolve = v => finish(v, true);
      spec.fallback = () => { perfSvgToPngUrlMain(svgStr, size).then(v => finish(v, false)); };
      spec.timer = setTimeout(() => {
        const cur = perfState.iconPending.get(id);
        if (cur) perfState.iconPending.delete(id);
        perfSvgToPngUrlMain(svgStr, size).then(v => finish(v, false));
      }, 2200);
      perfState.iconPending.set(id, spec);
      try { worker.postMessage({ type: 'icon', id: id, svg: svgStr, size: size }); }
      catch (e) {
        clearTimeout(spec.timer); perfState.iconPending.delete(id);
        perfState.iconFailures++;
        perfSvgToPngUrlMain(svgStr, size).then(v => finish(v, false));
      }
    });
  }
  perfState.iconMainRuns++;
  return perfSvgToPngUrlMain(svgStr, size);
}
function perfNodeArtKey(node) {
  if (node.type === 'custom') {
    const c = customIconFor(node);
    return c ? 'x:' + c.id : 'c:container:dynamic';
  }
  return cyrilArtKey(node);
}
function perfNodeArtInfo(node) {
  const key = perfNodeArtKey(node);
  return { key: key, url: perfState.artUrls.get(key) || '' };
}
function perfUpgradePreArt(key, url) {
  if (!perfIsDense() || !url) return;
  state.nodes.forEach(node => {
    const el = nodeEls.get(node.id); if (!el) return;
    const info = perfNodeArtInfo(node);
    if (info.key !== key || !info.url) return;
    const icon = el.querySelector('.node-icon'); if (!icon || icon.classList.contains('art-pre')) return;
    icon.classList.add('art-pre');
    icon.style.backgroundImage = 'url(' + url + ')';
    icon.innerHTML = '';
  });
}
/* 挂载与栅格化并行：挂载稍晚完成的节点在挂载结束后补贴已有的预渲染位图 */
function perfReapplyPreArt() {
  if (!perfIsDense()) return;
  state.nodes.forEach(node => {
    if (!node || node.type === 'custom') return;
    const el = nodeEls.get(node.id); if (!el) return;
    const icon = el.querySelector('.node-icon'); if (!icon || icon.classList.contains('art-pre')) return;
    const info = perfNodeArtInfo(node); if (!info.url) return;
    icon.classList.add('art-pre');
    icon.style.backgroundImage = 'url(' + info.url + ')';
    icon.innerHTML = '';
  });
}
async function perfRasterizeJobs(jobs) {
  for (let i = 0; i < jobs.length; i += 4) {
    const batch = jobs.slice(i, i + 4);
    await Promise.all(batch.map(async j => {
      const url = await perfSvgToPngUrl(j.svg, 128);
      if (!url) { if (j.keys) j.keys.forEach(k => { if (!perfState.artUrls.has(k)) perfState.variantFailed.add(k); }); return; }
      j.keys.forEach(k => {
        if (!perfState.artUrls.has(k)) perfState.iconsPre++;
        perfState.artUrls.set(k, url);
        perfState.variantFailed.delete(k);
        perfUpgradePreArt(k, url);
      });
    }));
    await new Promise(r => setTimeout(r, 0));
  }
  perfReapplyPreArt();
}
function perfVariantJobs() {
  const seen = new Set(), jobs = [];
  (state.nodes || []).forEach(n => {
    if (!n || n.type === 'custom') return;
    const key = perfNodeArtKey(n);
    if (seen.has(key) || perfState.artUrls.has(key) || perfState.variantFailed.has(key)) return;
    seen.add(key);
    const v = cyrilVisualForNode(n);
    const svg = n.iconStyle === 'classic' ? perfClassicSvgFor(v.type, v.osId) : perfDarkSvgFor(v.type, v.osId);
    jobs.push({ svg: svg, keys: [key] });
  });
  return jobs;
}
function perfScheduleVariantScan() {
  if (!perfIsDense() || !perfState.iconsStarted) return;
  perfReapplyPreArt();
  if (perfState.variantScanTimer || perfState.variantScanBusy) return;
  if (perfState.prerenderPromise) {
    /* 启动预渲染仍在进行时先等待，避免两轮栅格化互相抢占主线程 */
    perfState.variantScanTimer = setTimeout(() => { perfState.variantScanTimer = 0; perfScheduleVariantScan(); }, 200);
    return;
  }
  if (!perfState.variantFailed) perfState.variantFailed = new Set();
  perfState.variantScanTimer = setTimeout(async () => {
    perfState.variantScanTimer = 0;
    if (!perfIsDense() || !perfState.iconsStarted) return;
    perfReapplyPreArt();
    const jobs = perfVariantJobs();
    if (!jobs.length) return;
    perfState.variantScanBusy = true;
    try { await perfRasterizeJobs(jobs); } catch (e) {}
    perfState.variantScanBusy = false;
    perfReapplyPreArt();
    if (perfVariantJobs().length) perfScheduleVariantScan();
  }, 80);
}
function perfPrerenderAll(force) {
  /* 启动预渲染与外部调用共用同一个进行中的任务，避免重复栅格化 */
  if (perfState.prerenderPromise) return perfState.prerenderPromise;
  if (perfState.iconsStarted && !force) return Promise.resolve(perfState.iconsPre);
  perfState.iconsStarted = true;
  if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(0);
  perfState.prerenderPromise = (async () => {
    try {
      const jobs = [];
      TYPE_ORDER.forEach(t => jobs.push({ svg: perfClassicSvgFor(t, ''), keys: ['c:' + t + ':dynamic', 'c:' + t + ':static'] }));
      TYPE_ORDER.forEach(t => jobs.push({ svg: perfDarkSvgFor(t, ''), keys: ['d:' + t] }));
      await perfRasterizeJobs(jobs);
      /* 当前工程节点用到的 OS 变体图标：按需栅格化，避免启动时穷举全部 系统 × 类型 */
      const variantJobs = perfVariantJobs();
      if (variantJobs.length) await perfRasterizeJobs(variantJobs);
      return perfState.iconsPre;
    } finally {
      perfState.prerenderPromise = null;
    }
  })();
  return perfState.prerenderPromise;
}

/* ---------- Worker 池（后台多线程生成标记） ---------- */
function perfEnsureWorkers() {
  if (perfWorkers) return perfWorkers;
  if (perfState.workerBroken || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    perfState.workerBroken = true; return null;
  }
  let count = 2;
  try { count = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1)); } catch (e) {}
  try {
    const src = [
      "'use strict';",
      cyrilEscHTML.toString(),
      cyrilBuildNodeHTML.toString(),
      cyrilBuildLinkHTML.toString(),
      cyrilPureRouteAll.toString(),
      cyrilPerfWorkerMain.toString(),
      'cyrilPerfWorkerMain();'
    ].join('\n');
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const arr = [];
    for (let i = 0; i < count; i++) {
      const w = new Worker(url);
      w.onmessage = ev => perfWorkerMessage(ev.data);
      w.onerror = ev => perfWorkerFailed(ev);
      arr.push(w);
    }
    perfWorkers = arr;
    perfState.workerCtxVersion = -1;
    return perfWorkers;
  } catch (e) {
    perfState.workerBroken = true; perfWorkers = null; return null;
  }
}
function perfWorkerFailed() {
  if (perfState.workerBroken) return;
  perfState.workerBroken = true;
  try { if (perfWorkers) perfWorkers.forEach(w => w.terminate()); } catch (e) {}
  perfWorkers = null;
  const hadNodes = !!perfState.nodesPend, hadLinks = !!perfState.linksPend;
  perfState.nodesPend = null; perfState.linksPend = null;
  perfState.nodesGen++; perfState.linksGen++;
  perfState.queue = [];
  perfState.routePendingSig = '';
  perfState.routeWorkerPending = 0;
  /* 图标栅格化请求回退主线程 Canvas */
  const pendIcons = perfState.iconPending;
  perfState.iconPending = new Map();
  pendIcons.forEach(spec => { try { clearTimeout(spec.timer); spec.fallback(); } catch (e) {} });
  if (hadNodes) perfSyncFull('nodes');
  if (hadLinks) perfSyncFull('links');
  /* Worker 不可用：当前普通图同步补齐完整路由，避免停在 fast 质量 */
  try {
    if (typeof perfRouteEnsureAndApply === 'function' && state && state.links && state.links.length && cyrilRouteNeedsPure(nodeMap(), state.links)) {
      const nm = nodeMap(); const sig = cyrilRouteLayoutSig(nm, state.links);
      if (!(perfState.routeSig === sig && perfState.routeQuality === 'full')) {
        perfRouteComputeCurrent('full', { mode: 'worker-unavailable' });
        perfRouteApplyToDom();
      }
    }
  } catch (e) {}
}

/* ---------- 上下文（图标 / 权限 SVG / 盾牌）与描述符 ---------- */
function perfBuiltinArts() {
  if (perfState.builtinArts) return perfState.builtinArts;
  const arts = {};
  TYPE_ORDER.forEach(k => {
    arts['d:' + k] = builtinArt(k, { style: 'dark' });
    arts['c:' + k + ':dynamic'] = classicArt(k, 'dynamic');
    arts['c:' + k + ':static'] = classicArt(k, 'static');
  });
  perfState.builtinArts = arts;
  return arts;
}
function perfGetCtx() {
  const customs = [];
  (state.customIcons || []).forEach(c => { if (c && c.id) customs.push(c); });
  state.nodes.forEach(n => { if (n.type === 'custom') { const c = customIconFor(n); if (c && c.id && !customs.some(x => x.id === c.id)) customs.push(c); } });
  const artKeys = [];
  state.nodes.forEach(n => { if (n && n.type !== 'custom') artKeys.push(perfNodeArtKey(n)); });
  const keySig = Array.from(new Set(artKeys)).sort().join(',');
  const sig = customs.map(c => [c.id, c.name, c.color, c.anim, (c.dataUrl || '').length].join(',')).join(';') + '|' + keySig;
  if (perfState.ctxCache && sig === perfState.ctxSig) return perfState.ctxCache;
  const arts = Object.assign({}, perfBuiltinArts());
  customs.forEach(c => { arts['x:' + c.id] = customArt(c); });
  /* OS 变体 / 容器 / 存储细分图标：只补齐当前节点实际用到的键，Worker 直接复用同一份标记 */
  state.nodes.forEach(n => {
    if (!n || n.type === 'custom') return;
    const key = perfNodeArtKey(n);
    if (!arts[key]) arts[key] = nodeArtHTML(n);
  });
  const privs = {};
  (typeof PRIVILEGES !== 'undefined' ? PRIVILEGES : []).forEach(p => { privs[p.id] = privIconSvg(p.id); });
  perfState.ctxCache = { arts: arts, privs: privs, shield: (typeof SVG_SHIELD === 'string' ? SVG_SHIELD : '') };
  perfState.ctxSig = sig;
  perfState.ctxVersion++;
  return perfState.ctxCache;
}
function perfSendCtx(workers) {
  const ctx = perfGetCtx();
  if (perfState.workerCtxVersion === perfState.ctxVersion) return;
  workers.forEach(w => { try { w.postMessage({ type: 'ctx', ctx: ctx }); } catch (e) {} });
  perfState.workerCtxVersion = perfState.ctxVersion;
}
function perfNodeDescriptor(node) {
  const eff = effectiveNodeStatus(node), attacked = isAttacked(node), risk = nodeRiskInfo(node);
  const selected = state.focusNodeId === node.id;
  const src = state.linkSource === node.id;
  const meta = nodeMetaText(node);
  const osP = findOsProfile(node.osId);
  const priv = findPrivilege(node.privilege);
  const accent = nodeAccent(node);
  const styleCls = node.type === 'custom' ? '' : (node.iconStyle === 'classic' ? 'style-classic' : 'style-dark');
  const art = perfNodeArtInfo(node);
  const cls = ['node', 'status-' + eff, styleCls, attacked ? 'under-attack' : '', selected ? 'selected' : '', src ? 'link-source' : ''].filter(Boolean).join(' ');
  return {
    id: node.id, cls: cls, left: (node.x - 66).toFixed(1), top: (node.y - 37).toFixed(1),
    accent: accent, accentSoft: hexToRgba(accent, 0.3), attacked: attacked,
    risk: risk ? { sev: risk.sev, count: risk.count } : null,
    os: osP ? { short: osP.short, color: osP.color, name: osP.name } : null,
    priv: priv.id !== 'unknown' ? { id: priv.id, short: priv.short, color: priv.color, label: priv.label } : null,
    artKey: art.key, artUrl: art.url, name: node.name, meta: meta, statusTitle: STATUS_LABEL[eff] || ''
  };
}
function perfNodeMarkupLite(node) { return cyrilBuildNodeHTML(perfNodeDescriptor(node), perfGetCtx()); }
function perfNodeSig(node) {
  const eff = effectiveNodeStatus(node), attacked = isAttacked(node), risk = nodeRiskInfo(node);
  const osP = findOsProfile(node.osId), priv = findPrivilege(node.privilege);
  const art = perfNodeArtInfo(node);
  const meta = nodeMetaText(node);
  const sel = state.focusNodeId === node.id;
  const src = state.linkSource === node.id;
  const c = node.type === 'custom' ? customIconFor(node) : null;
  const cextra = c ? [c.id, c.name, c.color, c.anim, (c.dataUrl || '').length].join(',') : '';
  return [node.id, node.type, node.iconStyle || '', node.iconMotion || '', node.iconId || '', node.name, meta, eff, attacked ? 1 : 0,
    risk ? risk.count + ':' + risk.sev : '', sel ? 1 : 0, src ? 1 : 0, osP ? osP.short + ':' + osP.color : '', priv.id, art.key, art.url ? 1 : 0, cextra].join('|');
}

/* ---------- 挂载队列与进度 ---------- */
function perfScheduleDrain() {
  if (!perfState.drainRaf) perfState.drainRaf = requestAnimationFrame(perfDrainQueue);
}
function perfQueueChunk(kind, gen, html, ids) {
  if (!html) return;
  perfState.queue.push({ kind: kind, gen: gen, html: html, ids: ids });
  perfScheduleDrain();
}
function perfWorkerMessage(m) {
  if (!m) return;
  if (m.kind === 'route') { perfHandleRouteWorkerResult(m); return; }
  if (m.kind === 'icon') { perfHandleIconWorkerResult(m); return; }
  if (m.kind === 'nodes') {
    const p = perfState.nodesPend;
    if (!p || m.gen !== p.gen || m.gen !== perfState.nodesGen) return;
    perfQueueChunk('nodes', m.gen, m.html, m.ids);
  } else if (m.kind === 'links') {
    const p = perfState.linksPend;
    if (!p || m.gen !== p.gen || m.gen !== perfState.linksGen) return;
    perfQueueChunk('links', m.gen, m.html, null);
  }
}
function perfRegisterLinkEl(el) {
  el._packets = [];
  el._paths = Array.from(el.querySelectorAll('.link-hit,.link-base,.link-flow'));
  el._lite = !el.querySelector('.link-flow');
  el._label = el.querySelector('.link-label');
  el._textEl = el.querySelector('.link-label-text');
  el._bg = el.querySelector('.link-label-bg');
  el._culled = false;
  if (el.dataset && el.dataset.id) linkEls.set(el.dataset.id, el);
}
function perfMountChunk(chunk) {
  const t0 = performance.now();
  if (chunk.kind === 'nodes') {
    const p = perfState.nodesPend;
    if (!p || chunk.gen !== perfState.nodesGen) return;
    const layer = $('#nodesLayer'); if (!layer) return;
    const before = layer.children.length;
    layer.insertAdjacentHTML('beforeend', chunk.html);
    for (let i = before; i < layer.children.length; i++) {
      const el = layer.children[i];
      nodeEls.set(el.dataset.id, el);
    }
    perfState.nodesMounted = layer.children.length;
    if (perfState.iconsPre >= 117) { try { perfReapplyPreArt(); } catch (e) {} }
    if (!p.firstAt && perfState.nodesMounted > 0) {
      p.firstAt = performance.now() - p.startedAt;
      perfState.firstNodeMs = p.firstAt;
    }
  } else if (chunk.kind === 'links') {
    const p = perfState.linksPend;
    if (!p || chunk.gen !== perfState.linksGen) return;
    const root = $('#linksRoot'); if (!root) return;
    const before = root.children.length;
    root.insertAdjacentHTML('beforeend', chunk.html);
    for (let i = before; i < root.children.length; i++) {
      const el = root.children[i];
      perfRegisterLinkEl(el);
      const link = findLink(el.dataset.id);
      if (link && typeof applyLinkMetricToEl === 'function') applyLinkMetricToEl(el, link, state._linkSim && state._linkSim[link.id]);
    }
    perfState.linksMounted = root.children.length;
  }
  perfState.lastMountMs = performance.now() - t0;
}
function perfDrainQueue() {
  perfState.drainRaf = 0;
  const start = performance.now();
  let guard = 0;
  while (guard++ < 64) {
    if (perfState.queue.length) { perfMountChunk(perfState.queue.shift()); }
    else {
      let generated = false;
      const np = perfState.nodesPend, lp = perfState.linksPend;
      if (np && np.mode === 'main' && np.cursor < np.items.length) {
        const part = np.items.slice(np.cursor, np.cursor + PERF_NODE_CHUNK); np.cursor += part.length;
        perfQueueChunk('nodes', np.gen, part.map(perfNodeMarkupLite).join(''), part.map(n => n.id));
        generated = true;
      }
      if (lp && lp.mode === 'main' && lp.cursor < lp.items.length) {
        const part = lp.items.slice(lp.cursor, lp.cursor + PERF_LINK_CHUNK); lp.cursor += part.length;
        perfQueueChunk('links', lp.gen, part.map(cyrilBuildLinkHTML).join(''), null);
        generated = true;
      }
      if (!generated) break;
    }
    if (performance.now() - start >= PERF_MOUNT_BUDGET_MS) break;
  }
  perfCheckMountDone();
  const np2 = perfState.nodesPend, lp2 = perfState.linksPend;
  const more = perfState.queue.length
    || (np2 && np2.mode === 'main' && np2.cursor < np2.items.length)
    || (lp2 && lp2.mode === 'main' && lp2.cursor < lp2.items.length);
  if (more) perfScheduleDrain();
}
function perfFinishNodesMount(p) {
  const layer = $('#nodesLayer'); if (!layer) return;
  perfState.nodesMounted = layer.children.length;
  layer.querySelectorAll('.node').forEach(el => {
    const n = findNode(el.dataset.id);
    el._perfSig = n ? perfNodeSig(n) : '';
  });
  perfState.allNodesMs = performance.now() - p.startedAt;
  /* 变体图标可能早于节点挂载完成（toDataURL 预渲染很快）：挂载收尾时把已有位图补给后到的节点 */
  try { perfReapplyPreArt(); } catch (e) {}
  try { syncSelectionClasses(); } catch (e) {}
  try { updateNodeStates(); } catch (e) {}
  try { syncNodeLinkSource(); } catch (e) {}
  perfApplyCull();
}
function perfFinishLinksMount(p) {
  perfState.linksMounted = document.querySelectorAll('#linksRoot .link-group').length;
  perfState.allLinksMs = performance.now() - p.startedAt;
  try { applyLinkMetricsDOM(); } catch (e) {}
  try { syncSelectionClasses(); } catch (e) {}
  try { if (typeof ensureLinksFrame === 'function') ensureLinksFrame(false); } catch (e) {}
  perfScheduleCull(0);
}
function perfCheckMountDone() {
  const np = perfState.nodesPend;
  if (np && !np.finished) {
    const layer = $('#nodesLayer');
    const cnt = layer ? layer.children.length : 0;
    perfState.nodesMounted = cnt;
    const workerDone = np.mode === 'main' ? (np.cursor >= np.items.length) : true;
    if (cnt >= np.expected && workerDone && !perfState.queue.some(c => c.kind === 'nodes' && c.gen === np.gen)) {
      if (cnt >= np.expected) {
        np.finished = true;
        perfState.nodesPend = null;
        perfFinishNodesMount(np);
      }
    }
  }
  const lp = perfState.linksPend;
  if (lp && !lp.finished) {
    const root = $('#linksRoot');
    const cnt = root ? root.children.length : 0;
    perfState.linksMounted = cnt;
    const workerDone = lp.mode === 'main' ? (lp.cursor >= lp.items.length) : true;
    if (cnt >= lp.expected && workerDone && !perfState.queue.some(c => c.kind === 'links' && c.gen === lp.gen)) {
      if (cnt >= lp.expected) {
        lp.finished = true;
        perfState.linksPend = null;
        perfFinishLinksMount(lp);
      }
    }
  }
}

/* ---------- 密集图启动挂载 ---------- */
function perfCancelKind(kind) {
  if (kind === 'nodes') {
    perfState.nodesGen++;
    perfState.nodesPend = null;
    perfState.queue = perfState.queue.filter(c => c.kind !== 'nodes');
  } else if (kind === 'links') {
    perfState.linksGen++;
    perfState.linksPend = null;
    perfState.queue = perfState.queue.filter(c => c.kind !== 'links');
  } else {
    perfState.nodesGen++; perfState.linksGen++;
    perfState.nodesPend = null; perfState.linksPend = null; perfState.queue = [];
  }
}
function perfStartNodesMount() {
  const layer = $('#nodesLayer'); if (!layer) return;
  perfGetCtx();
  perfCancelKind('nodes');
  const gen = perfState.nodesGen;
  layer.innerHTML = '';
  nodeEls.clear();
  perfState.nodesMounted = 0;
  perfSyncCanvasDense();
  const nodes = state.nodes.slice();
  if (!nodes.length) { perfState.nodesPend = null; return; }
  const vp = perfViewportSize();
  const cw = vp.w, ch = vp.h;
  const zoom = state.view.zoom || 1;
  const vcx = (cw / 2 - state.view.panX) / zoom, vcy = (ch / 2 - state.view.panY) / zoom;
  const ordered = nodes.map((n, i) => ({ n, d: (n.x - vcx) * (n.x - vcx) + (n.y - vcy) * (n.y - vcy), i }))
    .sort((a, b) => a.d - b.d || a.i - b.i).map(x => x.n);
  perfState.nodesPend = { gen, expected: ordered.length, mode: 'main', items: ordered, cursor: 0, startedAt: performance.now(), firstAt: 0, finished: false };
  const workers = perfEnsureWorkers();
  if (workers && workers.length) {
    /* 离视口最近的首批节点直接在主线程生成立即挂载，其余交给 Worker 后台并行生成 */
    const firstCount = Math.min(PERF_NODE_CHUNK, ordered.length);
    const firstPart = ordered.slice(0, firstCount);
    perfQueueChunk('nodes', gen, firstPart.map(perfNodeMarkupLite).join(''), firstPart.map(n => n.id));
    perfScheduleDrain();
    perfSendCtx(workers);
    perfState.nodesPend.mode = 'worker';
    perfState.nodesPend.items = null;
    let wi = 0;
    for (let i = firstCount; i < ordered.length; i += PERF_NODE_CHUNK) {
      const part = ordered.slice(i, i + PERF_NODE_CHUNK);
      const items = part.map(perfNodeDescriptor);
      try {
        workers[wi % workers.length].postMessage({ type: 'job', kind: 'nodes', gen: gen, items: items, ids: part.map(n => n.id) });
      } catch (e) { perfWorkerFailed(); return; }
      wi++;
    }
    perfScheduleVariantScan();
    return;
  }
  perfScheduleDrain();
  perfScheduleVariantScan();
}
/* ---------- v1.3.6 路由调度：布局签名缓存 / 主线程 fast / Worker 后台 full ---------- */
function perfRouteApplyToDom() {
  let n = 0;
  (state.links || []).forEach(link => {
    const el = linkEls.get(link.id); if (!el) return;
    const g = linkGeomCache.get(link.id); if (!g) return;
    if (applyLinkGeometryToEl(el, g)) n++;
  });
  if (n && typeof ensureLinksFrame === 'function') ensureLinksFrame(false);
  return n;
}
function perfRouteComputeCurrent(quality, opts) {
  opts = opts || {};
  const nm = nodeMap(); const arr = state.links || [];
  const res = cyrilRouteRunLocal(nm, arr, quality || 'full');
  linkGeomCache.clear();
  res.geoms.forEach((g, id) => linkGeomCache.set(id, g));
  perfState.routeGeoms = res.geoms;
  perfState.routeSig = res.sig;
  perfState.routeQuality = res.quality;
  perfState.routeMs = Math.round(res.ms * 100) / 100;
  perfState.routeComputes = (perfState.routeComputes || 0) + 1;
  perfState.routeLastMode = opts.mode || ('main-' + res.quality);
  return res.geoms;
}
/* 渲染前准备：命中同布局完整缓存直接复用；否则主线程 fast/lite 先出图，完整低弯结果随后由 Worker 升级 */
function perfRoutePrepareForRender(reason) {
  const nm = nodeMap(); const arr = state.links || [];
  const sig = cyrilRouteLayoutSig(nm, arr);
  const eligible = cyrilRouteNeedsPure(nm, arr);
  if (perfState.routeSig === sig && perfState.routeGeoms && perfState.routeQuality) {
    perfState.routeCacheHits = (perfState.routeCacheHits || 0) + 1;
    linkGeomCache.clear();
    perfState.routeGeoms.forEach((g, id) => linkGeomCache.set(id, g));
    return perfState.routeGeoms;
  }
  let q;
  if (!eligible) q = 'lite';
  else if (perfState.workerBroken) q = 'full';
  else q = 'fast';
  return perfRouteComputeCurrent(q, { mode: 'render-' + q + (reason ? ':' + reason : '') });
}
/* 全量刷新入口：布局未变直接走缓存（平移/缩放/切工具/属性刷新不再重算路由），
   变化时先快速算出并只写回发生变化的 SVG 路径，再安排后台完整升级 */
function perfRouteEnsureAndApply(opts) {
  opts = opts || {};
  const nm = nodeMap(); const arr = state.links || [];
  const sig = cyrilRouteLayoutSig(nm, arr);
  const eligible = cyrilRouteNeedsPure(nm, arr);
  if (perfState.routeSig === sig && perfState.routeGeoms && perfState.routeQuality) {
    perfState.routeCacheHits = (perfState.routeCacheHits || 0) + 1;
    linkGeomCache.clear();
    perfState.routeGeoms.forEach((g, id) => linkGeomCache.set(id, g));
    if (eligible && perfState.routeQuality !== 'full' && opts.scheduleFull !== false) perfScheduleFullRouteUpgrade(opts.reason || 'cacheFast');
    return false;
  }
  const q = eligible ? (perfState.workerBroken ? 'full' : 'fast') : 'lite';
  perfRouteComputeCurrent(q, { mode: 'update-' + q + (opts.reason ? ':' + opts.reason : '') });
  perfRouteApplyToDom();
  if (eligible && perfState.routeQuality !== 'full' && opts.scheduleFull !== false) perfScheduleFullRouteUpgrade(opts.reason || 'update');
  return true;
}
/* 节点拖拽期间：只跑 fast/lite 纯路由（不做受阻搜索），只写回变化了的 SVG 路径 */
function perfRouteComputeForDrag() {
  const t0 = performance.now();
  /* 开始拖拽后，作废之前排队的后台完整路由结果（避免旧布局的 Worker 结果回写或触发额外重算） */
  if (perfState.routePendingSig) { perfState.routeToken++; perfState.routePendingSig = ''; }
  const nm = nodeMap(); const arr = state.links || [];
  const eligible = cyrilRouteNeedsPure(nm, arr);
  const q = eligible ? (perfState.workerBroken ? 'full' : 'fast') : 'lite';
  perfRouteComputeCurrent(q, { mode: 'drag-' + q });
  let changed = 0;
  arr.forEach(link => {
    const el = linkEls.get(link.id); if (!el) return;
    const g = linkGeomCache.get(link.id); if (!g) return;
    if (applyLinkGeometryForDrag(el, g)) changed++;
  });
  perfState.routeDragApplies = (perfState.routeDragApplies || 0) + changed;
  perfState.routeDragMs = (perfState.routeDragMs || 0) + (performance.now() - t0);
  perfState.routeDragCalls = (perfState.routeDragCalls || 0) + 1;
  return changed;
}
/* 安排完整路由：优先丢给 Worker 后台算，布局在计算期间再次变化则用 token + 签名丢弃旧结果 */
function perfScheduleFullRouteUpgrade(reason) {
  const nm = nodeMap(); const arr = state.links || [];
  if (!cyrilRouteNeedsPure(nm, arr)) return false;
  const sig = cyrilRouteLayoutSig(nm, arr);
  if (perfState.routeSig === sig && perfState.routeQuality === 'full') return false;
  if (perfState.routePendingSig === sig) return false;
  const rs = String(reason || 'unknown');
  perfState.routeUpgradeCalls = (perfState.routeUpgradeCalls || 0) + 1;
  perfState.routeUpgradeReasons[rs] = (perfState.routeUpgradeReasons[rs] || 0) + 1;
  if (perfState.routeScheduleTimer) { clearTimeout(perfState.routeScheduleTimer); perfState.routeScheduleTimer = 0; }
  if (reason === 'dragEnd') {
    perfState.routeScheduleTimer = setTimeout(() => {
      perfState.routeScheduleTimer = 0;
      if (typeof nodeDrag !== 'undefined' && nodeDrag) return; /* 又进入新的拖拽：由下一次松手重新安排 */
      perfScheduleFullRouteUpgrade('deferred');
    }, 70);
    return true;
  }
  const workers = (!perfState.workerBroken && typeof Worker !== 'undefined') ? perfEnsureWorkers() : null;
  if (!workers || !workers.length) {
    const curSig = cyrilRouteLayoutSig(nodeMap(), state.links || []);
    if (!(perfState.routeSig === curSig && perfState.routeQuality === 'full')) {
      perfRouteComputeCurrent('full', { mode: 'main-fallback' });
      perfRouteApplyToDom();
    }
    return true;
  }
  const token = ++perfState.routeToken;
  const job = cyrilRouteJobSnapshot(nm, arr);
  perfState.routePendingSig = sig;
  perfState.routeWorkerPending = (perfState.routeWorkerPending || 0) + 1;
  perfState.routeRequestedAt = performance.now();
  const w = workers[(perfState.routeWorkerNext = (perfState.routeWorkerNext || 0) + 1) % workers.length];
  try {
    w.postMessage({ type: 'route', token: token, sig: sig, job: job });
  } catch (e) {
    perfState.routePendingSig = '';
    perfState.routeWorkerPending = Math.max(0, (perfState.routeWorkerPending || 0) - 1);
    perfState.routeLastError = String(e && e.message ? e.message : e);
    perfWorkerFailed();
  }
  return true;
}
function perfHandleRouteWorkerResult(m) {
  perfState.routeWorkerPending = Math.max(0, (perfState.routeWorkerPending || 0) - 1);
  if (m.token !== perfState.routeToken) return;
  if (m.error || !m.result || !m.result.links) {
    perfState.routeLastError = m.error || 'route empty';
    if (perfState.routePendingSig === m.sig) perfState.routePendingSig = '';
    try {
      const nm = nodeMap(); const arr = state.links || [];
      if (cyrilRouteNeedsPure(nm, arr)) {
        perfRouteComputeCurrent('full', { mode: 'worker-error-fallback' });
        perfRouteApplyToDom();
      }
    } catch (e) {}
    return;
  }
  const nm = nodeMap(); const arr = state.links || [];
  const curSig = cyrilRouteLayoutSig(nm, arr);
  if (m.sig !== curSig) {
    if (perfState.routePendingSig === m.sig) perfState.routePendingSig = '';
    const dragging = (typeof nodeDrag !== 'undefined' && nodeDrag);
    if (!dragging && !(state && state._interacting) && perfState.routeSig === curSig && perfState.routeQuality !== 'full') perfScheduleFullRouteUpgrade('stale-retry');
    return;
  }
  const geoms = new Map();
  (m.result.links || []).forEach(r => { const g = cyrilGeomFromPureRoute(r); if (g) geoms.set(r.id, g); });
  linkGeomCache.clear();
  geoms.forEach((g, id) => linkGeomCache.set(id, g));
  perfState.routeGeoms = geoms;
  perfState.routeSig = curSig;
  perfState.routeQuality = 'full';
  perfState.routePendingSig = '';
  perfState.routeWorkerRuns = (perfState.routeWorkerRuns || 0) + 1;
  perfState.routeWorkerMs = Math.round((m.ms || 0) * 100) / 100;
  perfState.routeMs = perfState.routeWorkerMs;
  perfState.routeLastMode = 'worker-full';
  perfRouteApplyToDom();
  if (perfIsDense()) perfScheduleCull(0);
}
function perfLinkDescriptors() {
  const nm = nodeMap();
  const arr0 = state.links || [];
  const sig = cyrilRouteLayoutSig(nm, arr0);
  if (!(perfState.routeSig === sig && perfState.routeGeoms && perfState.routeQuality)) {
    const eligible = cyrilRouteNeedsPure(nm, arr0);
    const q = eligible ? (perfState.workerBroken ? 'full' : 'fast') : 'lite';
    perfRouteComputeCurrent(q, { mode: 'descriptors-' + q });
  } else {
    perfState.routeCacheHits = (perfState.routeCacheHits || 0) + 1;
    linkGeomCache.clear();
    perfState.routeGeoms.forEach((g, id) => linkGeomCache.set(id, g));
  }
  const descriptors = [];
  arr0.forEach(link => {
    if (!nm.has(link.from) || !nm.has(link.to)) return;
    const g = linkGeomCache.get(link.id); if (!g) return;
    const selected = state.selectedKind === 'link' && state.selectedId === link.id;
    const live = (typeof linkTrafficLive === 'function') ? linkTrafficLive(link) : selected;
    descriptors.push({ id: link.id, cls: [selected ? 'selected' : '', live ? 'traffic-live' : ''].filter(Boolean).join(' '), path: g.path, midX: g.mid.x.toFixed(1), midY: g.mid.y.toFixed(1) });
  });
  return descriptors;
}
function perfStartLinksMount() {
  const root = $('#linksRoot'); if (!root) return;
  perfCancelKind('links');
  const gen = perfState.linksGen;
  root.innerHTML = '';
  linkEls.clear();
  perfState.linksMounted = 0;
  perfSyncCanvasDense();
  const descriptors = perfLinkDescriptors();
  if (typeof ensureLinksFrame === 'function') ensureLinksFrame(false);
  if (!descriptors.length) { perfState.linksPend = null; return; }
  perfState.linksPend = { gen, expected: descriptors.length, mode: 'main', items: descriptors, cursor: 0, startedAt: performance.now(), finished: false };
  const workers = perfEnsureWorkers();
  if (workers && workers.length) {
    perfState.linksPend.mode = 'worker';
    perfState.linksPend.items = null;
    let wi = 0;
    for (let i = 0; i < descriptors.length; i += PERF_LINK_CHUNK) {
      const part = descriptors.slice(i, i + PERF_LINK_CHUNK);
      try {
        workers[wi % workers.length].postMessage({ type: 'job', kind: 'links', gen: gen, items: part, ids: null });
      } catch (e) { perfWorkerFailed(); return; }
      wi++;
    }
    return;
  }
  perfScheduleDrain();
}
function perfSyncFull(kind) {
  try {
    if (kind === 'nodes') {
      const layer = $('#nodesLayer'); if (!layer) return;
      layer.innerHTML = state.nodes.map(perfNodeMarkupLite).join('');
      nodeEls.clear();
      layer.querySelectorAll('.node').forEach(el => {
        const n = findNode(el.dataset.id);
        el._perfSig = n ? perfNodeSig(n) : '';
        nodeEls.set(el.dataset.id, el);
      });
      perfState.nodesMounted = nodeEls.size;
      perfState.nodesPend = null;
      try { syncSelectionClasses(); syncNodeLinkSource(); } catch (e) {}
      perfApplyCull();
    } else {
      const root = $('#linksRoot'); if (!root) return;
      const descriptors = perfLinkDescriptors();
      root.innerHTML = descriptors.map(cyrilBuildLinkHTML).join('');
      linkEls.clear();
      Array.from(root.children).forEach(perfRegisterLinkEl);
      perfState.linksMounted = linkEls.size;
      perfState.linksPend = null;
      try { applyLinkMetricsDOM(); syncSelectionClasses(); } catch (e) {}
      perfScheduleCull(0);
    }
  } catch (e) { console.warn('perfSyncFull failed', e); }
}

/* ---------- 密集图局部增量更新（避免属性修改时重建全部节点） ---------- */
function perfCanPatchNodes() {
  if (!perfIsDense() || perfState.nodesPend) return false;
  if (nodeEls.size !== state.nodes.length || !state.nodes.length) return false;
  for (let i = 0; i < state.nodes.length; i++) if (!nodeEls.has(state.nodes[i].id)) return false;
  return true;
}
function perfPatchNodes() {
  state.nodes.forEach(node => {
    const el = nodeEls.get(node.id); if (!el) return;
    const sig = perfNodeSig(node);
    if (el._perfSig === sig) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = perfNodeMarkupLite(node);
    const fresh = tmp.firstElementChild; if (!fresh) return;
    fresh._perfSig = sig;
    if (el.parentNode) el.parentNode.replaceChild(fresh, el);
    nodeEls.set(node.id, fresh);
  });
  perfScheduleVariantScan();
}
function perfApplyAllNodePositions() {
  let ok = true;
  state.nodes.forEach(n => {
    const el = nodeEls.get(n.id);
    if (!el) { ok = false; return; }
    el.style.left = (n.x - 66).toFixed(1) + 'px';
    el.style.top = (n.y - 37).toFixed(1) + 'px';
  });
  return ok;
}
function perfAddLink(link) {
  if (!perfIsDense() || perfState.linksPend) return false;
  if (linkEls.size !== state.links.length - 1) return false;
  const root = $('#linksRoot'); if (!root) return false;
  if (typeof perfRouteEnsureAndApply === 'function') {
    perfRouteEnsureAndApply({ reason: 'addLink', scheduleFull: false });
  } else {
    const nm = nodeMap();
    const g0 = computeLinkGeom(link, nm, nodeLabelRects(nm)); if (!g0) return false;
    linkGeomCache.set(link.id, g0);
  }
  const g = linkGeomCache.get(link.id); if (!g) return false;
  const selected = state.selectedKind === 'link' && state.selectedId === link.id;
  const live = (typeof linkTrafficLive === 'function') ? linkTrafficLive(link) : selected;
  root.insertAdjacentHTML('beforeend', cyrilBuildLinkHTML({ id: link.id, cls: [selected ? 'selected' : '', live ? 'traffic-live' : ''].filter(Boolean).join(' '), path: g.path, midX: g.mid.x.toFixed(1), midY: g.mid.y.toFixed(1) }));
  const el = root.lastElementChild;
  perfRegisterLinkEl(el);
  perfState.linksMounted = linkEls.size;
  if (typeof applyLinkMetricToEl === 'function') applyLinkMetricToEl(el, link, state._linkSim && state._linkSim[link.id]);
  return true;
}
function perfRemoveLink(linkId) {
  if (!perfIsDense() || perfState.linksPend) return false;
  const el = linkEls.get(linkId); if (!el) return false;
  el.remove();
  linkEls.delete(linkId);
  linkGeomCache.delete(linkId);
  perfState.linksMounted = linkEls.size;
  return true;
}

/* ---------- 预渲染：视口裁剪 + 低缩放 LOD ---------- */
function perfLinkVisible(g, x0, x1, y0, y1) {
  if (!g) return false;
  const minX = Math.min(g.a.x, g.b.x, g.c1.x, g.c2.x, g.mid.x) - 96;
  const maxX = Math.max(g.a.x, g.b.x, g.c1.x, g.c2.x, g.mid.x) + 96;
  const minY = Math.min(g.a.y, g.b.y, g.c1.y, g.c2.y, g.mid.y) - 48;
  const maxY = Math.max(g.a.y, g.b.y, g.c1.y, g.c2.y, g.mid.y) + 48;
  return !(maxX < x0 || minX > x1 || maxY < y0 || minY > y1);
}
function perfApplyCull() {
  perfState.cullTimer = 0;
  const c = $('#canvas');
  if (!c) return;
  const dense = perfIsDense();
  c.classList.toggle('dense', dense);
  if (!dense) {
    nodeEls.forEach(el => el.classList.remove('cull'));
    linkEls.forEach(el => el.classList.remove('cull'));
    perfState.lastCullHidden = 0;
    return;
  }
  const vp = perfViewportSize();
  const cw = vp.w, ch = vp.h;
  const zoom = state.view.zoom || 1;
  const wx0 = -state.view.panX / zoom, wy0 = -state.view.panY / zoom;
  const wx1 = (cw - state.view.panX) / zoom, wy1 = (ch - state.view.panY) / zoom;
  const mx = (wx1 - wx0) * 0.35 + 140, my = (wy1 - wy0) * 0.35 + 140;
  const x0 = wx0 - mx, x1 = wx1 + mx, y0 = wy0 - my, y1 = wy1 + my;
  let hidden = 0;
  state.nodes.forEach(n => {
    const el = nodeEls.get(n.id); if (!el) return;
    const keep = (state.focusNodeId === n.id) || (state.selectedKind === 'node' && state.selectedId === n.id) || (typeof lpState !== 'undefined' && lpState && (lpState.id === n.id || lpState.targetId === n.id));
    const vis = keep || !(n.x + 72 < x0 || n.x - 72 > x1 || n.y + 84 < y0 || n.y - 46 > y1);
    if (el._culled !== !vis) { el._culled = !vis; el.classList.toggle('cull', !vis); }
    if (!vis) hidden++;
  });
  state.links.forEach(l => {
    const el = linkEls.get(l.id); if (!el) return;
    const keep = (typeof linkTrafficLive === 'function') ? linkTrafficLive(l) : (state.selectedKind === 'link' && state.selectedId === l.id);
    const vis = keep || perfLinkVisible(linkGeomCache.get(l.id), x0, x1, y0, y1);
    if (el._culled !== !vis) {
      el._culled = !vis;
      el.classList.toggle('cull', !vis);
      if (vis && typeof applyLinkMetricToEl === 'function') applyLinkMetricToEl(el, l, state._linkSim && state._linkSim[l.id]);
    }
    if (!vis) hidden++;
  });
  perfState.lastCullHidden = hidden;
}
function perfScheduleCull(delay) {
  if (!perfIsDense()) { if (perfState.cullTimer) { clearTimeout(perfState.cullTimer); perfState.cullTimer = 0; } return; }
  if (perfState.cullTimer) clearTimeout(perfState.cullTimer);
  perfState.cullTimer = setTimeout(perfApplyCull, delay == null ? 110 : delay);
}
function perfOnViewportSettled() {
  perfSyncCanvasDense();
  if (perfIsDense()) perfApplyCull();
}

/* ---------- 后台初始化 & 调试快照 ---------- */
function perfInitBackground() {
  if (perfState.inited) return;
  perfState.inited = true;
  try { perfEnsureWorkers(); } catch (e) {}
  setTimeout(() => { perfPrerenderAll().catch(() => {}); }, 40);
}
if (typeof window !== 'undefined') {
  window.__cyrilPerf = {
    snapshot() {
      return {
        backend: perfEngine.backend, engineReady: perfEngine.ready, engineError: perfEngine.lastError,
        layoutCalls: perfEngine.layoutCalls, layoutMs: perfEngine.layoutMs, simCalls: perfEngine.simCalls, simMs: perfEngine.simMs,
        iconsPre: perfState.iconsPre, workerCount: perfWorkers ? perfWorkers.length : 0, workerBroken: perfState.workerBroken,
        firstNodeMs: perfState.firstNodeMs, allNodesMs: perfState.allNodesMs, allLinksMs: perfState.allLinksMs,
        nodesMounted: perfState.nodesMounted, linksMounted: perfState.linksMounted, cullHidden: perfState.lastCullHidden,
        dense: perfIsDense(), nodesPending: !!perfState.nodesPend, linksPending: !!perfState.linksPend,
        routeQuality: perfState.routeQuality, routeComputes: perfState.routeComputes, routeCacheHits: perfState.routeCacheHits,
        routeMs: perfState.routeMs, routeWorkerMs: perfState.routeWorkerMs, routeWorkerRuns: perfState.routeWorkerRuns,
        routeWorkerPending: perfState.routeWorkerPending, routePending: !!perfState.routePendingSig,
        routeLastMode: perfState.routeLastMode, routeLastError: perfState.routeLastError, routeDragApplies: perfState.routeDragApplies || 0,
        routeDragCalls: perfState.routeDragCalls || 0, routeDragAvgMs: perfState.routeDragCalls ? Math.round((perfState.routeDragMs / perfState.routeDragCalls) * 100) / 100 : 0,
        routeUpgradeCalls: perfState.routeUpgradeCalls || 0, routeUpgradeReasons: perfState.routeUpgradeReasons || {},
        routeEligible: !!(state && state.links && cyrilRouteNeedsPure(nodeMap(), state.links)),
        iconWorkerRuns: perfState.iconWorkerRuns || 0, iconMainRuns: perfState.iconMainRuns || 0,
        iconPending: perfState.iconPending.size, iconCacheCount: perfState.artUrls.size, iconFailures: perfState.iconFailures || 0, iconWorkerUnsupported: !!perfState.iconWorkerUnsupported
      };
    },
    prerenderIcons() { return perfPrerenderAll(false); },
    routeSnapshot() { return perfState.routeGeoms ? Array.from(perfState.routeGeoms.entries()).map(([id,g]) => ({ id, path: g.path, sideA: g.sideA, sideB: g.sideB, bend: g.bend })) : []; }
  };
}