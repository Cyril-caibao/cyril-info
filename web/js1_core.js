/* ============================================================
 * 01 · 基础工具、图标库、示例数据与持久化
 * ============================================================ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl2br = (v = '') => esc(v).replace(/\n/g, '<br>');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad2 = n => String(n).padStart(2, '0');
const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const debounce = (fn, ms = 200) => { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; };
const nowClock = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; };
const dateCN = (d = new Date()) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
const dateCompact = (d = new Date()) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
const safeFileBase = s => String(s || 'file').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/_+/g, '_').slice(0, 60) || 'file';
const IS_NATIVE = () => !!(window.CyrilNative && typeof window.CyrilNative.saveBase64 === 'function');

function hexToRgba(hex, a = 1) {
  const h = String(hex || '#22d3ee').replace('#', '');
  const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function hashStr(str) { let h = 2166136261; for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
function fmtRate(mbps) {
  mbps = Math.max(0, Number(mbps) || 0);
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(mbps >= 10000 ? 1 : 2)} Gbps`;
  return `${Math.round(mbps)} Mbps`;
}
function fmtRateCompact(mbps) {
  mbps = Math.max(0, Number(mbps) || 0);
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(2)}G`;
  return `${Math.round(mbps)}M`;
}
async function sha256Hex(buffer) {
  try {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      const h = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) { /* fall through */ }
  const bytes = new Uint8Array(buffer); let out = '';
  for (let round = 0; round < 4; round++) { let h = (2166136261 ^ (round * 2654435761)) >>> 0; for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619) >>> 0; } out += h.toString(16).padStart(8, '0'); }
  return out.padEnd(64, '0');
}

/* ---------- 节点类型与常量 ---------- */
const NODE_TYPES = {
  router:    { label: '路由器',     base: '路由器',     cat: 'network',  color: '#22d3ee', sub: 'ROUTER',    model: '企业级路由器', defaultOs: '', defaultPriv: 'network' },
  gateway:   { label: '出口网关',   base: '出口网关',   cat: 'network',  color: '#2dd4bf', sub: 'GATEWAY',   model: '出口网关', defaultOs: 'openwrt-19.07', defaultPriv: 'admin' },
  switch:    { label: '交换机',     base: '交换机',     cat: 'network',  color: '#2dd4bf', sub: 'SWITCH',    model: '接入交换机', defaultOs: '', defaultPriv: 'network' },
  ap:        { label: '无线 AP',    base: '无线AP',     cat: 'network',  color: '#38bdf8', sub: 'WIRELESS AP', model: '无线接入点 / 控制器', defaultOs: '', defaultPriv: 'network' },
  lb:        { label: '负载均衡',   base: '负载均衡',   cat: 'network',  color: '#818cf8', sub: 'LB / ADC',  model: '应用交付控制器', defaultOs: 'bigip-16', defaultPriv: 'admin' },
  vpngw:     { label: 'VPN 网关',   base: 'VPN 网关',   cat: 'network',  color: '#0ea5e9', sub: 'VPN GATEWAY', model: 'VPN 接入网关', defaultOs: '', defaultPriv: 'admin' },
  proxy:     { label: 'API 网关',   base: 'API 网关',   cat: 'network',  color: '#38bdf8', sub: 'API GATEWAY', model: 'API 网关 / 反向代理', defaultOs: '', defaultPriv: 'admin' },
  dns:       { label: 'DNS 服务器', base: 'DNS',        cat: 'network',  color: '#22d3ee', sub: 'DNS',       model: 'DNS 解析服务', defaultOs: '', defaultPriv: 'service' },
  firewall:  { label: '防火墙',     base: '防火墙',     cat: 'security', color: '#fbbf24', sub: 'FIREWALL',  model: '下一代防火墙', defaultOs: '', defaultPriv: 'admin' },
  waf:       { label: 'WAF 防护',   base: 'WAF',        cat: 'security', color: '#fb923c', sub: 'WAF',       model: 'Web 应用防火墙', defaultOs: '', defaultPriv: 'admin' },
  ids:       { label: '入侵检测',   base: 'IDS',        cat: 'security', color: '#a3e635', sub: 'IDS / IPS', model: '威胁检测探针', defaultOs: '', defaultPriv: 'admin' },
  honeypot:  { label: '蜜罐',       base: '蜜罐',       cat: 'security', color: '#f59e0b', sub: 'HONEYPOT',  model: '诱捕蜜罐', defaultOs: '', defaultPriv: 'admin' },
  bastion:   { label: '堡垒机',     base: '堡垒机',     cat: 'security', color: '#fb7185', sub: 'BASTION',   model: '运维审计堡垒机', defaultOs: '', defaultPriv: 'admin' },
  scanner:   { label: '漏洞扫描',   base: '扫描器',     cat: 'security', color: '#f97316', sub: 'SCANNER',   model: '漏洞扫描器', defaultOs: '', defaultPriv: 'admin' },
  audit:     { label: '日志审计',   base: '日志审计',   cat: 'security', color: '#eab308', sub: 'LOG AUDIT', model: '日志审计平台', defaultOs: '', defaultPriv: 'admin' },
  server:    { label: '应用服务器', base: '应用服务器', cat: 'compute',  color: '#60a5fa', sub: 'SERVER',    model: '应用服务器', defaultOs: '', defaultPriv: 'service' },
  virtualization: { label: '虚拟化平台', base: '虚拟化', cat: 'compute', color: '#a78bfa', sub: 'VIRTUALIZATION', model: '虚拟化管理平台', defaultOs: 'vcenter-7.0', defaultPriv: 'admin' },
  container: { label: '容器集群',   base: '容器集群',   cat: 'compute',  color: '#38bdf8', sub: 'CONTAINER', model: 'Kubernetes 集群', defaultOs: '', defaultPriv: 'service' },
  k8s:       { label: 'Kubernetes 集群', base: 'K8s 集群', cat: 'compute', color: '#326ce5', sub: 'K8S', model: 'Kubernetes 编排集群', defaultOs: 'k8s-1.27', defaultPriv: 'service' },
  docker:    { label: 'Docker 集群', base: 'Docker 集群', cat: 'compute', color: '#2496ed', sub: 'DOCKER', model: 'Docker Engine / Swarm 集群', defaultOs: 'docker-24', defaultPriv: 'service' },
  mail:      { label: '邮件服务器', base: '邮件',       cat: 'compute',  color: '#60a5fa', sub: 'MAIL SERVER', model: '邮件服务器', defaultOs: '', defaultPriv: 'service' },
  ad:        { label: '域控 AD',    base: '域控',       cat: 'compute',  color: '#818cf8', sub: 'AD / LDAP', model: 'Active Directory 域控制器', defaultOs: '', defaultPriv: 'admin' },
  database:  { label: '数据库',     base: '数据库',     cat: 'data',     color: '#a78bfa', sub: 'DATABASE',  model: '关系型数据库', defaultOs: '', defaultPriv: 'service' },
  storage:   { label: '存储阵列',   base: '存储阵列',   cat: 'data',     color: '#c084fc', sub: 'STORAGE',   model: '集中式存储', defaultOs: '', defaultPriv: 'admin' },
  nas:       { label: 'NAS 存储阵列', base: 'NAS 存储', cat: 'data',   color: '#c084fc', sub: 'NAS',       model: 'NAS 文件存储阵列（NFS / SMB）', defaultOs: '', defaultPriv: 'admin' },
  san:       { label: 'SAN 存储阵列', base: 'SAN 阵列', cat: 'data',   color: '#a855f7', sub: 'SAN',       model: 'SAN 光纤存储阵列（FC / iSCSI）', defaultOs: '', defaultPriv: 'admin' },
  objectstore: { label: '对象存储', base: '对象存储',   cat: 'data',     color: '#818cf8', sub: 'OBJECT / S3', model: '对象存储（S3 兼容）', defaultOs: '', defaultPriv: 'admin' },
  cache:     { label: '缓存服务',   base: '缓存',       cat: 'data',     color: '#f472b6', sub: 'CACHE',     model: '内存缓存服务', defaultOs: '', defaultPriv: 'service' },
  mq:        { label: '消息队列',   base: '消息队列',   cat: 'data',     color: '#fb923c', sub: 'MESSAGE QUEUE', model: '消息中间件', defaultOs: '', defaultPriv: 'service' },
  backup:    { label: '备份服务器', base: '备份',       cat: 'data',     color: '#34d399', sub: 'BACKUP',    model: '数据备份一体机', defaultOs: '', defaultPriv: 'admin' },
  pc:        { label: '台式 PC',    base: 'PC',         cat: 'endpoint', color: '#60a5fa', sub: 'DESKTOP PC', model: '办公台式终端', defaultOs: 'win-10', defaultPriv: 'user' },
  laptop:    { label: '笔记本电脑', base: '笔记本',     cat: 'endpoint', color: '#818cf8', sub: 'LAPTOP',    model: '移动办公终端', defaultOs: 'win-11', defaultPriv: 'user' },
  mobile:    { label: '手机 / 平板', base: '移动终端',  cat: 'endpoint', color: '#34d399', sub: 'MOBILE / PAD', model: '移动终端', defaultOs: 'android-13', defaultPriv: 'user' },
  client:    { label: '办公终端组', base: '终端',       cat: 'endpoint', color: '#34d399', sub: 'ENDPOINT',  model: '办公终端', defaultOs: '', defaultPriv: 'user' },
  printer:   { label: '网络打印机', base: '打印机',     cat: 'endpoint', color: '#94a3b8', sub: 'PRINTER',   model: '网络打印机', defaultOs: '', defaultPriv: 'user' },
  iot:       { label: 'IoT 终端',   base: 'IoT',        cat: 'endpoint', color: '#34d399', sub: 'IOT',       model: '物联网终端', defaultOs: '', defaultPriv: 'user' },
  camera:    { label: '网络摄像头', base: '摄像头',     cat: 'endpoint', color: '#f87171', sub: 'IP CAMERA', model: '网络摄像头', defaultOs: '', defaultPriv: 'user' },
  cloud:     { label: '云 / 互联网', base: '云节点',    cat: 'cloud',    color: '#7dd3fc', sub: 'CLOUD',     model: '云服务 / 外部网络', defaultOs: '', defaultPriv: 'unknown' },
  cdn:       { label: 'CDN 节点',   base: 'CDN',        cat: 'cloud',    color: '#7dd3fc', sub: 'CDN EDGE',  model: 'CDN 边缘节点', defaultOs: '', defaultPriv: 'service' }
};
const TYPE_ORDER = ['router', 'gateway', 'switch', 'ap', 'lb', 'vpngw', 'proxy', 'dns', 'firewall', 'waf', 'ids', 'honeypot', 'bastion', 'scanner', 'audit', 'server', 'virtualization', 'container', 'k8s', 'docker', 'mail', 'ad', 'database', 'storage', 'nas', 'san', 'objectstore', 'cache', 'mq', 'backup', 'pc', 'laptop', 'mobile', 'client', 'printer', 'iot', 'camera', 'cloud', 'cdn'];
const LIB_CATS = [
  { key: 'all', label: '全部' }, { key: 'network', label: '网络' }, { key: 'security', label: '安全' },
  { key: 'compute', label: '计算' }, { key: 'data', label: '数据' }, { key: 'endpoint', label: '终端' },
  { key: 'cloud', label: '云' }, { key: 'custom', label: '自定义' }
];
const CUSTOM_CATS = { network: '网络设备', security: '安全设备', compute: '计算服务', data: '数据存储', endpoint: '终端', cloud: '云服务' };
const SEVERITIES = {
  critical: { label: '严重', color: '#f43f5e', rank: 5, cvss: 9.5 },
  high:     { label: '高危', color: '#fb923c', rank: 4, cvss: 8.0 },
  medium:   { label: '中危', color: '#fbbf24', rank: 3, cvss: 5.5 },
  low:      { label: '低危', color: '#38bdf8', rank: 2, cvss: 2.5 },
  info:     { label: '信息', color: '#94a3b8', rank: 1, cvss: 0.5 }
};
const SEV_ORDER = ['critical', 'high', 'medium', 'low', 'info'];
const FINDING_STATUSES = ['待验证', '待修复', '修复中', '已修复', '风险接受'];
const CLOSED_STATUSES = ['已修复', '风险接受'];
const STATUS_LABEL = { online: '在线', warning: '异常', critical: '严重', offline: '离线' };
const CUSTOM_COLORS = ['#22d3ee', '#2dd4bf', '#60a5fa', '#818cf8', '#a78bfa', '#fb923c', '#fb7185', '#fbbf24', '#34d399'];
const ANIM_OPTIONS = [
  { key: 'pulse', label: '脉冲呼吸' }, { key: 'ring', label: '流光环绕' }, { key: 'scan', label: '扫描光束' },
  { key: 'float', label: '悬浮漂浮' }, { key: 'spin', label: '匀速旋转' }, { key: 'none', label: '静态展示' }
];
const SIM_MODES = {
  normal: { label: '平稳运行', cls: 'normal' },
  peak: { label: '业务高峰', cls: 'peak' },
  attack: { label: 'DDoS 攻击', cls: 'attack' },
  outage: { label: '链路故障', cls: 'outage' }
};

