/* ============================================================
 * 02A · 白底经典图标风格（静态 + 动态设备图示）
 * ============================================================ */
const CLASSIC_MOTION_DEFAULT = {
  router: 'dynamic', gateway: 'dynamic', switch: 'dynamic', ap: 'dynamic', lb: 'dynamic',
  firewall: 'dynamic', waf: 'dynamic', ids: 'dynamic', server: 'dynamic', virtualization: 'dynamic',
  container: 'dynamic', k8s: 'dynamic', docker: 'dynamic', database: 'dynamic', storage: 'dynamic',
  nas: 'dynamic', san: 'dynamic', objectstore: 'dynamic', cloud: 'dynamic',
  pc: 'static', laptop: 'static', mobile: 'static', client: 'static'
};
function classicMotionFor(type) { return CLASSIC_MOTION_DEFAULT[type] || 'dynamic'; }
function resolveNodeMotion(node) {
  if (!node) return 'dynamic';
  if (node.iconMotion === 'static') return 'static';
  if (node.iconMotion === 'dynamic') return 'dynamic';
  return classicMotionFor(node.type);
}
function classicArt(type, motion, osId) {
  const m = motion === 'static' ? 'static' : motion === 'dynamic' ? 'dynamic' : classicMotionFor(type);
  const safeType = CLASSIC_ICONS[type] ? type : 'server';
  return `<div class="cico cico-${esc(safeType)} motion-${m}">${classicSvgRaw(safeType, osId || '')}</div>`;
}

