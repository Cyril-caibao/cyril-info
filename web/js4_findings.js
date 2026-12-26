/* ============================================================
 * 04 · PoC 文件归档、漏洞记录编辑与设备保存
 * ============================================================ */
const MAX_POC_SIZE = 10 * 1024 * 1024;
let findingModal = null;
let fmSaving = false;

function safeDownloadName(name) {
  let n = String(name || 'download').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').replace(/\s+/g, ' ').trim() || 'download';
  return n.slice(0, 150);
}
function bufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = ''; const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(binary);
}
async function blobToBase64(blob) { return bufferToBase64(await blob.arrayBuffer()); }
function textToBase64(text) { return bufferToBase64(new TextEncoder().encode(String(text))); }

async function saveBlobToDevice(name, blob) {
  const fileName = safeDownloadName(name);
  const mime = (blob.type || 'application/octet-stream').split(';')[0] || 'application/octet-stream';
  if (IS_NATIVE()) {
    try {
      const b64 = await blobToBase64(blob);
      const res = window.CyrilNative.saveBase64(fileName, mime, b64);
      if (typeof res === 'string' && res.indexOf('OK:') === 0) {
        toast(`已保存到 ${res.slice(3)}`, 'success', 3400);
        return true;
      }
      toast('保存失败：' + (typeof res === 'string' ? res.replace(/^ERR:/, '') : '未知错误'), 'error', 3600);
      return false;
    } catch (e) { toast('保存失败：' + (e && e.message ? e.message : '未知错误'), 'error', 3400); return false; }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = fileName; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
    toast(`已开始下载：${fileName}`, 'success', 2600);
    return true;
  } catch (e) { toast('下载失败：' + (e && e.message ? e.message : '未知错误'), 'error'); return false; }
}
async function saveTextToDevice(name, text, mime = 'text/plain') {
  return saveBlobToDevice(name, new Blob([String(text)], { type: mime }));
}

function findFinding(nodeId, findingId) {
  const node = findNode(nodeId); if (!node) return null;
  const finding = (node.findings || []).find(f => f.id === findingId);
  return finding ? { node, finding } : null;
}
function findPocById(pocId) {
  for (const node of state.nodes) {
    for (const finding of (node.findings || [])) {
      const poc = (finding.pocs || []).find(p => p.id === pocId);
      if (poc) return { node, finding, poc };
    }
  }
  return null;
}

function guessSeverity(filename) {
  const s = String(filename || '').toLowerCase();
  if (/(info|readme|banner|finger|version|指纹|说明|清单)/.test(s)) return 'info';
  if (/(rce|远程代码|远程命令|反序列|deserial|log4j|spring|fastjson|struts|exec|shell|overflow|溢出)/.test(s)) return 'critical';
  if (/(sql|xss|upload|traversal|ssrf|csrf|unauth|weak|bypass|注入|未授权|弱口令|默认口令|越权|遍历|上传|泄露|leak)/.test(s)) return 'high';
  return 'medium';
}
function humanizePocTitle(filename) {
  const raw = String(filename || '').replace(/\.[^.]+$/, '');
  const cve = (raw.match(/CVE-\d{4}-\d{4,7}/i) || [null])[0];
  let base = raw.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'PoC 验证记录';
  if (cve) {
    const rest = base.replace(new RegExp(cve, 'i'), '').replace(/^[\s\-_.]+/, '').trim();
    const title = rest ? `${cve.toUpperCase()} · ${rest}` : `${cve.toUpperCase()} 漏洞验证`;
    return title.slice(0, 118);
  }
  if (!/[\u4e00-\u9fa5]/.test(base)) base = base.replace(/\b[a-z]/g, c => c.toUpperCase());
  const title = /验证|记录|复现|poc|PoC|check/i.test(base) ? base : `${base} · PoC 验证`;
  return title.slice(0, 118);
}

async function buildPocEntries(files, storeBlobs) {
  const entries = [], errors = [];
  for (const file of Array.from(files || [])) {
    const name = (file && file.name) ? file.name : 'poc_file';
    if (!file || !file.size) { errors.push(`「${name}」是空文件，已跳过`); continue; }
    if (file.size > MAX_POC_SIZE) { errors.push(`「${name}」大小 ${fmtBytes(file.size)}，超过 10 MB 限制，已跳过`); continue; }
    try {
      const buffer = await file.arrayBuffer();
      const sha256 = await sha256Hex(buffer);
      const id = uid('pf');
      const mime = file.type || 'application/octet-stream';
      const blob = file.slice(0, file.size, mime);
      if (storeBlobs) await storeFile(id, blob);
      entries.push({ meta: { id, name: String(name).slice(0, 160), size: file.size, type: mime, sha256, addedAt: Date.now() }, blob });
    } catch (e) { errors.push(`读取「${name}」失败，已跳过`); }
  }
  return { entries, errors };
}

