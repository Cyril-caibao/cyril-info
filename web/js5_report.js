/* ============================================================
 * 05 · 漏洞自动成稿、评估报告渲染与导出
 * ============================================================ */
const SLA_MAP = {
  critical: { p: 'P0', pcls: 'p0', time: '24 小时', full: '24 小时内完成闭环' },
  high:     { p: 'P1', pcls: 'p1', time: '7 天',   full: '7 天内完成闭环' },
  medium:   { p: 'P2', pcls: 'p2', time: '30 天',  full: '30 天内完成闭环' },
  low:      { p: 'P3', pcls: 'p3', time: '90 天',  full: '90 天内完成闭环' },
  info:     { p: 'P4', pcls: 'p4', time: '持续改进', full: '纳入长期改进计划并持续跟踪' }
};
const REPORT_SECTION_DEFS = [
  ['summary', '执行摘要与风险评级'], ['assets', '目标资产概况'], ['findings', '漏洞详情与验证证据'],
  ['roadmap', '修复优先级与路线图'], ['pocs', 'PoC 附件清单'], ['statement', '授权声明与签字栏']
];
let reportState = null;
let cachedReportCss = null;

function nodeTypeLabel(node) {
  if (!node) return '未知资产';
  if (node.type === 'custom') {
    const c = customIconFor(node);
    return (c && c.name) || (node.customSnapshot && node.customSnapshot.name) || '自定义节点';
  }
  return (NODE_TYPES[node.type] || NODE_TYPES.server).label;
}
function nodeSystemBadgeText(n) {
  const p = findOsProfile(n.osId), pv = findPrivilege(n.privilege);
  const parts = [];
  if (p) parts.push(p.short);
  if (pv && pv.id !== 'unknown') parts.push(pv.label);
  return parts.join(' · ') || '—';
}
function nodeSystemFullText(n) {
  const p = findOsProfile(n.osId), pv = findPrivilege(n.privilege);
  const parts = [];
  if (p) parts.push(p.name);
  if (pv && pv.id !== 'unknown') parts.push(`当前权限上下文：${pv.label}`);
  return parts.join('，');
}
function reportZoneRows(m) {
  const zones = state.zones || [];
  if (!zones.length) return [];
  const scopeNodes = m.isGlobal ? m.nodes : [m.singleNode].filter(Boolean);
  const rows = zones.map(z => ({
    z, type: ZONE_TYPES[z.type] || ZONE_TYPES.custom,
    nodes: scopeNodes.filter(n => n.x >= z.x && n.x <= z.x + z.w && n.y >= z.y && n.y <= z.y + z.h)
  }));
  return m.isGlobal ? rows : rows.filter(r => r.nodes.length);
}
function zoneDomainReportText(z) {
  if (!z || z.type !== 'domain') return '';
  const d = String(z.domain || '').trim(), ip = String(z.ip || '').trim();
  return `域名：${d || '未填写'} · IP：${ip || '未填写'}`;
}
function effectiveCvss(f) {
  const raw = f && f.cvss;
  if (raw !== '' && raw !== null && raw !== undefined) { const n = Number(raw); if (isFinite(n)) return clamp(n, 0, 10); }
  const sev = SEVERITIES[f && f.severity] || SEVERITIES.medium;
  return sev.cvss;
}
function findingCategory(f) {
  const hay = `${f.title || ''} ${f.cve || ''} ${f.component || ''} ${f.description || ''} ${(f.pocs || []).map(p => p.name).join(' ')}`.toLowerCase();
  if (/(弱口令|默认口令|默认密码|弱密码|暴力破解|password|credential|口令)/.test(hay)) return 'password';
  if (/(未授权|越权|unauth|bypass|绕过|管理接口)/.test(hay)) return 'unauth';
  if (/(rce|远程代码|远程命令|反序列|deserial|log4j|spring4shell|fastjson|struts|shell|exec|溢出|overflow|越界|内存破坏)/.test(hay)) return 'rce';
  if (/(sql\s*注入|sql injection|sqli|命令注入|command injection|ldap|xpath|ssti|模板注入)/.test(hay)) return 'injection';
  if (/(xss|cross-site script|跨站脚本)/.test(hay)) return 'xss';
  if (/(任意文件|路径遍历|遍历|traversal|文件上传|upload)/.test(hay)) return 'file';
  if (/(ssrf|服务端请求伪造)/.test(hay)) return 'ssrf';
  if (/(dos|拒绝服务|rapid reset|资源耗尽|http\/2)/.test(hay)) return 'dos';
  if (/(泄露|泄漏|leak|敏感信息|信息暴露|目录列|权限过宽)/.test(hay)) return 'leak';
  return 'generic';
}
function isImportantNode(node) { return (node.tags || []).some(t => /核心|对外|公网|互联网|DMZ|生产|数据库|支付|边界/i.test(t)); }