const CLASSIC_ICONS = {
  router: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-signal s1" d="M15 15c5-5 9-5 13-1" stroke="#0ea5e9" stroke-width="2.6" stroke-linecap="round"/>
    <path class="c-signal s2" d="M49 15c-5-5-9-5-13-1" stroke="#0ea5e9" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M21 25V18M43 25V18" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="21" cy="16" r="2.4" fill="#0284c7"/><circle cx="43" cy="16" r="2.4" fill="#0284c7"/>
    <rect x="8" y="25" width="48" height="24" rx="8" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2.2"/>
    <path d="M8 33c0-4.4 3.6-8 8-8h32c4.4 0 8 3.6 8 8v1H8z" fill="#3b82f6"/>
    <circle class="c-led l1" cx="17" cy="41" r="2.2" fill="#22c55e"/>
    <circle class="c-led l2" cx="24" cy="41" r="2.2" fill="#22c55e"/>
    <circle class="c-led l3" cx="31" cy="41" r="2.2" fill="#fbbf24"/>
    <path d="M39 39h10M39 43h7" stroke="#1e40af" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  gateway: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="28" r="19" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.2"/>
    <path d="M13 28h38M32 9c-6.5 6-9.5 12-9.5 19s3 13 9.5 19M32 9c6.5 6 9.5 12 9.5 19s-3 13-9.5 19" stroke="#38bdf8" stroke-width="1.7"/>
    <path class="c-pulse" d="M22 24l5-5 4 4 5-6 6 7" stroke="#0369a1" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="18" y="44" width="28" height="12" rx="4" fill="#0f766e"/>
    <circle class="c-led l1" cx="25" cy="50" r="1.8" fill="#5eead4"/>
    <circle class="c-led l2" cx="31" cy="50" r="1.8" fill="#5eead4"/>
    <path d="M38 50h4" stroke="#99f6e4" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  switch: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="5" y="20" width="54" height="26" rx="7" fill="#dbeafe" stroke="#1e40af" stroke-width="2.2"/>
    <path d="M5 27c0-3.9 3.1-7 7-7h40c3.9 0 7 3.1 7 7v2H5z" fill="#2563eb"/>
    <g fill="#93c5fd" stroke="#1d4ed8" stroke-width="1">
      <rect x="11" y="34" width="6" height="6" rx="1.4"/><rect x="19" y="34" width="6" height="6" rx="1.4"/>
      <rect x="27" y="34" width="6" height="6" rx="1.4"/><rect x="35" y="34" width="6" height="6" rx="1.4"/>
      <rect x="43" y="34" width="6" height="6" rx="1.4"/>
    </g>
    <circle class="c-led l1" cx="52.5" cy="37" r="2" fill="#22c55e"/>
    <path class="c-flow" d="M10 15h44" stroke="#60a5fa" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 5"/>
    <path class="c-flow rev" d="M10 53h44" stroke="#3b82f6" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 5"/>
  </svg>`,

  ap: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-signal s2" d="M14 22a26 26 0 0 1 36 0" stroke="#7dd3fc" stroke-width="2.8" stroke-linecap="round"/>
    <path class="c-signal s1" d="M20 29a17 17 0 0 1 24 0" stroke="#38bdf8" stroke-width="2.8" stroke-linecap="round"/>
    <path class="c-signal s3" d="M26 35a9 9 0 0 1 12 0" stroke="#0ea5e9" stroke-width="2.8" stroke-linecap="round"/>
    <ellipse cx="32" cy="45" rx="17" ry="8" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>
    <path d="M15 45c0 4.4 7.6 8 17 8s17-3.6 17-8" fill="#cbd5e1" stroke="#334155" stroke-width="2.2"/>
    <ellipse cx="32" cy="43" rx="10" ry="4" fill="#e2e8f0"/>
    <circle class="c-led l1" cx="32" cy="43" r="2.2" fill="#0ea5e9"/>
    <circle class="c-led l2" cx="42" cy="45.5" r="1.5" fill="#22c55e"/>
  </svg>`,

  lb: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="5" y="12" width="16" height="12" rx="3.5" fill="#e0e7ff" stroke="#4338ca" stroke-width="2"/>
    <rect x="43" y="12" width="16" height="12" rx="3.5" fill="#e0e7ff" stroke="#4338ca" stroke-width="2"/>
    <rect x="24" y="42" width="16" height="12" rx="3.5" fill="#c7d2fe" stroke="#4338ca" stroke-width="2"/>
    <path class="c-flow" d="M21 18h6l4 24M43 18h-6l-4 24" stroke="#6366f1" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3.5 4"/>
    <circle class="c-led l1" cx="10" cy="18" r="1.6" fill="#22c55e"/><circle class="c-led l2" cx="48" cy="18" r="1.6" fill="#22c55e"/>
    <circle class="c-led l3" cx="29" cy="48" r="1.6" fill="#22c55e"/>
    <path d="M17 34h30" stroke="#a5b4fc" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 4"/>
  </svg>`,

  firewall: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-flame" d="M32 5c4.5 6.5 10.5 8 8.5 15.5-1.2 4.5-4.6 6-8.5 6s-8.2-2.4-8.2-8C23.8 14 28 11.5 32 5z" fill="#f97316"/>
    <path class="c-flame f2" d="M32 12c2 3 4.6 4 3.8 7.6-.6 2.2-2.1 3-3.8 3s-3.6-1.2-3.6-4c0-2.8 1.8-4.2 3.6-6.6z" fill="#fde047"/>
    <g stroke="#ffffff" stroke-width="1.25">
      <rect x="9" y="29" width="46" height="26" rx="3" fill="#dc2626"/>
      <path d="M9 29v9h15v-9M39 29v9h16v-9M9 46h11v9M31 38v9h11v-9M52 46v9H40"/>
    </g>
    <rect x="9" y="29" width="46" height="26" rx="3" stroke="#991b1b" stroke-width="2"/>
    <circle class="c-led l1" cx="16" cy="33" r="1.6" fill="#fde68a"/>
    <circle class="c-led l2" cx="48" cy="51" r="1.6" fill="#fde68a"/>
  </svg>`,

  waf: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M32 5l21 7.5V29c0 12.5-8.4 21-21 26.5C19.4 50 11 41.5 11 29V12.5z" fill="#fff7ed" stroke="#ea580c" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M20 24h24M20 31h24M20 38h16" stroke="#fb923c" stroke-width="2.6" stroke-linecap="round"/>
    <path class="c-scan" d="M18 18h28" stroke="#0ea5e9" stroke-width="3" stroke-linecap="round"/>
    <path d="M26 45l6 5 7-7" stroke="#16a34a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  ids: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="25" fill="#f0fdf4" stroke="#15803d" stroke-width="2.2"/>
    <circle cx="32" cy="32" r="16" stroke="#86efac" stroke-width="1.6" stroke-dasharray="3 4"/>
    <circle cx="32" cy="32" r="7" stroke="#22c55e" stroke-width="1.6"/>
    <path class="c-sweep" d="M32 32L32 8A24 24 0 0 1 53 20Z" fill="#4ade80" opacity=".45"/>
    <circle cx="32" cy="32" r="2.8" fill="#166534"/>
    <circle class="c-pulse" cx="43" cy="25" r="2.6" fill="#ef4444"/>
    <path d="M32 32l13 12" stroke="#22c55e" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
  </svg>`,

  server: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="17" y="6" width="30" height="52" rx="6" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
    <rect x="22" y="11" width="20" height="6" rx="2" fill="#94a3b8"/>
    <rect x="22" y="20" width="20" height="6" rx="2" fill="#94a3b8"/>
    <rect x="22" y="30" width="20" height="16" rx="2.5" fill="#0f172a"/>
    <circle class="c-led l1" cx="27" cy="36" r="2" fill="#22c55e"/>
    <circle class="c-led l2" cx="33" cy="36" r="2" fill="#38bdf8"/>
    <path class="c-bars" d="M38 36v4M40.5 34.5v5.5M43 33v7" stroke="#4ade80" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M22 51h20" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3"/>
    <circle class="c-led l3" cx="42" cy="50.5" r="1.5" fill="#f59e0b"/>
  </svg>`,

  virtualization: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="10" y="8" width="44" height="13" rx="4.5" fill="#ede9fe" stroke="#6d28d9" stroke-width="2"/>
    <rect x="10" y="25.5" width="44" height="13" rx="4.5" fill="#ddd6fe" stroke="#6d28d9" stroke-width="2"/>
    <rect x="10" y="43" width="44" height="13" rx="4.5" fill="#c4b5fd" stroke="#6d28d9" stroke-width="2"/>
    <circle class="c-led l1" cx="18" cy="14.5" r="2" fill="#22c55e"/>
    <circle class="c-led l2" cx="18" cy="32" r="2" fill="#38bdf8"/>
    <circle class="c-led l3" cx="18" cy="49.5" r="2" fill="#f59e0b"/>
    <rect x="25" y="12.5" width="23" height="4" rx="1.6" fill="#a78bfa"/>
    <rect x="25" y="30" width="23" height="4" rx="1.6" fill="#8b5cf6"/>
    <rect x="25" y="47.5" width="23" height="4" rx="1.6" fill="#7c3aed"/>
    <path class="c-flow" d="M56 14c5 5 5 11 0 16M56 34c5 5 5 11 0 16" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 4"/>
  </svg>`,

  container: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="8" y="26" width="19" height="14" rx="3.5" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>
    <rect x="29" y="8" width="19" height="14" rx="3.5" fill="#0ea5e9" stroke="#0369a1" stroke-width="2"/>
    <rect x="29" y="26" width="19" height="14" rx="3.5" fill="#7dd3fc" stroke="#0369a1" stroke-width="2"/>
    <rect x="12" y="44" width="39" height="12" rx="4.5" fill="#0369a1"/>
    <path d="M8 47c0-2 1.6-3 3-3h5" stroke="#0369a1" stroke-width="2" stroke-linecap="round"/>
    <circle class="c-led l1" cx="19" cy="50" r="1.8" fill="#bae6fd"/>
    <circle class="c-led l2" cx="25" cy="50" r="1.8" fill="#bae6fd"/>
    <circle cx="16" cy="33" r="1.6" fill="#e0f2fe"/><circle cx="37" cy="15" r="1.6" fill="#e0f2fe"/><circle cx="37" cy="33" r="1.6" fill="#0369a1"/>
    <path class="c-pulse" d="M43 50h4M51 50h2" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  database: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <ellipse cx="32" cy="14" rx="19" ry="7.5" fill="#ddd6fe" stroke="#6d28d9" stroke-width="2.2"/>
    <path d="M13 14v13c0 4.1 8.5 7.5 19 7.5s19-3.4 19-7.5V14" fill="#ede9fe" stroke="#6d28d9" stroke-width="2.2"/>
    <path d="M13 27v14c0 4.1 8.5 7.5 19 7.5s19-3.4 19-7.5V27" fill="#f5f3ff" stroke="#6d28d9" stroke-width="2.2"/>
    <path d="M13 27c0 4.1 8.5 7.5 19 7.5s19-3.4 19-7.5" stroke="#8b5cf6" stroke-width="2"/>
    <path d="M13 40.5c0 4.1 8.5 7.5 19 7.5s19-3.4 19-7.5" stroke="#8b5cf6" stroke-width="1.6" opacity=".7"/>
    <circle class="c-led l1" cx="22" cy="34" r="1.8" fill="#22c55e"/>
    <circle class="c-led l2" cx="28" cy="34" r="1.8" fill="#38bdf8"/>
    <circle class="c-pulse" cx="32" cy="14" r="3" fill="#8b5cf6"/>
  </svg>`,

  storage: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="13" width="50" height="38" rx="6" fill="#f3e8ff" stroke="#7e22ce" stroke-width="2.2"/>
    <rect x="12" y="19" width="40" height="8" rx="2.5" fill="#e9d5ff" stroke="#9333ea" stroke-width="1.6"/>
    <rect x="12" y="29" width="40" height="8" rx="2.5" fill="#e9d5ff" stroke="#9333ea" stroke-width="1.6"/>
    <rect x="12" y="39" width="40" height="8" rx="2.5" fill="#e9d5ff" stroke="#9333ea" stroke-width="1.6"/>
    <circle class="c-led l1" cx="18" cy="23" r="1.8" fill="#22c55e"/><circle class="c-led l2" cx="18" cy="33" r="1.8" fill="#38bdf8"/><circle class="c-led l3" cx="18" cy="43" r="1.8" fill="#f59e0b"/>
    <path d="M25 23h21M25 33h21M25 43h13" stroke="#a855f7" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  pc: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="8" width="38" height="30" rx="4.5" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
    <rect x="11" y="12" width="30" height="20" rx="2" fill="#38bdf8"/>
    <path d="M11 26c6-4.5 10.5-8 15.5-4.5s8 0 14.5-4.5v15H11z" fill="#0ea5e9" opacity=".5"/>
    <path d="M26 38v6M17 47h28" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M17 47c0-2.2 1.8-4 4-4h16c2.2 0 4 1.8 4 4z" fill="#cbd5e1"/>
    <rect x="48" y="20" width="10" height="31" rx="2.5" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
    <circle class="c-led l1" cx="53" cy="27" r="1.5" fill="#22c55e"/>
    <path d="M51 35h4M51 39h4" stroke="#475569" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,

  laptop: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="10.5" y="7" width="43" height="33" rx="4.5" fill="#e0e7ff" stroke="#3730a3" stroke-width="2.2"/>
    <rect x="14.5" y="11" width="35" height="25" rx="2" fill="#818cf8"/>
    <path d="M14.5 27c7-4.5 11.5-8.4 17.5-5.2s10 1 17.5-4.4v18.6h-35z" fill="#4338ca" opacity=".45"/>
    <path d="M5.5 44h53c0 4.6-2.8 6.8-6.5 6.8H12c-3.7 0-6.5-2.2-6.5-6.8z" fill="#c7d2fe" stroke="#3730a3" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M25 46.5h14" stroke="#4338ca" stroke-width="2" stroke-linecap="round"/>
    <circle class="c-led l1" cx="52.5" cy="47.4" r="1.5" fill="#22c55e"/>
  </svg>`,

  mobile: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="15" y="2.5" width="34" height="59" rx="7.5" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
    <rect x="18.5" y="8.5" width="27" height="45" rx="3.5" fill="#34d399"/>
    <path d="M18.5 36c6-5 10-9 15-5.5s7 1 12-3v26h-27z" fill="#059669" opacity=".5"/>
    <path d="M22 22l5.5 5.5 5.5-9 4.5 6.5 7-5" stroke="#ecfdf5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="c-pulse"/>
    <path d="M28 4.2h8" stroke="#475569" stroke-width="2" stroke-linecap="round"/>
    <circle cx="32" cy="57" r="2.1" fill="#64748b"/>
  </svg>`,

  client: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="6" y="11" width="28" height="21" rx="3.5" fill="#e2e8f0" stroke="#334155" stroke-width="2.1"/>
    <rect x="9.5" y="14.5" width="21" height="14" rx="1.6" fill="#5eead4"/>
    <path d="M20 32v5M14 40h12" stroke="#334155" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="37" y="16" width="21" height="35" rx="4" fill="#ccfbf1" stroke="#0f766e" stroke-width="2.2"/>
    <rect x="41" y="21" width="13" height="20" rx="1.8" fill="#14b8a6"/>
    <circle class="c-led l1" cx="47.5" cy="46" r="1.6" fill="#0f766e"/>
    <path d="M12 22h8M12 25.5h5" stroke="#0f766e" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
  </svg>`,

  cloud: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M20 48a13 13 0 0 1-1.5-25.9A16 16 0 0 1 49 25.5 11.5 11.5 0 0 1 47 48z" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.2" stroke-linejoin="round"/>
    <path class="c-pulse" d="M22 35h20M24 40h16" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 5"/>
    <circle class="c-flow-dot d1" cx="24" cy="16" r="2.3" fill="#0ea5e9"/>
    <circle class="c-flow-dot d2" cx="40" cy="11" r="2" fill="#22d3ee"/>
    <path d="M32 48v8M26 52l6 4 6-4" stroke="#0369a1" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  k8s: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="7" width="50" height="38" rx="9" fill="#eef4ff" stroke="#1d4ed8" stroke-width="2.2"/>
    <g transform="translate(20 14) scale(1)"><path d="${OS_LOGO_PATHS.kubernetes.d}" fill="${OS_LOGO_PATHS.kubernetes.c}"/></g>
    <rect x="14" y="49.5" width="36" height="9" rx="4.5" fill="#1d4ed8"/>
    <circle class="c-led l1" cx="21" cy="54" r="1.7" fill="#93c5fd"/>
    <circle class="c-led l2" cx="27" cy="54" r="1.7" fill="#93c5fd"/>
    <path class="c-pulse" d="M35 54h8" stroke="#bfdbfe" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  docker: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="7" width="50" height="38" rx="9" fill="#e8f4ff" stroke="#1d4ed8" stroke-width="2.2"/>
    <g transform="translate(20 14) scale(1)"><path d="${OS_LOGO_PATHS.docker.d}" fill="${OS_LOGO_PATHS.docker.c}"/></g>
    <rect x="14" y="49.5" width="36" height="9" rx="4.5" fill="#1e40af"/>
    <circle class="c-led l1" cx="21" cy="54" r="1.7" fill="#93c5fd"/>
    <circle class="c-led l2" cx="27" cy="54" r="1.7" fill="#93c5fd"/>
    <path class="c-pulse" d="M35 54h8" stroke="#bfdbfe" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  nas: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="16" width="50" height="40" rx="7" fill="#f3e8ff" stroke="#7e22ce" stroke-width="2.2"/>
    <rect x="12" y="23" width="16" height="27" rx="3.5" fill="#e9d5ff" stroke="#9333ea" stroke-width="1.8"/>
    <rect x="34" y="23" width="16" height="27" rx="3.5" fill="#e9d5ff" stroke="#9333ea" stroke-width="1.8"/>
    <path d="M16 29h8M16 33.5h8M38 29h8M38 33.5h8" stroke="#7e22ce" stroke-width="1.7" stroke-linecap="round"/>
    <circle class="c-led l1" cx="20" cy="44" r="1.9" fill="#22c55e"/>
    <circle class="c-led l2" cx="42" cy="44" r="1.9" fill="#38bdf8"/>
    <rect x="18" y="4" width="28" height="15" rx="7.5" fill="#7e22ce"/>
    <text x="32" y="15.2" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="#ffffff">NAS</text>
  </svg>`,

  san: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-flow" d="M4 25l10-5M4 32h10M4 39l10-5M60 25l-10-5M60 32H50M60 39l-10-5" stroke="#a855f7" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 4"/>
    <rect x="16" y="15" width="32" height="41" rx="7" fill="#ede9fe" stroke="#6d28d9" stroke-width="2.2"/>
    <g fill="#ddd6fe" stroke="#7c3aed" stroke-width="1.7">
      <rect x="21.5" y="23" width="21" height="8" rx="2.2"/><rect x="21.5" y="34.5" width="21" height="8" rx="2.2"/>
      <rect x="21.5" y="46" width="21" height="6.5" rx="2.2"/>
    </g>
    <circle class="c-led l1" cx="25.5" cy="27" r="1.7" fill="#22c55e"/><circle class="c-led l2" cx="25.5" cy="38.5" r="1.7" fill="#38bdf8"/><circle class="c-led l3" cx="25.5" cy="49.2" r="1.7" fill="#f59e0b"/>
    <path d="M31 27h7M31 38.5h7M31 49.2h5" stroke="#6d28d9" stroke-width="1.7" stroke-linecap="round"/>
    <rect x="18" y="4" width="28" height="15" rx="7.5" fill="#6d28d9"/>
    <text x="32" y="15.2" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="#ffffff">SAN</text>
  </svg>`,

  objectstore: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <g class="c-pulse">
      <path d="M32 6.5 39.5 11l-7.5 4.5L24.5 11z" fill="#c7d2fe" stroke="#4338ca" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M19 12 26 16.4 19 20.8 12 16.4z" fill="#e0e7ff" stroke="#4338ca" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M45 12 52 16.4 45 20.8 38 16.4z" fill="#e0e7ff" stroke="#4338ca" stroke-width="1.8" stroke-linejoin="round"/>
    </g>
    <path d="M12 27h40l-3.6 24.5c-.4 3-3 5-6 5H21.6c-3 0-5.6-2-6-5z" fill="#eef2ff" stroke="#4338ca" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="32" cy="27" rx="20" ry="6" fill="#c7d2fe" stroke="#4338ca" stroke-width="2.2"/>
    <path d="M20 32.5c3.6 2.2 7.6 3.2 12 3.2s8.4-1 12-3.2" stroke="#6366f1" stroke-width="2" stroke-linecap="round"/>
    <rect x="25" y="38.5" width="14" height="8" rx="4" fill="#4338ca"/>
    <text x="32" y="45" text-anchor="middle" font-size="6.4" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="#ffffff">S3</text>
  </svg>`,

  vpngw: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <ellipse cx="32" cy="33" rx="27" ry="12" fill="#e0f2fe"/>
    <ellipse class="c-flow" cx="32" cy="33" rx="27" ry="12" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="4 5"/>
    <rect x="14" y="23" width="36" height="29" rx="8" fill="#e0f2fe" stroke="#0369a1" stroke-width="2.2"/>
    <path d="M22.5 23v-5.5a9.5 9.5 0 0 1 19 0V23" stroke="#0369a1" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="25.5" y="31" width="13" height="12" rx="3.2" fill="#ffffff" stroke="#0284c7" stroke-width="1.8"/>
    <circle class="c-led l1" cx="32" cy="36" r="2.1" fill="#0284c7"/>
    <path d="M32 37.6v2.6" stroke="#0284c7" stroke-width="2" stroke-linecap="round"/>
    <circle class="c-led l2" cx="45.5" cy="34.5" r="1.8" fill="#22c55e"/>
  </svg>`,

  proxy: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-pulse" d="M13 17 6 32l7 15M51 17l7 15-7 15" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="16" y="16" width="32" height="32" rx="8" fill="#e0f2fe" stroke="#0369a1" stroke-width="2.2"/>
    <path d="M23 25h18M23 32h12M23 39h18" stroke="#0ea5e9" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="c-led l1" cx="42.5" cy="25" r="1.9" fill="#22c55e"/>
    <circle class="c-led l2" cx="42.5" cy="39" r="1.9" fill="#f59e0b"/>
  </svg>`,

  dns: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="29" cy="29" r="17" fill="#cffafe" stroke="#0e7490" stroke-width="2.2"/>
    <path d="M12 29h34M29 12c-5.5 5-8.5 10.5-8.5 17s3 12 8.5 17M29 12c5.5 5 8.5 10.5 8.5 17s-3 12-8.5 17" stroke="#22d3ee" stroke-width="1.8"/>
    <circle cx="44" cy="44" r="9" fill="#ecfeff" stroke="#0891b2" stroke-width="2.4"/>
    <path d="M50.5 50.5 57 57" stroke="#0e7490" stroke-width="3.2" stroke-linecap="round"/>
    <circle class="c-led l1" cx="44" cy="44" r="2.2" fill="#22c55e"/>
    <path d="M40.5 41.5h7" stroke="#67e8f9" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  honeypot: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-pulse" d="M32 5c3 4 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5 5-9z" fill="#f97316"/>
    <rect x="15" y="19" width="34" height="8" rx="4" fill="#f59e0b" stroke="#b45309" stroke-width="2"/>
    <path d="M18 27h28l-3 27a5 5 0 0 1-5 4.5H26a5 5 0 0 1-5-4.5z" fill="#fef3c7" stroke="#b45309" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 37h18M25 45h14" stroke="#d97706" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="c-led l1" cx="55" cy="11" r="2" fill="#ef4444"/>
  </svg>`,

  bastion: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M32 6 51 13.5V29c0 12.3-7.8 21-19 26.5C20.8 50 13 41.3 13 29V13.5z" fill="#ffe4e6" stroke="#be123c" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="19.5" y="22" width="25" height="17" rx="4.2" fill="#0f172a" stroke="#9f1239" stroke-width="1.7"/>
    <path class="c-pulse" d="M24.5 27l4 3.5-4 3.5M31 34h8" stroke="#fda4af" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="c-led l1" cx="32" cy="46.5" r="1.9" fill="#e11d48"/>
  </svg>`,

  scanner: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="24" fill="#fff7ed" stroke="#c2410c" stroke-width="2.2"/>
    <circle cx="32" cy="32" r="15" stroke="#fdba74" stroke-width="1.8" stroke-dasharray="3 4"/>
    <path class="c-sweep" d="M32 32 32 8A24 24 0 0 1 53 21Z" fill="#fb923c" opacity=".45"/>
    <path d="M32 4v9M32 51v9M4 32h9M51 32h9" stroke="#ea580c" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="38" cy="27" r="3.4" fill="#ef4444"/>
    <circle class="c-pulse" cx="38" cy="27" r="7" stroke="#ef4444" stroke-width="1.6"/>
    <circle cx="32" cy="32" r="2.8" fill="#7c2d12"/>
  </svg>`,

  audit: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="13" y="8" width="36" height="48" rx="7" fill="#fefce8" stroke="#a16207" stroke-width="2.2"/>
    <path d="M21 19h20M21 27h20M21 35h11" stroke="#ca8a04" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="42" cy="43" r="9.5" fill="#fffbeb" stroke="#0369a1" stroke-width="2.4"/>
    <path class="c-pulse" d="M38 43.4l2.8 2.8 5.2-5.8" stroke="#16a34a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M49 50 54 55" stroke="#0369a1" stroke-width="2.6" stroke-linecap="round"/>
    <circle class="c-led l1" cx="22" cy="46" r="1.9" fill="#eab308"/>
  </svg>`,

  mail: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="7" y="11" width="50" height="36" rx="8" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2.2"/>
    <path d="M11 16 32 32l21-16" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M11 42 25 30M53 42 39 30" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/>
    <rect x="20" y="49" width="24" height="7" rx="3.5" fill="#1d4ed8"/>
    <circle class="c-led l1" cx="26" cy="52.5" r="1.5" fill="#93c5fd"/>
    <circle class="c-led l2" cx="32" cy="52.5" r="1.5" fill="#93c5fd"/>
    <circle class="c-pulse" cx="50" cy="8.5" r="2.6" fill="#ef4444"/>
  </svg>`,

  ad: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="12" r="6.5" fill="#e0e7ff" stroke="#3730a3" stroke-width="2.2"/>
    <path d="M32 18.5V34M14 34h36M14 34v6M50 34v6" stroke="#4f46e5" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="6" y="40" width="16" height="14" rx="3.8" fill="#e0e7ff" stroke="#4338ca" stroke-width="2"/>
    <rect x="24" y="40" width="16" height="14" rx="3.8" fill="#c7d2fe" stroke="#4338ca" stroke-width="2"/>
    <rect x="42" y="40" width="16" height="14" rx="3.8" fill="#e0e7ff" stroke="#4338ca" stroke-width="2"/>
    <circle cx="32" cy="45.5" r="2" fill="#ffffff" stroke="#4338ca" stroke-width="1.5"/>
    <path d="M32 47.5v3" stroke="#4338ca" stroke-width="1.8" stroke-linecap="round"/>
    <circle class="c-led l1" cx="32" cy="12" r="2.2" fill="#22c55e"/>
    <circle class="c-led l2" cx="14" cy="48" r="1.6" fill="#38bdf8"/>
    <circle class="c-led l3" cx="50" cy="48" r="1.6" fill="#f59e0b"/>
  </svg>`,

  cache: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <g stroke="#be185d" stroke-width="2.2" stroke-linecap="round">
      <path d="M22 6v7M32 6v7M42 6v7M22 51v7M32 51v7M42 51v7M6 22h7M6 32h7M6 42h7M51 22h7M51 32h7M51 42h7"/>
    </g>
    <rect x="13" y="13" width="38" height="38" rx="9" fill="#fce7f3" stroke="#be185d" stroke-width="2.2"/>
    <path class="c-pulse" d="M35 17 23 34h7.5l-2 13L41 30h-7.5z" fill="#ec4899" stroke="#9d174d" stroke-width="1.8" stroke-linejoin="round"/>
    <circle class="c-led l1" cx="20" cy="20" r="1.7" fill="#22c55e"/>
  </svg>`,

  mq: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="5" y="17" width="17" height="15" rx="3.8" fill="#ffedd5" stroke="#c2410c" stroke-width="2"/>
    <rect x="23.5" y="17" width="17" height="15" rx="3.8" fill="#fed7aa" stroke="#c2410c" stroke-width="2"/>
    <rect x="42" y="17" width="17" height="15" rx="3.8" fill="#ffedd5" stroke="#c2410c" stroke-width="2"/>
    <path d="M9 21l4.5 3.6L18 21M27.5 21l4.5 3.6 4.5-3.6M46 21l4.5 3.6L55 21" stroke="#ea580c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <path class="c-flow" d="M8 43h46" stroke="#fb923c" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="4 5"/>
    <path d="M56 43l-5-3.4M56 43l-5 3.4" stroke="#ea580c" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="c-flow-dot d1" cx="18" cy="54" r="2.3" fill="#fb923c"/>
    <circle class="c-flow-dot d2" cx="32" cy="54" r="2.3" fill="#f97316"/>
    <circle class="c-flow-dot d1" cx="46" cy="54" r="2.3" fill="#fb923c"/>
  </svg>`,

  backup: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-flow" d="M49 17a20 20 0 0 0-33-2" stroke="#34d399" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="4 5"/>
    <path d="M44 9v8.5h-8.5" stroke="#059669" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="31" cy="30" rx="17" ry="6.5" fill="#d1fae5" stroke="#047857" stroke-width="2.2"/>
    <path d="M14 30v13c0 3.6 7.6 6.5 17 6.5s17-2.9 17-6.5V30" fill="#ecfdf5" stroke="#047857" stroke-width="2.2"/>
    <path d="M14 37c0 3.6 7.6 6.5 17 6.5s17-2.9 17-6.5" stroke="#10b981" stroke-width="2"/>
    <circle class="c-led l1" cx="42" cy="44" r="1.8" fill="#22c55e"/>
  </svg>`,

  printer: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="17" y="6" width="30" height="16" rx="3.5" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>
    <path d="M22 14h20M22 18h13" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="7" y="22" width="50" height="25" rx="8" fill="#cbd5e1" stroke="#334155" stroke-width="2.2"/>
    <rect x="17" y="36" width="30" height="21" rx="3.5" fill="#ffffff" stroke="#334155" stroke-width="2.2"/>
    <path d="M23 44h18M23 49h12" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>
    <circle class="c-led l1" cx="47" cy="29" r="2" fill="#22c55e"/>
    <circle class="c-led l2" cx="41" cy="29" r="2" fill="#f59e0b"/>
  </svg>`,

  iot: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path class="c-signal s1" d="M12 18a20 20 0 0 0 0 26M52 18a20 20 0 0 1 0 26" stroke="#14b8a6" stroke-width="2.6" stroke-linecap="round"/>
    <path class="c-signal s2" d="M17.5 23a12 12 0 0 0 0 16M46.5 23a12 12 0 0 1 0 16" stroke="#2dd4bf" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="17" y="21" width="30" height="30" rx="8" fill="#ccfbf1" stroke="#0f766e" stroke-width="2.2"/>
    <rect x="25" y="29" width="14" height="14" rx="3.5" fill="#14b8a6" stroke="#0f766e" stroke-width="1.6"/>
    <path d="M25 15v6M32 15v6M39 15v6" stroke="#0f766e" stroke-width="2.2" stroke-linecap="round"/>
    <circle class="c-led l1" cx="32" cy="36" r="2.2" fill="#ecfdf5"/>
  </svg>`,

  camera: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M9 17h33a7 7 0 0 1 7 7v14H16a7 7 0 0 1-7-7z" fill="#fee2e2" stroke="#b91c1c" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M49 24l9-4v25l-9-4z" fill="#fca5a5" stroke="#b91c1c" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="23" cy="30" r="9" fill="#ffffff" stroke="#991b1b" stroke-width="2.2"/>
    <circle cx="23" cy="30" r="4" fill="#38bdf8" stroke="#0369a1" stroke-width="1.6"/>
    <circle class="c-led l1" cx="23" cy="30" r="1.5" fill="#0f172a"/>
    <path d="M17 38v8M39 38v8M10 53h38" stroke="#7f1d1d" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="c-flow-dot d1" cx="53" cy="9" r="2.2" fill="#ef4444"/>
  </svg>`,

  cdn: `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="22" fill="#e0f2fe" stroke="#0369a1" stroke-width="2.2"/>
    <path d="M10 32h44M32 10c-6.5 6.2-10 13.2-10 22s3.5 15.8 10 22M32 10c6.5 6.2 10 13.2 10 22s-3.5 15.8-10 22" stroke="#38bdf8" stroke-width="1.7"/>
    <path class="c-pulse" d="M35 21 24 34h7l-1.5 10L41 30h-7z" fill="#0284c7" stroke="#075985" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="10" cy="32" r="3.2" fill="#0ea5e9"/><circle cx="54" cy="32" r="3.2" fill="#0ea5e9"/>
    <circle cx="32" cy="10" r="3.2" fill="#22c55e"/><circle cx="32" cy="54" r="3.2" fill="#22c55e"/>
  </svg>`
};