async function downloadPocById(pocId) {
  const ref = findPocById(pocId);
  if (!ref) { toast('找不到该 PoC 附件记录', 'error'); return; }
  const blob = await getFileBlob(pocId);
  if (!blob) { toast(`PoC 文件「${ref.poc.name}」内容已不可用，请重新上传`, 'error', 3200); return; }
  await saveBlobToDevice(ref.poc.name, blob);
}

/* ---------- 快速上传：每个文件自动生成一条漏洞草稿 ---------- */
async function quickUploadPocs(nodeId, files) {
  const node = findNode(nodeId); if (!node) return;
  if (!files || !files.length) return;
  toast(`正在校验并归档 ${files.length} 个 PoC 文件…`, 'info', 1500);
  const { entries, errors } = await buildPocEntries(files, true);
  errors.forEach(msg => toast(msg, 'warn', 3400));
  if (!entries.length) return;
  const now = Date.now(); let firstId = null;
  for (const { meta } of entries) {
    const cve = (meta.name.match(/CVE-\d{4}-\d{4,7}/i) || [null])[0];
    const f = normalizeFinding({
      id: uid('f'), title: humanizePocTitle(meta.name), severity: guessSeverity(meta.name),
      cvss: '', cve: cve ? cve.toUpperCase() : '', component: '', status: '待验证',
      description: '', evidence: '', impact: '', recommendation: '', pocs: [meta],
      createdAt: now, updatedAt: now
    });
    node.findings.push(f);
    if (!firstId) firstId = f.id;
  }
  state.nodeTab = 'vuln'; state._lastNodeTab = 'vuln';
  renderNodes(); syncSelectionClasses(); syncNodeLinkSource(); renderInspector(); tick(); persistSoon();
  toast(`已为「${node.name}」创建 ${entries.length} 条漏洞记录草稿，并归档 ${entries.length} 个 PoC 文件`, 'success', 3200);
  openFindingModal({ mode: 'edit', nodeId, findingId: firstId, afterQuickUpload: entries.length === 1 });
}