/* ---------- 动态 SVG 图标 ---------- */
const ICONS = {
  router: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <g class="spin-rev" opacity=".45"><ellipse cx="32" cy="32" rx="27" ry="10.5" stroke-dasharray="3 6"/></g>
    <rect x="11" y="20" width="42" height="26" rx="8" fill="currentColor" fill-opacity=".09"/>
    <path d="M20.5 28.5h22l-4.2-4.2M43.5 35.5h-22l4.2 4.2" stroke-width="2.2"/>
    <circle cx="23.5" cy="40.5" r="1.4" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="29.5" cy="40.5" r="1.4" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="35.5" cy="40.5" r="1.4" fill="currentColor" stroke="none" class="blink delay-2"/>
    <circle class="orbit-router" cx="0" cy="0" r="2.9" fill="currentColor" stroke="none"/>
  </svg>`,
  switch: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect class="pulse-soft" x="4.5" y="15" width="55" height="34" rx="11" stroke-dasharray="3 5" opacity=".4"/>
    <rect x="9" y="20" width="46" height="24" rx="7" fill="currentColor" fill-opacity=".09"/>
    <path d="M16.5 27h12.5l-3.2-3.2M16.5 27h12.5l-3.2 3.2M47.5 27H35l3.2-3.2M47.5 27H35l3.2 3.2" stroke-width="2"/>
    <g fill="currentColor" stroke="none">
      <rect x="15" y="35.5" width="4.4" height="4.4" rx="1.3" class="blink"/>
      <rect x="23.2" y="35.5" width="4.4" height="4.4" rx="1.3" class="blink delay-1"/>
      <rect x="31.4" y="35.5" width="4.4" height="4.4" rx="1.3" class="blink delay-2"/>
      <rect x="39.6" y="35.5" width="4.4" height="4.4" rx="1.3" class="blink delay-3"/>
      <rect x="47.8" y="35.5" width="4.4" height="4.4" rx="1.3" class="blink delay-4"/>
    </g>
  </svg>`,
  lb: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M18.5 32H27M27 32C36 32 36 17 45 17M27 32h18M27 32c9 0 9 15 18 15" class="dash" stroke-width="2" stroke-opacity=".8"/>
    <circle cx="13" cy="32" r="6" fill="currentColor" fill-opacity=".14"/>
    <circle cx="13" cy="32" r="2.3" fill="currentColor" stroke="none" class="pulse-soft"/>
    <circle cx="51" cy="17" r="5.2" fill="currentColor" fill-opacity=".14"/>
    <circle cx="51" cy="32" r="5.2" fill="currentColor" fill-opacity=".14"/>
    <circle cx="51" cy="47" r="5.2" fill="currentColor" fill-opacity=".14"/>
    <circle cx="51" cy="17" r="1.9" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="51" cy="32" r="1.9" fill="currentColor" stroke="none" class="blink delay-2"/>
    <circle cx="51" cy="47" r="1.9" fill="currentColor" stroke="none" class="blink delay-4"/>
  </svg>`,
  firewall: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path class="flame" d="M32 5.5c4.4 6.2 10.6 9.6 10.6 17.6a10.6 10.6 0 0 1-21.2 0c0-4.3 2-7.2 5.2-10.5.6 3.3 2.2 4.8 4 5.4-.2-4.7.4-8.6 1.4-12.5z" fill="currentColor" fill-opacity=".92" stroke="none"/>
    <path class="flame delay-2" d="M32 19.5c1.9 2.6 4.2 4.2 4.2 7.4a4.2 4.2 0 0 1-8.4 0c0-1.8.9-3 2.1-4.3.4 1.4 1 2 2.1 3z" fill="#fff" fill-opacity=".38" stroke="none"/>
    <g fill="currentColor" fill-opacity=".1">
      <rect x="10" y="41" width="12" height="9" rx="2"/><rect x="24" y="41" width="16" height="9" rx="2"/><rect x="42" y="41" width="12" height="9" rx="2"/>
      <rect x="7" y="50" width="17" height="8.5" rx="2"/><rect x="26" y="50" width="12" height="8.5" rx="2"/><rect x="40" y="50" width="17" height="8.5" rx="2"/>
    </g>
  </svg>`,
  waf: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M32 7.5 51 14.5v14.8c0 11.8-7.8 20.6-19 26.8C20.8 49.9 13 41.1 13 29.3V14.5z" fill="currentColor" fill-opacity=".1" stroke-width="2.2"/>
    <path class="pulse-soft" d="M22.5 31.5 28.7 37.7 41.5 24.3" stroke-width="3"/>
    <line class="waf-scan" x1="21" y1="21.5" x2="43" y2="21.5" stroke="#fff" stroke-opacity=".65" stroke-width="2"/>
    <circle cx="5" cy="22" r="1.7" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="5" cy="33" r="1.7" fill="currentColor" stroke="none" class="blink delay-2"/>
    <circle cx="59" cy="27" r="1.7" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="59" cy="38" r="1.7" fill="currentColor" stroke="none" class="blink delay-3"/>
  </svg>`,
  ids: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="32" r="24" stroke-opacity=".45"/>
    <circle cx="32" cy="32" r="16" stroke-opacity=".32" stroke-dasharray="2 4"/>
    <circle cx="32" cy="32" r="7" stroke-opacity=".45"/>
    <path d="M32 32 32 8M32 32 55 23" stroke-opacity=".38"/>
    <path class="spin spin-fast" d="M32 32 32 8 A24 24 0 0 1 52.8 20 Z" fill="currentColor" fill-opacity=".28" stroke="none"/>
    <path class="spin spin-fast" d="M32 32 32 8" stroke-width="2.2"/>
    <circle cx="44" cy="21" r="2.4" fill="currentColor" stroke="none" class="blink"/>
    <circle class="ping-ring" cx="44" cy="21" r="4.5" stroke="currentColor" stroke-width="1.3" fill="none"/>
    <circle cx="32" cy="32" r="2.7" fill="currentColor" stroke="none"/>
  </svg>`,
  server: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect class="pulse-soft" x="11.5" y="4.5" width="41" height="55" rx="11" stroke-dasharray="3 5" stroke-opacity=".3"/>
    <rect x="17" y="7.5" width="30" height="49" rx="6" fill="currentColor" fill-opacity=".09"/>
    <path d="M17 23.8h30M17 40.2h30" stroke-opacity=".75"/>
    <circle cx="23.5" cy="15.6" r="1.6" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="23.5" cy="32" r="1.6" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="23.5" cy="48.4" r="1.6" fill="currentColor" stroke="none" class="blink delay-2"/>
    <path d="M31 15.6h10M31 32h10M31 48.4h10" stroke-width="2.2" stroke-opacity=".72"/>
  </svg>`,
  container: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle class="spin" cx="32" cy="32" r="28" stroke-dasharray="3 6" stroke-opacity=".38" fill="none"/>
    <path d="M32 8.5 51 19.5v25L32 55.5 13 44.5v-25z" fill="currentColor" fill-opacity=".09" stroke-width="2"/>
    <path d="M13 19.5 32 30.5 51 19.5M32 30.5v25" stroke-width="1.8" stroke-opacity=".82"/>
    <rect class="pulse-soft" x="27.5" y="13.5" width="9" height="6" rx="1.6" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.4"/>
    <circle cx="32" cy="41" r="2.6" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  database: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="32" cy="15" rx="19" ry="7" fill="currentColor" fill-opacity=".16"/>
    <path d="M13 15v16c0 3.9 8.5 7 19 7s19-3.1 19-7V15"/>
    <path d="M13 31v16c0 3.9 8.5 7 19 7s19-3.1 19-7V31" stroke-opacity=".92"/>
    <path d="M13 31c0 3.9 8.5 7 19 7s19-3.1 19-7" stroke-opacity=".68"/>
    <line class="scanline" x1="17" y1="22" x2="47" y2="22" stroke="#fff" stroke-opacity=".68" stroke-width="1.9"/>
    <circle cx="43" cy="24" r="2" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="24" cy="45" r="2" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  storage: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="8" y="15" width="48" height="34" rx="8" fill="currentColor" fill-opacity=".09"/>
    <rect x="14" y="21" width="36" height="5.5" rx="2" stroke-width="1.6" stroke-opacity=".85"/>
    <rect x="14" y="29.2" width="36" height="5.5" rx="2" stroke-width="1.6" stroke-opacity=".85"/>
    <rect x="14" y="37.5" width="36" height="5.5" rx="2" stroke-width="1.6" stroke-opacity=".85"/>
    <circle cx="45.5" cy="23.7" r="1.3" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="45.5" cy="32" r="1.3" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="45.5" cy="40.2" r="1.3" fill="currentColor" stroke="none" class="blink delay-2"/>
    <path d="M19 23.7h15M19 32h11M19 40.2h16" stroke-width="1.7" stroke-opacity=".55" class="dash"/>
    <path d="M21 55h22" stroke-width="2" stroke-opacity=".5"/>
    <circle cx="32" cy="55" r="1.8" fill="currentColor" stroke="none" class="pulse-soft"/>
  </svg>`,
  client: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="12" y="12" width="40" height="28" rx="4.5" fill="currentColor" fill-opacity=".1"/>
    <path d="M10 46h44l4.5 7H5.5z" fill="currentColor" fill-opacity=".14"/>
    <path class="pulse-soft" d="M20 23l4.5 3.8-4.5 3.8" stroke-width="2.1"/>
    <path class="blink" d="M28 30.6h11" stroke-width="2.1"/>
    <rect class="scanline" x="16" y="16" width="32" height="2" rx="1" fill="#fff" fill-opacity=".55" stroke="none"/>
    <path d="M26 49h12" stroke-width="1.8" stroke-opacity=".5"/>
  </svg>`,
  cloud: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M20.5 46h25a10.5 10.5 0 0 0 1.8-20.8A14.5 14.5 0 0 0 20.3 22.8 11.8 11.8 0 0 0 20.5 46z" fill="currentColor" fill-opacity=".1" stroke-width="2.1"/>
    <path class="float" d="M24 39V29m0 0-3.2 3.2M24 29l3.2 3.2" stroke-width="2"/>
    <path class="float delay-2" d="M40 39V29m0 0-3.2 3.2M40 29l3.2 3.2" stroke-width="2"/>
    <path class="float delay-1" d="M32 26v10m0 0 3.2-3.2M32 36l-3.2-3.2" stroke-width="2"/>
    <circle cx="52" cy="11.5" r="1.8" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="9" cy="18" r="1.5" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  gateway: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="28" r="19" fill="currentColor" fill-opacity=".09"/>
    <path d="M13 28h38M32 9c-6.5 6-9.5 12-9.5 19s3 13 9.5 19M32 9c6.5 6 9.5 12 9.5 19s-3 13-9.5 19" stroke-width="1.6" stroke-opacity=".75"/>
    <path class="dash" d="M22 23l5-5 4 4 5-6 6 7" stroke-width="2.2"/>
    <rect x="17" y="44" width="30" height="12" rx="4" fill="currentColor" fill-opacity=".12"/>
    <circle cx="24.5" cy="50" r="1.5" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="30.5" cy="50" r="1.5" fill="currentColor" stroke="none" class="blink delay-1"/>
    <path d="M38 50h5" stroke-width="1.8" stroke-opacity=".7"/>
  </svg>`,
  ap: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path class="pulse-soft" d="M14 22a26 26 0 0 1 36 0" stroke-width="2.2" stroke-opacity=".45"/>
    <path class="pulse-soft delay-1" d="M20 29a17 17 0 0 1 24 0" stroke-width="2.3"/>
    <path class="pulse-soft delay-2" d="M26 35a9 9 0 0 1 12 0" stroke-width="2.3"/>
    <ellipse cx="32" cy="45" rx="17" ry="8" fill="currentColor" fill-opacity=".12"/>
    <path d="M15 45c0 4.4 7.6 8 17 8s17-3.6 17-8" fill="currentColor" fill-opacity=".18"/>
    <circle cx="32" cy="43.5" r="2" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="42" cy="45.5" r="1.4" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  virtualization: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="11" y="9" width="42" height="13" rx="4.5" fill="currentColor" fill-opacity=".1"/>
    <rect x="11" y="26" width="42" height="13" rx="4.5" fill="currentColor" fill-opacity=".14"/>
    <rect x="11" y="43" width="42" height="13" rx="4.5" fill="currentColor" fill-opacity=".2"/>
    <circle cx="19" cy="15.5" r="1.5" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="19" cy="32.5" r="1.5" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="19" cy="49.5" r="1.5" fill="currentColor" stroke="none" class="blink delay-2"/>
    <path d="M26 15.5h20M26 32.5h20M26 49.5h14" stroke-width="1.8" stroke-opacity=".65" class="dash"/>
    <path class="float" d="M56 15c3.5 4 3.5 9 0 13M56 35c3.5 4 3.5 9 0 13" stroke-width="1.8" stroke-opacity=".7"/>
  </svg>`,
  pc: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="8" y="10" width="35" height="25" rx="4" fill="currentColor" fill-opacity=".1"/>
    <rect x="13" y="15" width="25" height="15" rx="2" stroke-width="1.4" stroke-opacity=".55" fill="currentColor" fill-opacity=".12"/>
    <path class="scanline" d="M14 20h22" stroke-width="2"/>
    <path d="M25.5 35v6M19 44h25"/>
    <path d="M19 44c0-2 1.6-3.5 3.5-3.5h10c1.9 0 3.5 1.5 3.5 3.5z" fill="currentColor" fill-opacity=".16"/>
    <rect x="47" y="24" width="10" height="26" rx="2.5" fill="currentColor" fill-opacity=".12"/>
    <circle cx="52" cy="31" r="1.4" fill="currentColor" stroke="none" class="blink"/>
    <path d="M50 39h4M50 43h4" stroke-width="1.4" stroke-opacity=".6"/>
  </svg>`,
  laptop: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="12" y="12" width="40" height="28" rx="4" fill="currentColor" fill-opacity=".1"/>
    <rect x="17" y="17" width="30" height="17" rx="2" stroke-width="1.4" stroke-opacity=".5" fill="currentColor" fill-opacity=".12"/>
    <path class="pulse-soft" d="M20 22l4 3.5-4 3.5M27 29.5h9" stroke-width="2"/>
    <path d="M6 45h52c0 4-2.5 6.5-6 6.5H12c-3.5 0-6-2.5-6-6.5z" fill="currentColor" fill-opacity=".18"/>
    <path d="M26 47.5h12" stroke-width="1.8" stroke-opacity=".6"/>
  </svg>`,
  mobile: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="19" y="5" width="26" height="54" rx="7" fill="currentColor" fill-opacity=".1"/>
    <rect x="23" y="12" width="18" height="36" rx="3" fill="currentColor" fill-opacity=".14" stroke-width="1.3" stroke-opacity=".6"/>
    <path class="pulse-soft" d="M27 23l4 4 5-8 3 5 3-2" stroke-width="2"/>
    <path d="M29 6h6" stroke-width="1.8" stroke-opacity=".7"/>
    <circle cx="32" cy="54.5" r="1.8" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="41" cy="15" r="1.2" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  k8s: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="7" y="7" width="50" height="38" rx="9" fill="currentColor" fill-opacity=".1"/>
    <g transform="translate(20 14) scale(1)"><path d="${OS_LOGO_PATHS.kubernetes.d}" fill="currentColor"/></g>
    <rect x="14" y="49.5" width="36" height="9" rx="4.5" fill="currentColor" fill-opacity=".2"/>
    <circle cx="21" cy="54" r="1.7" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="27" cy="54" r="1.7" fill="currentColor" stroke="none" class="blink delay-1"/>
    <path class="dash" d="M35 54h8" stroke-width="2" stroke-opacity=".65"/>
  </svg>`,
  docker: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="7" y="7" width="50" height="38" rx="9" fill="currentColor" fill-opacity=".1"/>
    <g transform="translate(20 14) scale(1)"><path d="${OS_LOGO_PATHS.docker.d}" fill="currentColor"/></g>
    <rect x="14" y="49.5" width="36" height="9" rx="4.5" fill="currentColor" fill-opacity=".2"/>
    <circle cx="21" cy="54" r="1.7" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="27" cy="54" r="1.7" fill="currentColor" stroke="none" class="blink delay-1"/>
    <path class="dash" d="M35 54h8" stroke-width="2" stroke-opacity=".65"/>
  </svg>`,
  nas: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="7" y="16" width="50" height="40" rx="7" fill="currentColor" fill-opacity=".1"/>
    <rect x="12" y="23" width="16" height="27" rx="3.5" fill="currentColor" fill-opacity=".14" stroke-width="1.7"/>
    <rect x="34" y="23" width="16" height="27" rx="3.5" fill="currentColor" fill-opacity=".14" stroke-width="1.7"/>
    <path d="M16 29h8M16 33.5h8M38 29h8M38 33.5h8" stroke-width="1.6" stroke-opacity=".7"/>
    <circle cx="20" cy="44" r="1.7" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="42" cy="44" r="1.7" fill="currentColor" stroke="none" class="blink delay-1"/>
    <rect x="18" y="4" width="28" height="15" rx="7.5" fill="currentColor" fill-opacity=".2"/>
    <text x="32" y="15.2" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="currentColor" stroke="none">NAS</text>
  </svg>`,
  san: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path class="pulse-soft" d="M4 25l10-5M4 32h10M4 39l10-5M60 25l-10-5M60 32H50M60 39l-10-5" stroke-width="2" stroke-opacity=".7"/>
    <rect x="16" y="15" width="32" height="41" rx="7" fill="currentColor" fill-opacity=".1"/>
    <g fill="currentColor" fill-opacity=".16" stroke-width="1.6">
      <rect x="21.5" y="23" width="21" height="8" rx="2.2"/><rect x="21.5" y="34.5" width="21" height="8" rx="2.2"/>
      <rect x="21.5" y="46" width="21" height="6.5" rx="2.2"/>
    </g>
    <circle cx="25.5" cy="27" r="1.5" fill="currentColor" stroke="none" class="blink"/><circle cx="25.5" cy="38.5" r="1.5" fill="currentColor" stroke="none" class="blink delay-1"/><circle cx="25.5" cy="49.2" r="1.5" fill="currentColor" stroke="none" class="blink delay-2"/>
    <path d="M31 27h7M31 38.5h7M31 49.2h5" stroke-width="1.6" stroke-opacity=".65"/>
    <rect x="18" y="4" width="28" height="15" rx="7.5" fill="currentColor" fill-opacity=".2"/>
    <text x="32" y="15.2" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="currentColor" stroke="none">SAN</text>
  </svg>`,
  objectstore: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <g class="float" fill="currentColor" fill-opacity=".16" stroke-width="1.6">
      <path d="M32 6.5 39.5 11l-7.5 4.5L24.5 11z"/><path d="M19 12 26 16.4 19 20.8 12 16.4z"/><path d="M45 12 52 16.4 45 20.8 38 16.4z"/>
    </g>
    <path d="M12 27h40l-3.6 24.5c-.4 3-3 5-6 5H21.6c-3 0-5.6-2-6-5z" fill="currentColor" fill-opacity=".1"/>
    <ellipse cx="32" cy="27" rx="20" ry="6" fill="currentColor" fill-opacity=".16"/>
    <path class="pulse-soft" d="M20 32.5c3.6 2.2 7.6 3.2 12 3.2s8.4-1 12-3.2" stroke-width="1.8" stroke-opacity=".7"/>
    <text x="32" y="45.5" text-anchor="middle" font-size="8.5" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="currentColor" stroke="none" class="blink">S3</text>
  </svg>`,
  vpngw: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <ellipse class="pulse-soft" cx="32" cy="33" rx="28" ry="12" stroke-dasharray="3 6" stroke-opacity=".38"/>
    <rect x="14" y="23" width="36" height="29" rx="8" fill="currentColor" fill-opacity=".1"/>
    <path d="M22.5 23v-5.5a9.5 9.5 0 0 1 19 0V23" stroke-width="2.2"/>
    <rect x="25.5" y="31" width="13" height="12" rx="3.2" fill="currentColor" fill-opacity=".18" stroke-width="1.7"/>
    <circle cx="32" cy="36" r="2" fill="currentColor" stroke="none" class="blink"/>
    <path d="M32 37.8v2.4" stroke-width="2"/>
    <path class="dash" d="M8 38h6M50 38h6" stroke-width="2.2" stroke-opacity=".8"/>
    <circle cx="50" cy="13" r="1.7" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  proxy: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path class="pulse-soft" d="M13 17 6 32l7 15M51 17l7 15-7 15" stroke-width="2.4" stroke-opacity=".6"/>
    <rect x="16" y="16" width="32" height="32" rx="8" fill="currentColor" fill-opacity=".09"/>
    <path d="M23 25h18M23 32h12M23 39h18" stroke-width="2" stroke-opacity=".72"/>
    <path class="dash" d="M12 32h4M48 32h4" stroke-width="2.2"/>
    <circle cx="42.5" cy="25" r="1.6" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="42.5" cy="39" r="1.6" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  dns: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle class="spin" cx="29" cy="29" r="23" stroke-dasharray="3 6" stroke-opacity=".34"/>
    <circle cx="29" cy="29" r="15" fill="currentColor" fill-opacity=".09"/>
    <path d="M14 29h30M29 14c-5 4.5-7.5 9.5-7.5 15s2.5 10.5 7.5 15M29 14c5 4.5 7.5 9.5 7.5 15s-2.5 10.5-7.5 15" stroke-width="1.6" stroke-opacity=".72"/>
    <circle cx="44" cy="44" r="8" fill="currentColor" fill-opacity=".16" stroke-width="2.1"/>
    <path d="M50 50 56.5 56.5" stroke-width="2.8"/>
    <circle cx="44" cy="44" r="2" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  honeypot: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path class="float" d="M32 5.5c3.2 4 5.2 6.2 5.2 9a5.2 5.2 0 0 1-10.4 0c0-2.8 2-5 5.2-9z" fill="currentColor" fill-opacity=".55" stroke="none"/>
    <rect x="15" y="19" width="34" height="8" rx="4" fill="currentColor" fill-opacity=".18"/>
    <path d="M18 27h28l-3 27a5 5 0 0 1-5 4.5H26a5 5 0 0 1-5-4.5z" fill="currentColor" fill-opacity=".1"/>
    <path class="dash" d="M23 37h18M25 45h14" stroke-width="2.1" stroke-opacity=".75"/>
    <circle cx="47" cy="52" r="1.5" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="8" cy="12" r="1.5" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  bastion: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M32 6.5 51 14v15c0 12-7.7 20.5-19 26-11.3-5.5-19-14-19-26V14z" fill="currentColor" fill-opacity=".1" stroke-width="2.2"/>
    <rect x="19.5" y="22.5" width="25" height="17" rx="4.2" fill="currentColor" fill-opacity=".16" stroke-width="1.7"/>
    <path class="blink" d="M24.5 27.5l4 3.3-4 3.3M31 34.1h8" stroke-width="2.1"/>
    <circle class="pulse-soft" cx="32" cy="47" r="2" fill="currentColor" stroke="none"/>
  </svg>`,
  scanner: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="32" r="23" stroke-opacity=".5"/>
    <circle cx="32" cy="32" r="13" stroke-opacity=".35" stroke-dasharray="2 4"/>
    <path class="spin" d="M32 32 32 9A23 23 0 0 1 52 21Z" fill="currentColor" fill-opacity=".24" stroke="none"/>
    <path d="M32 5v8M32 51v8M5 32h8M51 32h8" stroke-width="2.2"/>
    <circle cx="39" cy="26" r="3" fill="currentColor" stroke="none" class="blink"/>
    <circle class="ping-ring" cx="39" cy="26" r="7" stroke-width="1.4"/>
    <circle cx="32" cy="32" r="2.2" fill="currentColor" stroke="none"/>
  </svg>`,
  audit: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="13" y="8" width="34" height="48" rx="7" fill="currentColor" fill-opacity=".09"/>
    <path d="M21 18.5h18M21 26.5h18M21 34.5h10" stroke-width="2" stroke-opacity=".72"/>
    <circle cx="42" cy="43" r="9" fill="currentColor" fill-opacity=".2" stroke-width="2.1"/>
    <path class="pulse-soft" d="M38 43.2l2.8 2.8 5-5.4" stroke-width="2.2"/>
    <path d="M48.8 49.8 53 54" stroke-width="2.4"/>
    <circle cx="23" cy="46" r="1.6" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  mail: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="8" y="15" width="48" height="33" rx="8" fill="currentColor" fill-opacity=".09"/>
    <path d="M11.5 20 32 35l20.5-15" stroke-width="2.1"/>
    <path d="M12 43.5 25 33M52 43.5 39 33" stroke-width="1.8" stroke-opacity=".55"/>
    <rect x="20" y="51" width="24" height="7" rx="3.5" fill="currentColor" fill-opacity=".2"/>
    <circle cx="26" cy="54.5" r="1.4" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="32" cy="54.5" r="1.4" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle class="ping-ring" cx="49" cy="12" r="4.2" stroke-width="1.3"/>
    <circle cx="49" cy="12" r="1.7" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  ad: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="12.5" r="6.2" fill="currentColor" fill-opacity=".15"/>
    <path d="M32 18.7v9.3M14 40v-6h36v6M14 34v6M50 34v6" stroke-width="2"/>
    <rect x="6" y="40" width="16" height="14" rx="4" fill="currentColor" fill-opacity=".12"/>
    <rect x="24" y="40" width="16" height="14" rx="4" fill="currentColor" fill-opacity=".19"/>
    <rect x="42" y="40" width="16" height="14" rx="4" fill="currentColor" fill-opacity=".12"/>
    <circle cx="32" cy="46" r="2.1" stroke-width="1.6"/>
    <path d="M32 48.1v2.6" stroke-width="2"/>
    <circle cx="32" cy="12.5" r="2" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="14" cy="47" r="1.5" fill="currentColor" stroke="none" class="blink delay-1"/>
    <circle cx="50" cy="47" r="1.5" fill="currentColor" stroke="none" class="blink delay-3"/>
  </svg>`,
  cache: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="13" y="13" width="38" height="38" rx="9" fill="currentColor" fill-opacity=".09"/>
    <circle cx="32" cy="32" r="21" stroke-dasharray="2 5" stroke-opacity=".3"/>
    <path d="M22 6v7M32 6v7M42 6v7M22 51v7M32 51v7M42 51v7M6 22h7M6 32h7M6 42h7M51 22h7M51 32h7M51 42h7" stroke-width="2" stroke-opacity=".65"/>
    <path class="pulse-soft" d="M35 17 23.5 34H31l-2 13L40.5 30H33z" fill="currentColor" fill-opacity=".25" stroke-width="1.9"/>
  </svg>`,
  mq: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="6.5" y="18" width="15" height="15" rx="3.8" fill="currentColor" fill-opacity=".13"/>
    <rect x="24.5" y="18" width="15" height="15" rx="3.8" fill="currentColor" fill-opacity=".19"/>
    <rect x="42.5" y="18" width="15" height="15" rx="3.8" fill="currentColor" fill-opacity=".13"/>
    <path d="M10 22.5l4 3.2 4-3.2M28 22.5l4 3.2 4-3.2M46 22.5l4 3.2 4-3.2" stroke-width="1.5" stroke-opacity=".75"/>
    <path class="dash" d="M9 45h46M9 45l4.5-3.4M9 45l4.5 3.4M55 45l-4.5-3.4M55 45l-4.5 3.4" stroke-width="2.1"/>
    <circle cx="32" cy="54" r="1.7" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  backup: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle class="spin" cx="32" cy="32" r="25" stroke-dasharray="18 12 6 121" stroke-opacity=".55"/>
    <path d="M43.5 8.5 52 10.5l-1 8.5" stroke-width="2.5"/>
    <ellipse cx="32" cy="29" rx="16" ry="6" fill="currentColor" fill-opacity=".17"/>
    <path d="M16 29v13c0 3.3 7.2 6 16 6s16-2.7 16-6V29"/>
    <path d="M16 36c0 3.3 7.2 6 16 6s16-2.7 16-6" stroke-opacity=".65"/>
    <circle cx="43" cy="43.5" r="1.7" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="26" cy="49" r="1.5" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  printer: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="17" y="6.5" width="30" height="16" rx="3.5" fill="currentColor" fill-opacity=".1"/>
    <path d="M22.5 14h19M22.5 18h13" stroke-width="1.7" stroke-opacity=".65"/>
    <rect x="8" y="22" width="48" height="25" rx="8" fill="currentColor" fill-opacity=".14"/>
    <rect x="17" y="36.5" width="30" height="20.5" rx="3.5" fill="currentColor" fill-opacity=".12"/>
    <path class="dash" d="M23 44h18M23 49h12" stroke-width="1.9" stroke-opacity=".8"/>
    <circle cx="47" cy="30" r="1.8" fill="currentColor" stroke="none" class="blink"/>
    <circle cx="41" cy="30" r="1.8" fill="currentColor" stroke="none" class="blink delay-2"/>
  </svg>`,
  iot: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path class="pulse-soft" d="M12 17a21 21 0 0 0 0 27M52 17a21 21 0 0 1 0 27" stroke-width="2.2" stroke-opacity=".5"/>
    <path class="pulse-soft delay-2" d="M17 22a13 13 0 0 0 0 17M47 22a13 13 0 0 1 0 17" stroke-width="2.2"/>
    <rect x="18" y="22" width="28" height="28" rx="7" fill="currentColor" fill-opacity=".11"/>
    <rect x="25" y="29" width="14" height="14" rx="3.5" fill="currentColor" fill-opacity=".26" stroke-width="1.6"/>
    <path d="M25 15v7M32 15v7M39 15v7" stroke-width="2" stroke-opacity=".6"/>
    <circle cx="32" cy="36" r="2.2" fill="currentColor" stroke="none" class="blink"/>
  </svg>`,
  camera: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10 17h32a7 7 0 0 1 7 7v15H17a7 7 0 0 1-7-7z" fill="currentColor" fill-opacity=".12"/>
    <path d="M49 24.5 58 20.5v24l-9-4z" fill="currentColor" fill-opacity=".2"/>
    <circle cx="23" cy="31" r="8.5" fill="currentColor" fill-opacity=".18"/>
    <circle cx="23" cy="31" r="4" stroke-width="1.7"/>
    <circle cx="23" cy="31" r="1.5" fill="currentColor" stroke="none" class="blink"/>
    <path d="M16 39v8M39 39v8M10 53h38" stroke-width="2.3"/>
    <circle class="ping-ring" cx="23" cy="31" r="11" stroke-width="1.3"/>
  </svg>`,
  cdn: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="32" r="21" fill="currentColor" fill-opacity=".09"/>
    <path d="M11 32h42M32 11c-6.5 6-10 12.5-10 21s3.5 15 10 21M32 11c6.5 6 10 12.5 10 21s-3.5 15-10 21" stroke-width="1.7" stroke-opacity=".7"/>
    <circle cx="11" cy="32" r="3.2" fill="currentColor" stroke="none"/><circle cx="53" cy="32" r="3.2" fill="currentColor" stroke="none"/>
    <circle cx="32" cy="11" r="3.2" fill="currentColor" stroke="none"/><circle cx="32" cy="53" r="3.2" fill="currentColor" stroke="none"/>
    <path class="pulse-soft" d="M34.5 22 24 34h6.5l-1.5 9L41 30h-6.5z" fill="currentColor" fill-opacity=".85" stroke="none"/>
    <circle class="ping-ring" cx="11" cy="32" r="5.6" stroke-width="1.3"/>
  </svg>`
};