/* ============================================================
 * v1.3.0 · OS 变体图标（桌面 / 笔记本 / 移动终端 / 服务器 / 网关等随系统切换）
 *          + 容器集群 K8s / Docker 细分 + 存储阵列 NAS / SAN / 对象存储细分
 * ============================================================ */

/* 系统徽标规格：k=图形族 / tag=版本角标 / c=主色 / bg=屏幕底色 / n=Server 条纹数 */
const OS_EMBLEMS = {
  /* Windows 各版本：旗标造型、配色、版本角标均不同 */
  'win-7':            { k: 'win7',   tag: '7',    c: '#2563eb', bg: '#eef4ff' },
  'win-10-1909':      { k: 'win10',  tag: '1909', c: '#0e7490', bg: '#e3f5fb', logo: 'windows10' },
  'win-10':           { k: 'win10',  tag: '10',   c: '#0078d4', bg: '#e6f2fb', logo: 'windows10' },
  'win-11':           { k: 'win11',  tag: '11',   c: '#2563eb', bg: '#eaf1ff', logo: 'windows11' },
  'win-server-2012r2':{ k: 'winsrv', tag: '12R2', c: '#0284c7', bg: '#e8f6ff', n: 2 },
  'win-server-2016':  { k: 'winsrv', tag: '2016', c: '#0d9488', bg: '#e6fbf8', n: 3 },
  'win-server-2019':  { k: 'winsrv', tag: '2019', c: '#4f46e5', bg: '#eef0ff', n: 4 },
  'win-server-2022':  { k: 'winsrv', tag: '2022', c: '#7c3aed', bg: '#f3edff', n: 5 },

  /* Linux 发行版与衍生发行版：每个发行版独立图形 */
  'ubuntu-18.04':     { k: 'ubuntu', tag: '18',   c: '#dd4814', bg: '#fff1e8', logo: 'ubuntu' },
  'ubuntu-20.04':     { k: 'ubuntu', tag: '20',   c: '#e95420', bg: '#fff0e8', logo: 'ubuntu' },
  'ubuntu-22.04':     { k: 'ubuntu', tag: '22',   c: '#f06a2a', bg: '#fff2ea', logo: 'ubuntu' },
  'ubuntu-24.04':     { k: 'ubuntu', tag: '24',   c: '#ea580c', bg: '#fff1e6', logo: 'ubuntu' },
  'centos-7':         { k: 'centos', tag: '7',    c: '#65a30d', bg: '#f3fbe8', logo: 'centos' },
  'debian-11':        { k: 'debian', tag: '11',   c: '#a80030', bg: '#fdeef3', logo: 'debian' },
  'debian-12':        { k: 'debian', tag: '12',   c: '#a80030', bg: '#fdeef3', logo: 'debian' },
  'rhel-8':           { k: 'rhel',   tag: '8',    c: '#dc2626', bg: '#fef0f0', logo: 'redhat' },
  'rhel-9':           { k: 'rhel',   tag: '9',    c: '#b91c1c', bg: '#fef0f0', logo: 'redhat' },
  'fedora-38':        { k: 'fedora', tag: '38',   c: '#1d4ed8', bg: '#eaf2ff', logo: 'fedora' },
  'fedora-39':        { k: 'fedora', tag: '39',   c: '#2563eb', bg: '#eaf2ff', logo: 'fedora' },
  'fedora-40':        { k: 'fedora', tag: '40',   c: '#3b82f6', bg: '#ebf3ff', logo: 'fedora' },
  'rocky-9':          { k: 'rocky',  tag: '9',    c: '#16a34a', bg: '#e9fbf0', logo: 'rockylinux' },
  'alma-9':           { k: 'alma',   tag: '9',    c: '#f97316', bg: '#fff4e8', logo: 'almalinux' },
  'arch':             { k: 'arch',   tag: 'A',    c: '#1793d1', bg: '#e8f7ff', logo: 'archlinux' },
  'kali-2024':        { k: 'kali',   tag: 'K',    c: '#1d4ed8', bg: '#e6f7ff', logo: 'kalilinux' },
  'alpine-3.20':      { k: 'alpine', tag: '3.20', c: '#0d597f', bg: '#eaf6fb', logo: 'alpinelinux' },
  'opensuse-15':      { k: 'suse',   tag: '15',   c: '#65a30d', bg: '#f1fae8', logo: 'opensuse' },
  'mint-22':          { k: 'mint',   tag: '22',   c: '#4d7c0f', bg: '#eefbe8', logo: 'linuxmint' },
  'deepin-20':        { k: 'letterD', tag: '20',  c: '#2563eb', bg: '#e8f0ff', logo: 'deepin' },
  'openeuler-22.03':  { k: 'euler',  tag: '22',   c: '#e11d48', bg: '#fff0f3' },
  'uos-20':           { k: 'letterU', tag: '20',  c: '#0d9488', bg: '#e6faf8' },
  'kylin-v10':        { k: 'kylin',  tag: 'V10',  c: '#dc2626', bg: '#fff0f0' },

  /* macOS 各版本 */
  'macos-12':         { k: 'apple',  tag: '12',   c: '#64748b', bg: '#f1f5f9', logo: 'apple' },
  'macos-13':         { k: 'apple',  tag: '13',   c: '#6366f1', bg: '#eef2ff', logo: 'apple' },
  'macos-14':         { k: 'apple',  tag: '14',   c: '#0891b2', bg: '#e6f8fc', logo: 'apple' },
  'macos-15':         { k: 'apple',  tag: '15',   c: '#111827', bg: '#f1f5f9', logo: 'apple' },

  /* 网关 / 路由 / 安全网关 / 虚拟化 */
  'openwrt-19.07':    { k: 'openwrt', tag: '19.07', c: '#0d9488', bg: '#e6faf8', logo: 'openwrt' },
  'pfsense-2.7':      { k: 'pfsense', tag: '2.7',  c: '#ea580c', bg: '#fff3ea', logo: 'pfsense' },
  'routeros-6':       { k: 'routeros', tag: '6',   c: '#1f2937', bg: '#f1f5f9', logo: 'mikrotik' },
  'iosxe-17':         { k: 'cisco',   tag: '17',   c: '#0284c7', bg: '#e8f6fd', logo: 'cisco' },
  'fortios-7.0':      { k: 'forti',   tag: '7',    c: '#dc2626', bg: '#feecec', logo: 'fortinet' },
  'panos-10.2':       { k: 'palo',    tag: '10',   c: '#ea580c', bg: '#fff2e8', logo: 'paloaltonetworks' },
  'bigip-16':         { k: 'f5',      tag: '16',   c: '#e11d48', bg: '#ffeef1', logo: 'f5' },
  'vcenter-7.0':      { k: 'vmware',  tag: '7',    c: '#2563eb', bg: '#eaf1ff', logo: 'vmware' },
  'esxi-7.0':         { k: 'esxi',    tag: '7',    c: '#475569', bg: '#f1f5f9', logo: 'vmware' },

  /* 容器平台 */
  'k8s-1.27':         { k: 'k8s',      tag: '1.27', c: '#326ce5', bg: '#eaf1ff', logo: 'kubernetes' },
  'docker-24':        { k: 'docker',   tag: '24',   c: '#2496ed', bg: '#e8f4ff', logo: 'docker' },
  'podman-5':         { k: 'podman',   tag: '5',    c: '#892ca0', bg: '#f6eafb', logo: 'podman' },
  'containerd-2':     { k: 'containerd', tag: '2',  c: '#0976b4', bg: '#e8f4fb', logo: 'containerd' },

  /* 移动终端 */
  'android-12':       { k: 'android', tag: '12',   c: '#16a34a', bg: '#e9fbf0', logo: 'android' },
  'android-13':       { k: 'android', tag: '13',   c: '#16a34a', bg: '#e9fbf0', logo: 'android' },
  'android-14':       { k: 'android', tag: '14',   c: '#16a34a', bg: '#e9fbf0', logo: 'android' },
  'ios-16':           { k: 'apple',   tag: '16',   c: '#334155', bg: '#f1f5f9', logo: 'apple' },
  'ios-17':           { k: 'apple',   tag: '17',   c: '#0f172a', bg: '#eef2f7' }
};