/* ---------- 漏洞记录弹窗 ---------- */
function setFmValue(id, value) { const el = $(id); if (el) el.value = value == null ? '' : String(value); }
function openFindingModal({ mode = 'new', nodeId, findingId = null, afterQuickUpload = false } = {}) {
  const node = findNode(nodeId); if (!node) return;
  if (mode === 'edit') {
    const ref = findFinding(nodeId, findingId); if (!ref) { toast('找不到该漏洞记录', 'error'); return; }
    const f = ref.finding;
    findingModal = {
      mode: 'edit', nodeId, findingId, existingPocs: (f.pocs || []).map(p => ({ ...p })), removedPocIds: [], pendingFiles: [], afterQuickUpload
    };
    $('#findingModalTitle').textContent = '编辑漏洞记录';
    $('#findingModalSub').textContent = `${node.name}${node.ip ? ' · ' + node.ip : ''}${afterQuickUpload ? ' · 已上传 PoC，可完善详情或直接保存' : ''}`;
    $('#fmSaveBtn').textContent = '保存修改';
    setFmValue('#fmTitle', f.title); setFmValue('#fmSeverity', f.severity); setFmValue('#fmCvss', f.cvss); setFmValue('#fmStatus', f.status);
    setFmValue('#fmCve', f.cve); setFmValue('#fmComponent', f.component); setFmValue('#fmDesc', f.description);
    setFmValue('#fmEvidence', f.evidence); setFmValue('#fmImpact', f.impact); setFmValue('#fmRecommendation', f.recommendation);
  } else {
    findingModal = { mode: 'new', nodeId, findingId: null, existingPocs: [], removedPocIds: [], pendingFiles: [], afterQuickUpload: false };
    $('#findingModalTitle').textContent = '新增漏洞记录';
    $('#findingModalSub').textContent = `为「${node.name}」记录漏洞，并关联对应 PoC / 验证材料`;
    $('#fmSaveBtn').textContent = '保存漏洞记录';
    setFmValue('#fmTitle', ''); setFmValue('#fmSeverity', 'medium'); setFmValue('#fmCvss', ''); setFmValue('#fmStatus', '待验证');
    setFmValue('#fmCve', ''); setFmValue('#fmComponent', ''); setFmValue('#fmDesc', ''); setFmValue('#fmEvidence', '');
    setFmValue('#fmImpact', ''); setFmValue('#fmRecommendation', '');
  }
  const inp = $('#fmPocInput'); if (inp) inp.value = '';
  renderFindingModalPocs();
  $('#findingModal').hidden = false;
  setTimeout(() => { const t = $('#fmTitle'); if (t && mode === 'new') t.focus(); }, 60);
}
function closeFindingModal() {
  if (fmSaving) return;
  $('#findingModal').hidden = true; findingModal = null;
}
function renderFindingModalPocs() {
  const list = $('#fmPocList'); if (!list || !findingModal) return;
  const rows = [];
  findingModal.existingPocs.forEach(p => rows.push(`<div class="pm-poc-row" data-poc-kind="existing" data-poc-id="${esc(p.id)}">
    ${SVG_FILE}<span class="pm-poc-name">${esc(p.name)}</span><span class="pm-poc-meta">${fmtBytes(p.size)} · ${esc(p.sha256.slice(0, 10))}…</span>
    <button type="button" class="pm-poc-del" data-fm-remove-poc="1" title="移除该附件">${SVG_X}</button></div>`));
  findingModal.pendingFiles.forEach(p => rows.push(`<div class="pm-poc-row" data-poc-kind="pending" data-poc-id="${esc(p.meta.id)}">
    ${SVG_FILE}<span class="pm-poc-name">${esc(p.meta.name)}</span><span class="pm-poc-meta">${fmtBytes(p.meta.size)} · 待保存</span>
    <button type="button" class="pm-poc-del" data-fm-remove-poc="1" title="移除该附件">${SVG_X}</button></div>`));
  list.innerHTML = rows.length ? rows.join('') : `<div class="muted" style="font-size:10.5px;padding:3px 2px 7px">暂未关联 PoC；可点击下方按钮添加，也可以留空后稍后补充。</div>`;
}
async function addPendingPocFiles(files) {
  if (!findingModal || !files || !files.length) return;
  const { entries, errors } = await buildPocEntries(files, false);
  errors.forEach(msg => toast(msg, 'warn', 3400));
  entries.forEach(e => findingModal && findingModal.pendingFiles.push(e));
  renderFindingModalPocs();
  if (entries.length) toast(`已添加 ${entries.length} 个 PoC 文件，保存记录后生效`, 'info', 2000);
}
async function saveFindingModal() {
  if (!findingModal || fmSaving) return;
  const modal = findingModal;
  const node = findNode(modal.nodeId); if (!node) { closeFindingModal(); return; }
  const title = ($('#fmTitle').value || '').trim().slice(0, 120);
  if (!title) { toast('请填写漏洞名称', 'warn'); $('#fmTitle').focus(); return; }
  const severity = SEVERITIES[$('#fmSeverity').value] ? $('#fmSeverity').value : 'medium';
  const status = FINDING_STATUSES.includes($('#fmStatus').value) ? $('#fmStatus').value : '待验证';
  let cvss = ($('#fmCvss').value || '').trim();
  if (cvss !== '') {
    const n = Number(cvss);
    if (!isFinite(n) || n < 0 || n > 10) { toast('CVSS 评分需在 0.0 到 10.0 之间', 'warn'); $('#fmCvss').focus(); return; }
    cvss = (Math.round(n * 10) / 10).toFixed(1);
  }
  const pocs = modal.existingPocs.concat(modal.pendingFiles.map(p => p.meta));
  const data = {
    title, severity, cvss, cve: ($('#fmCve').value || '').trim().slice(0, 60), component: ($('#fmComponent').value || '').trim().slice(0, 80),
    status, description: ($('#fmDesc').value || '').trim().slice(0, 4000), evidence: ($('#fmEvidence').value || '').trim().slice(0, 5000),
    impact: ($('#fmImpact').value || '').trim().slice(0, 2000), recommendation: ($('#fmRecommendation').value || '').trim().slice(0, 3000),
    pocs, updatedAt: Date.now()
  };
  const btn = $('#fmSaveBtn'); const oldText = btn.textContent; fmSaving = true; btn.disabled = true; btn.textContent = '保存中…';
  try {
    for (const pf of modal.pendingFiles) await storeFile(pf.meta.id, pf.blob);
    if (modal.mode === 'new') {
      const nf = normalizeFinding({ ...data, id: uid('f'), createdAt: Date.now() });
      node.findings.push(nf);
    } else {
      const ref = findFinding(modal.nodeId, modal.findingId);
      if (!ref) { toast('该漏洞记录已不存在', 'error'); return; }
      Object.assign(ref.finding, data, { updatedAt: Date.now() });
    }
    for (const id of modal.removedPocIds) await deleteFileBlob(id);
    fmSaving = false; btn.disabled = false; btn.textContent = oldText;
    $('#findingModal').hidden = true; findingModal = null;
    state.nodeTab = 'vuln'; state._lastNodeTab = 'vuln';
    persistSoon();
    renderNodes(); syncSelectionClasses(); syncNodeLinkSource();
    if (state.selectedKind === 'node' && state.selectedId === modal.nodeId) renderInspector();
    tick();
    toast(modal.mode === 'new' ? '漏洞记录已保存' : '漏洞记录已更新', 'success');
  } catch (e) {
    fmSaving = false; btn.disabled = false; btn.textContent = oldText;
    toast('保存失败：' + (e && e.message ? e.message : '未知错误'), 'error', 3400);
  }
}