/* ---------- 示例拓扑模板 ---------- */
function demoPocContent(target, title, cve, note) {
  return `CyrilInfo 示例 PoC 归档说明\n================================\n漏洞名称：${title}\n关联编号：${cve || '无'}\n目标资产：${target}\n材料说明：${note || '用于演示 PoC 上传、哈希校验与报告归档流程。'}\n\n提示：本文件由 CyrilInfo 示例拓扑自动生成，仅用于演示 PoC 归档、SHA-256 摘要与报告导出流程，不包含任何可执行攻击代码。\n`;
}
const TEMPLATES = {
  campus: {
    projectName: '总部园区 · 核心业务网',
    nodes: [
      { id: 'n-internet', type: 'cloud', name: '互联网出口', ip: '203.0.113.10', model: '电信专线 · 1 Gbps', status: 'online', x: 600, y: 82, tags: ['边界', '运营商'], notes: '总部互联网出口，承载办公与对外业务发布流量。' },
      { id: 'n-waf', type: 'waf', name: 'WAF 防护集群', ip: '10.10.0.10', model: '反向代理 · 集群模式', status: 'warning', x: 332, y: 214, tags: ['安全', '边界'], notes: '对外 Web 业务七层防护，开启 CC 防护与自定义规则。', findings: [
        { title: 'WAF 管理控制台默认口令', severity: 'medium', cvss: 6.5, cve: '', component: 'WAF 管理控制台 3.2', status: '待修复',
          description: 'WAF 管理控制台仍使用设备出厂默认管理员凭据，且管理入口可从运维网段直接访问。攻击者一旦获取默认口令即可修改防护策略、关闭安全规则或读取流量日志。',
          evidence: '使用默认账号登录管理控制台成功，返回管理员会话 Cookie；管理端口 8443 未限制来源地址。',
          recommendation: '立即修改默认管理员口令并启用多因素认证，将管理控制台访问限制在堡垒机白名单内并关闭公网管理入口，审计近期管理操作日志。' }
      ] },
      { id: 'n-fw', type: 'firewall', name: '边界防火墙 FW-01', ip: '10.10.0.1', model: '下一代防火墙 · HA 主备', status: 'online', x: 600, y: 214, tags: ['核心', '边界'], notes: '南北向流量策略控制点，会话日志外送至态势感知平台。' },
      { id: 'n-ids', type: 'ids', name: '态势感知 IDS', ip: '10.10.0.20', model: '全流量探针 · 镜像接入', status: 'online', x: 866, y: 214, tags: ['监测', '旁路'], notes: '通过核心交换机镜像流量进行威胁检测与异常行为分析。' },
      { id: 'n-core', type: 'router', name: '核心路由器 CR-01', ip: '10.10.0.2', model: '高端路由器 · 双电源', status: 'online', x: 600, y: 362, tags: ['核心', 'OSPF'], notes: '园区核心路由，运行 OSPF 动态路由协议，承载 VLAN 间转发。' },
      { id: 'n-swa', type: 'switch', name: '接入交换机 SW-A', ip: '10.10.1.1', model: '48 口千兆 PoE 交换机', status: 'online', x: 338, y: 505, tags: ['接入', '服务器区'], notes: '服务器区接入交换机，双上联核心路由器。' },
      { id: 'n-swb', type: 'switch', name: '接入交换机 SW-B', ip: '10.10.2.1', model: '48 口千兆交换机', status: 'online', x: 862, y: 505, tags: ['接入', '办公区'], notes: '办公与灾备区接入交换机。' },
      { id: 'n-web', type: 'server', name: 'Web 网关 WEB-01', ip: '10.10.20.11', model: 'Nginx 1.20 · Ubuntu 20.04', status: 'critical', x: 174, y: 384, tags: ['DMZ', '对外业务'], notes: '对外业务反向代理与静态资源服务节点，业务高峰期吞吐较高。', findings: [
        { title: 'Apache Log4j2 JNDI 远程代码执行漏洞', severity: 'critical', cvss: 10.0, cve: 'CVE-2021-44228', component: 'Apache Log4j2 2.14.1', status: '待修复',
          description: 'Web 网关所使用的日志组件存在 JNDI 注入缺陷。当应用记录包含特定格式化内容的用户输入时，攻击者可能触发远程类加载并在目标进程权限下执行任意代码。',
          evidence: '组件指纹识别结果显示 Log4j2 版本为 2.14.1；已将版本探测结果与安全复核清单归档为 PoC 材料，待在授权环境完成复测后补充请求响应。',
          recommendation: '优先升级 Log4j2 至 2.17.1 及以上版本；无法立即升级时移除 JndiLookup 类、限制受影响服务的出站访问，并排查历史访问日志中的利用痕迹。',
          demoFile: { name: 'CVE-2021-44228_check.md', note: '用于演示 Log4j2 版本核对记录与复测清单归档。' } },
        { title: 'Nginx DNS 解析器越界写漏洞', severity: 'high', cvss: 7.7, cve: 'CVE-2021-23017', component: 'Nginx 1.20.0', status: '待修复',
          description: 'Nginx 的 DNS 解析模块在处理特制响应时存在一字节越界写缺陷。在配置了 resolver 指令的场景下，远程攻击者可能通过控制或伪造 DNS 响应触发内存破坏，进而导致进程崩溃或代码执行。',
          evidence: 'Nginx 版本为 1.20.0，配置文件中启用了 resolver 指令；已归档版本核对与配置检查记录。',
          recommendation: '升级 Nginx 至 1.20.1 / 1.21.0 及以上版本；升级前限制 DNS 解析器可信来源，避免将 resolver 指向不可控 DNS 服务器。',
          demoFile: { name: 'CVE-2021-23017_check.md', note: '用于演示 Nginx resolver 配置与版本核对记录归档。' } }
      ] },
      { id: 'n-app', type: 'server', name: '业务应用 APP-01', ip: '10.10.20.12', model: 'Spring Boot 2.6 · JDK 11', status: 'critical', x: 174, y: 612, tags: ['核心业务'], notes: '订单与用户中心应用服务，连接核心数据库。', findings: [
        { title: 'Spring Framework 远程代码执行漏洞', severity: 'critical', cvss: 9.8, cve: 'CVE-2022-22965', component: 'Spring Framework 5.3.17', status: '修复中',
          description: '应用使用受影响版本的 Spring Framework，在特定部署方式下，攻击者可通过构造数据绑定请求修改 Tomcat 日志配置并写入 WebShell，从而在目标服务器上执行任意代码。',
          evidence: '依赖清单显示 spring-beans 与 spring-core 版本为 5.3.17，JDK 11 且以 WAR 包方式部署；修复窗口已排期，等待滚动升级。',
          recommendation: '升级 Spring Framework 至 5.3.18 / 5.2.20 及以上版本；如无法立即升级，可切换为可执行 JAR 部署或通过 WAF 临时拦截恶意数据绑定参数，并排查访问日志。',
          demoFile: { name: 'CVE-2022-22965_check.md', note: '用于演示 Spring 依赖版本核对记录归档。' } }
      ] },
      { id: 'n-db', type: 'database', name: '核心数据库 DB-01', ip: '10.10.20.21', model: 'PostgreSQL 14 · 主库', status: 'warning', x: 432, y: 640, tags: ['核心数据', '主库'], notes: '存储用户与订单核心数据，开启每日全量备份。', findings: [
        { title: '数据库账号弱口令与远程访问暴露', severity: 'high', cvss: 8.1, cve: '', component: 'PostgreSQL 14 · 5432/TCP', status: '待验证',
          description: '数据库应用账号使用可猜测的弱口令，且监听地址与访问控制允许来自服务器网段以外的主机连接。攻击者在获得内网任意立足点后，可尝试口令爆破并直接读取或篡改业务数据。',
          evidence: '配置核查发现 listen_addresses 设置为 *，pg_hba.conf 中存在 0.0.0.0/0 的 md5 认证条目；尚未上传口令强度核验 PoC，待授权复测确认。',
          recommendation: '立即更换为高强度唯一口令，将 listen_addresses 与 pg_hba.conf 访问来源限制为应用服务器固定地址，启用登录失败锁定与数据库审计，并核查近期异常登录记录。' }
      ] },
      { id: 'n-branch', type: 'client', name: '分支办公终端组', ip: '10.20.8.0/24', model: 'Windows 11 · 32 台', status: 'online', x: 752, y: 650, tags: ['办公', '终端'], notes: '分支办公区终端网段，经 SW-B 接入核心网。' },
      { id: 'n-backup', type: 'storage', name: '备份存储 NAS-01', ip: '10.10.30.10', model: '40 TB · RAID 6', status: 'online', x: 1034, y: 612, tags: ['备份', '灾备'], notes: '核心业务每日增量与每周全量备份存储。' },
      { id: 'n-clouddr', type: 'cloud', name: '公有云灾备 VPC', ip: '172.16.8.0/24', model: '跨云专线 · 双可用区', status: 'online', x: 1034, y: 346, tags: ['灾备', '混合云'], notes: '承载核心数据库只读副本与对象存储异地备份。' }
    ],
    links: [
      { id: 'l-internet-waf', from: 'n-internet', to: 'n-waf', name: '互联网入口', protocol: 'HTTPS', bandwidth: 1000, baseTraffic: 430, latency: 8 },
      { id: 'l-waf-fw', from: 'n-waf', to: 'n-fw', name: 'WAF 回源', protocol: 'HTTP', bandwidth: 2000, baseTraffic: 400, latency: 2 },
      { id: 'l-fw-core', from: 'n-fw', to: 'n-core', name: '核心上联', protocol: 'BGP', bandwidth: 10000, baseTraffic: 720, latency: 1 },
      { id: 'l-core-ids', from: 'n-core', to: 'n-ids', name: '镜像流量', protocol: 'MIRROR', bandwidth: 2000, baseTraffic: 520, latency: 1 },
      { id: 'l-core-swa', from: 'n-core', to: 'n-swa', name: '服务器区 trunk', protocol: 'TRUNK', bandwidth: 2000, baseTraffic: 920, latency: 1 },
      { id: 'l-core-swb', from: 'n-core', to: 'n-swb', name: '办公区 trunk', protocol: 'TRUNK', bandwidth: 2000, baseTraffic: 610, latency: 1 },
      { id: 'l-swa-web', from: 'n-swa', to: 'n-web', name: 'Web 接入', protocol: 'TCP/443', bandwidth: 1000, baseTraffic: 410, latency: 1 },
      { id: 'l-swa-app', from: 'n-swa', to: 'n-app', name: '应用接入', protocol: 'TCP/8080', bandwidth: 2000, baseTraffic: 780, latency: 1 },
      { id: 'l-swa-db', from: 'n-swa', to: 'n-db', name: '数据库接入', protocol: 'TCP/5432', bandwidth: 2000, baseTraffic: 560, latency: 1 },
      { id: 'l-app-db', from: 'n-app', to: 'n-db', name: '应用数据面', protocol: 'TCP/5432', bandwidth: 2000, baseTraffic: 430, latency: 1 },
      { id: 'l-swb-branch', from: 'n-swb', to: 'n-branch', name: '分支办公网段', protocol: 'TCP', bandwidth: 1000, baseTraffic: 230, latency: 2 },
      { id: 'l-swb-backup', from: 'n-swb', to: 'n-backup', name: '备份数据流', protocol: 'NFS', bandwidth: 1000, baseTraffic: 150, latency: 1 },
      { id: 'l-swb-clouddr', from: 'n-swb', to: 'n-clouddr', name: '跨云专线', protocol: 'IPSEC', bandwidth: 1000, baseTraffic: 280, latency: 12 }
    ]
  },
  ecommerce: {
    projectName: '电商双活数据中心',
    nodes: [
      { id: 'm-cdn', type: 'cloud', name: 'CDN 边缘节点', ip: '203.0.113.20', model: '全球加速 · 双线路', status: 'online', x: 600, y: 90, tags: ['入口', '公网'], notes: '静态资源与动态加速入口，回源至全局负载均衡。' },
      { id: 'm-lb', type: 'lb', name: '全局负载均衡 GSLB', ip: '10.10.0.5', model: '四层 / 七层负载 · 主备', status: 'warning', x: 600, y: 226, tags: ['流量调度', '双活'], notes: '按健康检查结果调度主备站点流量。', findings: [
        { title: '负载均衡管理接口未授权访问', severity: 'high', cvss: 8.6, cve: '', component: 'GSLB 管理面 4.2', status: '待修复',
          description: 'GSLB 管理接口未启用身份认证，评估环境中可直接读取虚拟服务、后端节点与健康检查配置，并可修改流量调度策略。',
          evidence: '访问管理端口无需会话凭据即可返回完整配置 JSON，已归档验证记录与接口响应摘要。',
          recommendation: '为管理接口启用强认证与来源 IP 白名单，关闭公网管理入口，轮换已暴露的会话密钥并审计近期配置变更日志。',
          demoFile: { name: 'gslb_auth_check.md', note: '用于演示管理接口未授权访问验证结论归档。' } }
      ] },
      { id: 'm-jump', type: 'client', name: '运维跳板机', ip: '10.10.0.30', model: '堡垒机 · MFA', status: 'online', x: 1042, y: 226, tags: ['运维', '审计'], notes: '所有运维操作经堡垒机统一认证与录屏审计。' },
      { id: 'm-wafa', type: 'waf', name: '主站 WAF 集群', ip: '10.10.1.10', model: '七层防护 · 主站点', status: 'online', x: 356, y: 372, tags: ['主站', '边界'], notes: '主站点 Web 流量清洗与访问控制。' },
      { id: 'm-wafb', type: 'waf', name: '灾备 WAF 集群', ip: '10.10.2.10', model: '七层防护 · 灾备站点', status: 'online', x: 844, y: 372, tags: ['灾备', '边界'], notes: '灾备站点 Web 流量清洗与访问控制。' },
      { id: 'm-appa', type: 'container', name: '主站应用集群', ip: '10.10.11.0/24', model: 'Kubernetes · 24 Pods', status: 'warning', x: 284, y: 540, tags: ['主站', '微服务'], notes: '订单、商品与用户中心微服务，双副本部署。', findings: [
        { title: 'HTTP/2 Rapid Reset 拒绝服务漏洞', severity: 'high', cvss: 7.5, cve: 'CVE-2023-44487', component: 'golang.org/x/net v0.16.0', status: '修复中',
          description: '应用网关依赖的 HTTP/2 实现未限制并发流重置频率，攻击者可能通过快速创建并取消大量流，在低带宽消耗下耗尽服务端 CPU 与连接资源，导致业务不可用。',
          evidence: '依赖清单指向受影响版本；已在隔离测试环境完成流重置复现与资源占用记录，修复镜像正在灰度发布。',
          recommendation: '升级至修复版本并配置 MAX_CONCURRENT_STREAMS 限流，在边界网关启用连接速率限制与异常流重置监控，灰度完成后全量切换。',
          demoFile: { name: 'CVE-2023-44487_notes.md', note: '用于演示 HTTP/2 流重置检测记录与复现结论归档。' } }
      ] },
      { id: 'm-appb', type: 'container', name: '灾备应用集群', ip: '10.10.12.0/24', model: 'Kubernetes · 16 Pods', status: 'online', x: 916, y: 540, tags: ['灾备', '微服务'], notes: '灾备站点应用集群，通过数据库只读副本对外提供服务。' },
      { id: 'm-cache', type: 'database', name: '缓存集群 Redis', ip: '10.10.23.10', model: 'Redis 7 · 三主三从', status: 'online', x: 118, y: 676, tags: ['缓存', '会话'], notes: '商品与会话缓存，主站应用直连。' },
      { id: 'm-dbm', type: 'database', name: '主库 PostgreSQL', ip: '10.10.21.10', model: 'PostgreSQL 15 · 主库', status: 'warning', x: 460, y: 668, tags: ['核心数据', '主库'], notes: '订单与交易主库，异步复制至只读副本。', findings: [
        { title: '数据库备份文件权限过宽', severity: 'medium', cvss: 6.1, cve: '', component: 'PostgreSQL 15 / 备份目录', status: '待修复',
          description: '数据库备份目录对应用运行账号可读，攻击者获取低权限 Shell 后可能直接读取业务数据与连接凭据，扩大数据泄露范围。',
          evidence: '备份目录权限为 0755，备份文件中包含数据库连接字符串配置；尚未上传 PoC，待补充本地复现记录。',
          recommendation: '将备份目录权限收敛至 0700 并迁移至独立备份账号，启用备份静态加密与密钥托管，同时轮换备份文件中出现过的口令。' }
      ] },
      { id: 'm-dbr', type: 'database', name: '只读副本 PostgreSQL', ip: '10.10.22.10', model: 'PostgreSQL 15 · 只读副本', status: 'online', x: 742, y: 668, tags: ['核心数据', '只读'], notes: '灾备站点只读副本，承担查询分流与灾备切换。' },
      { id: 'm-obs', type: 'storage', name: '对象存储 OSS', ip: '10.10.30.8', model: 'S3 兼容 · 双活同步', status: 'online', x: 1046, y: 668, tags: ['非结构化数据', '备份'], notes: '商品图片、订单附件与备份归档对象存储。' }
    ],
    links: [
      { id: 'l-cdn-lb', from: 'm-cdn', to: 'm-lb', name: 'CDN 回源', protocol: 'HTTPS', bandwidth: 10000, baseTraffic: 1400, latency: 6 },
      { id: 'l-lb-wafa', from: 'm-lb', to: 'm-wafa', name: '主站分发', protocol: 'HTTP', bandwidth: 5000, baseTraffic: 720, latency: 2 },
      { id: 'l-lb-wafb', from: 'm-lb', to: 'm-wafb', name: '灾备分发', protocol: 'HTTP', bandwidth: 5000, baseTraffic: 700, latency: 2 },
      { id: 'l-wafa-appa', from: 'm-wafa', to: 'm-appa', name: '主站应用接入', protocol: 'HTTP', bandwidth: 5000, baseTraffic: 700, latency: 1 },
      { id: 'l-wafb-appb', from: 'm-wafb', to: 'm-appb', name: '灾备应用接入', protocol: 'HTTP', bandwidth: 5000, baseTraffic: 690, latency: 1 },
      { id: 'l-appa-cache', from: 'm-appa', to: 'm-cache', name: '缓存访问', protocol: 'TCP/6379', bandwidth: 2000, baseTraffic: 460, latency: 1 },
      { id: 'l-appa-dbm', from: 'm-appa', to: 'm-dbm', name: '主库读写', protocol: 'TCP/5432', bandwidth: 2000, baseTraffic: 520, latency: 1 },
      { id: 'l-appb-dbr', from: 'm-appb', to: 'm-dbr', name: '副本读取', protocol: 'TCP/5432', bandwidth: 2000, baseTraffic: 500, latency: 1 },
      { id: 'l-dbm-dbr', from: 'm-dbm', to: 'm-dbr', name: '主从复制', protocol: 'REPL', bandwidth: 2000, baseTraffic: 380, latency: 2 },
      { id: 'l-appb-obs', from: 'm-appb', to: 'm-obs', name: '对象读写', protocol: 'S3', bandwidth: 2000, baseTraffic: 340, latency: 2 },
      { id: 'l-jump-lb', from: 'm-jump', to: 'm-lb', name: '运维管理', protocol: 'SSH', bandwidth: 100, baseTraffic: 8, latency: 2 },
      { id: 'l-jump-wafa', from: 'm-jump', to: 'm-wafa', name: '运维管理', protocol: 'SSH', bandwidth: 100, baseTraffic: 6, latency: 2 },
      { id: 'l-jump-wafb', from: 'm-jump', to: 'm-wafb', name: '运维管理', protocol: 'SSH', bandwidth: 100, baseTraffic: 6, latency: 2 }
    ]
  },
  classic: {
    projectName: '企业经典网络 · DMZ 与内网分区',
    iconStyle: 'classic',
    zones: [
      { id: 'z-ext', type: 'ext', name: '互联网出口区', x: 50, y: 100, w: 340, h: 800, notes: 'Internet 出口、NAT 网关与边界防火墙。' },
      { id: 'z-dmz', type: 'dmz', name: 'DMZ 隔离区', x: 440, y: 100, w: 480, h: 390, notes: '对外发布服务，仅允许必要端口从边界访问。' },
      { id: 'z-core', type: 'server', name: '核心服务器区', x: 440, y: 540, w: 480, h: 370, notes: '核心交换、虚拟化管理与运维入口。' },
      { id: 'z-intranet', type: 'intranet', name: '内网办公区', x: 970, y: 100, w: 540, h: 390, notes: '内部办公终端与无线接入。' },
      { id: 'z-ops', type: 'ops', name: '运维管理区', x: 970, y: 540, w: 540, h: 370, notes: '监控、身份认证与运维管理平台。' },
      { id: 'z-office', type: 'office', name: '远程与移动终端区', x: 440, y: 970, w: 1070, h: 270, notes: 'VPN、移动办公与个人终端接入。' }
    ],
    nodes: [
      { id: 'c-internet', type: 'cloud', name: 'Internet 互联网', ip: '0.0.0.0/0', model: '公网出口 · 运营商双线路', status: 'online', x: 220, y: 205, tags: ['外网'], notes: '外部互联网与公网入口。', iconStyle: 'classic' },
      { id: 'c-gateway', type: 'gateway', name: '出口网关 · OpenWrt 19.07', ip: '203.0.113.1', model: 'OpenWrt 19.07 · 出口路由 / NAT', osId: 'openwrt-19.07', privilege: 'admin', status: 'online', x: 220, y: 440, tags: ['边界', 'NAT'], notes: '负责出口 NAT、DHCP 与静态路由；管理面为 LuCI。', iconStyle: 'classic' },
      { id: 'c-fw', type: 'firewall', name: '边界防火墙 · FortiOS 7.0', ip: '10.10.0.1', model: 'Fortinet FortiOS 7.0 · 边界安全策略', osId: 'fortios-7.0', privilege: 'admin', status: 'online', x: 220, y: 680, tags: ['边界', '安全'], notes: '南北向访问控制与 SSL-VPN 入口，业务基线版本为 FortiOS 7.0。', iconStyle: 'classic' },

      { id: 'c-web', type: 'server', name: 'Web 服务器 · Ubuntu 22.04', ip: '10.10.20.11', model: 'Nginx 1.20 · Ubuntu 22.04 LTS', osId: 'ubuntu-22.04', privilege: 'service', status: 'warning', x: 580, y: 225, tags: ['DMZ', '对外业务'], notes: '对外门户与静态资源服务，使用 SSH 运维。', autoCves: ['CVE-2024-6387'], iconStyle: 'classic' },
      { id: 'c-comm', type: 'server', name: '通信服务器 · Ubuntu 20.04', ip: '10.10.20.12', model: '即时通信网关 · Ubuntu 20.04 LTS', osId: 'ubuntu-20.04', privilege: 'service', status: 'online', x: 805, y: 225, tags: ['DMZ', '通信'], notes: '对外即时通信与消息推送网关。', iconStyle: 'classic' },
      { id: 'c-data', type: 'database', name: '数据服务器 · Debian 11', ip: '10.10.20.21', model: 'PostgreSQL · Debian 11', osId: 'debian-11', privilege: 'service', status: 'online', x: 690, y: 405, tags: ['DMZ', '数据'], notes: 'DMZ 业务数据存储，仅允许通信服务器访问 5432 端口。', iconStyle: 'classic' },

      { id: 'c-coresw', type: 'switch', name: '核心交换机 · IOS XE 17', ip: '10.10.0.2', model: 'Cisco IOS XE 17.x · 三层核心', osId: 'iosxe-17', privilege: 'network', status: 'online', x: 580, y: 695, tags: ['核心', '三层'], notes: '园区核心交换，开启 HTTPS Web UI 与 NETCONF 供统一纳管。', iconStyle: 'classic' },
      { id: 'c-vcenter', type: 'virtualization', name: '核心虚拟化 · vCenter 7', ip: '10.10.30.10', model: 'VMware vCenter Server 7.0', osId: 'vcenter-7.0', privilege: 'admin', status: 'online', x: 805, y: 695, tags: ['虚拟化', '核心'], notes: '统一管理 ESXi 集群与业务虚拟机，vSphere Client 可从运维区访问。', iconStyle: 'classic' },
      { id: 'c-jump', type: 'server', name: '堡垒机 · CentOS 7', ip: '10.10.40.10', model: '运维堡垒机 · CentOS 7', osId: 'centos-7', privilege: 'admin', status: 'warning', x: 690, y: 850, tags: ['运维', '审计'], notes: '运维统一入口，所有 SSH 操作经堡垒机录屏审计。', autoCves: ['CVE-2021-4034'], iconStyle: 'classic' },

      { id: 'c-pc1', type: 'pc', name: '办公 PC-01 · Win11', ip: '10.10.50.11', model: 'Windows 11 · 财务部', osId: 'win-11', privilege: 'user', status: 'online', x: 1120, y: 225, tags: ['办公', '终端'], notes: '财务部办公终端，安装 Outlook 与 Office。', iconStyle: 'classic' },
      { id: 'c-pc2', type: 'pc', name: '办公 PC-02 · Win10 1909', ip: '10.10.50.12', model: 'Windows 10 1909 · 市场部', osId: 'win-10-1909', privilege: 'user', status: 'online', x: 1380, y: 225, tags: ['办公', '终端'], notes: '市场部历史镜像终端，尚未升级至新版 Windows 10/11。', iconStyle: 'classic' },
      { id: 'c-ap', type: 'ap', name: '无线 AP · OpenWrt 19.07', ip: '10.10.50.2', model: 'OpenWrt 19.07 · 无线接入点', osId: 'openwrt-19.07', privilege: 'network', status: 'online', x: 1250, y: 405, tags: ['无线', '接入'], notes: '办公区无线接入点，由 LuCI 进行配置管理。', iconStyle: 'classic' },

      { id: 'c-ops', type: 'server', name: '运维管理平台 · Server 2019', ip: '10.10.60.10', model: 'Windows Server 2019 · 监控与资产', osId: 'win-server-2019', privilege: 'admin', status: 'online', x: 1120, y: 700, tags: ['运维', '监控'], notes: '集中监控、补丁分发与资产管理系统。', iconStyle: 'classic' },
      { id: 'c-ad', type: 'server', name: '身份认证域控 · Server 2016', ip: '10.10.60.5', model: 'Windows Server 2016 · AD DS / DNS', osId: 'win-server-2016', privilege: 'admin', status: 'online', x: 1380, y: 700, tags: ['域控', '认证'], notes: '域控制器同时承担内网 DNS 角色，负责统一身份认证。', autoCves: ['CVE-2020-1472'], iconStyle: 'classic' },

      { id: 'c-laptop', type: 'laptop', name: '远程办公笔记本 · Win10', ip: '10.10.70.11', model: 'Windows 10 · VPN 接入', osId: 'win-10', privilege: 'user', status: 'online', x: 600, y: 1115, tags: ['远程', '终端'], notes: '员工远程办公笔记本，通过 IPSec VPN 接入内网。', iconStyle: 'classic' },
      { id: 'c-mobile', type: 'mobile', name: '移动终端 · Android 13', ip: '10.10.70.21', model: 'Android 13 · 移动办公', osId: 'android-13', privilege: 'user', status: 'online', x: 820, y: 1115, tags: ['移动', '终端'], notes: '移动办公手机，开启蓝牙并安装企业邮箱。', iconStyle: 'classic' },
      { id: 'c-ios', type: 'mobile', name: '平板 Pad · iOS 16', ip: '10.10.70.22', model: 'iPadOS 16 · 移动办公', osId: 'ios-16', privilege: 'user', status: 'online', x: 1035, y: 1115, tags: ['移动', '平板'], notes: '销售团队平板终端，用于演示与客户资料查阅。', iconStyle: 'classic' },
      { id: 'c-pc3', type: 'pc', name: '个人用户 PC · Win10 1909', ip: '10.10.70.31', model: 'Windows 10 1909 · 个人终端', osId: 'win-10-1909', privilege: 'user', status: 'online', x: 1290, y: 1115, tags: ['个人', '终端'], notes: 'BYOD 个人终端，通过宽带接入外部服务。', iconStyle: 'classic' }
    ],
    links: [
      { id: 'cl-01', from: 'c-internet', to: 'c-gateway', name: '公网出口', protocol: 'WAN', bandwidth: 10000, baseTraffic: 1500, latency: 8 },
      { id: 'cl-02', from: 'c-gateway', to: 'c-fw', name: '南北向主干', protocol: 'TRUST', bandwidth: 10000, baseTraffic: 1380, latency: 1 },
      { id: 'cl-03', from: 'c-fw', to: 'c-web', name: 'DMZ 发布', protocol: 'HTTPS', bandwidth: 2000, baseTraffic: 520, latency: 2 },
      { id: 'cl-04', from: 'c-web', to: 'c-comm', name: '站内通信', protocol: 'TCP', bandwidth: 2000, baseTraffic: 360, latency: 1 },
      { id: 'cl-05', from: 'c-comm', to: 'c-data', name: '数据访问', protocol: 'TCP/5432', bandwidth: 2000, baseTraffic: 300, latency: 1 },
      { id: 'cl-06', from: 'c-fw', to: 'c-coresw', name: '核心上联', protocol: 'TRUNK', bandwidth: 10000, baseTraffic: 1020, latency: 1 },
      { id: 'cl-07', from: 'c-coresw', to: 'c-vcenter', name: '虚拟化管理', protocol: 'HTTPS', bandwidth: 2000, baseTraffic: 260, latency: 1 },
      { id: 'cl-08', from: 'c-coresw', to: 'c-jump', name: '运维接入', protocol: 'SSH', bandwidth: 1000, baseTraffic: 80, latency: 1 },
      { id: 'cl-09', from: 'c-coresw', to: 'c-ops', name: '监控纳管', protocol: 'HTTPS', bandwidth: 2000, baseTraffic: 190, latency: 1 },
      { id: 'cl-10', from: 'c-coresw', to: 'c-ad', name: '身份认证', protocol: 'LDAP', bandwidth: 1000, baseTraffic: 120, latency: 1 },
      { id: 'cl-11', from: 'c-coresw', to: 'c-ap', name: '无线汇聚', protocol: 'CAPWAP', bandwidth: 2000, baseTraffic: 320, latency: 1 },
      { id: 'cl-12', from: 'c-ap', to: 'c-pc1', name: '无线接入', protocol: 'WIFI', bandwidth: 1000, baseTraffic: 160, latency: 3 },
      { id: 'cl-13', from: 'c-ap', to: 'c-pc2', name: '无线接入', protocol: 'WIFI', bandwidth: 1000, baseTraffic: 150, latency: 3 },
      { id: 'cl-14', from: 'c-ops', to: 'c-ad', name: 'LDAP 同步', protocol: 'LDAP', bandwidth: 1000, baseTraffic: 40, latency: 1 },
      { id: 'cl-15', from: 'c-jump', to: 'c-ops', name: '运维跳转', protocol: 'SSH', bandwidth: 1000, baseTraffic: 60, latency: 1 },
      { id: 'cl-16', from: 'c-ops', to: 'c-vcenter', name: '虚拟化监控', protocol: 'HTTPS', bandwidth: 1000, baseTraffic: 50, latency: 1 },
      { id: 'cl-17', from: 'c-gateway', to: 'c-laptop', name: 'VPN 接入', protocol: 'IPSEC', bandwidth: 1000, baseTraffic: 90, latency: 9 },
      { id: 'cl-18', from: 'c-gateway', to: 'c-mobile', name: '移动办公', protocol: '4G/5G', bandwidth: 1000, baseTraffic: 70, latency: 14 },
      { id: 'cl-19', from: 'c-gateway', to: 'c-ios', name: 'Wi-Fi 接入', protocol: 'WIFI', bandwidth: 1000, baseTraffic: 55, latency: 12 },
      { id: 'cl-20', from: 'c-gateway', to: 'c-pc3', name: '宽带接入', protocol: 'TCP', bandwidth: 1000, baseTraffic: 85, latency: 10 }
    ]
  }
};