function osEmblemSpec(osId) {
  if (!osId) return null;
  if (OS_EMBLEMS[osId]) return OS_EMBLEMS[osId];
  const p = (typeof findOsProfile === 'function') ? findOsProfile(osId) : null;
  if (!p) return null;
  const tag = String(p.short || p.family || 'OS').replace(/[^A-Za-z0-9.]/g, '').slice(0, 4).toUpperCase() || 'OS';
  return { k: 'generic', tag, c: p.color || '#2563eb', bg: '#eef4fb' };
}

function osGlyphSvg(spec) {
  const k = spec.k, c = spec.c;
  /* 优先使用 Simple Icons 官方品牌路径（Windows 10/11、Ubuntu、Debian、Kali、Apple、Android、K8s、Docker…） */
  const official = (spec.logo && typeof OS_LOGO_PATHS !== 'undefined') ? OS_LOGO_PATHS[spec.logo] : null;
  if (official && official.d) {
    return `<g><path d="${official.d}" fill="${spec.logoC || official.c}"/></g>`;
  }
  switch (k) {
    case 'win7': return `<g transform="rotate(-6 12 12)">
      <path d="M2.4 5.6c3-1.2 6-1 8.6.5v5.4c-2.6-1.5-5.6-1.7-8.6-.5z" fill="#f25022"/>
      <path d="M12.4 6.6c3-1.2 6-1 8.8.5v5.4c-2.6-1.5-5.6-1.7-8.8-.5z" fill="#7fba00"/>
      <path d="M2.4 12.9c3-1.2 6-1 8.6.5V19c-2.6-1.5-5.6-1.7-8.6-.5z" fill="#00a4ef"/>
      <path d="M12.4 13.9c3-1.2 6-1 8.8.5V20c-2.6-1.5-5.6-1.7-8.8-.5z" fill="#ffb900"/>
    </g>`;
    case 'win10': return `<g fill="${c}">
      <path d="M2.6 5.4 11 4.2v7H2.6z"/><path d="M12.4 4 21.6 2.6v8.6h-9.2z" opacity=".82"/>
      <path d="M2.6 12.4H11v6.9l-8.4-1.1z" opacity=".78"/><path d="M12.4 12.4h9.2v8.6L12.4 19.7z" opacity=".6"/>
    </g>`;
    case 'win11': return `<g fill="${c}">
      <rect x="2.8" y="2.8" width="8.2" height="8.2" rx="2.2"/><rect x="13" y="2.8" width="8.2" height="8.2" rx="2.2" opacity=".8"/>
      <rect x="2.8" y="13" width="8.2" height="8.2" rx="2.2" opacity=".8"/><rect x="13" y="13" width="8.2" height="8.2" rx="2.2" opacity=".62"/>
    </g>`;
    case 'winsrv': {
      const n = spec.n || 2; let bars = '';
      for (let i = 0; i < n; i++) bars += `<rect x="${7 + i * 2}" y="15.9" width="1.2" height="3.4" rx=".5" fill="${c}"/>`;
      const winPath = (typeof OS_LOGO_PATHS !== 'undefined' && OS_LOGO_PATHS.windows) ? OS_LOGO_PATHS.windows.d : '';
      const mark = winPath
        ? `<g transform="translate(6.2 4.7) scale(.46)"><path d="${winPath}" fill="${c}"/></g>`
        : `<g fill="${c}"><rect x="7.1" y="6" width="3.8" height="3" rx=".5"/><rect x="12.9" y="6" width="3.8" height="3" rx=".5"/><rect x="7.1" y="10.1" width="3.8" height="3" rx=".5"/><rect x="12.9" y="10.1" width="3.8" height="3" rx=".5"/></g>`;
      return `<path d="M12 2.2 20.4 5.4v6.2c0 5.2-3.4 8.8-8.4 10.4C7 20.4 3.6 16.8 3.6 11.6V5.4z" fill="${c}" fill-opacity=".15" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>${mark}${bars}`;
    }
    case 'ubuntu': return `<circle cx="12" cy="12" r="9.4" fill="${c}"/>
      <circle cx="12" cy="12" r="5.4" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="7.4 3.9"/>
      <circle cx="12" cy="12" r="2.1" fill="#ffffff"/>
      <circle cx="12" cy="4.7" r="1.7" fill="#ffffff"/><circle cx="5.6" cy="16" r="1.7" fill="#ffffff"/><circle cx="18.4" cy="16" r="1.7" fill="#ffffff"/>`;
    case 'centos': return `<g fill="${c}">
      <path d="M12 2 15.2 7.8 12 10 8.8 7.8z"/><path d="M22 12 16.2 15.2 14 12l2.2-3.2z"/>
      <path d="M12 22 8.8 16.2 12 14l3.2 2.2z"/><path d="M2 12l5.8-3.2L10 12l-2.2 3.2z"/>
      <circle cx="12" cy="12" r="2.6"/>
    </g>`;
    case 'debian': return `<path d="M18.8 5.8c2.5 3.1 2 8.2-1.5 11.6-3.7 3.6-9 4-11.2 2-2-1.8.2-5.2 4.3-6.4 3.8-1.1 7.6-.3 8.9 2.3" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M15.8 10.3c1.3 1.7.6 4.1-1.7 5.1-1.7.8-3.6.4-4.4-.7" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="16.4" cy="18.8" r="1.3" fill="${c}"/>`;
    case 'rhel': return `<path d="M3.6 16.8c3.8 1.9 12.8 1.9 16.8 0 1.8-.8 1.4-2.8-.7-3.3-3-.8-5.8-.4-8.9 0-3 .4-5.6.5-7.4 1.4-.9.5-.9 1.4.2 1.9z" fill="${c}"/>
      <path d="M7.4 13.8c.4-3.4 2.5-8 5.4-9.8 1.5-.9 3.1-.6 3.6.7.5 1.3-.2 2.4-1.2 3.5-1.8 1.9-2.8 3.7-3.1 5.8" fill="${c}" fill-opacity=".78"/>`;
    case 'fedora': return `<circle cx="12" cy="12" r="9.4" fill="${c}"/>
      <path d="M13.3 19V10c0-2.3 1.4-3.8 3.6-3.8.9 0 1.8.2 2.4.5l-1 2.2c-.3-.2-.6-.2-1-.2-.9 0-1.5.6-1.5 1.8v1.2h3.1l-.5 2.3h-2.6V19z" fill="#ffffff"/>`;
    case 'rocky': return `<path d="M2.2 20 8.5 6.6 12.2 13.4 14.6 8.8 22 20z" fill="${c}"/>
      <path d="M8.5 6.6 11 11.2l-2.5 2.2-2.4-2.1z" fill="#ffffff" fill-opacity=".9"/>`;
    case 'alma': return `<path d="M12 2 14.7 8.4l6.8.5-5.2 4.5 1.6 6.6L12 16.5 6.1 20l1.6-6.6L2.5 8.9l6.8-.5z" fill="${c}"/>
      <path d="M12 8.4 14.2 14h-4.4z" fill="#ffffff" fill-opacity=".9"/>`;
    case 'arch': return `<path d="M12 2.2 22 21h-4.2l-1.9-4.2H8.1L6.2 21H2z" fill="${c}"/>
      <path d="M12 8.4l3 5.8H9z" fill="#ffffff" fill-opacity=".9"/>`;
    case 'kali': return `<path d="M20.6 3.4c-3.3.4-6 1.8-7.8 4.2L9 9l-4.2-2.2 2 4.4-4.5 2.4 5.2 1.1-1.5 4.4 4.2-2.8 3.2 4.6 1.2-5.4 4.9-2-3.7-1.5 2.3-2.2 2.2 1.2z" fill="${c}"/>
      <path d="M12.7 10l2.4-1.4 1.2 1.8-2.6 1.2z" fill="#ffffff"/><circle cx="14.6" cy="9.5" r=".7" fill="${c}"/>`;
    case 'alpine': return `<circle cx="17.6" cy="6.4" r="2.5" fill="${c}" fill-opacity=".5"/>
      <path d="M2 20 9.2 7.4l4 6.8 2.2-3.4L22 20z" fill="${c}"/>
      <path d="M9.2 7.4l2.7 4.4-2.7 2-1.9-2z" fill="#ffffff" fill-opacity=".9"/>`;
    case 'suse': return `<path d="M5.4 15.4c0-3.4 2.8-5.8 6.7-5.8 3.2 0 5.7 1.3 7.4 3.4l2.6-2.2c.8 2.2.4 4.2-1 5.7-1.3 1.5-2.5 2.9-5 3.7-2.5.8-5.4.5-7.5-.6-1.9-1-3.2-2.3-3.2-4.2z" fill="${c}"/>
      <path d="M10 11.4c-1.6-2.2-5-2.4-6.6-.4" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="15.8" cy="13.2" r="1.2" fill="#ffffff"/><circle cx="16.1" cy="13.2" r=".6" fill="#14532d"/>`;
    case 'mint': return `<path d="M20.6 3.4C11 3.4 4 8.8 4 16.2c0 2.2 1.4 4.3 3.4 4.3 6.9 0 13-6.4 13.2-17.1z" fill="${c}"/>
      <path d="M4.8 20.4C8.4 14 12.4 9.8 17.5 6.6" stroke="#ffffff" stroke-width="1.5" fill="none" stroke-linecap="round" opacity=".85"/>`;
    case 'letterD': return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}"/>
      <path d="M7.8 6.8h4.3c3.4 0 5.7 2 5.7 5.2s-2.3 5.2-5.7 5.2H7.8zm3 2.4v5.6h1.3c1.7 0 2.7-1 2.7-2.8s-1-2.8-2.7-2.8z" fill="#ffffff"/>`;
    case 'letterU': return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}"/>
      <path d="M6.9 6.4h3v6.8c0 1.8 1 2.8 2.5 2.8s2.5-1 2.5-2.8V6.4h3v7c0 3.5-2.2 5.6-5.5 5.6S6.9 16.9 6.9 13.4z" fill="#ffffff"/>
      <circle cx="18.6" cy="5.8" r="1.7" fill="#ef4444"/>`;
    case 'euler': return `<circle cx="12" cy="12" r="8.4" fill="none" stroke="${c}" stroke-width="3.2" stroke-dasharray="36 16.8" transform="rotate(-38 12 12)"/>
      <circle cx="12" cy="12" r="3.6" fill="${c}"/>
      <path d="M17.5 17.2c2.4 1.2 4.1 1 5.4-.6" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
    case 'kylin': return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="4.5" fill="#ffffff" stroke="${c}" stroke-width="1.6"/>
      <path d="M5.8 6.2h3v11.6h-3zM14 6.2l-4.1 5 4.5 6.6h-3.5L7.3 12.4l3.6-6.2z" fill="${c}"/>
      <path d="M18.2 4.6l.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.8 1 .3-2.1-1.5-1.5 2.1-.3z" fill="#f59e0b"/>`;
    case 'apple': return `<path d="M16.3 3.5c.2 1.8-.5 3.5-1.5 4.7-1 1.2-2.5 2-4 1.8-.2-1.7.5-3.3 1.5-4.5 1-1.2 2.6-2 4-2z" fill="${c}"/>
      <path d="M18.8 17.2c-.7 1.7-1.7 3.4-3 4.6-.9.8-1.7.7-2.6.3-.8-.4-1.5-.4-2.4 0-.9.4-1.6.5-2.5-.3-2.4-2.2-3.8-5.4-3.2-8.4.4-2.2 2-3.8 4.1-4.1 1.2-.2 2.3.4 3 .8.7-.4 1.8-1 3.2-.7 1.3.2 2.7 1 3.5 2.2-2.9 1.5-2.6 5.3.3 6.6z" fill="${c}"/>`;
    case 'openwrt': return `<circle cx="12" cy="18.4" r="2.2" fill="${c}"/>
      <path d="M7 14a7.2 7.2 0 0 1 10 0M3.6 10.2a12 12 0 0 1 16.8 0" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'pfsense': return `<path d="M12 2.3 20 5.2v6.2c0 5-3.2 8.4-8 10.3-4.8-1.9-8-5.3-8-10.3V5.2z" fill="${c}"/>
      <text x="12" y="15.3" text-anchor="middle" font-size="8.6" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="#ffffff">pf</text>`;
    case 'routeros': return `<rect x="2.4" y="3" width="19.2" height="18" rx="4" fill="${c}"/>
      <path d="M6.4 16V8l2.8 4L12 8l2.8 4L17.6 8v8h-2.3v-3.8L13 15.2h-2L8.7 12.2V16z" fill="#ffffff"/>
      <circle cx="18.4" cy="5" r="1.6" fill="#ef4444"/>`;
    case 'cisco': return `<g fill="${c}"><rect x="2.6" y="5" width="2.6" height="6" rx="1"/><rect x="7.6" y="7" width="2.6" height="9" rx="1"/><rect x="12.6" y="3" width="2.6" height="17" rx="1"/><rect x="17.6" y="6" width="2.6" height="11" rx="1"/></g>
      <path d="M2 18.5h20" stroke="${c}" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>`;
    case 'forti': return `<path d="M12 2.3 20.5 5.4v6.3c0 5.2-3.5 8.7-8.5 10.4C7 20.4 3.5 16.9 3.5 11.7V5.4z" fill="${c}"/>
      <path d="M7 8.4h10v2.1H7zM7 12h3.1v3H7zM13.9 12H17v3h-3.1zM9.6 16.1h4.8V18H9.6z" fill="#ffffff"/>`;
    case 'palo': return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="4.5" fill="${c}"/>
      <path d="M12 5c2.8 3.2 4.6 5.4 4.6 8.2 0 2.8-2 4.8-4.6 4.8s-4.6-2-4.6-4.8c0-2.8 1.8-5 4.6-8.2z" fill="#ffffff"/>
      <circle cx="12" cy="13" r="1.4" fill="${c}"/>`;
    case 'f5': return `<circle cx="12" cy="12" r="9.4" fill="${c}"/>
      <text x="12" y="15.5" text-anchor="middle" font-size="8.8" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="#ffffff">F5</text>`;
    case 'vmware': return `<rect x="2.6" y="2.6" width="11" height="11" rx="2.8" fill="${c}"/>
      <rect x="10.4" y="10.4" width="11" height="11" rx="2.8" fill="${c}" opacity=".55"/>
      <path d="M6.2 6.6l2.2 5.2 2.2-5.2" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'esxi': return `<rect x="5" y="2.8" width="14" height="18.4" rx="3" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-width="1.6"/>
      <path d="M8 7h8M8 11h8M8 15h5" stroke="${c}" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="15.6" r="1.2" fill="${c}"/>`;
    case 'android': return `<path d="M7 10a5 5 0 0 1 10 0z" fill="${c}"/>
      <path d="M8.5 4.3 10 6.6M15.5 4.3 14 6.6" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="10" cy="8.2" r=".8" fill="#ffffff"/><circle cx="14" cy="8.2" r=".8" fill="#ffffff"/>
      <rect x="7" y="11.2" width="10" height="8" rx="2" fill="${c}"/>
      <circle cx="10.5" cy="15" r=".8" fill="#ffffff" fill-opacity=".85"/><circle cx="13.5" cy="15" r=".8" fill="#ffffff" fill-opacity=".85"/>`;
    case 'k8s': return `<path d="M12 2.2 20.6 6.5v9L12 19.8 3.4 15.5v-9z" fill="${c}" fill-opacity=".18" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="12" cy="11" r="2.4" fill="${c}"/>
      <g stroke="${c}" stroke-width="1.5" stroke-linecap="round"><path d="M12 4.8v3.8M12 13.4v3.8M6 8.2l3.5 1.8M14.5 12l3.5 1.8M18 8.2l-3.5 1.8M9.5 12 6 13.8"/></g>
      <circle cx="12" cy="11" r="5.8" fill="none" stroke="${c}" stroke-width="1.3" stroke-dasharray="2 2" opacity=".7"/>`;
    case 'docker': return `<g fill="${c}"><rect x="9.4" y="8.2" width="3.2" height="3.2" rx=".6"/><rect x="13.1" y="8.2" width="3.2" height="3.2" rx=".6"/><rect x="13.1" y="4.7" width="3.2" height="3.2" rx=".6"/><rect x="16.8" y="8.2" width="3.2" height="3.2" rx=".6"/></g>
      <path d="M2.2 13.2c2 .6 3.9.6 5.5.1 1.9 2.4 5.2 3.5 8.8 3.5 4.3 0 7.5-1.6 9-4.7 1.2.2 2.3-.1 3.2-1-.9-.9-2.1-1.2-3.4-1l-.5-1.7c-1.3.2-2.3.8-2.9 1.7-.7-1.3-2-2-3.6-2v1.6H2.2z" fill="${c}"/>
      <circle cx="18.8" cy="13" r=".75" fill="#ffffff"/>`;
    case 'podman': return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}"/>
      <path d="M7.8 6.8h4.4c2.8 0 4.6 1.7 4.6 4.3s-1.8 4.4-4.6 4.4h-1.8v3.7H7.8zm2.5 2.1v4.4h1.7c1.4 0 2.2-.8 2.2-2.2s-.8-2.2-2.2-2.2z" fill="#ffffff"/>
      <circle cx="18.4" cy="5.8" r="1.5" fill="#fbbf24"/>`;
    case 'containerd': return `<path d="M12 2.6 18.2 6v6.6L12 16 5.8 12.6V6z" fill="${c}" opacity=".85"/>
      <path d="M12 11.6 18.2 15v3.8L12 22l-6.2-3.2V15z" fill="${c}" opacity=".45"/>
      <path d="M8.5 11.8 12 13.7l3.5-1.9M12 13.7v4.2" stroke="#ffffff" stroke-width="1.2" fill="none" opacity=".9"/>`;
    default: return `<rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5" fill="${spec.bg || '#eef4fb'}" stroke="${c}" stroke-width="1.6"/>
      <text x="12" y="15.4" text-anchor="middle" font-size="8" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="${c}">${esc(String(spec.tag || 'OS').slice(0, 3))}</text>`;
  }
}