function autoDescription(f, node) {
  const sev = SEVERITIES[f.severity] || SEVERITIES.medium;
  const comp = f.component ? `组件 ${f.component}` : '相关服务';
  const cve = f.cve ? ` ${f.cve} ` : '';
  switch (findingCategory(f)) {
    case 'rce': return `「${f.title}」表明「${node.name}」上的${comp}存在${cve}远程代码执行 / 反序列化 / 内存破坏类高风险缺陷。攻击者在满足触发条件时，可能通过构造恶意请求或数据在目标进程权限下执行任意指令，进而完全控制主机。`;
    case 'password': return `「${f.title}」表明${comp}使用了弱口令、默认口令或可被猜测的凭据。若该入口可被访问，攻击者可通过口令枚举或已知默认凭据直接登录，获取后台或系统管理权限。`;
    case 'unauth': return `「${f.title}」表明${comp}的访问控制存在缺失，未经过有效身份认证即可访问受保护的管理或业务接口，可能造成敏感配置读取、功能被非法调用或权限边界被突破。`;
    case 'injection': return `「${f.title}」表明${comp}在处理外部输入时未正确过滤或参数化，攻击者可能通过构造恶意输入影响后端查询或命令执行逻辑，进而读取、篡改数据或进一步控制服务。`;
    case 'xss': return `「${f.title}」表明${comp}将未经过滤或编码的用户输入输出到页面，攻击者可能注入恶意脚本，在受害者浏览器上下文中窃取会话凭据或冒充用户执行敏感操作。`;
    case 'file': return `「${f.title}」表明${comp}对上传内容或文件路径的校验不足，攻击者可能上传恶意文件、读取越权文件或覆盖关键配置，从而扩大对服务器的影响。`;
    case 'ssrf': return `「${f.title}」表明${comp}可被诱导发起服务端请求，攻击者可能借此探测内网资产、访问内部管理接口或云元数据服务，突破网络边界隔离。`;
    case 'dos': return `「${f.title}」表明${comp}在异常请求处理上存在资源消耗缺陷，攻击者可能在短时间内耗尽连接或计算资源，导致服务不可用或响应显著变慢。`;
    case 'leak': return `「${f.title}」表明${comp}存在敏感信息、配置或备份暴露，暴露内容可能为后续攻击提供资产指纹、组件版本、内部路径或凭据线索。`;
    default: return `在目标「${node.name}」上记录了「${f.title}」漏洞${f.component ? `，涉及组件为 ${f.component}` : ''}。当前记录尚未填写详细描述，系统已按漏洞严重等级（${sev.label}，CVSS ${effectiveCvss(f).toFixed(1)}）与资产上下文自动成稿，建议结合 PoC 验证结果与原始请求响应进一步复核补充。`;
  }
}
function autoEvidence(f, node) {
  const pocs = f.pocs || [];
  const lines = [];
  if (pocs.length) {
    lines.push(`评估过程中已为「${f.title}」归档 ${pocs.length} 份 PoC / 验证材料：${pocs.map(p => p.name).join('、')}。`);
    lines.push(`文件已计算 SHA-256 指纹并随本报告附上，可在本报告的 PoC 附件清单中核对；验证时请将材料与原始请求、响应或截图证据交叉比对。`);
  } else {
    lines.push(`当前尚未为该漏洞归档 PoC 文件，也缺少人工录入的验证证据。建议补充可复现的验证脚本、请求报文、响应截图或日志片段，并在受控授权环境中复核后记录到本条漏洞。`);
  }
  if (f.cve) lines.push(`该记录关联编号 ${f.cve}，建议对照厂商安全公告确认受影响版本与修复条件。`);
  lines.push(`当前处理状态为「${f.status || '待验证'}」。`);
  return lines.join('\n');
}
function autoImpact(f, node) {
  let s;
  switch (findingCategory(f)) {
    case 'rce': s = `若被成功利用，攻击者可在「${node.name}」上以服务进程权限执行任意命令、植入后门或读取敏感配置，并可能以该主机为跳板横向访问同网段的应用与数据资产，造成主机失陷与业务中断。`; break;
    case 'password': s = `攻击者一旦登录成功即可获得后台或系统管理权限，篡改配置、读取业务数据，并以该目标为跳板向内网扩展；弱口令还可能被自动化字典持续尝试，导致入侵难以在早期被发现。`; break;
    case 'unauth': s = `未授权访问会破坏访问控制边界，导致管理配置、内部接口或业务数据被非授权读取、修改甚至删除，并可能被进一步利用以获取更高权限。`; break;
    case 'injection': s = `攻击者可能读取或篡改后端数据，严重时影响业务数据的机密性与完整性，并可能进一步写入文件或执行命令。`; break;
    case 'xss': s = `攻击者可在受害者浏览器上下文执行脚本，窃取会话凭据、冒充用户执行敏感操作或投递恶意内容，影响程度取决于访问该功能的用户权限。`; break;
    case 'file': s = `攻击者可能上传恶意文件或读取越权文件，进而获取服务器权限、覆盖关键配置或泄露敏感资料。`; break;
    case 'ssrf': s = `攻击者可借助该目标探测内网资产、访问云元数据或内部管理接口，突破网络边界隔离。`; break;
    case 'dos': s = `攻击者可能在短时间内耗尽连接或计算资源，造成服务不可用、响应显著变慢或业务中断，影响对外服务的连续性。`; break;
    case 'leak': s = `暴露的信息可为攻击者提供资产指纹、组件版本、内部路径或账号线索，降低后续攻击门槛，并可能直接泄露敏感数据。`; break;
    default: s = `结合该漏洞的严重等级（${(SEVERITIES[f.severity] || SEVERITIES.medium).label}，CVSS ${effectiveCvss(f).toFixed(1)}），若被成功利用可能影响「${node.name}」的机密性、完整性或可用性，并可能波及相连的业务链路。`;
  }
  let ctx = `该问题位于「${node.name}」${node.ip ? `（${node.ip}）` : ''}，资产类型为${nodeTypeLabel(node)}`;
  if (node.model) ctx += `，型号 / 角色为 ${node.model}`;
  const sysFull = nodeSystemFullText(node);
  if (sysFull) ctx += `；系统档案与权限：${sysFull}`;
  ctx += '。';
  if (isImportantNode(node)) ctx += `该资产被标记为「${(node.tags || []).slice(0, 3).join('、')}」，属于核心或暴露面资产，若被利用对业务连续性的影响更大。`;
  return ctx + s;
}
function autoRecommendation(f, node) {
  const sev = SEVERITIES[f.severity] || SEVERITIES.medium;
  const sla = SLA_MAP[f.severity] || SLA_MAP.medium;
  const comp = f.component || '受影响组件';
  let s;
  switch (findingCategory(f)) {
    case 'rce': s = `1）第一时间核对并升级 ${comp} 至官方修复版本；无法立即升级时，按厂商公告关闭不必要的外围功能并启用临时缓解措施。2）在边界 WAF / 防火墙 / 主机层拦截已知利用特征，限制该服务对非必要网段的主动出站访问。3）排查历史访问日志、异常子进程、计划任务与持久化项，确认是否已被利用；如有失陷迹象，立即隔离主机并按应急流程处置。4）在隔离测试环境中使用归档 PoC 回归验证修复效果，确认后更新漏洞状态。`; break;
    case 'password': s = `1）立即更换为高强度独立口令（长度不少于 12 位，包含大小写字母、数字与符号）并启用多因素认证，禁止多个设备复用同一口令。2）收敛管理入口，仅允许运维网段或堡垒机访问，关闭不必要的公网暴露。3）核查账号列表与近期登录日志，禁用或删除默认账号和未知账号。4）在授权范围内结合归档的检查 PoC 复核口令策略，修复后更新漏洞状态。`; break;
    case 'unauth': s = `1）在网关、管理后台或服务层补齐身份认证与权限校验，默认拒绝未授权访问。2）限制管理接口仅对可信网段开放，关闭公网暴露并启用访问日志。3）检查是否存在异常访问记录，必要时轮换相关密钥与凭据。4）使用归档 PoC 回归验证未授权访问路径已被阻断。`; break;
    case 'injection': s = `1）对输入执行白名单校验，使用参数化查询或预编译语句，避免拼接外部输入。2）为数据库 / 服务账号按最小权限原则收敛权限，关闭详细错误回显。3）部署 WAF 规则拦截常见注入载荷，并保留访问日志用于审计。4）使用归档 PoC 在测试环境验证过滤与查询逻辑，确认修复生效。`; break;
    case 'xss': s = `1）对输出进行基于上下文的编码，并对富文本输入执行白名单过滤。2）为站点配置 Content-Security-Policy，敏感 Cookie 设置 HttpOnly、Secure 与 SameSite。3）排查受影响页面与用户输入点，确认是否已有恶意脚本被持久化保存。4）使用归档载荷回归验证脚本不再执行。`; break;
    case 'file': s = `1）限制上传文件类型、大小与存储目录，禁止上传目录解析执行脚本。2）对文件路径进行规范化校验与白名单限制，阻断目录穿越。3）将上传文件存储在对象存储或独立非执行目录，并限制访问权限。4）使用归档 PoC 验证上传与读取边界已被有效限制。`; break;
    case 'ssrf': s = `1）对服务端请求的目标地址执行白名单校验，禁止访问内网地址段、回环地址与云元数据地址。2）限制服务出网权限并配置 DNS 重绑定防护，避免跟随外部重定向。3）排查是否存在异常出站连接记录。4）使用归档 PoC 回归验证内网探测路径已被阻断。`; break;
    case 'dos': s = `1）升级受影响组件或应用厂商推荐的修复版本，关闭不必要的协议特性与连接复用。2）在边界设备配置连接数、速率限制与超时回收策略，准备弹性扩容与降级预案。3）持续监测异常连接与资源占用，确认是否存在攻击来源并留存日志。4）在测试环境使用归档 PoC 评估修复前后的抗压表现。`; break;
    case 'leak': s = `1）移除或限制访问暴露的敏感文件、配置与备份，对确需开放的资源增加认证与授权。2）在边界设备拦截常见敏感路径扫描，关闭目录列举与错误堆栈回显。3）轮换可能已暴露的密钥、令牌或账号口令，并审计访问日志。4）使用归档 PoC 验证敏感路径已被收敛或受到鉴权保护。`; break;
    default: s = `1）依据漏洞描述与验证证据确认受影响范围与触发条件，在测试环境中复现并评估利用前置条件。2）升级受影响组件 / 应用至官方修复版本，或采取临时缓解措施（收敛暴露面、增加访问控制、启用 WAF / IPS 规则）。3）修复后使用归档 PoC 回归验证，并更新本条漏洞的处理状态与记录。`;
  }
  if (f.severity === 'info') s += ` 按本报告 SLA 要求，建议将该项${sla.full}。`;
  else s += ` 按本报告 SLA 要求，该问题应在${sla.full}。`;
  return s;
}
function roadmapAction(f) {
  switch (findingCategory(f)) {
    case 'rce': return `升级 ${f.component || '受影响组件'} 至修复版本，拦截利用特征并排查入侵痕迹`;
    case 'password': return '更换高强度口令、启用多因素认证并收敛管理入口';
    case 'unauth': return '补齐身份认证与访问控制，限制管理接口暴露面';
    case 'injection': return '输入白名单校验与参数化查询，收敛数据库账号权限';
    case 'xss': return '输出编码与 CSP 加固，排查页面持久化脚本';
    case 'file': return '限制上传类型与路径访问，隔离文件存储目录';
    case 'ssrf': return '限制服务出网与目标地址白名单，防护 DNS 重绑定';
    case 'dos': return '升级修复版本并配置限流、连接回收与扩容预案';
    case 'leak': return '移除或鉴权保护暴露资源，轮换可能泄露的凭据';
    default: return '核实影响范围，升级或临时缓解后使用 PoC 回归验证';
  }
}
function sortFindingsForReport(list) {
  return (list || []).slice().sort((a, b) => {
    const ca = CLOSED_STATUSES.includes(a.status) ? 1 : 0, cb = CLOSED_STATUSES.includes(b.status) ? 1 : 0;
    if (ca !== cb) return ca - cb;
    return sevRank(b.severity) - sevRank(a.severity) || effectiveCvss(b) - effectiveCvss(a) || (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}
function riskFromScores(scores) {
  if (!scores.length) return { score: 0, cls: 'low', level: '低风险', noOpen: true, note: '无未闭环漏洞 · 不计入风险评分' };
  const max = Math.max(...scores), avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const score = Math.round((0.7 * max + 0.3 * avg) * 10) / 10;
  let cls = 'low', level = '低风险';
  if (score >= 9) { cls = 'critical'; level = '严重风险'; }
  else if (score >= 7) { cls = 'high'; level = '高风险'; }
  else if (score >= 4) { cls = 'medium'; level = '中风险'; }
  return { score, cls, level, noOpen: false, note: '0.7 × 最高 CVSS + 0.3 × 平均 CVSS（仅计未闭环漏洞）' };
}

function readReportFields() {
  const val = id => { const el = $(id); return el ? el.value : ''; };
  return {
    title: (val('#rfTitle') || '').trim().slice(0, 60),
    unit: (val('#rfUnit') || '').trim().slice(0, 40) || '未填写',
    auditor: (val('#rfAuditor') || '').trim().slice(0, 30) || '未填写',
    level: val('#rfLevel') || '机密',
    date: (val('#rfDate') || '').trim().slice(0, 30) || dateCN(new Date()),
    reportId: (val('#rfId') || '').trim().slice(0, 36) || 'CI-UNNUMBERED'
  };
}
function readReportSections() {
  const secs = {};
  $$('#reportSections [data-rsec]').forEach(cb => { secs[cb.dataset.rsec] = cb.checked; });
  REPORT_SECTION_DEFS.forEach(([k]) => { if (!(k in secs)) secs[k] = true; });
  return secs;
}
function defaultReportTitle(target) {
  if (target === '__all__') return `${state.projectName || '网络拓扑'} 漏洞评估报告`.slice(0, 48);
  const n = findNode(target);
  return n ? `${n.name} 漏洞评估报告`.slice(0, 48) : `${state.projectName || '网络拓扑'} 漏洞评估报告`.slice(0, 48);
}
function makeReportId() {
  return `CI-${dateCompact()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function buildReportModel(targetKey, fields, sections, extra) {
  const isGlobal = targetKey === '__all__';
  let nodes = isGlobal ? state.nodes.slice() : [findNode(targetKey)].filter(Boolean);
  if (!nodes.length) return null;
  const metaMap = new Map();
  nodes.forEach(n => {
    const sorted = sortFindingsForReport(n.findings || []);
    const open = sorted.filter(f => !CLOSED_STATUSES.includes(f.status));
    const closed = sorted.filter(f => CLOSED_STATUSES.includes(f.status));
    const scores = open.map(effectiveCvss);
    const score = scores.length ? Math.round((0.7 * Math.max(...scores) + 0.3 * (scores.reduce((a, b) => a + b, 0) / scores.length)) * 10) / 10 : 0;
    const pocsCount = sorted.reduce((a, f) => a + (f.pocs || []).length, 0);
    metaMap.set(n.id, { node: n, sorted, open, closed, score, pocsCount });
  });
  nodes.sort((a, b) => metaMap.get(b.id).score - metaMap.get(a.id).score || degree(b) - degree(a));
  const allFindings = []; let idx = 0;
  nodes.forEach(n => {
    metaMap.get(n.id).sorted.forEach(f => {
      idx++;
      const manualDesc = (f.description || '').trim(), manualEv = (f.evidence || '').trim(), manualImpact = (f.impact || '').trim(), manualRec = (f.recommendation || '').trim();
      allFindings.push({
        seq: `F-${pad2(idx)}`, idx, node: n, raw: f, cvssNum: effectiveCvss(f), isClosed: CLOSED_STATUSES.includes(f.status),
        desc: manualDesc || autoDescription(f, n), evidence: manualEv || autoEvidence(f, n),
        impact: manualImpact || autoImpact(f, n), recommendation: manualRec || autoRecommendation(f, n),
        auto: { desc: !manualDesc, evidence: !manualEv, impact: !manualImpact, rec: !manualRec }
      });
    });
  });
  const openList = allFindings.filter(x => !x.isClosed);
  const closedTotal = allFindings.length - openList.length;
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  openList.forEach(x => { counts[x.raw.severity] = (counts[x.raw.severity] || 0) + 1; });
  const risk = riskFromScores(openList.map(x => x.cvssNum));
  const riskTop = openList.slice().sort((a, b) => sevRank(b.raw.severity) - sevRank(a.raw.severity) || b.cvssNum - a.cvssNum)[0] || null;
  const roadmapList = openList.slice().sort((a, b) => sevRank(b.raw.severity) - sevRank(a.raw.severity) || b.cvssNum - a.cvssNum || (b.raw.updatedAt || 0) - (a.raw.updatedAt || 0));
  const pocList = [];
  allFindings.forEach(it => (it.raw.pocs || []).forEach(p => pocList.push({ poc: p, item: it, node: it.node })));
  const attachedFindingCount = allFindings.filter(x => (x.raw.pocs || []).length > 0).length;
  const singleNode = isGlobal ? null : nodes[0];
  const linksInScope = isGlobal ? state.links.length : degree(singleNode);
  return {
    targetKey, isGlobal, nodes, metaMap, allFindings, openList, closedTotal, counts, totalFindings: allFindings.length, openTotal: openList.length,
    risk, riskTop, roadmapList, pocList, attachedFindingCount, uncoveredCount: allFindings.length - attachedFindingCount,
    linksInScope, singleNode, sections, extra, fields, projectName: state.projectName,
    scopeLabel: isGlobal ? `全局拓扑 · ${nodes.length} 个目标` : `${singleNode.name}${singleNode.ip ? `（${singleNode.ip}）` : ''}`,
    generatedAt: new Date()
  };
}

function summaryParagraph(m) {
  const c = m.counts;
  let p;
  if (m.isGlobal) p = `本次评估覆盖「${m.projectName}」拓扑中的 ${m.nodes.length} 个资产与 ${m.linksInScope} 条链路，共记录 ${m.totalFindings} 条漏洞。截至报告生成时，未闭环漏洞 ${m.openTotal} 条，其中严重 ${c.critical} 条、高危 ${c.high} 条、中危 ${c.medium} 条、低危 ${c.low} 条、信息 ${c.info} 条；另有 ${m.closedTotal} 条已修复或风险接受。`;
  else {
    const n = m.singleNode;
    p = `本次评估对象为「${n.name}」${n.ip ? `（${n.ip}）` : ''}，资产类型为${nodeTypeLabel(n)}${nodeSystemFullText(n) ? `，系统档案与权限为${nodeSystemFullText(n)}` : ''}，当前运行状态为${STATUS_LABEL[n.status] || '在线'}。该目标共记录 ${m.totalFindings} 条漏洞，其中未闭环 ${m.openTotal} 条（严重 ${c.critical} 条、高危 ${c.high} 条、中危 ${c.medium} 条、低危 ${c.low} 条、信息 ${c.info} 条），已闭环 ${m.closedTotal} 条。`;
  }
  if (!m.totalFindings) p += ' 当前尚未在该范围内录入漏洞记录或归档 PoC 文件，建议结合实际测试结果补充。';
  if (m.openTotal === 0) { if (m.totalFindings > 0) p += ' 当前范围内无未闭环漏洞，已闭环项不计入综合风险评分。'; }
  else if (m.risk.score >= 7) p += ` 综合风险评分为 ${m.risk.score.toFixed(1)}（${m.risk.level}），存在需优先处置的高风险项，建议在修复前先采取访问收敛、规则拦截等临时缓解措施。`;
  else p += ` 综合风险评分为 ${m.risk.score.toFixed(1)}（${m.risk.level}），建议按修复路线图在 SLA 时限内完成闭环并安排复测。`;
  return p;
}
function summaryKeypoints(m) {
  const pts = [];
  pts.push(m.isGlobal
    ? `评估范围包含 ${m.nodes.length} 个目标资产、${m.linksInScope} 条链路，共 ${m.totalFindings} 条漏洞记录，其中 ${m.attachedFindingCount} 条已关联 PoC / 验证材料。`
    : `目标「${m.singleNode.name}」在拓扑中关联 ${m.linksInScope} 条链路，共记录 ${m.totalFindings} 条漏洞，其中 ${m.attachedFindingCount} 条已关联 PoC / 验证材料。`);
  if (m.riskTop) {
    const t = m.riskTop;
    pts.push(`最高风险项：${t.seq}「${t.raw.title}」位于「${t.node.name}」，等级为${SEVERITIES[t.raw.severity].label}，CVSS ${t.cvssNum.toFixed(1)}${t.raw.cve ? `（${t.raw.cve}）` : ''}。`);
  } else pts.push('当前范围内未发现未闭环漏洞，建议保持常规巡检，并在版本变更或架构调整后重新评估。');
  if (m.pocList.length) pts.push(`已归档 ${m.pocList.length} 份 PoC / 验证材料并计算 SHA-256 指纹，覆盖 ${m.attachedFindingCount} 条漏洞记录${m.uncoveredCount > 0 ? `，仍有 ${m.uncoveredCount} 条记录尚未关联 PoC` : ''}。`);
  else pts.push('尚未归档 PoC 文件，建议为每条漏洞补充可复现的验证脚本、请求报文或截图等材料。');
  if (m.openList.length) {
    if (m.counts.critical || m.counts.high) pts.push(`按修复 SLA，严重漏洞需在 24 小时内、高危漏洞需在 7 天内完成处置闭环；当前待处置严重 ${m.counts.critical} 条、高危 ${m.counts.high} 条。`);
    else pts.push('当前无严重或高危未闭环漏洞，中低危项按 30 天 / 90 天的 SLA 节奏安排修复与复测。');
  }
  return pts;
}
function statusBadgeClass(status) {
  if (CLOSED_STATUSES.includes(status)) return 'state-done';
  if (status === '修复中' || status === '待修复') return 'state-progress';
  return 'state-open';
}
function fmtDateCN(ts) { const d = new Date(Number(ts) || Date.now()); return isNaN(d.getTime()) ? '—' : dateCN(d); }

/* ---------- 报告 HTML 渲染 ---------- */
function renderReportHTML(m) {
  if (!m) return '';
  let secNo = 0; const secs = [];
  const addSec = (key, title, body) => {
    if (!m.sections[key]) return;
    secNo++;
    secs.push(`<section class="rp-section"><h2 class="rp-section-title"><span class="num">${pad2(secNo)}</span>${esc(title)}</h2>${body}</section>`);
  };
  const f = m.fields;
  /* 01 执行摘要 */
  if (m.sections.summary) {
    const kp = summaryKeypoints(m).map(t => `<li>${esc(t)}</li>`).join('');
    const grid = SEV_ORDER.map(k => `<div class="rp-sum-cell s-${k}"><b>${m.counts[k]}</b><span>${SEVERITIES[k].label}</span></div>`).join('');
    let body = `<p class="rp-lead">${esc(summaryParagraph(m))}</p>
      <div class="rp-summary-grid">${grid}</div>
      <ul class="rp-keypoints">${kp}</ul>`;
    if (m.extra) body += `<div class="rp-callout"><b>补充研判与处置意见：</b>${esc(m.extra)}</div>`;
    addSec('summary', '执行摘要与风险评级', body);
  }
  /* 02 资产概况 */
  if (m.sections.assets) {
    let intro = '';
    if (m.isGlobal) intro = `<p class="rp-lead">全局拓扑共纳入 ${m.nodes.length} 个资产、${m.linksInScope} 条链路${(state.zones || []).length ? `、${state.zones.length} 个网络分区` : ''}。下表列出网络分区（如有）及各资产的类型、系统档案与权限、运行状态、未闭环漏洞与 PoC 归档情况，资产按综合风险评分从高到低排列。</p>`;
    else {
      const n = m.singleNode; const inc = state.links.filter(l => l.from === n.id || l.to === n.id);
      const peers = [...new Set(inc.map(l => l.from === n.id ? l.to : l.from))].map(id => findNode(id)).filter(Boolean).map(x => x.name);
      intro = `<p class="rp-lead">「${n.name}」${n.ip ? `（${n.ip}）` : ''}为${nodeTypeLabel(n)}${n.model ? `，型号 / 角色为 ${esc(n.model)}` : ''}${nodeSystemFullText(n) ? `，系统档案与权限为 ${esc(nodeSystemFullText(n))}` : ''}，运行状态为${STATUS_LABEL[n.status] || '在线'}。该资产在拓扑中关联 ${inc.length} 条链路${peers.length ? `，直连节点包括：${peers.map(esc).join('、')}` : ''}。</p>`;
    }
    const rows = m.nodes.map((n, i) => {
      const meta = m.metaMap.get(n.id);
      const top = meta.open.slice().sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || effectiveCvss(b) - effectiveCvss(a))[0];
      const sevBadge = top ? `<span class="rp-badge sev-${top.severity}">${SEVERITIES[top.severity].label}</span>` : `<span style="color:#94a3b8">—</span>`;
      const stCls = n.status === 'online' ? 'low' : n.status === 'offline' ? 'info' : 'high';
      return `<tr><td class="num">${i + 1}</td><td><b>${esc(n.name)}</b><br><span style="color:#5c6b80;font-family:'JetBrains Mono',Consolas,monospace;font-size:9.6px">${esc(n.ip || '未填写 IP')}</span></td><td>${esc(nodeTypeLabel(n))}<br><span style="color:#5c6b80;font-size:10px">${esc(n.model || '—')}</span></td><td>${findOsProfile(n.osId) ? esc(nodeSystemBadgeText(n)) : '—'}</td><td>${esc((n.tags || []).join('、') || '—')}</td><td><span class="rp-badge sev-${stCls}">${STATUS_LABEL[n.status] || '在线'}</span></td><td class="num">${meta.open.length}</td><td>${sevBadge}</td><td class="num">${meta.pocsCount}</td></tr>`;
    }).join('');
    const zRows = reportZoneRows(m);
    const hasDomainCol = zRows.some(r => r.z.type === 'domain');
    const zoneHtml = zRows.length ? `<h3 class="rp-subhead">网络分区${m.isGlobal ? `（${zRows.length} 个）` : ''}</h3><div class="rp-table-wrap"><table class="rp-table rp-zone-table"><thead><tr><th>分区名称</th><th>分区类型</th>${hasDomainCol ? '<th>域名 / IP</th>' : ''}<th>分区说明</th><th>包含资产</th></tr></thead><tbody>${zRows.map(r => `<tr><td><b>${esc(r.z.name)}</b></td><td>${esc(r.type.label)}</td>${hasDomainCol ? `<td>${esc(zoneDomainReportText(r.z) || '—')}</td>` : ''}<td>${esc(r.z.notes || r.type.desc)}</td><td>${esc(r.nodes.map(n => n.name).join('、') || '—')}</td></tr>`).join('')}</tbody></table></div>` : '';
    const body = `${intro}${zoneHtml}<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>#</th><th>资产（名称 / IP）</th><th>类型 / 型号</th><th>系统 · 权限</th><th>标签</th><th>状态</th><th>未闭环</th><th>最高等级</th><th>PoC</th></tr></thead><tbody>${rows}</tbody></table></div><p class="rp-note">注：漏洞统计仅将未处于「已修复 / 风险接受」状态的记录计入未闭环与风险评分；已闭环记录仍保留在漏洞详情中备查。分区仅用于拓扑分组与区域说明，不改变节点属性或链路。</p>`;
    addSec('assets', '目标资产概况', body);
  }
  /* 03 漏洞详情 */
  if (m.sections.findings) {
    let body = '';
    if (!m.allFindings.length) body = `<div class="rp-empty-note">本次评估范围内尚未记录漏洞或上传 PoC。可在 CyrilInfo 中选中目标资产并上传对应 PoC 文件，系统会自动创建漏洞记录并实时更新本报告。</div>`;
    else {
      let block = '';
      m.nodes.forEach(n => {
        const items = m.allFindings.filter(x => x.node.id === n.id);
        if (!items.length) return;
        if (m.isGlobal) block += `<h3 class="rp-subhead">资产：${esc(n.name)}${n.ip ? `（${esc(n.ip)}）` : ''} · ${items.length} 条记录</h3>`;
        items.forEach(it => {
          const f0 = it.raw, sev = SEVERITIES[f0.severity] || SEVERITIES.medium;
          const pocsHtml = (f0.pocs || []).length
            ? `<div class="rp-poc-inline">${f0.pocs.map(p => `<div class="rp-poc-inline-row"><span class="n">${esc(p.name)}</span><span class="s">${fmtBytes(p.size)}</span><span class="h" title="${esc(p.sha256)}">${esc(p.sha256)}</span></div>`).join('')}</div>`
            : `<div class="rp-no-poc">尚未归档 PoC / 验证材料，建议补充可复现的验证证据。</div>`;
          const autoNote = (it.auto.desc || it.auto.evidence || it.auto.impact || it.auto.rec) ? `<div class="rp-note">注：本记录中未人工填写的描述、证据、影响或修复建议由 CyrilInfo 根据漏洞类型、资产上下文与归档材料自动补全，请评估人员结合实测结果复核。</div>` : '';
          block += `<div class="rp-finding sev-${f0.severity}">
            <div class="rp-finding-head"><div class="rpf-left"><div class="rp-finding-id">${it.seq} · VULNERABILITY RECORD</div><h3>${esc(f0.title)}</h3></div>
              <div class="rp-finding-badges"><span class="rp-badge sev-${f0.severity}">${sev.label}</span><span class="rp-badge sev-info">CVSS ${it.cvssNum.toFixed(1)}</span><span class="rp-badge ${statusBadgeClass(f0.status)}">${esc(f0.status)}</span></div></div>
            <div class="rp-meta-grid">
              <div class="rp-meta-cell"><span>涉及组件</span><b>${esc(f0.component || '未填写')}</b></div>
              <div class="rp-meta-cell"><span>CVE / 编号</span><b class="mono">${esc(f0.cve || '—')}</b></div>
              <div class="rp-meta-cell"><span>处理状态</span><b>${esc(f0.status)}</b></div>
              <div class="rp-meta-cell"><span>归档 PoC</span><b>${(f0.pocs || []).length} 份</b></div>
              <div class="rp-meta-cell"><span>严重等级</span><b>${sev.label} · CVSS ${it.cvssNum.toFixed(1)}</b></div>
              <div class="rp-meta-cell"><span>记录更新</span><b>${fmtDateCN(f0.updatedAt || f0.createdAt)}</b></div>
            </div>
            ${f0.source ? `<div class="rp-source-line"><b>记录来源</b><span>${esc(f0.source)}</span></div>` : ''}
            <div class="rp-finding-body">
              <h4>漏洞描述</h4><p>${esc(it.desc)}</p>
              <h4>验证证据与复现线索</h4><div class="rp-pre">${esc(it.evidence)}</div>
              ${pocsHtml}
              <h4>影响分析</h4><p>${esc(it.impact)}</p>
              <h4>修复建议</h4><p>${esc(it.recommendation)}</p>
              ${autoNote}
            </div>
          </div>`;
        });
      });
      body = block;
    }
    addSec('findings', '漏洞详情与验证证据', body);
  }
  /* 04 修复路线图 */
  if (m.sections.roadmap) {
    let body = '';
    if (!m.roadmapList.length) {
      body = `<div class="rp-empty-note">当前评估范围内无未闭环漏洞，无需安排修复路线图。建议保持周期性复测，并在组件版本、网络架构或业务暴露面发生变化后重新评估。</div>`;
    } else {
      const rows = m.roadmapList.map(it => {
        const sla = SLA_MAP[it.raw.severity] || SLA_MAP.medium;
        return `<tr><td><span class="rp-roadmap-priority ${sla.pcls}">${sla.p}</span></td><td class="num">${it.seq}</td><td>${esc(it.node.name)}</td><td>${esc(it.raw.title)}${it.raw.cve ? `<br><span class="mono" style="font-size:9.4px;color:#5c6b80">${esc(it.raw.cve)}</span>` : ''}</td><td>${(SEVERITIES[it.raw.severity] || SEVERITIES.medium).label} · ${it.cvssNum.toFixed(1)}</td><td class="num">${sla.time}</td><td>${esc(roadmapAction(it.raw))}</td></tr>`;
      }).join('');
      const p0 = m.counts.critical, p1 = m.counts.high;
      body = `<div class="rp-callout"><b>处置顺序建议：</b>优先闭环严重（P0）与高危（P1）漏洞${(p0 || p1) ? `（当前共 ${p0 + p1} 项）` : ''}，修复前先采取访问收敛、规则拦截等临时缓解措施；修复完成后使用归档 PoC 在授权范围内回归验证，并同步更新记录状态。</div>
        <div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>优先级</th><th>编号</th><th>资产</th><th>漏洞名称 / CVE</th><th>等级 / CVSS</th><th>SLA 时限</th><th>建议动作</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="rp-note">SLA 参考：P0 严重 24 小时 · P1 高危 7 天 · P2 中危 30 天 · P3 低危 90 天 · P4 信息持续改进。已闭环 ${m.closedTotal} 条不列入路线图。</p>`;
    }
    addSec('roadmap', '修复优先级与路线图', body);
  }
  /* 05 PoC 清单 */
  if (m.sections.pocs) {
    let body = '';
    if (!m.pocList.length) body = `<div class="rp-empty-note">本次评估范围内尚未归档 PoC 文件。PoC / 验证材料用于支撑漏洞复现与修复验证，请仅对已获得授权的目标开展测试。</div>`;
    else {
      const rows = m.pocList.map((p, i) => {
        const ext = (p.poc.name.split('.').pop() || '').toUpperCase().slice(0, 8) || 'FILE';
        return `<tr><td class="num">${i + 1}</td><td><span style="font-family:'JetBrains Mono',Consolas,monospace;font-size:9.6px;font-weight:600;word-break:break-all">${esc(p.poc.name)}</span></td><td>${esc(p.node.name)} · ${p.item.seq} ${esc(p.item.raw.title)}</td><td class="num">${fmtBytes(p.poc.size)}<br>${esc(ext)}</td><td class="hash">${esc(p.poc.sha256)}</td></tr>`;
      }).join('');
      body = `<p class="rp-lead">本次评估共归档 ${m.pocList.length} 份 PoC / 验证材料，覆盖 ${m.attachedFindingCount} 条漏洞记录。下表列出文件名、关联资产与漏洞、文件大小及 SHA-256 指纹，可用于传输和复核时的完整性校验。</p>
        <div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>#</th><th>文件名</th><th>关联资产 / 漏洞</th><th>大小 / 格式</th><th>SHA-256</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="rp-callout warn"><b>使用说明：</b>PoC 附件仅用于授权范围内的归档、人工复核与修复验证，CyrilInfo 不会在应用内执行任何 PoC 代码。请勿将附件或漏洞细节用于未授权测试或对外传播。</div>`;
    }
    addSec('pocs', 'PoC 附件清单（含 SHA-256）', body);
  }
  /* 06 声明与签字 */
  if (m.sections.statement) {
    const body = `<div class="rp-callout warn"><b>授权与免责声明：</b>本报告由 CyrilInfo 基于用户在本机录入的资产信息、漏洞记录及上传的 PoC 附件自动生成，仅用于已获得合法授权的安全评估、教学演示或防御性验证活动。报告中的实时流量数据为应用内仿真结果，不代表真实网络抓包或线上监测数据；自动成稿的描述、影响分析与修复建议需由具备资质的安全人员结合实测结果复核。严禁将本报告、PoC 或相关漏洞细节用于未授权攻击行为或违规传播。</div>
      <p class="rp-lead">本报告的使用范围限于报告编号 <b>${esc(f.reportId)}</b> 所列资产，报告内容截至评估日期 <b>${esc(f.date)}</b> 的记录状态。若资产配置、组件版本或网络暴露面发生变化，应重新开展评估并更新报告。</p>
      <div class="rp-sign-grid">
        <div class="rp-sign-item"><div class="line"></div><b>评估人员签字：</b>${esc(f.auditor)}　　日期：____________</div>
        <div class="rp-sign-item"><div class="line"></div><b>资产负责人签字：</b>____________　　日期：____________</div>
      </div>`;
    addSec('statement', '授权声明与签字栏', body);
  }
  return `<article class="report-paper">
    <div class="rp-topline"><span>CYRILINFO · SECURITY ASSESSMENT</span><span>${esc(f.reportId)}</span></div>
    <div class="rp-hero">
      <div class="rp-hero-main">
        <div class="rp-kicker">网络资产 · 漏洞评估报告</div>
        <h1 class="rp-title">${esc(f.title || defaultReportTitle(m.targetKey))}</h1>
        <div class="rp-subject">评估对象：<b>${esc(m.scopeLabel)}</b> · 报告生成方式：<b>CyrilInfo 自动成稿</b></div>
      </div>
      <div class="rp-risk-card risk-${m.risk.cls}">
        <div class="rc-label">综合风险评分</div>
        <div class="rc-score">${m.risk.score.toFixed(1)}<small>/ 10</small></div>
        <span class="rc-level">${esc(m.risk.level)}</span>
        <div class="rc-note">${esc(m.risk.note)}</div>
      </div>
    </div>
    <div class="rp-meta">
      <div class="rp-meta-item"><span class="k">所属单位</span><span class="v">${esc(f.unit)}</span></div>
      <div class="rp-meta-item"><span class="k">评估人员</span><span class="v">${esc(f.auditor)}</span></div>
      <div class="rp-meta-item"><span class="k">评估日期</span><span class="v">${esc(f.date)}</span></div>
      <div class="rp-meta-item"><span class="k">保密级别</span><span class="v">${esc(f.level)}</span></div>
      <div class="rp-meta-item"><span class="k">报告编号</span><span class="v mono">${esc(f.reportId)}</span></div>
      <div class="rp-meta-item"><span class="k">报告范围</span><span class="v">${m.isGlobal ? `全局 · ${m.nodes.length} 个资产 / ${m.linksInScope} 条链路` : esc(m.scopeLabel)}</span></div>
    </div>
    ${secs.join('\n')}
    <div class="rp-footer"><span>CyrilInfo 自动成稿 · 本报告基于本机记录的资产、漏洞与上传材料生成，请结合人工复核后使用。</span><span class="mono">${esc(f.reportId)} · ${esc(f.date)}</span></div>
  </article>`;
}

/* ---------- 报告 Markdown 渲染 ---------- */
function mdCell(v) { return String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim(); }
function mdQuote(text) { return String(text || '').split(/\r?\n/).map(line => `> ${line}`).join('\n'); }
function renderReportMarkdown(m) {
  if (!m) return '';
  const f = m.fields; const out = []; let secNo = 0;
  out.push(`# ${f.title || defaultReportTitle(m.targetKey)}`); out.push('');
  out.push(`- **报告编号**：${f.reportId}`); out.push(`- **所属单位**：${f.unit}`); out.push(`- **评估人员**：${f.auditor}`);
  out.push(`- **评估日期**：${f.date}`); out.push(`- **保密级别**：${f.level}`); out.push(`- **报告范围**：${m.scopeLabel}`);
  out.push(`- **综合风险评分**：${m.risk.score.toFixed(1)} / 10（${m.risk.level}）`); out.push('');
  if (m.sections.summary) {
    secNo++; out.push(`## ${pad2(secNo)} 执行摘要与风险评级`); out.push('');
    out.push(summaryParagraph(m)); out.push('');
    out.push(`| 严重 | 高危 | 中危 | 低危 | 信息 |`); out.push(`| --- | --- | --- | --- | --- |`);
    out.push(`| ${m.counts.critical} | ${m.counts.high} | ${m.counts.medium} | ${m.counts.low} | ${m.counts.info} |`); out.push('');
    summaryKeypoints(m).forEach(t => out.push(`- ${t}`));
    if (m.extra) { out.push(''); out.push(`> **补充研判与处置意见：** ${m.extra}`); }
    out.push('');
  }
  if (m.sections.assets) {
    secNo++; out.push(`## ${pad2(secNo)} 目标资产概况`); out.push('');
    if (m.isGlobal) out.push(`全局拓扑共纳入 ${m.nodes.length} 个资产、${m.linksInScope} 条链路${(state.zones || []).length ? `、${state.zones.length} 个网络分区` : ''}，下表列出网络分区（如有）及各资产的类型、系统档案与权限、运行状态与漏洞情况，资产按综合风险评分从高到低排列。`);
    else {
      const n = m.singleNode; const inc = state.links.filter(l => l.from === n.id || l.to === n.id);
      const peers = [...new Set(inc.map(l => l.from === n.id ? l.to : l.from))].map(id => findNode(id)).filter(Boolean).map(x => x.name);
      out.push(`「${n.name}」${n.ip ? `（${n.ip}）` : ''}为${nodeTypeLabel(n)}${n.model ? `，型号 / 角色为 ${n.model}` : ''}${nodeSystemFullText(n) ? `，系统档案与权限为 ${nodeSystemFullText(n)}` : ''}，运行状态为${STATUS_LABEL[n.status] || '在线'}。该资产关联 ${inc.length} 条链路${peers.length ? `，直连节点包括：${peers.join('、')}` : ''}。`);
    }
    out.push('');
    const zRows = reportZoneRows(m);
    if (zRows.length) {
      out.push(`### 网络分区${m.isGlobal ? `（${zRows.length} 个）` : ''}`); out.push('');
      const hasDomainCol = zRows.some(r => r.z.type === 'domain');
      out.push(`| 分区名称 | 分区类型 |${hasDomainCol ? ' 域名 / IP |' : ''} 分区说明 | 包含资产 |`);
      out.push(`| --- | --- |${hasDomainCol ? ' --- |' : ''} --- | --- |`);
      zRows.forEach(r => out.push(`| ${mdCell(r.z.name)} | ${mdCell(r.type.label)} |${hasDomainCol ? ` ${mdCell(zoneDomainReportText(r.z) || '—')} |` : ''} ${mdCell(r.z.notes || r.type.desc)} | ${mdCell(r.nodes.map(n => n.name).join('、') || '—')} |`));
      out.push('');
    }
    out.push(`| # | 资产 | IP | 类型 / 型号 | 系统 · 权限 | 标签 | 状态 | 未闭环 | 最高等级 | PoC |`);
    out.push(`| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
    m.nodes.forEach((n, i) => {
      const meta = m.metaMap.get(n.id);
      const top = meta.open.slice().sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || effectiveCvss(b) - effectiveCvss(a))[0];
      out.push(`| ${i + 1} | ${mdCell(n.name)} | ${mdCell(n.ip || '—')} | ${mdCell(nodeTypeLabel(n))} / ${mdCell(n.model || '—')} | ${mdCell(nodeSystemBadgeText(n))} | ${mdCell((n.tags || []).join('、') || '—')} | ${mdCell(STATUS_LABEL[n.status] || '在线')} | ${meta.open.length} | ${top ? SEVERITIES[top.severity].label : '—'} | ${meta.pocsCount} |`);
    });
    out.push(''); out.push('> 注：漏洞统计仅将未处于「已修复 / 风险接受」状态的记录计入未闭环与风险评分；已闭环记录仍保留在漏洞详情中备查。'); out.push('');
  }
  if (m.sections.findings) {
    secNo++; out.push(`## ${pad2(secNo)} 漏洞详情与验证证据`); out.push('');
    if (!m.allFindings.length) { out.push('本次评估范围内尚未记录漏洞或上传 PoC。可在 CyrilInfo 中选中目标资产并上传对应 PoC 文件，系统会自动创建漏洞记录并更新本报告。'); out.push(''); }
    else {
      m.nodes.forEach(n => {
        const items = m.allFindings.filter(x => x.node.id === n.id);
        if (!items.length) return;
        if (m.isGlobal) { out.push(`### 资产：${n.name}${n.ip ? `（${n.ip}）` : ''} · ${items.length} 条记录`); out.push(''); }
        items.forEach(it => {
          const f0 = it.raw, sev = SEVERITIES[f0.severity] || SEVERITIES.medium;
          out.push(`#### ${it.seq} · ${f0.title}`); out.push('');
          out.push(`- **严重等级**：${sev.label}（CVSS ${it.cvssNum.toFixed(1)}）`);
          out.push(`- **处理状态**：${f0.status}`);
          out.push(`- **涉及组件**：${f0.component || '未填写'}`);
          out.push(`- **CVE / 编号**：${f0.cve || '—'}`);
          if (f0.source) out.push(`- **记录来源**：${f0.source}`);
          out.push('');
          out.push(`**漏洞描述**`); out.push(''); out.push(it.desc); out.push('');
          out.push(`**验证证据与复现线索**`); out.push(''); out.push(mdQuote(it.evidence)); out.push('');
          if ((f0.pocs || []).length) {
            out.push(`**归档 PoC**`); out.push('');
            f0.pocs.forEach(p => out.push(`- \`${p.name}\` · ${fmtBytes(p.size)} · SHA-256 \`${p.sha256}\``));
            out.push('');
          }
          out.push(`**影响分析**`); out.push(''); out.push(it.impact); out.push('');
          out.push(`**修复建议**`); out.push(''); out.push(it.recommendation); out.push('');
          if (it.auto.desc || it.auto.evidence || it.auto.impact || it.auto.rec) { out.push('> 注：本记录中未人工填写的描述、证据、影响或修复建议由 CyrilInfo 根据漏洞类型、资产上下文与归档材料自动补全，请结合实测结果复核。'); out.push(''); }
        });
      });
    }
  }
  if (m.sections.roadmap) {
    secNo++; out.push(`## ${pad2(secNo)} 修复优先级与路线图`); out.push('');
    if (!m.roadmapList.length) { out.push('当前评估范围内无未闭环漏洞，无需安排修复路线图。建议保持周期性复测，并在组件版本、网络架构或业务暴露面发生变化后重新评估。'); out.push(''); }
    else {
      out.push(`> **处置顺序建议：** 优先闭环严重（P0）与高危（P1）漏洞${(m.counts.critical || m.counts.high) ? `（当前共 ${m.counts.critical + m.counts.high} 项）` : ''}，修复前采取临时缓解措施；修复后使用归档 PoC 回归验证并更新记录状态。`); out.push('');
      out.push(`| 优先级 | 编号 | 资产 | 漏洞名称 / CVE | 等级 / CVSS | SLA 时限 | 建议动作 |`);
      out.push(`| --- | --- | --- | --- | --- | --- | --- |`);
      m.roadmapList.forEach(it => {
        const sla = SLA_MAP[it.raw.severity] || SLA_MAP.medium;
        out.push(`| ${sla.p} | ${it.seq} | ${mdCell(it.node.name)} | ${mdCell(it.raw.title + (it.raw.cve ? ` (${it.raw.cve})` : ''))} | ${(SEVERITIES[it.raw.severity] || SEVERITIES.medium).label} / ${it.cvssNum.toFixed(1)} | ${sla.time} | ${mdCell(roadmapAction(it.raw))} |`);
      });
      out.push(''); out.push(`> SLA 参考：P0 严重 24 小时 · P1 高危 7 天 · P2 中危 30 天 · P3 低危 90 天 · P4 信息持续改进。已闭环 ${m.closedTotal} 条不列入路线图。`); out.push('');
    }
  }
  if (m.sections.pocs) {
    secNo++; out.push(`## ${pad2(secNo)} PoC 附件清单（含 SHA-256）`); out.push('');
    if (!m.pocList.length) { out.push('本次评估范围内尚未归档 PoC 文件。PoC / 验证材料用于支撑漏洞复现与修复验证，请仅对已获得授权的目标开展测试。'); out.push(''); }
    else {
      out.push(`本次评估共归档 ${m.pocList.length} 份 PoC / 验证材料，覆盖 ${m.attachedFindingCount} 条漏洞记录。SHA-256 可用于传输和复核时的完整性校验。`); out.push('');
      out.push(`| # | 文件名 | 关联资产 / 漏洞 | 大小 | SHA-256 |`); out.push(`| --- | --- | --- | --- | --- |`);
      m.pocList.forEach((p, i) => out.push(`| ${i + 1} | \`${mdCell(p.poc.name)}\` | ${mdCell(p.node.name)} · ${p.item.seq} ${mdCell(p.item.raw.title)} | ${fmtBytes(p.poc.size)} | \`${p.poc.sha256}\` |`));
      out.push(''); out.push('> **使用说明：** PoC 附件仅用于授权范围内的归档、人工复核与修复验证，CyrilInfo 不会在应用内执行任何 PoC 代码。请勿将附件或漏洞细节用于未授权测试或对外传播。'); out.push('');
    }
  }
  if (m.sections.statement) {
    secNo++; out.push(`## ${pad2(secNo)} 授权声明与签字栏`); out.push('');
    out.push(`> **授权与免责声明：** 本报告由 CyrilInfo 基于用户在本机录入的资产信息、漏洞记录及上传的 PoC 附件自动生成，仅用于已获得合法授权的安全评估、教学演示或防御性验证活动。报告中的实时流量数据为应用内仿真结果，不代表真实网络抓包或线上监测数据；自动成稿的描述、影响分析与修复建议需由具备资质的安全人员结合实测结果复核。严禁将本报告、PoC 或相关漏洞细节用于未授权攻击行为或违规传播。`); out.push('');
    out.push(`本报告的使用范围限于报告编号 **${f.reportId}** 所列资产，报告内容截至评估日期 **${f.date}** 的记录状态。若资产配置、组件版本或网络暴露面发生变化，应重新开展评估并更新报告。`); out.push('');
    out.push(`评估人员签字：____________________　　日期：____________`); out.push('');
    out.push(`资产负责人签字：____________________　　日期：____________`); out.push('');
  }
  out.push('---'); out.push(''); out.push(`*CyrilInfo 自动成稿 · ${f.reportId} · ${f.date}*`); out.push('');
  return out.join('\n');
}

/* ---------- 报告弹窗与预览 ---------- */
function updateReportTargetMeta() {
  if (!reportState) return;
  const el = $('#reportTargetMeta'); if (!el) return;
  if (reportState.target === '__all__') {
    const findings = state.nodes.reduce((a, n) => a + (n.findings || []).length, 0);
    el.textContent = `全局拓扑 · ${state.nodes.length} 个目标 / ${state.links.length} 条链路 / ${findings} 条漏洞记录`;
  } else {
    const n = findNode(reportState.target);
    el.textContent = n ? `${n.ip || '未填写 IP'} · ${nodeTypeLabel(n)} · ${(n.findings || []).length} 条漏洞记录 · ${degree(n)} 条链路` : '目标不存在';
  }
}
function syncReportDefaults() {
  const unit = ($('#rfUnit').value || '').trim().slice(0, 30), auditor = ($('#rfAuditor').value || '').trim().slice(0, 24), level = $('#rfLevel').value || '机密';
  state.reportDefaults = { title: state.reportDefaults.title || '网络安全漏洞评估报告', unit, auditor, level };
  persistSoon();
}
function renderReportPreview() {
  if (!reportState) return;
  const wrap = $('#reportPaperWrap'); if (!wrap) return;
  if (reportState.target !== '__all__' && !findNode(reportState.target)) reportState.target = '__all__';
  const fields = readReportFields();
  const sections = readReportSections();
  const extra = ($('#reportExtra').value || '').trim().slice(0, 240);
  const model = buildReportModel(reportState.target, fields, sections, extra);
  if (!model) { wrap.innerHTML = `<div class="rp-empty-note">当前没有可用于生成报告的资产，请先在拓扑中添加节点。</div>`; return; }
  const html = renderReportHTML(model);
  reportState.lastModel = model; reportState.lastHtml = html; reportState.lastMd = renderReportMarkdown(model);
  wrap.innerHTML = html;
  $('#rpbCount').textContent = `${model.totalFindings} 项漏洞记录`;
  $('#rpbPage').textContent = `CYRILINFO · ${fields.reportId}`;
}
function openReport(target = '__all__') {
  if (!state.nodes.length) { toast('当前拓扑为空，请先添加节点后再生成报告', 'warn'); return; }
  let key = target || '__all__';
  if (key !== '__all__' && !findNode(key)) key = '__all__';
  reportState = { target: key, lastModel: null, lastHtml: '', lastMd: '' };
  const sel = $('#reportTargetSelect');
  sel.innerHTML = `<option value="__all__">全局报告 · 全部 ${state.nodes.length} 个目标</option>` + state.nodes.map(n => `<option value="${esc(n.id)}">单目标 · ${esc(n.name)}${n.ip ? `（${esc(n.ip)}）` : ''}</option>`).join('');
  sel.value = key;
  $('#rfTitle').value = defaultReportTitle(key);
  $('#rfUnit').value = state.reportDefaults.unit || '';
  $('#rfAuditor').value = state.reportDefaults.auditor || '';
  $('#rfLevel').value = state.reportDefaults.level || '机密';
  if (!$('#rfLevel').value) $('#rfLevel').value = '机密';
  $('#rfDate').value = dateCN(new Date());
  $('#rfId').value = makeReportId();
  $('#reportExtra').value = '';
  $$('#reportSections [data-rsec]').forEach(cb => { cb.checked = true; });
  updateReportTargetMeta();
  $('#reportModal').hidden = false;
  renderReportPreview();
  $('#reportModal .report-body') && ($('#reportModal .report-body').scrollTop = 0);
}
function closeReportModal() {
  const modal = $('#reportModal'); if (modal) modal.hidden = true;
  reportState = null;
}

/* ---------- 独立 HTML / 打印 / 导出 ---------- */
function collectReportCss() {
  if (cachedReportCss) return cachedReportCss;
  const selRe = /(\.report-paper|\.rp-|\.report-export-body)/;
  const blocks = [];
  const processRules = (rules, condition) => {
    const chunk = [];
    for (const rule of Array.from(rules || [])) {
      if (rule.cssRules && !rule.selectorText) {
        const cond = rule.conditionText || (rule.media && rule.media.mediaText) || '';
        const next = condition && cond ? `${condition} and ${cond}` : (cond || condition);
        const sub = processRules(rule.cssRules, next);
        if (sub) blocks.push(sub);
      } else if (rule.selectorText && selRe.test(rule.selectorText)) {
        chunk.push(rule.cssText);
      } else if (!rule.selectorText && /^@page\b/i.test(rule.cssText || '')) {
        chunk.push(rule.cssText);
      }
    }
    if (!chunk.length) return '';
    const body = chunk.join('\n');
    return condition ? `@media ${condition}{\n${body}\n}` : body;
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try { const s = processRules(sheet.cssRules, ''); if (s) blocks.push(s); } catch (e) { /* ignore inaccessible sheets */ }
  }
  cachedReportCss = blocks.join('\n') + `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
.report-export-body{background:#e8edf3 !important;padding:28px 14px !important;min-height:100vh}
.report-export-toolbar{position:fixed;top:16px;right:16px;z-index:999;display:flex;gap:8px}
.report-export-toolbar button{appearance:none;border:1px solid rgba(94,234,212,.45);background:#0b1a2c;color:#d9fbff;border-radius:9px;padding:8px 14px;font-size:12.5px;font-weight:600;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.24);font-family:'Noto Sans SC',-apple-system,'PingFang SC','Microsoft YaHei',sans-serif}
.report-export-toolbar button:hover{background:#12304a}
@media print{html,body{background:#fff !important;height:auto !important;overflow:visible !important}body{margin:0 !important}a{color:inherit !important;text-decoration:none !important}.report-export-toolbar{display:none !important}}
@page{size:A4;margin:14mm 12mm}`;
  return cachedReportCss;
}
function standaloneReportHtml(model) {
  const title = `${model.fields.title || defaultReportTitle(model.targetKey)} · CyrilInfo`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="CyrilInfo">
<title>${esc(title)}</title>
<style>${collectReportCss()}</style>
</head>
<body class="report-export-body">
${reportState && reportState.lastHtml ? reportState.lastHtml : ''}
<div class="report-export-toolbar"><button type="button" onclick="window.print()">打印 / 另存为 PDF</button></div>
</body>
</html>`;
}
function reportFileBase(model) {
  const scope = model.isGlobal ? (model.projectName || '全局拓扑') : model.singleNode.name;
  return safeFileBase(`CyrilInfo_Report_${scope}_${dateCompact()}`);
}
async function exportReportHtml() {
  if (!reportState) return;
  renderReportPreview();
  const model = reportState.lastModel; if (!model) { toast('报告尚未生成完成', 'warn'); return; }
  const html = standaloneReportHtml(model);
  await saveTextToDevice(`${reportFileBase(model)}.html`, html, 'text/html');
}
async function exportReportMarkdown() {
  if (!reportState) return;
  renderReportPreview();
  const model = reportState.lastModel; if (!model) { toast('报告尚未生成完成', 'warn'); return; }
  const md = `<!-- CyrilInfo 自动成稿 · ${model.fields.reportId} -->\n\n` + reportState.lastMd;
  await saveTextToDevice(`${reportFileBase(model)}.md`, md, 'text/markdown');
}
async function exportReportPdf() {
  if (!reportState) return;
  renderReportPreview();
  const model = reportState.lastModel; if (!model) { toast('报告尚未生成完成', 'warn'); return; }
  const html = standaloneReportHtml(model);
  const jobName = reportFileBase(model);
  if (window.CyrilNative && typeof window.CyrilNative.printReport === 'function') {
    try {
      const res = window.CyrilNative.printReport(html, jobName);
      if (typeof res === 'string' && res.indexOf('ERR:') === 0) toast('无法打开系统打印：' + res.slice(4), 'error', 3600);
      else toast('已打开系统打印面板，可选择「另存为 PDF」保存报告', 'success', 3200);
      return;
    } catch (e) { toast('无法打开系统打印：' + (e && e.message ? e.message : '未知错误') + '，可改用导出 HTML 后打印', 'error', 3800); return; }
  }
  let w = null;
  try { w = window.open('', '_blank', 'width=920,height=1100,noopener=no'); } catch (e) { w = null; }
  if (!w) {
    toast('浏览器阻止了打印窗口，已改为导出 HTML 文件，请打开后使用浏览器打印为 PDF', 'warn', 4200);
    await exportReportHtml();
    return;
  }
  try {
    w.document.open(); w.document.write(html); w.document.close();
    toast('已打开打印预览，请在打印对话框选择「另存为 PDF」', 'info', 3000);
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* 用户可手动点击页面上的打印按钮 */ } }, 520);
  } catch (e) {
    toast('无法打开打印窗口，已改为导出 HTML 文件，请打开后打印', 'warn', 3800);
    await exportReportHtml();
  }
}

function bindReportEvents() {
  const modal = $('#reportModal');
  const rerender = () => { if (!reportState) return; renderReportPreview(); };
  $('#reportTargetSelect').addEventListener('change', e => {
    if (!reportState) return;
    reportState.target = e.target.value;
    if (reportState.target !== '__all__' && !findNode(reportState.target)) reportState.target = '__all__';
    $('#rfTitle').value = defaultReportTitle(reportState.target);
    $('#rfId').value = makeReportId();
    updateReportTargetMeta(); rerender();
  });
  ['#rfTitle', '#rfDate', '#rfId', '#reportExtra'].forEach(sel => {
    const el = $(sel); if (!el) return;
    el.addEventListener('input', rerender); el.addEventListener('change', rerender);
  });
  ['#rfUnit', '#rfAuditor'].forEach(sel => {
    const el = $(sel); if (!el) return;
    el.addEventListener('input', () => { syncReportDefaults(); rerender(); });
    el.addEventListener('change', () => { syncReportDefaults(); rerender(); });
  });
  $('#rfLevel').addEventListener('change', () => { syncReportDefaults(); rerender(); });
  $('#reportSections').addEventListener('change', e => { if (e.target && e.target.matches && e.target.matches('[data-rsec]')) rerender(); });
  $('#exportPdfBtn').addEventListener('click', exportReportPdf);
  $('#exportHtmlBtn').addEventListener('click', exportReportHtml);
  $('#exportMdBtn').addEventListener('click', exportReportMarkdown);
  modal.addEventListener('click', e => { if (e.target === modal) closeReportModal(); });
}