/* ---------- 全局状态 ---------- */
const state = {
  projectName: '总部园区 · 核心业务网',
  nodes: [], links: [], zones: [], customIcons: [],
  selectedKind: null, selectedId: null, focusNodeId: null, nodeTab: 'props', _lastNodeTab: 'props',
  tool: 'select', linkSource: null,
  libCategory: 'all', libSearch: '', libStyle: 'dark', libMotion: 'auto', theme: 'dark', routeMode: 'curve',
  simulation: { mode: 'normal', paused: false, attackTarget: null, failedLinkId: null },
  view: { zoom: 1, panX: 0, panY: 0 },
  reportDefaults: { title: '网络安全漏洞评估报告', unit: '安全运营中心', auditor: '安全评估组', level: '机密' },
  mobileLibraryOpen: false, mobileInspectorOpen: false,
  // 运行态（不持久化）
  _linkSim: {}, _nodeFlows: {}, _total: 0, _malicious: 0, _activeLinks: 0, _history: [], _prevTotal: 0,
  _alerts: [], _simClock: 0, _lastFrame: 0, _tickCount: 0, _hasSaved: false
};

/* ---------- IndexedDB 存储 ---------- */
const DB_NAME = 'cyrilinfo_db', DB_VER = 1;
let db = null;
const memFiles = new Map();
function openDB() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' });
      };
      req.onsuccess = () => { db = req.result; resolve(db); };
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    } catch (e) { reject(e); }
  });
}
function idbGet(store, key) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('DB unavailable'));
    try { const tx = db.transaction(store, 'readonly'); const req = tx.objectStore(store).get(key); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); } catch (e) { reject(e); }
  });
}
function idbPut(store, value, key) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('DB unavailable'));
    try {
      const tx = db.transaction(store, 'readwrite'); const os = tx.objectStore(store);
      if (key !== undefined) os.put(value, key); else os.put(value);
      tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    } catch (e) { reject(e); }
  });
}
function idbDel(store, key) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('DB unavailable'));
    try { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); } catch (e) { reject(e); }
  });
}
async function storeFile(id, blob) {
  memFiles.set(id, { id, blob });
  try { await idbPut('files', { id, blob }); } catch (e) { console.warn('file store failed', e); }
}
async function getFileBlob(id) {
  try { const rec = await idbGet('files', id); if (rec && rec.blob) return rec.blob; } catch (e) {}
  return memFiles.get(id)?.blob || null;
}
async function deleteFileBlob(id) {
  memFiles.delete(id);
  try { await idbDel('files', id); } catch (e) {}
}