/* 经典白底风格：桌面 / 笔记本 / 移动终端 / 服务器 / 终端组直接把系统徽标画进屏幕 */
const OS_SCREEN_BOXES = {
  pc:     { x: 11,   y: 12,   w: 30, h: 20, rx: 2,   gx: 12.8, gy: 13.0, gs: 0.80, px: 36.6, py: 27.8, fs: 4.4 },
  laptop: { x: 14.5, y: 11,   w: 35, h: 25, rx: 2,   gx: 16.4, gy: 12.4, gs: 0.86, px: 44.0, py: 32.3, fs: 5.0 },
  mobile: { x: 18.5, y: 8.5,  w: 27, h: 45, rx: 3.5, gx: 20.6, gy: 10.2, gs: 0.92, px: 32.0, py: 43.2, fs: 5.6 },
  client: { x: 9.5,  y: 14.5, w: 21, h: 14, rx: 1.6, gx: 11.2, gy: 14.9, gs: 0.56, px: 25.2, py: 25.8, fs: 3.8 },
  server: { x: 21,   y: 28,   w: 22, h: 19, rx: 2.5, gx: 22.6, gy: 29.0, gs: 0.68, px: 37.0, py: 43.6, fs: 4.2 }
};

function osScreenOverlay(type, spec) {
  const b = OS_SCREEN_BOXES[type];
  if (!b) return osBadgeOverlay(spec);
  const glyph = osGlyphSvg(spec);
  const tag = String(spec.tag || '').slice(0, 4);
  const fs = tag.length >= 4 ? Math.min(b.fs, 3.8) : tag.length === 3 ? Math.min(b.fs, 4.3) : b.fs;
  const pillW = Math.max(4.8, tag.length * fs * 0.62 + 2.6), pillH = fs + 1.7;
  const pillX = Math.min(b.px, b.x + b.w - pillW / 2 - 0.8);
  return `<g class="os-screen">`
    + `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.rx}" fill="${spec.bg}" stroke="${spec.c}" stroke-opacity=".5" stroke-width="1.2"/>`
    + `<g transform="translate(${b.gx} ${b.gy}) scale(${b.gs})">${glyph}</g>`
    + `<rect x="${(pillX - pillW / 2).toFixed(1)}" y="${(b.py - pillH / 2).toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH.toFixed(1)}" rx="${(pillH / 2).toFixed(1)}" fill="#ffffff" fill-opacity=".94" stroke="${spec.c}" stroke-opacity=".4" stroke-width=".7"/>`
    + `<text x="${pillX.toFixed(1)}" y="${(b.py + fs * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="800" font-family="Segoe UI,Arial,sans-serif" fill="${spec.c}">${esc(tag)}</text>`
    + `</g>`;
}

