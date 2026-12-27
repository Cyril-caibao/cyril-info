/* ============================================================
 * 00 · 分区、操作系统档案、权限级别与离线历史漏洞知识库
 * ============================================================ */

/* ---------- 分区类型 ---------- */
const ZONE_TYPES = {
  dmz:      { label: 'DMZ 隔离区',    short: 'DMZ',    desc: '对外发布服务，位于外网与内网之间', color: '#fbbf24', w: 450, h: 340 },
  ext:      { label: '互联网出口区',  short: '外网',   desc: 'Internet、出口网关与边界防护',     color: '#38bdf8', w: 360, h: 520 },
  intranet: { label: '内网业务区',    short: '内网',   desc: '内部办公与业务终端所在区域',       color: '#34d399', w: 470, h: 330 },
  server:   { label: '核心服务器区',  short: '服务器', desc: '核心交换、虚拟化与关键业务服务器', color: '#a78bfa', w: 470, h: 330 },
  office:   { label: '办公终端区',    short: '办公',   desc: '办公 PC、笔记本与移动终端',        color: '#60a5fa', w: 480, h: 280 },
  ops:      { label: '运维管理区',    short: '运维',   desc: '堡垒机、监控、身份认证与运维平台', color: '#22d3ee', w: 460, h: 310 },
  domain:   { label: '域分区',        short: '域',     desc: 'Active Directory 域、域控制器与域内主机', color: '#e879f9', w: 460, h: 320 },
  security: { label: '安全防护区',    short: '安全',   desc: 'WAF、IDS/IPS 与安全管理平台',      color: '#fb7185', w: 420, h: 290 },
  custom:   { label: '自定义分区',    short: '自定义', desc: '按业务或安全域自由划分',           color: '#94a3b8', w: 430, h: 300 }
};
const ZONE_ORDER = ['dmz', 'ext', 'intranet', 'server', 'office', 'ops', 'domain', 'security', 'custom'];