let persistTimer = null;
function persistSoon() { clearTimeout(persistTimer); persistTimer = setTimeout(() => { persistNow(); }, 320); }
async function persistNow() {
  if (!db) return;
  clearTimeout(persistTimer);
  const payload = {
    projectName: state.projectName,
    nodes: state.nodes.map(n => ({ ...n, findings: (n.findings || []).map(f => ({ ...f, pocs: (f.pocs || []).map(p => ({ ...p })) })) })),
    links: state.links,
    zones: state.zones,
    customIcons: state.customIcons,
    simulation: { mode: state.simulation.mode },
    view: state.view,
    reportDefaults: state.reportDefaults,
    ui: { libStyle: state.libStyle, libMotion: state.libMotion, theme: state.theme || 'dark', routeMode: state.routeMode === 'straight' ? 'straight' : 'curve' }
  };
  try { await idbPut('kv', payload, 'workspace'); state._hasSaved = true; } catch (e) { console.warn('workspace persist failed', e); }
}

/* ---------- 数据规范化 ---------- */
function normalizeFinding(f = {}) {
  return {
    id: f.id || uid('f'),
    title: String(f.title || '未命名漏洞').slice(0, 160),
    severity: SEVERITIES[f.severity] ? f.severity : 'medium',
    cvss: f.cvss === 0 || f.cvss ? String(f.cvss) : '',
    cve: String(f.cve || ''),
    component: String(f.component || ''),
    status: FINDING_STATUSES.includes(f.status) ? f.status : '待验证',
    source: String(f.source || '').slice(0, 160),
    description: String(f.description || ''),
    evidence: String(f.evidence || ''),
    impact: String(f.impact || ''),
    recommendation: String(f.recommendation || ''),
    pocs: Array.isArray(f.pocs) ? f.pocs.filter(p => p && p.id).map(p => ({ id: p.id, name: String(p.name || 'poc_file'), size: Number(p.size) || 0, type: String(p.type || 'application/octet-stream'), sha256: String(p.sha256 || ''), addedAt: Number(p.addedAt) || Date.now(), demo: !!p.demo })) : [],
    createdAt: Number(f.createdAt) || Date.now(),
    updatedAt: Number(f.updatedAt) || Number(f.createdAt) || Date.now()
  };
}
function normalizeNode(n = {}) {
  const validType = NODE_TYPES[n.type] || n.type === 'custom';
  const type = validType ? n.type : 'server';
  const t = NODE_TYPES[type];
  const osId = (n.osId && OS_PROFILE_MAP[n.osId]) ? n.osId : inferOsId(`${n.osId || ''} ${n.model || ''} ${n.name || ''}`);
  return {
    id: n.id || uid('n'),
    type,
    iconId: n.iconId || null,
    iconStyle: n.iconStyle === 'classic' ? 'classic' : 'dark',
    iconMotion: ['auto', 'static', 'dynamic'].includes(n.iconMotion) ? n.iconMotion : 'auto',
    osId,
    privilege: PRIV_MAP[n.privilege] ? n.privilege : 'unknown',
    customSnapshot: n.customSnapshot && n.customSnapshot.dataUrl ? {
      name: String(n.customSnapshot.name || '自定义图标'), color: String(n.customSnapshot.color || '#22d3ee'),
      anim: String(n.customSnapshot.anim || 'pulse'), dataUrl: String(n.customSnapshot.dataUrl)
    } : null,
    name: String(n.name || (t ? t.base : '节点')).slice(0, 40),
    ip: String(n.ip || ''),
    model: String(n.model || (t ? t.model : '')),
    status: STATUS_LABEL[n.status] ? n.status : 'online',
    tags: Array.isArray(n.tags) ? n.tags.map(x => String(x).slice(0, 20)).filter(Boolean).slice(0, 8) : [],
    notes: String(n.notes || ''),
    /* 无边界画布：世界坐标可为任意正负数，仅对无效值给出默认落点 */
    x: Number.isFinite(Number(n.x)) ? Number(n.x) : 600,
    y: Number.isFinite(Number(n.y)) ? Number(n.y) : 360,
    findings: Array.isArray(n.findings) ? n.findings.map(normalizeFinding) : []
  };
}
function normalizeZone(z = {}) {
  const type = ZONE_TYPES[z.type] ? z.type : 'custom';
  const w = clamp(Number(z.w) || ZONE_TYPES[type].w || 440, 260, 1800);
  const h = clamp(Number(z.h) || ZONE_TYPES[type].h || 300, 180, 1300);
  return {
    id: z.id || uid('z'),
    type,
    name: String(z.name || ZONE_TYPES[type].label).slice(0, 30),
    x: Number.isFinite(Number(z.x)) ? Number(z.x) : 400,
    y: Number.isFinite(Number(z.y)) ? Number(z.y) : 200,
    w, h,
    /* 域分区专用：域名与 IP（域控 / 域服务地址），其他类型分区保留为空也不影响 */
    domain: String(z.domain || '').trim().slice(0, 60),
    ip: String(z.ip || '').trim().slice(0, 60),
    notes: String(z.notes || '').slice(0, 220)
  };
}
function normalizeLink(l = {}) {
  const numOr = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v))) ? d : Number(v);
  return {
    id: l.id || uid('l'),
    from: l.from || '', to: l.to || '',
    name: String(l.name || '网络链路').slice(0, 40),
    protocol: String(l.protocol || 'TCP').slice(0, 14),
    bandwidth: clamp(numOr(l.bandwidth, 1000), 10, 100000),
    baseTraffic: clamp(numOr(l.baseTraffic, 120), 0, 100000),
    latency: clamp(numOr(l.latency, 2), 0.2, 500)
  };
}
function hydrateState(saved) {
  state.projectName = String(saved.projectName || '未命名拓扑');
  state.nodes = (saved.nodes || []).map(normalizeNode);
  const ids = new Set(state.nodes.map(n => n.id));
  state.links = (saved.links || []).map(normalizeLink).filter(l => ids.has(l.from) && ids.has(l.to) && l.from !== l.to);
  state.zones = (Array.isArray(saved.zones) ? saved.zones : []).map(normalizeZone);
  const ui = saved.ui || {};
  state.libStyle = ui.libStyle === 'classic' ? 'classic' : 'dark';
  state.libMotion = ['auto', 'static', 'dynamic'].includes(ui.libMotion) ? ui.libMotion : 'auto';
  if (ui.theme === 'light' || ui.theme === 'dark') state.theme = ui.theme;
  state.routeMode = ui.routeMode === 'straight' ? 'straight' : 'curve';
  state.customIcons = (saved.customIcons || []).filter(c => c && c.id && c.dataUrl).map(c => ({
    id: c.id, name: String(c.name || '自定义图标').slice(0, 16), cat: CUSTOM_CATS[c.cat] ? c.cat : 'compute',
    color: /^#[0-9a-fA-F]{6}$/.test(c.color || '') ? c.color : '#22d3ee', anim: ANIM_OPTIONS.some(a => a.key === c.anim) ? c.anim : 'pulse',
    dataUrl: c.dataUrl, createdAt: Number(c.createdAt) || Date.now()
  }));
  const mode = saved.simulation && saved.simulation.mode;
  state.simulation = { mode: SIM_MODES[mode] ? mode : 'normal', paused: false, attackTarget: null, failedLinkId: null };
  const v = saved.view || {};
  state.view = { zoom: clamp(Number(v.zoom) || 1, 0.3, 2.4), panX: Number(v.panX) || 0, panY: Number(v.panY) || 0 };
  const rd = saved.reportDefaults || {};
  state.reportDefaults = {
    title: String(rd.title || '网络安全漏洞评估报告').slice(0, 48),
    unit: String(rd.unit || '安全运营中心').slice(0, 30),
    auditor: String(rd.auditor || '安全评估组').slice(0, 24),
    level: ['内部', '机密', '绝密'].includes(rd.level) ? rd.level : '机密'
  };
}
async function buildTemplateData(key) {
  if (key === 'blank') return { projectName: '空白画布', nodes: [], links: [], zones: [], iconStyle: 'dark' };
  const tpl = TEMPLATES[key] || TEMPLATES.campus;
  const nodes = [];
  for (const spec of tpl.nodes) {
    const findings = [];
    for (const f of (spec.findings || [])) {
      const pocs = [];
      if (f.demoFile) {
        const blob = new Blob([demoPocContent(`${spec.name} (${spec.ip || '未填写 IP'})`, f.title, f.cve, f.demoFile.note)], { type: 'text/markdown' });
        const buf = await blob.arrayBuffer();
        const pid = uid('pf');
        const meta = { id: pid, name: f.demoFile.name, size: blob.size, type: 'text/markdown', sha256: await sha256Hex(buf), addedAt: Date.now(), demo: true };
        await storeFile(pid, blob);
        pocs.push(meta);
      }
      findings.push(normalizeFinding({ ...f, pocs, id: uid('f'), createdAt: Date.now(), updatedAt: Date.now() }));
    }
    for (const cve of (spec.autoCves || [])) {
      const kb = kbEntryByCve(cve);
      if (!kb) continue;
      findings.push(normalizeFinding({ ...kbFindingDraft(kb, findOsProfile(spec.osId)), id: uid('f'), createdAt: Date.now(), updatedAt: Date.now() }));
    }
    const style = spec.iconStyle || tpl.iconStyle;
    nodes.push(normalizeNode({ ...spec, iconStyle: style, findings }));
  }
  const ids = new Set(nodes.map(n => n.id));
  const links = (tpl.links || []).map(normalizeLink).filter(l => ids.has(l.from) && ids.has(l.to));
  const zones = (tpl.zones || []).map(normalizeZone);
  return { projectName: tpl.projectName, nodes, links, zones, iconStyle: tpl.iconStyle || 'dark' };
}