function osBadgeOverlay(spec) {
  const glyph = osGlyphSvg(spec);
  return `<g class="os-badge" transform="translate(37.2 37.2)">`
    + `<rect x="0" y="0" width="26" height="26" rx="8" fill="#ffffff" stroke="${spec.c}" stroke-width="1.6"/>`
    + `<g transform="translate(1.5 1.5) scale(.958)">${glyph}</g>`
    + `</g>`;
}

/* 设备图示在 64 视框中留白偏多：整体放大 6% 填充图标壳，描边仍在视框内 */
function scaleClassicArt(svg) {
  const m = /^<svg([^>]*)>([\s\S]*)<\/svg>$/.exec(svg);
  if (!m) return svg;
  return `<svg${m[1]}><g transform="translate(-1.92 -1.92) scale(1.06)">${m[2]}</g></svg>`;
}
function classicSvgRaw(type, osId) {
  const base = CLASSIC_ICONS[type] || CLASSIC_ICONS.server;
  const spec = osEmblemSpec(osId);
  if (!spec) return scaleClassicArt(base);
  /* 集群 / 存储细分图标本身已带官方品牌标志与类型标签，避免在右下角重复叠加同一徽标 */
  if (type === 'k8s' || type === 'docker' || type === 'nas' || type === 'san' || type === 'objectstore') return scaleClassicArt(base);
  const overlay = OS_SCREEN_BOXES[type] ? osScreenOverlay(type, spec) : osBadgeOverlay(spec);
  return scaleClassicArt(base.replace('</svg>', overlay + '</svg>'));
}