/* ---------- 权限级别（当前掌握的权限上下文） ---------- */
const PRIVILEGES = [
  { id: 'unknown', label: '未标注',       short: '未标注',   color: '#64748b', rank: 0, desc: '尚未标注当前掌握的权限上下文，匹配结果将不做权限加权。' },
  { id: 'guest',   label: '访客 / 低权限', short: '访客',     color: '#38bdf8', rank: 1, desc: '仅能访问公开服务或受限账号，需关注未认证远程面与本地提权面。' },
  { id: 'user',    label: '普通用户',     short: '用户',     color: '#34d399', rank: 2, desc: '拥有普通交互账号，可触发客户端、浏览器或本地提权漏洞。' },
  { id: 'service', label: '服务账号',     short: '服务账号', color: '#2dd4bf', rank: 3, desc: '应用/服务运行账号，可读取配置、密钥并访问本地服务。' },
  { id: 'admin',   label: '管理员',       short: '管理员',   color: '#fbbf24', rank: 4, desc: '本地管理员，可读写本机系统配置、凭据与安全策略。' },
  { id: 'domainadmin', label: '域管理员', short: '域管',     color: '#f97316', rank: 5, desc: 'Active Directory 域管理员权限，可管理域用户、组策略、域控与域内资源。' },
  { id: 'root',    label: '系统 / root',  short: 'root',     color: '#fb7185', rank: 6, desc: '操作系统最高权限，可直接落地持久化与内核级操作。' },
  { id: 'network', label: '网络设备特权', short: '网络特权', color: '#a78bfa', rank: 4, desc: '网关、防火墙或交换机的配置/特权访问权限。' }
];
const PRIV_MAP = Object.fromEntries(PRIVILEGES.map(p => [p.id, p]));
/* 每级权限独立的图形标识（线框 SVG，跟随 currentColor 着色） */
const PRIV_ICONS = {
  unknown: '<circle cx="12" cy="12" r="8.6" stroke-dasharray="2.6 2.4"/><path d="M9.6 9.4a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.2 1-1.2 1.9"/><circle cx="12" cy="16.9" r=".7" fill="currentColor" stroke="none"/>',
  guest: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.7" cy="11" r="2"/><path d="M5.8 16.1c.5-1.5 1.5-2.3 2.9-2.3s2.4.8 2.9 2.3M14 10h4M14 13.6h3"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.7 3-6.4 7-6.4s7 2.7 7 6.4"/>',
  service: '<circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5"/>',
  admin: '<circle cx="8" cy="15.2" r="3.6"/><path d="M10.6 12.6 19.5 3.7M15.4 7.8l2.6 2.6M12.8 10.4l2 2"/>',
  domainadmin: '<path d="M12 3 18.5 5.7v4.8c0 4.6-2.6 7.9-6.5 9.8-3.9-1.9-6.5-5.2-6.5-9.8V5.7z"/><circle cx="10.2" cy="11" r="1.9"/><path d="M11.6 12.4 15.2 16M13.8 14.2l1.3-1.3"/>',
  root: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="m7 9 3.6 3L7 15M12.6 15h4.6"/>',
  network: '<circle cx="12" cy="4.8" r="2.2"/><circle cx="5" cy="18.2" r="2.2"/><circle cx="19" cy="18.2" r="2.2"/><path d="M11 6.8 6 16.2M13 6.8l5 9.4M7.2 18.2h9.6"/>'
};
function privIconSvg(id) {
  const body = PRIV_ICONS[id] || PRIV_ICONS.unknown;
  return `<svg class="priv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/* ---------- 操作系统档案（把网关/防火墙/服务器等具体到系统） ---------- */
const OS_GROUPS = ['Windows 系统', 'Linux 系统', 'macOS 系统', '网关 / 路由系统', '安全网关 / 防火墙', '虚拟化平台', '容器平台', '移动终端'];
const OS_PROFILES = [
  /* Windows */
  { id: 'win-7', name: 'Windows 7 SP1 / Server 2008 R2', short: 'Win7', group: 'Windows 系统', family: 'Windows', kind: 'desktop', vendor: 'Microsoft', color: '#60a5fa', defaultPriv: 'user', hint: '已停止官方支持，历史远程漏洞集中', services: ['SMBv1', 'RDP 3389', '打印后台处理程序'] },
  { id: 'win-10-1909', name: 'Windows 10 1909（历史基线）', short: 'Win10 1909', group: 'Windows 系统', family: 'Windows', kind: 'desktop', vendor: 'Microsoft', color: '#60a5fa', defaultPriv: 'user', hint: '1903 / 1909 分支，含 SMBGhost 等历史高危漏洞', services: ['SMBv3', 'RDP 3389', 'IPv6'] },
  { id: 'win-10', name: 'Windows 10（企业基线）', short: 'Win10', group: 'Windows 系统', family: 'Windows', kind: 'desktop', vendor: 'Microsoft', color: '#60a5fa', defaultPriv: 'user', hint: '办公终端常见系统，需结合补丁级别核验', services: ['SMB', 'RDP 3389', 'Outlook', 'IPv6'] },
  { id: 'win-11', name: 'Windows 11（企业基线）', short: 'Win11', group: 'Windows 系统', family: 'Windows', kind: 'desktop', vendor: 'Microsoft', color: '#60a5fa', defaultPriv: 'user', hint: '现代办公终端，历史漏洞多依赖未打补丁基线', services: ['SMB', 'RDP 3389', 'Outlook', 'IPv6'] },
  { id: 'win-server-2012r2', name: 'Windows Server 2012 R2', short: 'WinSrv 2012R2', group: 'Windows 系统', family: 'Windows Server', kind: 'server', vendor: 'Microsoft', color: '#38bdf8', defaultPriv: 'admin', hint: '常见于传统业务服务器与域控', services: ['AD DS（域控场景）', 'DNS Server（可选）', 'SMB', 'RDP'] },
  { id: 'win-server-2016', name: 'Windows Server 2016', short: 'WinSrv 2016', group: 'Windows 系统', family: 'Windows Server', kind: 'server', vendor: 'Microsoft', color: '#38bdf8', defaultPriv: 'admin', hint: '企业服务器 / 域控 / 文件服务器', services: ['AD DS（域控场景）', 'DNS Server（可选）', 'SMB', 'RDP', 'LSARPC'] },
  { id: 'win-server-2019', name: 'Windows Server 2019', short: 'WinSrv 2019', group: 'Windows 系统', family: 'Windows Server', kind: 'server', vendor: 'Microsoft', color: '#38bdf8', defaultPriv: 'admin', hint: '主流企业服务器系统，含域控与 DNS 角色风险', services: ['AD DS（域控场景）', 'DNS Server（可选）', 'SMB', 'RDP', 'LSARPC'] },
  { id: 'win-server-2022', name: 'Windows Server 2022', short: 'WinSrv 2022', group: 'Windows 系统', family: 'Windows Server', kind: 'server', vendor: 'Microsoft', color: '#38bdf8', defaultPriv: 'admin', hint: '较新服务器系统，重点关注未打累积更新的历史条目', services: ['AD DS（域控场景）', 'SMB', 'RDP', 'IPv6', 'LSARPC'] },

  /* Linux */
  { id: 'ubuntu-18.04', name: 'Ubuntu 18.04 LTS', short: 'Ubuntu 18.04', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Canonical', color: '#f97316', defaultPriv: 'service', hint: '已结束标准支持，常见 Web / 应用服务器与云主机', services: ['SSH 22', 'sudo', 'polkit', 'Java 应用（可选）'] },
  { id: 'ubuntu-20.04', name: 'Ubuntu 20.04 LTS', short: 'Ubuntu 20.04', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Canonical', color: '#f97316', defaultPriv: 'service', hint: '主流 LTS 服务器系统，历史本地提权与组件漏洞较多', services: ['SSH 22', 'sudo', 'polkit', 'OverlayFS', 'Java 应用（可选）'] },
  { id: 'ubuntu-22.04', name: 'Ubuntu 22.04 LTS', short: 'Ubuntu 22.04', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Canonical', color: '#f97316', defaultPriv: 'service', hint: '常见 Web 网关、容器宿主与应用服务器', services: ['OpenSSH 8.9p1', 'OverlayFS', 'needrestart', 'Java 应用（可选）'] },
  { id: 'ubuntu-24.04', name: 'Ubuntu 24.04 LTS', short: 'Ubuntu 24.04', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Canonical', color: '#f97316', defaultPriv: 'service', hint: '较新 LTS，重点复核 OpenSSH 与 needrestart 等条目', services: ['OpenSSH 9.6p1', 'needrestart', 'Java 应用（可选）'] },
  { id: 'centos-7', name: 'CentOS 7 / RHEL 7', short: 'CentOS 7', group: 'Linux 系统', family: 'Linux · RHEL', kind: 'server', vendor: 'Red Hat', color: '#ef4444', defaultPriv: 'service', hint: '已 EOL，常见老旧业务系统与运维跳板', services: ['SSH 22', 'bash 4.2', 'OpenSSL 1.0.1', 'sudo', 'polkit'] },
  { id: 'debian-11', name: 'Debian 11 (Bullseye)', short: 'Debian 11', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Debian', color: '#f472b6', defaultPriv: 'service', hint: '稳定分支服务器系统，常见数据与基础服务', services: ['SSH 22', 'polkit', '内核 5.10', 'needrestart', 'Java 应用（可选）'] },
  { id: 'debian-12', name: 'Debian 12 (Bookworm)', short: 'Debian 12', group: 'Linux 系统', family: 'Linux · Debian', kind: 'server', vendor: 'Debian', color: '#f472b6', defaultPriv: 'service', hint: 'glibc 2.36 / 内核 6.1 基线，关注 glibc 与内核提权历史条目', services: ['SSH 22', 'glibc 2.36', '内核 6.1', 'needrestart'] },
  { id: 'rhel-8', name: 'Red Hat Enterprise Linux 8（历史基线）', short: 'RHEL 8', group: 'Linux 系统', family: 'Linux · RHEL', kind: 'server', vendor: 'Red Hat', color: '#ef4444', defaultPriv: 'service', hint: 'glibc 2.28 / sudo 1.8.29 历史分支，关注 polkit 与 sudo 提权面', services: ['sudo 1.8.29', 'polkit', 'glibc 2.28', 'OpenSSH'] },
  { id: 'rhel-9', name: 'Red Hat Enterprise Linux 9（历史基线）', short: 'RHEL 9', group: 'Linux 系统', family: 'Linux · RHEL', kind: 'server', vendor: 'Red Hat', color: '#ef4444', defaultPriv: 'service', hint: 'glibc 2.34 / OpenSSH 8.7p1 基线，关注 OpenSSH 与 polkit 历史条目', services: ['OpenSSH 8.7p1', 'polkit', 'glibc 2.34'] },
  { id: 'fedora-38', name: 'Fedora 38（历史基线）', short: 'Fedora 38', group: 'Linux 系统', family: 'Linux · Fedora', kind: 'server', vendor: 'Fedora Project', color: '#2563eb', defaultPriv: 'service', hint: 'glibc 2.37 / OpenSSH 9.0p1 历史基线', services: ['OpenSSH 9.0p1', 'glibc 2.37', 'dnf'] },
  { id: 'fedora-39', name: 'Fedora 39（历史基线）', short: 'Fedora 39', group: 'Linux 系统', family: 'Linux · Fedora', kind: 'server', vendor: 'Fedora Project', color: '#2563eb', defaultPriv: 'service', hint: '内核 6.5 / OpenSSH 9.3p1 历史基线', services: ['OpenSSH 9.3p1', '内核 6.5', 'glibc 2.38'] },
  { id: 'fedora-40', name: 'Fedora 40', short: 'Fedora 40', group: 'Linux 系统', family: 'Linux · Fedora', kind: 'server', vendor: 'Fedora Project', color: '#2563eb', defaultPriv: 'service', hint: 'OpenSSH 9.6p1 基线，重点复核 glibc 信号处理条目', services: ['OpenSSH 9.6p1', '内核 6.8', 'dnf'] },
  { id: 'rocky-9', name: 'Rocky Linux 9（历史基线）', short: 'Rocky 9', group: 'Linux 系统', family: 'Linux · RHEL', kind: 'server', vendor: 'Rocky Enterprise Software Foundation', color: '#22c55e', defaultPriv: 'service', hint: 'RHEL 9 兼容发行版，OpenSSH 8.7p1 / glibc 2.34 基线', services: ['OpenSSH 8.7p1', 'polkit', 'glibc 2.34'] },
  { id: 'alma-9', name: 'AlmaLinux 9（历史基线）', short: 'Alma 9', group: 'Linux 系统', family: 'Linux · RHEL', kind: 'server', vendor: 'AlmaLinux OS Foundation', color: '#f97316', defaultPriv: 'service', hint: 'RHEL 9 兼容发行版，关注 OpenSSH 与 polkit 历史条目', services: ['OpenSSH 8.7p1', 'polkit', 'glibc 2.34'] },
  { id: 'arch', name: 'Arch Linux（滚动基线）', short: 'Arch', group: 'Linux 系统', family: 'Linux · Arch', kind: 'server', vendor: 'Arch Linux', color: '#38bdf8', defaultPriv: 'service', hint: '滚动发行版：是否受影响完全取决于最近一次 pacman 更新', services: ['OpenSSH (glibc)', 'pacman', '滚动内核'] },
  { id: 'kali-2024', name: 'Kali Linux 2024（滚动基线）', short: 'Kali 2024', group: 'Linux 系统', family: 'Linux · Debian', kind: 'desktop', vendor: 'OffSec', color: '#22d3ee', defaultPriv: 'user', hint: '滚动发行版，关注 OpenSSH 与 polkit 历史条目', services: ['OpenSSH (glibc)', 'polkit', 'Kali 工具集'] },
  { id: 'alpine-3.20', name: 'Alpine Linux 3.20（musl）', short: 'Alpine 3.20', group: 'Linux 系统', family: 'Linux · Alpine', kind: 'server', vendor: 'Alpine Linux', color: '#0ea5e9', defaultPriv: 'service', hint: 'musl libc / 内核 6.6 基线；OpenSSH 使用 musl 构建', services: ['musl libc', 'OpenSSH 9.7p1 (musl)', '内核 6.6', 'apk'] },
  { id: 'opensuse-15', name: 'openSUSE Leap 15（历史基线）', short: 'openSUSE 15', group: 'Linux 系统', family: 'Linux · SUSE', kind: 'server', vendor: 'SUSE / openSUSE', color: '#16a34a', defaultPriv: 'service', hint: 'glibc / OpenSSH 9.x 历史基线', services: ['OpenSSH (glibc)', 'polkit', 'zypper'] },
  { id: 'mint-22', name: 'Linux Mint 22 (Wilma)', short: 'Mint 22', group: 'Linux 系统', family: 'Linux · Ubuntu 系', kind: 'desktop', vendor: 'Linux Mint', color: '#84cc16', defaultPriv: 'user', hint: '基于 Ubuntu 24.04，OpenSSH 9.6p1 基线', services: ['OpenSSH 9.6p1', 'glibc 2.39', 'Cinnamon'] },
  { id: 'deepin-20', name: 'Deepin 20.9（历史基线）', short: 'Deepin 20.9', group: 'Linux 系统', family: 'Linux · Debian 系', kind: 'desktop', vendor: 'Deepin', color: '#3b82f6', defaultPriv: 'user', hint: 'Debian 系桌面系统，polkit 历史基线', services: ['polkit', 'DDE', 'Deepin 应用商店'] },
  { id: 'openeuler-22.03', name: 'openEuler 22.03 LTS（历史基线）', short: 'openEuler 22.03', group: 'Linux 系统', family: 'Linux · openEuler', kind: 'server', vendor: 'openEuler', color: '#e11d48', defaultPriv: 'service', hint: '内核 5.10 基线，关注 Dirty Pipe 等内核提权历史条目', services: ['内核 5.10', 'glibc 2.34', 'systemd', 'OpenSSH'] },
  { id: 'uos-20', name: '统信 UOS 20（历史基线）', short: 'UOS 20', group: 'Linux 系统', family: 'Linux · Debian 系', kind: 'desktop', vendor: '统信软件', color: '#0d9488', defaultPriv: 'user', hint: 'Debian 系国产桌面系统，polkit / sudo 历史基线', services: ['polkit', 'sudo', 'DDE', '统信应用商店'] },
  { id: 'kylin-v10', name: '银河麒麟 V10 SP3（历史基线）', short: 'Kylin V10', group: 'Linux 系统', family: 'Linux · 麒麟系', kind: 'desktop', vendor: '麒麟软件', color: '#dc2626', defaultPriv: 'user', hint: '国产 Linux 桌面 / 服务器基线，关注 polkit 提权历史条目', services: ['polkit', 'systemd', '麒麟安全中心'] },

  /* macOS */
  { id: 'macos-12', name: 'macOS 12 Monterey（历史基线）', short: 'macOS 12', group: 'macOS 系统', family: 'macOS', kind: 'desktop', vendor: 'Apple', color: '#818cf8', defaultPriv: 'user', hint: 'Intel / Apple Silicon 均适用，关注 Safari / WebKit 历史条目', services: ['Safari / WebKit', 'Terminal', 'Gatekeeper'] },
  { id: 'macos-13', name: 'macOS 13 Ventura（历史基线）', short: 'macOS 13', group: 'macOS 系统', family: 'macOS', kind: 'desktop', vendor: 'Apple', color: '#818cf8', defaultPriv: 'user', hint: '关注 Safari / WebKit 历史条目，需结合小版本与补丁核验', services: ['Safari / WebKit', 'Terminal', 'XProtect'] },
  { id: 'macos-14', name: 'macOS 14 Sonoma（历史基线）', short: 'macOS 14', group: 'macOS 系统', family: 'macOS', kind: 'desktop', vendor: 'Apple', color: '#818cf8', defaultPriv: 'user', hint: '14.3 之前基线，关注 WebKit 类型混淆历史条目', services: ['Safari / WebKit', 'Terminal', 'XProtect'] },
  { id: 'macos-15', name: 'macOS 15 Sequoia（15.1 之前基线）', short: 'macOS 15', group: 'macOS 系统', family: 'macOS', kind: 'desktop', vendor: 'Apple', color: '#818cf8', defaultPriv: 'user', hint: '发布初期基线，关注 WebKit 与 JavaScriptCore 历史条目', services: ['Safari / WebKit', 'JavaScriptCore', 'Terminal'] },

  /* 网关 / 路由系统 */
  { id: 'openwrt-19.07', name: 'OpenWrt 19.07（历史分支）', short: 'OpenWrt 19.07', group: '网关 / 路由系统', family: 'OpenWrt Linux', kind: 'gateway', vendor: 'OpenWrt', color: '#2dd4bf', defaultPriv: 'admin', hint: '常见于分支出口网关与无线 AP，LuCI 管理面', services: ['LuCI Web', 'opkg', 'SSH', 'dnsmasq'] },
  { id: 'pfsense-2.7', name: 'pfSense CE 2.7', short: 'pfSense 2.7', group: '网关 / 路由系统', family: 'FreeBSD', kind: 'gateway', vendor: 'Netgate', color: '#22c55e', defaultPriv: 'admin', hint: '开源防火墙 / 出口网关，WebGUI 管理', services: ['WebGUI', 'IPsec', 'OpenVPN', 'DHCP'] },
  { id: 'routeros-6', name: 'MikroTik RouterOS 6.x', short: 'RouterOS 6', group: '网关 / 路由系统', family: 'RouterOS', kind: 'gateway', vendor: 'MikroTik', color: '#84cc16', defaultPriv: 'network', hint: 'Winbox / WebFig 管理的路由网关，6.x 历史分支', services: ['Winbox 8291', 'WebFig', 'API'] },
  { id: 'iosxe-17', name: 'Cisco IOS XE 17.x', short: 'IOS XE 17', group: '网关 / 路由系统', family: 'IOS XE', kind: 'gateway', vendor: 'Cisco', color: '#06b6d4', defaultPriv: 'network', hint: '企业路由 / 交换 / 无线控制器，HTTP(S) Web UI 管理', services: ['HTTPS Web UI', 'NETCONF', 'SSH'] },

  /* 安全网关 / 防火墙 */
  { id: 'fortios-7.0', name: 'Fortinet FortiOS 7.0', short: 'FortiOS 7.0', group: '安全网关 / 防火墙', family: 'FortiOS', kind: 'firewall', vendor: 'Fortinet', color: '#f43f5e', defaultPriv: 'admin', hint: '下一代防火墙 / SSL-VPN 网关', services: ['SSL-VPN', '管理 HTTPS', 'FortiGate'] },
  { id: 'panos-10.2', name: 'Palo Alto PAN-OS 10.2', short: 'PAN-OS 10.2', group: '安全网关 / 防火墙', family: 'PAN-OS', kind: 'firewall', vendor: 'Palo Alto Networks', color: '#fb7185', defaultPriv: 'admin', hint: '下一代防火墙，GlobalProtect 门户 / 网关场景', services: ['GlobalProtect', '管理 Web UI'] },
  { id: 'bigip-16', name: 'F5 BIG-IP 16.x', short: 'BIG-IP 16', group: '安全网关 / 防火墙', family: 'TMOS', kind: 'lb', vendor: 'F5', color: '#ec4899', defaultPriv: 'admin', hint: '应用交付 / WAF，TM UI 管理面', services: ['TM UI 管理', 'iControl REST', 'SSL 卸载'] },

  /* 虚拟化平台 */
  { id: 'vcenter-7.0', name: 'VMware vCenter Server 7.0', short: 'vCenter 7', group: '虚拟化平台', family: 'VMware', kind: 'virtualization', vendor: 'VMware', color: '#a78bfa', defaultPriv: 'admin', hint: '集中管理 ESXi 与虚拟机生命周期', services: ['vSphere Client', 'vSAN Health', 'Analytics'] },
  { id: 'esxi-7.0', name: 'VMware ESXi 7.0', short: 'ESXi 7', group: '虚拟化平台', family: 'VMware', kind: 'virtualization', vendor: 'VMware', color: '#a78bfa', defaultPriv: 'root', hint: 'Type-1 虚拟化宿主机', services: ['OpenSLP（早期）', 'Host Client'] },

  /* 容器平台 */
  { id: 'k8s-1.27', name: 'Kubernetes 1.27（历史基线）', short: 'K8s 1.27', group: '容器平台', family: 'Kubernetes', kind: 'container', vendor: 'CNCF', color: '#326ce5', defaultPriv: 'service', hint: '容器编排控制面 / kubelet 节点基线，关注 kubelet、聚合 API 与 runc 历史条目', services: ['kube-apiserver 6443', 'kubelet 10250', 'etcd 2379', '容器运行时'] },
  { id: 'docker-24', name: 'Docker Engine 24（历史基线）', short: 'Docker 24', group: '容器平台', family: 'Docker', kind: 'container', vendor: 'Docker', color: '#2496ed', defaultPriv: 'service', hint: 'Docker Engine / Swarm 历史基线，默认使用 runc 容器运行时', services: ['Docker API 2375/2376', 'containerd', 'runc', 'Swarm 7946'] },
  { id: 'podman-5', name: 'Podman 5（历史基线）', short: 'Podman 5', group: '容器平台', family: 'Podman', kind: 'container', vendor: 'Red Hat', color: '#892ca0', defaultPriv: 'service', hint: '无守护进程容器引擎，使用 runc 运行时的历史基线', services: ['Podman API（可选）', 'conmon', 'runc / crun'] },
  { id: 'containerd-2', name: 'containerd 2.0（历史基线）', short: 'containerd 2', group: '容器平台', family: 'containerd', kind: 'container', vendor: 'CNCF', color: '#0976b4', defaultPriv: 'service', hint: 'Kubernetes / Docker 常用底层容器运行时，依赖 runc 启动容器', services: ['containerd 守护进程', 'CRI', 'runc'] },

  /* 移动终端 */
  { id: 'android-13', name: 'Android 13（未打 2023-12 补丁）', short: 'Android 13', group: '移动终端', family: 'Android', kind: 'mobile', vendor: 'Google / 厂商', color: '#4ade80', defaultPriv: 'user', hint: '移动办公终端与平板', services: ['蓝牙', 'WebView'] },
  { id: 'ios-16', name: 'iOS 16（16.4.1 之前）', short: 'iOS 16', group: '移动终端', family: 'iOS', kind: 'mobile', vendor: 'Apple', color: '#94a3b8', defaultPriv: 'user', hint: 'iPhone / iPad 移动终端', services: ['Safari / WebKit', '邮件'] },
  { id: 'ios-17', name: 'iOS 17（17.3 之前基线）', short: 'iOS 17', group: '移动终端', family: 'iOS', kind: 'mobile', vendor: 'Apple', color: '#94a3b8', defaultPriv: 'user', hint: 'iPhone / iPad 移动终端，关注 WebKit 历史条目', services: ['Safari / WebKit', '邮件', 'JavaScriptCore'] },
  { id: 'android-12', name: 'Android 12（历史基线）', short: 'Android 12', group: '移动终端', family: 'Android', kind: 'mobile', vendor: 'Google / 厂商', color: '#4ade80', defaultPriv: 'user', hint: '移动办公终端，关注蓝牙 HID 历史条目', services: ['蓝牙', 'WebView'] },
  { id: 'android-14', name: 'Android 14（发布初期基线）', short: 'Android 14', group: '移动终端', family: 'Android', kind: 'mobile', vendor: 'Google / 厂商', color: '#4ade80', defaultPriv: 'user', hint: '发布初期基线，关注蓝牙 HID 历史条目', services: ['蓝牙', 'WebView'] }
];
const OS_PROFILE_MAP = Object.fromEntries(OS_PROFILES.map(o => [o.id, o]));

/* ---------- 离线历史漏洞知识库（按系统档案匹配） ----------
 * 说明：条目为公开历史 CVE 的离线摘要，用于评估线索整理；
 * 实际是否受影响需结合具体小版本、角色开关与补丁级别复核。
 */
const ACCESS_LABELS = {
  remote:   { label: '未认证远程', color: '#f43f5e' },
  adjacent: { label: '邻近 / 中间人', color: '#fb923c' },
  auth:     { label: '需登录 / 交互', color: '#fbbf24' },
  local:    { label: '本地提权', color: '#38bdf8' }
};
const VULN_KB = [
  /* ===== Windows 7 ===== */
  { id: 'kb-01', cve: 'CVE-2017-0144', title: 'EternalBlue 永恒之蓝 SMBv1 远程代码执行（MS17-010）', severity: 'high', cvss: 8.1, access: 'remote', component: 'SMBv1 · srv.sys', os: ['win-7'],
    summary: 'SMBv1 处理特制数据包时存在缓冲区溢出，未认证攻击者可远程执行代码。',
    desc: 'Windows 7 / Server 2008 R2 的 SMBv1 服务在处理特制请求时存在缓冲区溢出缺陷（MS17-010）。未认证远程攻击者可通过 445/TCP 发送构造数据包触发漏洞，并以系统权限执行任意代码，曾被蠕虫类勒索软件大规模利用。',
    impact: '攻击者可远程获取目标主机系统权限，进而横向移动、窃取凭据或投放勒索软件，造成业务中断与数据损失。',
    fix: '立即禁用 SMBv1（Set-SmbServerConfiguration -EnableSMB1Protocol $false），安装 KB4012212 等对应 MS17-010 补丁，并在边界阻断 445/TCP 的跨网段访问；尽快迁移至受支持的操作系统。' },
  { id: 'kb-02', cve: 'CVE-2019-0708', title: 'BlueKeep 远程桌面服务预认证远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'RDP 远程桌面服务', os: ['win-7'],
    summary: 'RDP 服务预认证阶段内存破坏，可蠕虫式传播的远程代码执行漏洞。',
    desc: 'Windows 7 与 Server 2008 R2 的远程桌面服务（RDP）在处理特制连接请求时存在释放后使用缺陷。未认证攻击者可通过 3389/TCP 发送构造请求实现远程代码执行，漏洞具备蠕虫化传播条件。',
    impact: '目标主机可被未认证远程完全控制，影响范围和扩散速度较大，可能造成大面积主机失陷。',
    fix: '安装 KB4499164 等官方补丁；启用网络级身份验证（NLA），在边界限制 3389/TCP 来源，仅通过 VPN 或堡垒机访问 RDP；无需 RDP 时关闭服务。' },
  { id: 'kb-03', cve: 'CVE-2021-34527', title: 'PrintNightmare 打印后台处理程序远程代码执行 / 本地提权', severity: 'high', cvss: 8.8, access: 'auth', component: 'Print Spooler 打印后台处理程序', os: ['win-7', 'win-10-1909', 'win-10', 'win-server-2012r2', 'win-server-2016', 'win-server-2019'],
    summary: '打印后台处理程序存在权限校验缺陷，普通用户可加载恶意驱动实现提权或远程执行。',
    desc: 'Windows Print Spooler 服务在处理打印驱动安装时存在权限校验缺陷。已认证的普通用户或具备域内打印服务访问条件的攻击者，可借助恶意打印驱动在目标主机上以 SYSTEM 权限执行代码（若打印服务暴露于网络则可能被远程利用）。',
    impact: '低权限用户可提升至 SYSTEM 权限，域环境中可被用于凭据窃取与横向扩散，攻击面覆盖所有启用了打印服务的 Windows 主机。',
    fix: '安装 2021 年 7 月及之后的累积安全更新，并确认 Point and Print 限制策略已生效；非打印服务器建议禁用 Print Spooler 服务（Stop-Service Spooler; Set-Service Spooler -StartupType Disabled），限制打印端口 445/135 的跨网段访问。' },
  { id: 'kb-04', cve: 'CVE-2022-30190', title: 'Follina MSDT 远程代码执行', severity: 'high', cvss: 7.8, access: 'auth', component: 'Microsoft Support Diagnostic Tool (MSDT)', os: ['win-7', 'win-10-1909', 'win-10', 'win-11', 'win-server-2012r2', 'win-server-2016', 'win-server-2019', 'win-server-2022'],
    summary: '通过特制文档或链接调用 MSDT 协议处理器，可绕过受保护视图执行任意代码。',
    desc: '当 Windows 应用（如 Word、浏览器）调用 MSDT 的 ms-msdt 协议处理器时，对输入参数校验不充分。攻击者诱导目标打开特制文档或链接后，可在当前用户上下文执行任意 PowerShell 代码，且常可绕过 Office 受保护视图。',
    impact: '用户交互后可导致终端被远程控制、凭据被窃取，常作为钓鱼邮件的初始载荷投递手段。',
    fix: '安装 KB5014697 / KB5014792 等 2022 年 6 月补丁；无法立即更新时禁用 ms-msdt 协议处理器注册表项，并加强邮件附件与宏的管控。' },

  /* ===== Windows 10 1909 / Win10 / Win11 ===== */
  { id: 'kb-05', cve: 'CVE-2020-0796', title: 'SMBGhost SMBv3 远程代码执行', severity: 'critical', cvss: 10.0, access: 'remote', component: 'SMBv3 压缩处理', os: ['win-10-1909'],
    summary: 'SMBv3 压缩消息处理存在整数溢出，未认证攻击者可远程执行代码。',
    desc: 'Windows 10 1903 / 1909 的 SMBv3 协议在处理特制压缩消息时存在整数溢出缺陷（SMBGhost）。未认证远程攻击者可通过 445/TCP 向目标发送构造数据包，在 SMB 服务上下文中实现远程代码执行。',
    impact: '未认证攻击者可获得内核级执行能力，导致主机被完全控制并可向同网段其他 Windows 10 主机横向扩散。',
    fix: '安装 KB4551762 补丁；临时缓解可在 PowerShell 中执行 Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name DisableCompression -Value 1 禁用 SMBv3 压缩，并在边界阻断 445/TCP。' },
  { id: 'kb-06', cve: 'CVE-2023-23397', title: 'Microsoft Outlook 权限提升（NTLM 中继）', severity: 'critical', cvss: 9.8, access: 'remote', component: 'Microsoft Outlook', os: ['win-10-1909', 'win-10', 'win-11'],
    summary: '特制日历提醒可触发 Outlook 向攻击者服务器发送 Net-NTLMv2 哈希，零点击泄露凭据。',
    desc: 'Microsoft Outlook 处理特制邮件或日历提醒时，会向攻击者控制的外部 UNC 路径发起认证请求，从而在用户无需交互的情况下泄露 Net-NTLMv2 哈希。攻击者可利用该哈希进行 NTLM 中继或离线破解，进而冒充受害者访问域内资源。',
    impact: '攻击者可零点击获取用户凭据并提升至域内高权限，常见于针对企业邮箱的定向钓鱼活动。',
    fix: '安装 2023 年 3 月 Office 安全更新；在边界封禁出站 SMB（445/TCP），启用 NTLM 中继防护（Extended Protection for Authentication / LDAP Signing），并为使用 Outlook 的终端优先安排补丁验证。' },
  { id: 'kb-07', cve: 'CVE-2024-38063', title: 'Windows IPv6 远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'Windows TCP/IP 协议栈 · IPv6', os: ['win-10-1909', 'win-10', 'win-11', 'win-server-2012r2', 'win-server-2016', 'win-server-2019', 'win-server-2022'],
    summary: 'IPv6 协议栈处理特制数据包时存在整数下溢，未认证攻击者可远程执行代码。',
    desc: 'Windows TCP/IP 协议栈在解析 IPv6 数据包时存在整数下溢缺陷。未认证远程攻击者可通过发送特制 IPv6 数据包触发内存破坏，从而在目标主机内核上下文执行任意代码；目标系统需启用 IPv6 且可被攻击者触达。',
    impact: '未认证攻击者可远程完全控制目标主机，风险覆盖所有未打 2024 年 8 月补丁且启用 IPv6 的 Windows 系统。',
    fix: '安装 2024 年 8 月累积安全更新（如 KB5041585 / KB5041580 等对应版本）；如业务允许，可在不需要 IPv6 的网段临时禁用 IPv6 或在边界过滤异常的 IPv6 分片与路由头数据包。' },

  /* ===== Windows Server ===== */
  { id: 'kb-08', cve: 'CVE-2020-1472', title: 'Zerologon Netlogon 权限提升（域控场景）', severity: 'critical', cvss: 10.0, access: 'remote', component: 'Netlogon 远程协议（域控制器角色）', os: ['win-server-2012r2', 'win-server-2016', 'win-server-2019'],
    summary: 'Netlogon 加密认证存在缺陷，未经认证攻击者可在域控场景重置计算机账户口令。',
    desc: '域控制器上的 Netlogon 服务在使用 AES-CFB8 加密认证时存在随机数处理缺陷。未经认证的攻击者只需能访问域控的 Netlogon 远程协议（通常经 445/135/TCP），即可将域控计算机账户口令重置为空，进而导出域内凭据并完全接管 Active Directory。',
    impact: '仅当节点承担域控制器（AD DS）角色时适用；成功利用可导致整个域被完全接管，影响所有加入域的服务器与终端。',
    fix: '安装 2020 年 8 月及后续累积更新（KB4571703 / KB4571694 / KB4577015 等），并启用 Netlogon 安全 RPC 强制模式；确认域控未暴露于不可信网络，审计并轮换 krbtgt 及计算机账户口令。' },
  { id: 'kb-09', cve: 'CVE-2020-1350', title: 'SIGRed Windows DNS Server 蠕虫级远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'DNS Server 角色', os: ['win-server-2012r2', 'win-server-2016', 'win-server-2019'],
    summary: 'DNS Server 处理特制查询时存在整数溢出，可触发蠕虫式远程代码执行。',
    desc: 'Windows DNS Server 在解析特制 DNS 响应/查询时存在整数溢出缺陷。未认证远程攻击者可通过向 DNS Server 角色发送构造的 DNS 数据包，触发内核级远程代码执行；该漏洞可被蠕虫化利用。',
    impact: '仅当节点启用 DNS Server 角色时适用；攻击者可完全控制 DNS 服务器并快速扩散至其他未修复的 DNS 节点。',
    fix: '安装 2020 年 7 月补丁（KB4565503 等对应系统版本）；无法立即重启时可按官方公告临时修改注册表 TcpReceivePacketSize 并调整 MaxSize（需重启 DNS 服务），同时限制 53/TCP 来源。' },
  { id: 'kb-10', cve: 'CVE-2021-36942', title: 'PetitPotam Windows LSA 欺骗 / NTLM 中继', severity: 'high', cvss: 7.5, access: 'adjacent', component: 'LSARPC / EFSRPC', os: ['win-server-2016', 'win-server-2019', 'win-server-2022'],
    summary: 'LSARPC 接口可被用于强制目标主机发起 NTLM 认证，配合中继接管域控账户。',
    desc: 'Windows LSA 服务的 EFSRPC 接口存在认证弱点，攻击者可强制目标主机向攻击者控制的服务器发起 NTLM 认证（PetitPotam）。配合 NTLM 中继与 AD CS 证书服务，可获取域控计算机账户凭据，进而完全接管域。',
    impact: '在未启用 SMB/LDAP 签名的域环境中，攻击者可由邻近位置升级为域管理员权限，影响全部域内资产。',
    fix: '安装 2021 年 8 月及后续累积更新（KB5005413 等）；在域控上启用 LDAP 签名与 LDAP 通道绑定、SMB 签名，禁用 NTLM 或实施 EPA，并重点排查 AD CS 证书模板是否允许客户端可控的 SAN。' },

  /* ===== Linux 通用 ===== */
  { id: 'kb-11', cve: 'CVE-2021-4034', title: 'PwnKit pkexec 本地权限提升', severity: 'high', cvss: 7.8, access: 'local', component: 'polkit · pkexec', os: ['ubuntu-18.04', 'ubuntu-20.04', 'centos-7', 'debian-11', 'rhel-8', 'rhel-9', 'rocky-9', 'alma-9', 'kali-2024', 'opensuse-15', 'deepin-20', 'uos-20', 'kylin-v10'],
    summary: 'pkexec 参数解析错误，普通用户可在默认配置下获得 root 权限。',
    desc: 'polkit 的 pkexec 程序在处理 argc 与 argv 时存在越界读写缺陷（PwnKit）。本地攻击者可通过构造环境变量与参数，使 pkexec 重新加载调用者控制的环境变量，以 root 身份加载恶意共享库并执行任意代码。',
    impact: '获得任意低权限 Shell 的攻击者可稳定提升至 root，进而读取系统凭据、安装后门并长期控制主机。',
    fix: '升级 polkit / pkexec 至发行版修复版本（如 Ubuntu 0.105-26ubuntu1.2、CentOS 7 polkit-0.112-26.el7_9.1 等）；无法立即更新时移除 pkexec 的 SUID 位（chmod 0755 /usr/bin/pkexec）并监测可疑的 GCONV_PATH 利用行为。' },
  { id: 'kb-12', cve: 'CVE-2021-3156', title: 'Baron Samedit Sudo 堆溢出本地权限提升', severity: 'high', cvss: 7.8, access: 'local', component: 'sudo', os: ['ubuntu-18.04', 'ubuntu-20.04', 'centos-7', 'rhel-8', 'uos-20'],
    summary: 'sudo 参数解析存在堆缓冲区溢出，普通用户可稳定提权到 root。',
    desc: 'sudo 在解析命令行参数时，对尾部反斜杠的处理存在堆缓冲区溢出缺陷（Baron Samedit）。即使攻击者不在 sudoers 文件中，只要拥有本地普通账号，即可通过 sudoedit -s 配合构造参数触发溢出并获取 root 权限。',
    impact: '本地普通用户可提升为 root，覆盖所有使用受影响 sudo 版本的 Linux 主机，是被广泛利用的初始立足后提权路径。',
    fix: '升级 sudo 至 1.9.5p2 及以上（如 Ubuntu 1.8.21p2-3ubuntu1.4、CentOS 7 sudo-1.8.23-10.el7_9.1 等）；通过包管理器完成更新后执行 sudo --version 核验版本。' },
  { id: 'kb-13', cve: 'CVE-2021-3493', title: 'OverlayFS 本地权限提升（Ubuntu 内核）', severity: 'high', cvss: 7.8, access: 'local', component: 'Linux 内核 · OverlayFS', os: ['ubuntu-20.04'],
    summary: 'Ubuntu 内核 OverlayFS 未正确校验文件能力，普通用户可提权至 root。',
    desc: 'Ubuntu 内核中的 OverlayFS 实现存在权限校验缺陷，未正确限制 user namespace 中 overlay 文件的 capabilities（CVE-2021-3493）。本地攻击者可在用户命名空间内构造具备文件能力的文件并复制到宿主机可执行路径，从而提升为 root。',
    impact: '本地普通用户可稳定获得 root 权限，对多租户主机及共享服务器威胁较大。',
    fix: '安装 Ubuntu 内核安全更新（linux-image 对应版本，2021 年 4 月及之后）；无法立即更新时可通过 sysctl 禁用非特权用户命名空间（kernel.unprivileged_userns_clone=0）并限制容器/沙箱运行账号。' },
  { id: 'kb-14', cve: 'CVE-2023-2640 / CVE-2023-32629', title: 'GameOver(lay) OverlayFS 本地权限提升', severity: 'high', cvss: 7.8, access: 'local', component: 'Linux 内核 · OverlayFS（Ubuntu 定制补丁）', os: ['ubuntu-22.04'],
    summary: 'Ubuntu 定制 OverlayFS 补丁存在权限缺陷，普通用户可提权至 root。',
    desc: 'Ubuntu 对 OverlayFS 的定制补丁引入了权限校验缺陷（CVE-2023-2640、CVE-2023-32629，合称 GameOver(lay)）。本地普通用户可在挂载 overlay 文件系统时设置特权扩展属性，将文件能力写入宿主机文件，从而以 root 权限执行代码。',
    impact: '本地普通用户可提升为 root，对启用用户命名空间或多租户容器负载的 Ubuntu 主机影响明显。',
    fix: '安装 2023 年 7 月 Ubuntu 内核安全更新并重启；无法立即重启时通过 sysctl 禁用非特权用户命名空间（kernel.unprivileged_userns_clone=0），排查系统日志中的 overlay 挂载异常。' },
  { id: 'kb-15', cve: 'CVE-2024-6387', title: 'regreSSHion OpenSSH 信号处理竞态远程代码执行', severity: 'high', cvss: 8.1, access: 'remote', component: 'OpenSSH sshd', os: ['ubuntu-22.04', 'ubuntu-24.04', 'rhel-9', 'rocky-9', 'alma-9', 'fedora-38', 'fedora-39', 'fedora-40', 'arch', 'kali-2024', 'opensuse-15', 'mint-22'],
    summary: 'sshd 信号处理存在竞态条件，未认证攻击者可能远程执行 root 代码。',
    desc: 'OpenSSH 8.5p1 至 9.7p1（glibc Linux）的 sshd 在 SIGALRM 处理中存在竞态条件（CVE-2024-6387）。未认证远程攻击者可在登录超时阶段反复发送特制连接并触发信号处理，进而以 root 身份在目标主机执行任意代码；利用需要较长时间与多次尝试。',
    impact: '未认证远程攻击者可在暴露 22/TCP 的主机上获得 root 权限，对公网可访问的 Ubuntu 22.04 / 24.04 主机威胁较高。',
    fix: '升级 openssh-server 至发行版修复版本（如 Ubuntu 22.04 的 1:8.9p1-3ubuntu0.10、24.04 的 1:9.6p1-3ubuntu13.3 及之后）；无法立即更新时可设置 LoginGraceTime 0（需评估资源耗尽风险），并在边界限制 22/TCP 来源。' },
  { id: 'kb-16', cve: 'CVE-2024-48990', title: 'needrestart 本地权限提升', severity: 'high', cvss: 7.8, access: 'local', component: 'needrestart', os: ['ubuntu-22.04', 'ubuntu-24.04', 'debian-11'],
    summary: 'needrestart 检测 Python 模块时未清理导入路径，本地用户可劫持解释器提权。',
    desc: 'needrestart 在自动检测需要重启的服务时，会以 root 权限运行 Python 并导入模块，但未正确清理 PYTHONPATH / 当前目录等导入路径（CVE-2024-48990）。本地普通用户可在共享目录放置恶意 Python 模块，在管理员触发服务重启扫描时以 root 身份执行代码。',
    impact: '本地普通用户可借助管理员正常的运维操作提升至 root，常见于运维频繁使用 needrestart 的 Ubuntu / Debian 主机。',
    fix: '升级 needrestart 至发行版修复版本（如 Ubuntu 3.6-0ubuntu0.24.04.1、22.04 的 3.5-0ubuntu0.22.04.2 等）；升级前限制低权限用户对共享目录的写入并监控可疑的 Python 模块文件。' },
  { id: 'kb-17', cve: 'CVE-2014-6271', title: 'Shellshock Bash 环境变量命令注入', severity: 'critical', cvss: 9.8, access: 'remote', component: 'GNU Bash', os: ['centos-7'],
    summary: 'Bash 处理函数环境变量时存在注入，CGI 等场景可被未认证远程利用。',
    desc: 'CentOS 7 默认 Bash 4.2 在处理环境变量中的函数定义时，会在函数定义结束后继续执行附加命令（Shellshock，CVE-2014-6271）。当 Web 服务器通过 CGI、mod_cgi 或受影响服务将请求头写入环境变量并调用 Bash 时，未认证攻击者可远程执行任意命令。',
    impact: '暴露 CGI 或调用 Bash 的旧业务可被未认证远程完全控制，攻击者可获取系统权限并横向移动。',
    fix: '升级 bash 至 bash-4.2.45-5.el7_0.4 及之后的修复版本（含后续 CVE-2014-7169 修复）；检查并下线不再使用的 CGI 接口，限制 Web 进程权限并排查异常进程与出站连接。' },
  { id: 'kb-18', cve: 'CVE-2014-0160', title: 'Heartbleed OpenSSL 心跳扩展内存泄露', severity: 'high', cvss: 7.5, access: 'remote', component: 'OpenSSL 1.0.1', os: ['centos-7'],
    summary: 'TLS 心跳扩展缺少长度校验，可远程读取进程内存中的密钥与凭据。',
    desc: 'CentOS 7 早期 OpenSSL 1.0.1e 在实现 TLS/DTLS 心跳扩展时未校验请求长度（Heartbleed，CVE-2014-0160）。攻击者可通过构造超长心跳请求，使服务器返回最多 64 KB 的相邻内存内容，从而泄露会话密钥、凭据、Cookie 等敏感信息。',
    impact: '暴露 TLS 服务的旧系统可被读取私钥与用户会话数据，直接破坏传输加密与身份认证体系的可靠性。',
    fix: '升级 openssl 至 1.0.1e-16.el7_0.1 及之后的修复版本；轮换已泄露风险范围内的 TLS 证书私钥、用户口令与 API 密钥；在边界启用 TLS 版本与加密套件审计。' },
  { id: 'kb-19', cve: 'CVE-2022-0847', title: 'Dirty Pipe 管道缓冲区本地权限提升', severity: 'high', cvss: 7.8, access: 'local', component: 'Linux 内核 · pipe / splice', os: ['debian-11', 'ubuntu-22.04', 'openeuler-22.03'],
    summary: '内核管道缓冲区标志初始化缺陷，可覆写只读文件实现提权。',
    desc: 'Linux 内核 5.8 至 5.16.11（含 Debian 11 的 5.10 内核）在合并 splice 与 pipe 缓冲区时未正确初始化 PIPE_BUF_FLAG_CAN_MERGE 标志（Dirty Pipe，CVE-2022-0847）。本地攻击者可借此覆写只读文件（如 /etc/passwd 或 SUID 程序）中的内容，从而提升为 root。',
    impact: '本地普通用户可稳定获得 root 权限，且利用不需要内核竞争条件，可靠性高。',
    fix: '安装 Debian 11 2022 年 3 月及之后的内核安全更新（linux 5.10.106-1 及以上）并重启；无法立即重启时避免不可信本地用户登录，排查 SUID 程序与关键配置文件的完整性。' },
  { id: 'kb-20', cve: 'CVE-2021-44228', title: 'Apache Log4j2 JNDI 远程代码执行（Log4Shell）', severity: 'critical', cvss: 10.0, access: 'remote', component: 'Apache Log4j2 2.0-beta9 ~ 2.14.1（运行 Java 应用时适用）', os: ['ubuntu-18.04', 'ubuntu-20.04', 'ubuntu-22.04', 'ubuntu-24.04', 'centos-7', 'debian-11'],
    summary: '若节点上的 Java 应用使用受影响 Log4j2，远程输入可触发 JNDI 注入执行代码。',
    desc: '运行在该主机上的 Java 应用若使用 Log4j2 2.0-beta9 至 2.14.1，日志记录包含 ${jndi:...} 的用户可控输入时会触发 JNDI 远程类加载（Log4Shell）。未认证攻击者可通过请求头、表单字段等方式利用，在应用进程权限下执行任意代码。',
    impact: '若命中受影响组件，攻击者可远程控制应用服务器并进一步提权、窃取数据或横向移动；该条目仅在节点运行 Java 应用时成立，请先核验组件清单。',
    fix: '升级 Log4j2 至 2.17.1 及以上（Java 8 至少 2.17.1）；无法立即升级时移除 JndiLookup 类、设置 log4j2.formatMsgNoLookups=true，并阻断应用服务器对不可信 LDAP/RMI 端点的出站访问。' },

  /* ===== 网关 / 路由系统 ===== */
  { id: 'kb-21', cve: 'CVE-2020-7982', title: 'OpenWrt opkg 包管理器中间人劫持', severity: 'high', cvss: 8.8, access: 'adjacent', component: 'opkg 包管理器', os: ['openwrt-19.07'],
    summary: 'opkg 下载索引与安装包时校验不足，中间人可投递恶意包实现代码执行。',
    desc: 'OpenWrt 19.07 / 18.06 等历史分支中的 opkg 包管理器在下载软件源索引与安装包时未充分校验完整性与签名。处于网络路径上的攻击者可通过中间人或伪造软件源注入恶意软件包，在用户执行 opkg update / install 时以 root 权限执行任意代码。',
    impact: '网关或 AP 被植入后门后可被用于监听内网流量、劫持 DNS 或作为进入内网的跳板。',
    fix: '将 OpenWrt 升级至受支持的 23.05 及以上版本，或应用官方 2020 年 opkg 安全补丁；仅使用 HTTPS 软件源并启用镜像签名校验，禁止从不可信网络执行 opkg 安装操作。' },
  { id: 'kb-22', cve: 'CVE-2023-42326', title: 'pfSense WebGUI 命令注入', severity: 'high', cvss: 8.8, access: 'auth', component: 'pfSense WebGUI（GIF / GRE 接口编辑）', os: ['pfsense-2.7'],
    summary: '接口编辑页参数过滤不足，具备管理权限的攻击者可注入命令执行。',
    desc: 'pfSense CE 2.7.0 及更早版本的 WebGUI 在 GIF / GRE 接口编辑页面存在命令注入缺陷（CVE-2023-42326）。已登录且具有相应 WebGUI 权限的攻击者（或结合反射型 XSS 诱导管理员点击的攻击者）可在设备上以 root 权限执行任意系统命令。',
    impact: '防火墙 / 网关设备被完全控制后，攻击者可修改访问控制策略、截获或篡改内网流量，并以此为跳板进入受保护网段。',
    fix: '升级 pfSense CE 至 2.7.1 或更高版本；在升级前限制 WebGUI 仅允许运维网段访问、启用 MFA，并检查管理员账号与近期配置变更日志。' },
  { id: 'kb-23', cve: 'CVE-2023-48123', title: 'pfSense packet_capture 远程命令执行', severity: 'high', cvss: 8.8, access: 'auth', component: 'pfSense WebGUI（packet_capture.php）', os: ['pfsense-2.7'],
    summary: '抓包页面处理构造请求时可执行任意代码，需已认证访问 WebGUI。',
    desc: 'pfSense CE 2.7.0 及 pfSense Plus 23.05.1 及之前版本的 packet_capture.php 在处理构造请求时存在命令注入缺陷（CVE-2023-48123）。已认证并具备抓包页面访问权限的攻击者可执行任意系统命令。',
    impact: '已获得低权限 WebGUI 账号或会话的攻击者可提升为设备 root 权限，进而控制整个边界网关。',
    fix: '升级 pfSense CE 至 2.7.1 或更高版本；为 WebGUI 启用强口令与 MFA，避免向非管理员开放抓包等诊断权限，并审计近期登录与操作日志。' },
  { id: 'kb-24', cve: 'CVE-2023-42325 / CVE-2023-42327', title: 'pfSense WebGUI 反射型跨站脚本（XSS）', severity: 'medium', cvss: 5.4, access: 'auth', component: 'pfSense WebGUI（日志 / 服务提供商页面）', os: ['pfsense-2.7'],
    summary: '两个 WebGUI 页面未正确编码参数，可诱导管理员触发 XSS 并配合命令注入提权。',
    desc: 'pfSense CE 2.7.0 的 status_logs_filter_dynamic.php（CVE-2023-42325）与 getserviceproviders.php（CVE-2023-42327）存在反射型 XSS。攻击者可构造恶意链接诱导已登录管理员点击，在管理会话中执行脚本，并常与命令注入漏洞组合利用。',
    impact: '管理员会话可被劫持，进而修改防火墙规则、读取配置或触发进一步的命令执行，导致边界防护失效。',
    fix: '升级 pfSense CE 至 2.7.1 或更高版本；升级前避免点击不明链接访问管理界面，限制 WebGUI 来源并启用 MFA。' },
  { id: 'kb-25', cve: 'CVE-2018-14847', title: 'MikroTik RouterOS Winbox 认证绕过与任意文件读取', severity: 'critical', cvss: 9.8, access: 'remote', component: 'Winbox / RouterOS 6.29 ~ 6.42', os: ['routeros-6'],
    summary: 'Winbox 协议处理缺陷，未认证攻击者可读取任意文件并获取管理员凭据。',
    desc: 'MikroTik RouterOS 6.29 至 6.42 的 Winbox 服务（8291/TCP）存在目录遍历与认证绕过缺陷（CVE-2018-14847）。未认证远程攻击者可直接读取设备上的任意文件，包括保存管理员口令的 user.dat 文件，并可进一步获得路由器完全控制权。',
    impact: '攻击者可获取网关管理员凭据、修改路由与 NAT 策略、监听或劫持内网流量，曾被大规模用于植入挖矿与代理后门。',
    fix: '升级 RouterOS 至 6.43 及以上版本（建议使用受支持的 7.x 版本）；禁用 Winbox 公网访问，仅允许管理网段访问 8291/8728 端口，并轮换全部管理员口令、检查计划任务与脚本是否被植入后门。' },
  { id: 'kb-26', cve: 'CVE-2023-20198', title: 'Cisco IOS XE Web UI 未授权权限提升', severity: 'critical', cvss: 10.0, access: 'remote', component: 'IOS XE HTTP(S) Web UI', os: ['iosxe-17'],
    summary: 'Web UI 存在未授权访问缺陷，攻击者可创建本地特权账号并植入后门。',
    desc: '启用 HTTP(S) Web UI 的 Cisco IOS XE 设备存在未授权访问与权限提升缺陷（CVE-2023-20198）。未认证远程攻击者可通过构造请求创建本地特权账号（Level 15），并借助后续命令注入条目（CVE-2023-20273）在设备上植入持久化后门。',
    impact: '路由、交换或无线控制器被完全接管后，攻击者可修改路由、监控流量、部署持久化脚本并进入内网。',
    fix: '安装 Cisco 2023 年 10 月发布的 IOS XE 修复版本；临时缓解为在所有面向公网或不可信网段的接口禁用 HTTP(S) Server（no ip http server / no ip http secure-server），限制管理面访问，并核查是否存在异常本地账号、Tcl 脚本与异常 HTTP 请求日志。' },
  { id: 'kb-27', cve: 'CVE-2023-20273', title: 'Cisco IOS XE Web UI 命令注入（组合利用）', severity: 'high', cvss: 7.2, access: 'auth', component: 'IOS XE Web UI', os: ['iosxe-17'],
    summary: 'Web UI 处理请求存在命令注入，常与 CVE-2023-20198 组合写入持久化配置。',
    desc: 'Cisco IOS XE Web UI 在处理特定请求时存在命令注入缺陷（CVE-2023-20273）。攻击者通常在利用 CVE-2023-20198 创建特权账号后，通过该缺陷向设备的运行配置写入恶意命令行，实现持久化控制。',
    impact: '设备配置被篡改且可持久化，攻击者在重启后仍可保持对网络设备的控制。',
    fix: '安装 Cisco 修复版本；禁用不必要的 HTTP(S) Web UI，限制管理网段，检查 running-config 是否存在异常 Tcl / EEM 脚本或未知本地账号，并在修复后重新加载配置。' },

  /* ===== 安全网关 / 防火墙 ===== */
  { id: 'kb-28', cve: 'CVE-2022-40684', title: 'Fortinet FortiOS 认证绕过 / 权限提升', severity: 'critical', cvss: 9.8, access: 'remote', component: 'FortiOS 管理界面（HTTPS admin）', os: ['fortios-7.0'],
    summary: '管理界面认证绕过，未认证攻击者可修改管理员口令或写入 SSH 公钥。',
    desc: 'FortiOS 7.0 / 7.2 早期版本的管理界面（HTTPS admin）在解析特定 HTTP 请求头时存在认证绕过缺陷（CVE-2022-40684）。未认证远程攻击者可通过构造请求以管理员身份登录，修改管理员口令或写入 SSH 公钥，进一步执行任意系统命令。',
    impact: '防火墙 / SSL-VPN 网关可被未认证接管，导致边界防护完全失效并成为进入内网的跳板。',
    fix: '升级 FortiOS 至官方修复版本（7.0.7 / 7.2.2 及以上）；临时缓解为禁用管理界面的 HTTP/HTTPS 管理访问（改由受控管理网段或本地控制台管理），轮换管理员口令与 SSH 密钥并审计配置与日志。' },
  { id: 'kb-29', cve: 'CVE-2022-42475', title: 'FortiOS SSL-VPN 堆溢出远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'FortiOS SSL-VPN', os: ['fortios-7.0'],
    summary: 'SSL-VPN 处理特制请求存在堆溢出，未认证攻击者可远程执行代码。',
    desc: 'FortiOS 7.0 / 7.2 早期版本的 SSL-VPN 服务在处理构造的 HTTP 请求时存在堆溢出缺陷（CVE-2022-42475）。未认证远程攻击者可通过 SSL-VPN 入口发送特制请求，在设备上实现远程代码执行并植入后门。',
    impact: '启用 SSL-VPN 的防火墙可被未认证远程完全控制，攻击者可直接访问内网并窃取凭据。',
    fix: '升级 FortiOS 至官方修复版本（7.0.9 / 7.2.3 及以上）；如暂无法升级可禁用 SSL-VPN 或限制其来源 IP，排查设备上的异常文件、进程与管理员账号。' },
  { id: 'kb-30', cve: 'CVE-2024-3400', title: 'PAN-OS GlobalProtect 命令注入', severity: 'critical', cvss: 10.0, access: 'remote', component: 'PAN-OS GlobalProtect 门户 / 网关', os: ['panos-10.2'],
    summary: 'GlobalProtect 处理构造请求时存在命令注入，未认证攻击者可执行 root 代码。',
    desc: 'PAN-OS 10.2 / 11.0 / 11.1 在启用 GlobalProtect 门户或网关功能时，处理特定构造请求存在任意命令注入缺陷（CVE-2024-3400）。未认证远程攻击者可在设备上以 root 权限执行任意代码，并已被观察到定向利用。',
    impact: '仅当节点启用 GlobalProtect 门户或网关功能时适用；设备被完全控制后边界策略、VPN 凭据与内网访问均面临失陷风险。',
    fix: '升级 PAN-OS 至官方热修复版本（10.2.9-h1、11.0.4-h1、11.1.2-h3 及以上）；临时缓解为启用威胁防御签名（Threat ID 95187/95188）并限制 GlobalProtect 接口来源，排查设备配置中的异常命令与文件。' },
  { id: 'kb-31', cve: 'CVE-2020-5902', title: 'F5 BIG-IP TM UI 远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'BIG-IP TM UI 管理界面', os: ['bigip-16'],
    summary: 'TM UI 管理界面路径处理存在缺陷，未认证攻击者可执行任意命令。',
    desc: 'BIG-IP 15.x / 16.x 等未打 2020 年 7 月补丁的版本中，TM UI 管理界面（443/TCP）对请求路径校验不严（CVE-2020-5902）。未认证远程攻击者可访问未授权接口并执行任意系统命令，读取或修改设备配置。',
    impact: '暴露管理界面的 BIG-IP 可被完全控制，攻击者可窃取流量会话、修改虚拟服务与应用交付策略，进而进入内网。',
    fix: '升级 BIG-IP 至 15.1.0.4 / 16.0.1 等官方修复版本；临时缓解为限制 TM UI 仅允许受控管理网段访问（含 /mgmt 与 /tmui 路径），并检查系统日志中的异常 TMSH 命令与配置变更。' },
  { id: 'kb-32', cve: 'CVE-2023-46747', title: 'F5 BIG-IP 配置工具认证绕过', severity: 'critical', cvss: 9.8, access: 'remote', component: 'BIG-IP Configuration Utility', os: ['bigip-16'],
    summary: '配置工具请求走私可绕过认证，未认证攻击者获得管理员权限并执行命令。',
    desc: 'BIG-IP 16.x / 17.x 等未打 2023 年 10 月补丁的版本中，Configuration Utility 存在请求走私与认证绕过缺陷（CVE-2023-46747）。未认证远程攻击者可在管理界面获得管理员权限并执行任意系统命令。',
    impact: '设备管理面被接管，攻击者可修改应用交付与 WAF 策略、窃取 TLS 流量并植入持久化访问。',
    fix: '升级至 17.1.0、16.1.2.2、15.1.8.1 等官方修复版本；临时缓解为限制管理界面来源，应用官方提供的 iControl REST 临时缓解脚本，并审计管理员账号与配置变更。' },

  /* ===== 虚拟化平台 ===== */
  { id: 'kb-33', cve: 'CVE-2021-22005', title: 'VMware vCenter Server 分析接口任意文件上传', severity: 'critical', cvss: 9.8, access: 'remote', component: 'vCenter Server Analytics（443/TCP）', os: ['vcenter-7.0'],
    summary: 'vCenter 分析服务接口校验不足，未认证攻击者可上传文件并执行代码。',
    desc: 'VMware vCenter Server 6.7 / 7.0 的 Analytics 服务在 443/TCP 上暴露的接口存在任意文件上传缺陷（CVE-2021-22005）。未认证远程攻击者可通过构造请求上传恶意文件并在 vCenter 上执行代码，从而控制虚拟化管理平面。',
    impact: 'vCenter 被控制等同于管理大量虚拟机的最高权限，攻击者可导出凭据、克隆虚拟机、篡改模板并横向进入业务网络。',
    fix: '升级至 vCenter Server 7.0 Update 2c 或更高版本，并应用 VMSA-2021-0020 全部修复；临时缓解为限制 vCenter 管理端口仅允许受控网段访问，并排查 analytics 日志中的异常上传请求。' },
  { id: 'kb-34', cve: 'CVE-2021-21985', title: 'VMware vSphere Client 插件远程代码执行', severity: 'critical', cvss: 9.8, access: 'remote', component: 'vSphere Client · vSAN Health Check 插件', os: ['vcenter-7.0'],
    summary: 'vSphere Client 插件输入校验不足，未认证攻击者可远程执行代码。',
    desc: 'VMware vCenter Server 的 vSphere Client 中默认启用的 vSAN Health Check 插件存在输入校验缺陷（CVE-2021-21985）。未认证远程攻击者可通过 443/TCP 向 vSphere Client 发送特制请求，从而在 vCenter 上执行任意代码。',
    impact: '未认证攻击者可完全控制 vCenter，进而操作全部受管 ESXi 主机与虚拟机。',
    fix: '升级至 vCenter Server 7.0 Update 2b 及之后版本；无法立即升级时禁用不需要的 vROPS / vSAN Health Check 等插件，限制 vSphere Client 来源并核对 VMware 官方缓解指引。' },
  { id: 'kb-35', cve: 'CVE-2021-21974', title: 'VMware ESXi OpenSLP 堆溢出远程代码执行', severity: 'high', cvss: 8.8, access: 'adjacent', component: 'ESXi · OpenSLP 服务（427/UDP/TCP）', os: ['esxi-7.0'],
    summary: 'OpenSLP 处理特制请求存在堆溢出，邻近网段攻击者可执行代码。',
    desc: 'VMware ESXi 7.0 早期版本的 OpenSLP 服务（427 端口）存在堆溢出缺陷（CVE-2021-21974）。与 ESXi 处于同一网段或可路由触达 427 端口的攻击者可发送特制请求，在宿主机上执行任意代码；该漏洞曾被用于部署勒索软件。',
    impact: '虚拟化宿主机被控制后，其上运行的虚拟机与存储数据面临中断、泄露或加密风险。',
    fix: '升级 ESXi 至 ESXi 7.0 Update 1c（build 17325551）及以上版本；无法立即升级时禁用 OpenSLP 服务（/etc/init.d/slpd stop 并 chkconfig slpd off）并限制 427 端口访问，检查宿主机是否存在异常 vpxa 权限设置与新增用户。' },

  /* ===== 移动终端 ===== */
  { id: 'kb-36', cve: 'CVE-2023-45866', title: 'Android 蓝牙 HID 配对绕过按键注入', severity: 'high', cvss: 8.8, access: 'adjacent', component: 'Android Bluetooth HID 主机', os: ['android-13', 'android-12', 'android-14'],
    summary: '蓝牙启用且邻近终端可绕过配对，向 Android 设备注入按键操作。',
    desc: 'Android 13 及更早版本（未打 2023 年 12 月安全补丁）在蓝牙 HID 主机连接处理上存在认证绕过缺陷（CVE-2023-45866）。处于蓝牙覆盖范围内、未配对且未认证的攻击者可伪造蓝牙键盘，向目标设备注入按键操作，从而打开浏览器执行进一步操作。',
    impact: '在设备蓝牙开启且靠近攻击者时，攻击者可远程输入命令、安装应用或诱骗用户授权，威胁移动办公终端安全。',
    fix: '安装 2023 年 12 月及之后的 Android 安全补丁；不需要时关闭蓝牙或关闭蓝牙可发现性，避免在人员密集区域长时间开启蓝牙，并检查是否出现未知蓝牙配对记录。' },
  { id: 'kb-37', cve: 'CVE-2023-28205 / CVE-2023-28206', title: 'iOS WebKit 释放后使用与类型混淆（零点击 Web 链）', severity: 'high', cvss: 8.8, access: 'auth', component: 'iOS WebKit / Safari', os: ['ios-16'],
    summary: '特制网页可触发 WebKit 内存破坏，在 iOS 16.4.1 之前版本执行任意代码。',
    desc: 'Apple iOS 16.4.1 之前的 WebKit 引擎存在释放后使用（CVE-2023-28205）与类型混淆（CVE-2023-28206）缺陷，已被观察到在野利用。攻击者诱导用户访问特制恶意网页后，可在目标设备上执行任意代码并获取较高权限。',
    impact: '移动终端可被远程控制、窃取短信与凭据、定位或监听，对移动办公的 iPhone / iPad 影响明显。',
    fix: '升级至 iOS / iPadOS 16.4.1 或更高版本，并开启自动更新；对高敏感人员可启用锁定模式（Lockdown Mode），并避免点击来源不明的链接。' },
  /* ===== 扩展 Linux 发行版（历史基线） ===== */
  { id: 'kb-38', cve: 'CVE-2023-4911', title: 'Looney Tunables glibc ld.so 缓冲区溢出本地提权', severity: 'high', cvss: 7.8, access: 'local', component: 'glibc · ld.so（GLIBC_TUNABLES）', os: ['ubuntu-22.04', 'debian-12', 'fedora-38', 'rhel-9', 'rocky-9', 'alma-9'],
    summary: 'glibc 动态链接器解析 GLIBC_TUNABLES 时存在缓冲区溢出，可提升为 root。',
    desc: 'GNU C 库动态链接器 ld.so 在处理 GLIBC_TUNABLES 环境变量时存在缓冲区溢出缺陷（影响 glibc 2.34 ~ 2.38 的若干历史基线，如 Fedora 37/38、Ubuntu 22.04/23.04、Debian 12 等）。本地攻击者可构造超长环境变量覆盖栈数据，在 setuid 程序加载阶段执行任意代码并获取 root 权限。',
    impact: '获得本地低权限账号的攻击者可稳定提升至 root，接管主机并读取凭据、修改安全配置。',
    fix: '将 glibc 更新至发行版修复版本（如 Debian 2.36-9+deb12u3、Ubuntu glibc 2.35-0ubuntu3.4 等）并重启相关服务或主机；无法立即更新时可通过受限本地登录降低暴露面。' },
  { id: 'kb-39', cve: 'CVE-2024-1086', title: 'Linux 内核 nf_tables 释放后重用本地提权', severity: 'high', cvss: 7.8, access: 'local', component: 'Linux 内核 · netfilter nf_tables', os: ['ubuntu-22.04', 'debian-12', 'fedora-39', 'alpine-3.20'],
    summary: 'nf_tables 判决初始化存在双重释放 / 释放后重用，本地用户可提升为 root。',
    desc: 'Linux 内核 netfilter nf_tables 组件在 nft_verdict_init 中处理判决钩子时存在释放后重用 / 双重释放缺陷，影响 5.14 ~ 6.6 内核基线（修复于 6.8，部分发行版通过稳定分支回移补丁）。本地攻击者可借助非特权用户命名空间触发该缺陷，在内核上下文执行代码并获取 root。',
    impact: '本地低权限用户可提升为 root，进一步关闭安全模块、安装持久化组件或横向移动。',
    fix: '更新发行版内核至包含修复的版本（如 6.8 或发行版安全内核）并重启；临时缓解可禁用非特权用户命名空间（kernel.unprivileged_userns_clone=0 / user.max_user_namespaces=0），并限制本地登录权限。' },

  /* ===== macOS ===== */
  { id: 'kb-40', cve: 'CVE-2022-22620', title: 'Safari WebKit 释放后使用（Monterey 12.2.1 之前）', severity: 'high', cvss: 8.8, access: 'auth', component: 'Safari · WebKit', os: ['macos-12'],
    summary: '访问特制网页可能触发 WebKit 释放后使用缺陷并执行任意代码。',
    desc: 'macOS Monterey 12.2.1 之前版本的 WebKit 在处理恶意构造的网页内容时存在释放后使用缺陷。攻击者可通过诱导用户使用 Safari 打开特制网页，在当前用户上下文执行任意代码；漏洞在野存在被利用记录。',
    impact: '用户仅浏览特制网页即可导致账号权限下的任意代码执行、浏览器数据与本地凭据泄露。',
    fix: '升级至 macOS Monterey 12.2.1 或更新版本；无法升级时避免使用旧版 Safari 访问不可信链接，并保持系统自动安全更新开启。' },
  { id: 'kb-41', cve: 'CVE-2023-28205', title: 'Safari WebKit 释放后使用（Ventura 13.3.1 之前）', severity: 'high', cvss: 8.8, access: 'auth', component: 'Safari · WebKit', os: ['macos-13'],
    summary: 'Safari 处理特制网页时存在 WebKit 释放后使用，可在用户上下文执行代码。',
    desc: 'macOS Ventura 13.3.1 之前版本的 WebKit 在处理特制网页内容时存在释放后使用缺陷。攻击者通过诱导用户访问恶意网页即可在当前用户上下文执行任意代码，Apple 已确认该漏洞在野被积极利用。',
    impact: '浏览器访问即可能失陷，导致本地文件、Cookie、凭据泄露并向内网进一步横向移动。',
    fix: '升级至 macOS Ventura 13.3.1 或更高版本（同时更新 Safari）；企业环境应优先为可访问互联网的 Mac 强制补丁，并开启 Gatekeeper 与系统完整性保护（SIP）。' },
  { id: 'kb-42', cve: 'CVE-2024-23222', title: 'WebKit 类型混淆（Sonoma 14.3 / iOS 17.3 之前）', severity: 'high', cvss: 8.8, access: 'auth', component: 'Safari / WebKit', os: ['macos-14', 'ios-17'],
    summary: '特制网页可触发 WebKit 类型混淆，导致在用户上下文执行任意代码。',
    desc: 'macOS Sonoma 14.3、iOS 17.3 及 iPadOS 17.3 之前版本的 WebKit 在处理特制网页内容时存在类型混淆缺陷。攻击者诱导用户打开恶意网页后，可在浏览器进程上下文执行任意代码；Apple 已确认存在在野利用。',
    impact: '用户访问恶意网页即可导致终端被控制，可能泄露浏览记录、会话 Cookie 与本地敏感文件。',
    fix: '将 macOS 升级至 14.3+（或对应 Monterey/Ventura 安全更新）、iOS/iPadOS 升级至 17.3+；开启自动更新，避免在未修复设备上访问来源不明链接。' },
  { id: 'kb-43', cve: 'CVE-2024-44308 / CVE-2024-44309', title: 'WebKit JavaScriptCore 与 Cookie 管理漏洞（Sequoia 15.1 之前）', severity: 'high', cvss: 8.8, access: 'auth', component: 'Safari · WebKit / JavaScriptCore', os: ['macos-15', 'ios-17'],
    summary: '特制网页可触发 JavaScriptCore 代码执行与跨站脚本，影响 Sequoia 15.1 之前版本。',
    desc: 'macOS Sequoia 15.1、iOS 18.1 及 iPadOS 18.1 之前版本（含 iOS 17.7.1 之前对应基线）的 WebKit 存在 JavaScriptCore 内存破坏与 Cookie 管理缺陷（CVE-2024-44308 / CVE-2024-44309）。攻击者可通过诱导访问特制网页在当前用户上下文执行任意代码或实施跨站脚本攻击。',
    impact: '恶意网页可能导致浏览器数据泄露、会话劫持与本地代码执行，影响可访问互联网的 Mac 与 iPhone/iPad。',
    fix: '更新 macOS 至 Sequoia 15.1+，iOS/iPadOS 更新至 18.1+（或 17.7.1+ 安全更新）；企业终端应启用自动更新与快速安全响应。' },

  /* ===== 容器平台 ===== */
  { id: 'kb-44', cve: 'CVE-2023-5528', title: 'Kubernetes Windows 节点 hostPath 存储插件提权', severity: 'high', cvss: 8.8, access: 'auth', component: 'kubelet · in-tree hostPath（Windows 节点）', os: ['k8s-1.27'],
    summary: '具备创建 Pod / PVC 权限的用户可在 Windows 节点上以 SYSTEM 权限执行命令。',
    desc: 'Kubernetes 树内存储插件在处理 hostPath 卷时对路径与参数校验不足。在包含 Windows 工作节点的集群中，拥有创建 Pod 和 PersistentVolumeClaim 权限的用户可以构造恶意卷挂载，在目标 Windows 节点上以 SYSTEM 权限执行任意命令，从而突破容器边界并控制宿主机。',
    impact: '集群内具备普通命名空间写入权限的账号可提升为 Windows 节点系统权限，窃取节点凭据、横向移动或篡改工作负载。',
    fix: '升级至包含修复的 Kubernetes 版本（1.28.4 / 1.27.8 / 1.26.13 及后续安全版本）；通过准入策略（Pod Security / OPA）禁止普通用户使用 hostPath 卷，收紧命名空间 RBAC，并避免在集群中混用不必要的 Windows 节点。' },
  { id: 'kb-45', cve: 'CVE-2023-2431', title: 'kubelet seccomp 配置本地策略绕过', severity: 'medium', cvss: 5.5, access: 'local', component: 'kubelet · seccomp profile', os: ['k8s-1.27'],
    summary: 'Pod 安全上下文中的 seccomp 配置可被绕过，导致容器内系统调用过滤失效。',
    desc: 'kubelet 在解析 Pod 安全上下文中的 seccomp 配置时存在校验缺陷，拥有在节点上创建 Pod 权限的用户可构造特殊配置，使容器的 seccomp 系统调用过滤未按预期生效。攻击者可借此在容器内执行原本被 seccomp 阻止的系统调用，降低容器隔离强度。',
    impact: '容器逃逸与内核攻击面增大，原本依赖 seccomp 缓解的本地提权或内核漏洞可能被重新利用。',
    fix: '升级至包含修复的 Kubernetes 版本；启用 Pod Security Admission 的 restricted 策略并限制普通用户创建特权 / 自定义安全上下文 Pod 的能力；配合 AppArmor / SELinux 与节点级运行时防护形成多层隔离。' },
  { id: 'kb-46', cve: 'CVE-2022-3172', title: 'Kubernetes 聚合 API Server 服务端请求伪造（SSRF）', severity: 'medium', cvss: 6.5, access: 'auth', component: 'kube-apiserver · APIService 聚合层', os: ['k8s-1.27'],
    summary: '可创建或修改 APIService 对象的用户可诱导 kube-apiserver 向内网任意地址发起请求。',
    desc: 'Kubernetes 聚合 API Server 在处理 APIService 配置时未对后端服务地址做充分限制。具备 APIService 写权限的用户可将聚合层指向任意地址，使 kube-apiserver 携带自身的客户端凭据向内网或控制面服务发起请求，造成服务端请求伪造（SSRF），并可能进一步访问本应隔离的管理接口。',
    impact: '攻击者可借控制面网络位置探测并访问内网服务，读取敏感接口响应，扩大横向移动面。',
    fix: '升级至包含修复的 Kubernetes 版本；严格限制 APIService、自定义资源定义等高权限对象的 RBAC 授权；在网络策略上限制 kube-apiserver 访问非必要地址，并审计聚合 API 配置变更。' },
  { id: 'kb-47', cve: 'CVE-2024-21626', title: 'runc 容器逃逸漏洞（Leaky Vessels）', severity: 'high', cvss: 8.6, access: 'auth', component: 'runc · 容器运行时', os: ['docker-24', 'podman-5', 'containerd-2', 'k8s-1.27'],
    summary: 'runc 处理工作目录文件描述符泄漏，恶意镜像可在启动阶段逃逸至宿主机文件系统。',
    desc: 'runc 在容器初始化过程中存在文件描述符泄漏缺陷，攻击者可通过特制容器镜像或 Dockerfile 让容器进程继承指向宿主机根文件系统的句柄。当容器被启动时，容器内进程可借此访问或写入宿主机文件，实现容器逃逸并获取宿主机权限；使用 runc 作为运行时的 Docker、containerd、Podman 与 Kubernetes 节点均在受影响范围内。',
    impact: '能够部署或诱导部署镜像的用户可突破容器隔离，读写宿主机文件、窃取节点凭据，甚至以宿主机权限执行命令。',
    fix: '升级 runc 至 1.1.12 及以上版本，并同步升级 Docker Engine（25.0.2+）、containerd（1.7.13+）等运行时；禁止普通用户使用特权容器与任意镜像启动能力，启用用户命名空间、seccomp/AppArmor 限制，并审计近期镜像与工作负载来源。' }
];
const KB_BY_CVE = new Map();
VULN_KB.forEach(v => KB_BY_CVE.set(String(v.cve).trim().toUpperCase(), v));

/* ---------- 查询与匹配辅助 ---------- */
function findOsProfile(id) { return OS_PROFILE_MAP[id] || null; }
function findPrivilege(id) { return PRIV_MAP[id] || PRIV_MAP.unknown; }
function osProfileCount(osId) { return VULN_KB.filter(v => v.os.includes(osId)).length; }
function inferOsId(text) {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return '';
  const checks = [
    [/kubernetes|\bk8s\b|kube-?adm|kubelet/, 'k8s-1.27'],
    [/containerd/, 'containerd-2'],
    [/\bpodman\b/, 'podman-5'],
    [/\bdocker\b|docker\s*engine|\bswarm\b/, 'docker-24'],
    [/windows\s*7|win\s*7|server\s*2008\s*r2/, 'win-7'],
    [/windows\s*10\s*1909|win\s*10\s*1909|1903|1909/, 'win-10-1909'],
    [/windows\s*server\s*2012\s*r2|winsrv\s*2012|server\s*2012/, 'win-server-2012r2'],
    [/windows\s*server\s*2016|winsrv\s*2016|server\s*2016/, 'win-server-2016'],
    [/windows\s*server\s*2019|winsrv\s*2019|server\s*2019/, 'win-server-2019'],
    [/windows\s*server\s*2022|winsrv\s*2022|server\s*2022/, 'win-server-2022'],
    [/windows\s*10|win\s*10/, 'win-10'],
    [/windows\s*11|win\s*11/, 'win-11'],
    [/ubuntu\s*18\.04/, 'ubuntu-18.04'],
    [/ubuntu\s*20\.04/, 'ubuntu-20.04'],
    [/ubuntu\s*22\.04/, 'ubuntu-22.04'],
    [/ubuntu\s*24\.04/, 'ubuntu-24.04'],
    [/centos\s*7|rhel\s*7/, 'centos-7'],
    [/rhel\s*9|red\s*hat.*9/, 'rhel-9'],
    [/rhel\s*8|red\s*hat.*8/, 'rhel-8'],
    [/rocky.*9|rocky\s*linux/, 'rocky-9'],
    [/alma.*9|almalinux/, 'alma-9'],
    [/fedora\s*40/, 'fedora-40'],
    [/fedora\s*39/, 'fedora-39'],
    [/fedora\s*38/, 'fedora-38'],
    [/debian\s*12|bookworm/, 'debian-12'],
    [/debian\s*11|bullseye/, 'debian-11'],
    [/alpine\s*3\.20|alpine/, 'alpine-3.20'],
    [/opensuse|leap\s*15/, 'opensuse-15'],
    [/linux\s*mint\s*22|mint\s*22/, 'mint-22'],
    [/deepin/, 'deepin-20'],
    [/openeuler/, 'openeuler-22.03'],
    [/\buos\b|统信/, 'uos-20'],
    [/kylin|银河麒麟|麒麟/, 'kylin-v10'],
    [/kali/, 'kali-2024'],
    [/arch\s*linux|archlinux/, 'arch'],
    [/macos\s*15|sequoia/, 'macos-15'],
    [/macos\s*14|sonoma/, 'macos-14'],
    [/macos\s*13|ventura/, 'macos-13'],
    [/macos\s*12|monterey/, 'macos-12'],
    [/macos|mac\s*os|macbook|imac/, 'macos-14'],
    [/openwrt/, 'openwrt-19.07'],
    [/pfsense/, 'pfsense-2.7'],
    [/routeros\s*6|mikrotik/, 'routeros-6'],
    [/ios\s*xe|cisco\s*ios/, 'iosxe-17'],
    [/fortios|fortigate/, 'fortios-7.0'],
    [/pan-?os|globalprotect/, 'panos-10.2'],
    [/big-?ip/, 'bigip-16'],
    [/vcenter/, 'vcenter-7.0'],
    [/esxi/, 'esxi-7.0'],
    [/android\s*14/, 'android-14'],
    [/android\s*12/, 'android-12'],
    [/android/, 'android-13'],
    [/ios\s*17|iphone.*17|ipad.*17/, 'ios-17'],
    [/ios\s*16|iphone|ipad/, 'ios-16']
  ];
  for (const [re, id] of checks) if (re.test(s)) return id;
  return '';
}
function kbEntryByCve(cve) {
  const raw = String(cve || '').split(/[\/,，;；]/).map(x => x.trim().toUpperCase()).filter(Boolean);
  for (const c of raw) { if (KB_BY_CVE.has(c)) return KB_BY_CVE.get(c); }
  return null;
}
function isFindingFromKb(finding, entry) {
  if (!finding || !entry) return false;
  const fc = String(finding.cve || '').toUpperCase();
  const ec = String(entry.cve || '').toUpperCase();
  return (fc && (fc === ec || ec.split('/').some(part => fc.includes(part.trim())))) || finding.title === entry.title || finding.title === entry.cve;
}
function matchVulnsForNode(node) {
  if (!node) return [];
  const profile = findOsProfile(node.osId);
  if (!profile) return [];
  const priv = findPrivilege(node.privilege);
  const highPriv = ['admin', 'root', 'network'].includes(priv.id);
  const lowPriv = ['guest', 'user', 'service'].includes(priv.id);
  const items = VULN_KB.filter(v => v.os.includes(profile.id)).map(v => {
    let rel = 2;
    if (v.access === 'local') rel = highPriv ? 3 : (lowPriv ? 0 : 2);
    else if (v.access === 'remote') rel = priv.id === 'unknown' ? 1 : 2;
    else if (v.access === 'adjacent') rel = 1;
    const already = (node.findings || []).some(f => isFindingFromKb(f, v));
    return { entry: v, relevance: rel, already, reason: vulnMatchReason(v, priv) };
  });
  items.sort((a, b) => Number(a.already) - Number(b.already) || a.relevance - b.relevance || b.entry.cvss - a.entry.cvss);
  return items;
}
function vulnMatchReason(entry, priv) {
  priv = priv || PRIV_MAP.unknown;
  const highPriv = ['admin', 'root', 'network'].includes(priv.id);
  const lowPriv = ['guest', 'user', 'service'].includes(priv.id);
  if (entry.access === 'local') {
    if (highPriv) return `当前权限「${priv.label}」已高于该提权目标，作为补丁核验 / 纵深防御项`;
    if (lowPriv) return `当前权限「${priv.label}」可触发此本地提权面，建议优先核验`;
    return '本地提权面：需先获得低权限 Shell 后验证';
  }
  if (entry.access === 'remote') return priv.id === 'unknown' ? '未认证远程面：无需任何权限即可暴露' : `未认证远程面：独立于当前「${priv.label}」权限上下文`;
  if (entry.access === 'adjacent') return `邻近网段 / 中间人面：当前上下文「${priv.label}」下仍可被触发`;
  return `需登录或交互后触发：结合当前「${priv.label}」权限上下文核验`;
}
function kbFindingDraft(entry, profile) {
  const targetLabel = profile ? profile.name : '所选系统档案';
  return {
    title: entry.title,
    severity: SEVERITIES[entry.severity] ? entry.severity : 'high',
    cvss: entry.cvss,
    cve: entry.cve,
    component: entry.component,
    status: '待验证',
    description: entry.desc,
    evidence: '',
    impact: entry.impact,
    recommendation: entry.fix,
    source: `CyrilInfo 离线历史漏洞知识库 · 匹配档案：${targetLabel}`
  };
}