/* ---------- 追加 PoC 到已有漏洞 ---------- */
async function attachPocsToFinding(nodeId, findingId, files) {
  const ref = findFinding(nodeId, findingId); if (!ref || !files || !files.length) return;
  toast(`正在校验并归档 ${files.length} 个 PoC 文件…`, 'info', 1500);
  const { entries, errors } = await buildPocEntries(files, true);
  errors.forEach(msg => toast(msg, 'warn', 3400));
  if (!entries.length) return;
  entries.forEach(e => ref.finding.pocs.push(e.meta));
  ref.finding.updatedAt = Date.now();
  persistSoon();
  renderNodes(); syncSelectionClasses(); syncNodeLinkSource();
  if (state.selectedKind === 'node' && state.selectedId === nodeId) renderInspector();
  tick();
  toast(`已为「${ref.finding.title}」关联 ${entries.length} 个 PoC 文件`, 'success', 3000);
}

/* ---------- 删除漏洞记录 ---------- */
async function deleteFinding(nodeId, findingId) {
  const ref = findFinding(nodeId, findingId); if (!ref) return;
  const f = ref.finding;
  const ok = await confirmDialog({
    title: '删除漏洞记录', message: `将删除「${f.title}」这条漏洞记录。`,
    warn: (f.pocs && f.pocs.length) ? `同时会移除关联的 ${f.pocs.length} 个 PoC 附件（${f.pocs.map(p => p.name).slice(0, 3).join('、')}${f.pocs.length > 3 ? ' 等' : ''}），删除后不可恢复。` : '删除后不可恢复，报告中的对应内容也会同步移除。',
    okText: '删除记录', danger: true
  });
  if (!ok) return;
  const pids = (f.pocs || []).map(p => p.id);
  ref.node.findings = ref.node.findings.filter(x => x.id !== findingId);
  pids.forEach(id => deleteFileBlob(id));
  persistSoon();
  renderNodes(); syncSelectionClasses(); syncNodeLinkSource();
  if (state.selectedKind === 'node' && state.selectedId === nodeId) renderInspector();
  tick();
  toast('漏洞记录已删除', 'success');
}

/* ---------- 事件绑定 ---------- */
function bindFindingEvents() {
  const modal = $('#findingModal');
  $('#fmAddPocBtn').addEventListener('click', () => { const inp = $('#fmPocInput'); inp.value = ''; inp.click(); });
  $('#fmPocInput').addEventListener('change', e => { const files = Array.from(e.target.files || []); e.target.value = ''; addPendingPocFiles(files); });
  $('#fmSaveBtn').addEventListener('click', saveFindingModal);
  $('#fmPocList').addEventListener('click', e => {
    const btn = e.target.closest('[data-fm-remove-poc]'); if (!btn || !findingModal) return;
    const row = btn.closest('.pm-poc-row'); if (!row) return;
    const kind = row.dataset.pocKind, id = row.dataset.pocId;
    if (kind === 'existing') {
      findingModal.existingPocs = findingModal.existingPocs.filter(p => p.id !== id);
      if (!findingModal.removedPocIds.includes(id)) findingModal.removedPocIds.push(id);
    } else {
      findingModal.pendingFiles = findingModal.pendingFiles.filter(p => p.meta.id !== id);
    }
    renderFindingModalPocs();
  });
  $('#quickPocInput').addEventListener('change', e => {
    const files = Array.from(e.target.files || []); const nodeId = e.target.dataset.nodeId; e.target.value = '';
    quickUploadPocs(nodeId, files);
  });
  $('#attachPocInput').addEventListener('change', e => {
    const files = Array.from(e.target.files || []); const nodeId = e.target.dataset.nodeId, findingId = e.target.dataset.findingId; e.target.value = '';
    attachPocsToFinding(nodeId, findingId, files);
  });
  modal.addEventListener('click', e => { if (e.target === modal) { /* 防止误触遮罩丢失编辑内容 */ } });
}