function darkSvgRaw(type, osId) {
  const base = ICONS[type] || ICONS.server;
  const spec = osEmblemSpec(osId);
  if (!spec) return base;
  if (type === 'k8s' || type === 'docker' || type === 'nas' || type === 'san' || type === 'objectstore') return base;
  return base.replace('</svg>', osBadgeOverlay(spec) + '</svg>');
}

/* 存储细分推断：显式类型优先，其次按名称 / 型号识别 NAS、SAN、对象存储 */
function inferStorageType(node) {
  const s = `${(node && node.name) || ''} ${(node && node.model) || ''}`.toLowerCase();
  if (/对象存储|\boss\b|\bs3\b|minio|ceph\s*rgw|\bswift\b/.test(s)) return 'objectstore';
  if (/\bnas\b|\bnfs\b|\bsmb\b|samba|群晖|synology|qnap|威联通|truenas/.test(s)) return 'nas';
  if (/\bsan\b|光纤存储|\bfc\b|iscsi/.test(s)) return 'san';
  return '';
}

/* 节点图标视觉解析：返回实际绘制的设备类型与用于徽标的 OS 档案 */
function cyrilVisualForNode(node) {
  if (!node) return { type: 'server', osId: '' };
  let type = NODE_TYPES[node.type] ? node.type : 'server';
  const explicitOs = (node.osId && typeof findOsProfile === 'function' && findOsProfile(node.osId)) ? node.osId : '';
  if (type === 'storage') {
    const inf = inferStorageType(node);
    if (inf) type = inf;
    return { type, osId: explicitOs };
  }
  let osId = explicitOs;
  if (!osId && typeof inferOsId === 'function') {
    osId = inferOsId(`${node.model || ''} ${node.name || ''}`) || '';
  }
  return { type, osId };
}

/* 节点图标缓存键：包含 OS 变体（经典与暗色、动/静态分别独立） */
function cyrilArtKey(node) {
  const v = cyrilVisualForNode(node);
  if (node.iconStyle === 'classic') return 'c:' + v.type + ':' + resolveNodeMotion(node) + (v.osId ? ':o:' + v.osId : '');
  return 'd:' + v.type + (v.osId ? ':o:' + v.osId : '');
}

/* 节点次级说明：IP 优先；容器 / 存储阵列推断后显示具体类型（K8S / DOCKER / NAS / SAN / S3 等） */
function nodeMetaText(node) {
  if (!node) return '';
  if (node.ip) return node.ip;
  if (node.type === 'custom') return 'CUSTOM';
  const v = cyrilVisualForNode(node);
  const raw = `${node.model || ''} ${node.name || ''}`.toLowerCase();
  if (v.type === 'container' || v.type === 'k8s' || v.type === 'docker' || node.type === 'container' || node.type === 'k8s' || node.type === 'docker') {
    if (/openshift|\bocp\b/.test(raw)) return 'OPENSHIFT';
    if (/kubernetes|\bk8s\b|kube-?adm|kubelet/.test(raw)) return 'K8S';
    if (/\bpodman\b/.test(raw)) return 'PODMAN';
    if (/containerd/.test(raw)) return 'CONTAINERD';
    if (/\bdocker\b|\bswarm\b/.test(raw)) return 'DOCKER';
    const p = typeof findOsProfile === 'function' ? findOsProfile(v.osId) : null;
    if (p && p.kind === 'container') return p.family === 'Kubernetes' ? 'K8S' : String(p.family || 'CONTAINER').toUpperCase();
    if (NODE_TYPES[node.type] && node.type !== 'container') return NODE_TYPES[node.type].sub;
  }
  if (NODE_TYPES[v.type] && v.type !== node.type) return NODE_TYPES[v.type].sub;
  return (NODE_TYPES[node.type] || NODE_TYPES.server).sub;
}