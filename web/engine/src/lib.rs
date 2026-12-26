#![no_std]

use core::panic::PanicInfo;
use core::cell::UnsafeCell;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

const MAXN: usize = 512;
const PI: f32 = 3.141592653589793;
const FRAC_PI_2: f32 = 1.5707963267948966;
const TAU: f32 = 6.283185307179586;
const INV_TAU: f32 = 0.15915494309189535;

struct SyncCell<T>(UnsafeCell<T>);
unsafe impl<T> Sync for SyncCell<T> {}
impl<T> SyncCell<T> { const fn new(v: T) -> Self { Self(UnsafeCell::new(v)) } }

const MAXL: usize = 4096;
const MAXE: usize = 8192;

static DX: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
static DY: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
/* 布局内核输入/输出缓冲区（JS 通过 cyril_layout_view 获取地址写入） */
static LX: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
static LY: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
static LE: SyncCell<[u32; MAXE]> = SyncCell::new([0; MAXE]);
static LVIEW: SyncCell<[u32; 3]> = SyncCell::new([0; 3]);

/* 仿真内核输入/输出缓冲区 */
static S_FROM: SyncCell<[u32; MAXL]> = SyncCell::new([0; MAXL]);
static S_TO: SyncCell<[u32; MAXL]> = SyncCell::new([0; MAXL]);
static S_BW: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_BASE: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_LAT: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_PHASE: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_HF: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_OFF: SyncCell<[u8; MAXN]> = SyncCell::new([0; MAXN]);
static S_FLOW: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_UTIL: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_LOSS: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_LATOUT: SyncCell<[f32; MAXL]> = SyncCell::new([0.0; MAXL]);
static S_CNT: SyncCell<[u8; MAXL]> = SyncCell::new([0; MAXL]);
static S_FLAGS: SyncCell<[u8; MAXL]> = SyncCell::new([0; MAXL]);
static S_NIN: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
static S_NOUT: SyncCell<[f32; MAXN]> = SyncCell::new([0.0; MAXN]);
static SVIEW: SyncCell<[u32; 16]> = SyncCell::new([0; 16]);

#[inline]
fn addr_u32<T>(p: *const T) -> u32 { p as usize as u32 }

#[inline]
fn sqrtf(x: f32) -> f32 {
    if x <= 0.0 { return 0.0; }
    /* 快速平方根：bit 级初值 + 两次牛顿迭代，误差 < 1e-5，不依赖 std */
    let bits = 0x5f3759dfu32.wrapping_sub(x.to_bits() >> 1);
    let y0 = f32::from_bits(bits);
    let half = 0.5 * x;
    let y1 = y0 * (1.5 - half * y0 * y0);
    let y2 = y1 * (1.5 - half * y1 * y1);
    x * y2
}

#[inline]
fn floorf(x: f32) -> f32 {
    let t = (x as i64) as f32;
    if t > x { t - 1.0 } else { t }
}

#[inline]
fn roundf(x: f32) -> f32 {
    let t = (x as i64) as f32;
    if x >= 0.0 {
        if x - t >= 0.5 { t + 1.0 } else { t }
    } else if t - x >= 0.5 { t - 1.0 } else { t }
}

/* 轻量 sin 近似：先归一到 [-pi/2, pi/2]，再用 9 阶泰勒多项式，足够流量波动/攻击波形使用 */
#[inline]
fn sinf(x: f32) -> f32 {
    let k = floorf(x * INV_TAU);
    let mut y = x - k * TAU;
    if y >= PI { y -= TAU; }
    if y > FRAC_PI_2 {
        y = PI - y;
    } else if y < -FRAC_PI_2 {
        y = -PI - y;
    }
    let y2 = y * y;
    y * (1.0 - y2 * (0.16666667 - y2 * (0.008333334 - y2 * (0.0001984127 - y2 * 0.000002755732))))
}

#[inline]
fn cosf(x: f32) -> f32 {
    sinf(x + FRAC_PI_2)
}

/// 力导向自动布局内核（与 JS 回退算法逐迭代一致）
/// JS 先把节点坐标写入 cyril_layout_view()[0..2]，边索引写入 view[2]；调用后读回 view[0..2]。
/// 返回实际迭代次数；n 超限或参数非法返回 0。
#[no_mangle]
pub extern "C" fn cyril_layout_run(n: u32, m: u32) -> u32 {
    let n = n as usize;
    let m = m as usize;
    if n < 2 || n > MAXN || m > MAXE {
        return 0;
    }
    let x = unsafe { &mut *LX.0.get() };
    let y = unsafe { &mut *LY.0.get() };
    let e = unsafe { &*LE.0.get() };
    let dx = unsafe { &mut *DX.0.get() };
    let dy = unsafe { &mut *DY.0.get() };
    let k = sqrtf((1120.0f32 * 640.0) / (n as f32)) * 0.56;
    let mut iter: u32 = 0;
    while iter < 220 {
        let mut i = 0usize;
        while i < n {
            dx[i] = 0.0;
            dy[i] = 0.0;
            i += 1;
        }
        i = 0;
        while i < n {
            let mut j = i + 1;
            while j < n {
                let ddx = x[i] - x[j];
                let ddy = y[i] - y[j];
                let mut d = sqrtf(ddx * ddx + ddy * ddy);
                if d < 0.01 { d = 0.01; }
                let f = (k * k) / d;
                let ux = ddx / d;
                let uy = ddy / d;
                dx[i] += ux * f;
                dy[i] += uy * f;
                dx[j] -= ux * f;
                dy[j] -= uy * f;
                j += 1;
            }
            i += 1;
        }
        let mut q = 0usize;
        while q < m {
            let ia = e[q * 2] as usize;
            let ib = e[q * 2 + 1] as usize;
            if ia < n && ib < n {
                let ddx = x[ia] - x[ib];
                let ddy = y[ia] - y[ib];
                let mut d = sqrtf(ddx * ddx + ddy * ddy);
                if d < 0.01 { d = 0.01; }
                let f = (d * d) / k * 0.9;
                let ux = ddx / d;
                let uy = ddy / d;
                dx[ia] -= ux * f;
                dy[ia] -= uy * f;
                dx[ib] += ux * f;
                dy[ib] += uy * f;
            }
            q += 1;
        }
        let temp = {
            let t = 44.0 * (1.0 - (iter as f32) / 220.0);
            if t < 1.5 { 1.5 } else { t }
        };
        i = 0;
        while i < n {
            dx[i] -= x[i] * 0.05;
            dy[i] -= y[i] * 0.07;
            let mut len = sqrtf(dx[i] * dx[i] + dy[i] * dy[i]);
            if len < 0.01 { len = 0.01; }
            let step = if len < temp { len } else { temp };
            x[i] += (dx[i] / len) * step;
            y[i] += (dy[i] / len) * step;
            i += 1;
        }
        iter += 1;
    }
    iter
}

/// 返回布局缓冲区地址表 [x, y, edges] 的指针（3 个 u32）
#[no_mangle]
pub extern "C" fn cyril_layout_view() -> u32 {
    let v = unsafe { &mut *LVIEW.0.get() };
    v[0] = addr_u32(core::ptr::addr_of!(*unsafe { &*LX.0.get() }) as *const f32);
    v[1] = addr_u32(core::ptr::addr_of!(*unsafe { &*LY.0.get() }) as *const f32);
    v[2] = addr_u32(core::ptr::addr_of!(*unsafe { &*LE.0.get() }) as *const u32);
    addr_u32(core::ptr::addr_of!(*v) as *const u32)
}

/// 批量流量仿真内核：mode 0=normal 1=peak 2=attack 3=outage
/// JS 先把输入写入 cyril_sim_view() 给出的 16 个缓冲区，再调用 cyril_sim_run 读取输出。
#[no_mangle]
pub extern "C" fn cyril_sim_run(
    clock: f32,
    mode: u32,
    n_links: u32,
    failed_idx: i32,
    failed_from: i32,
    failed_to: i32,
    target_idx: i32,
    n_nodes: u32,
) -> u32 {
    let n = n_links as usize;
    let nn = n_nodes as usize;
    if n == 0 || n > MAXL || nn == 0 || nn > MAXN {
        return 0;
    }
    let from = unsafe { &*S_FROM.0.get() };
    let to = unsafe { &*S_TO.0.get() };
    let bw = unsafe { &*S_BW.0.get() };
    let bs = unsafe { &*S_BASE.0.get() };
    let lt = unsafe { &*S_LAT.0.get() };
    let ph = unsafe { &*S_PHASE.0.get() };
    let hf = unsafe { &*S_HF.0.get() };
    let off = unsafe { &*S_OFF.0.get() };
    let flow_o = unsafe { &mut *S_FLOW.0.get() };
    let util_o = unsafe { &mut *S_UTIL.0.get() };
    let loss_o = unsafe { &mut *S_LOSS.0.get() };
    let lat_o = unsafe { &mut *S_LATOUT.0.get() };
    let cnt_o = unsafe { &mut *S_CNT.0.get() };
    let flg_o = unsafe { &mut *S_FLAGS.0.get() };
    let nin = unsafe { &mut *S_NIN.0.get() };
    let nout = unsafe { &mut *S_NOUT.0.get() };
    let mut k = 0usize;
    while k < nn { nin[k] = 0.0; nout[k] = 0.0; k += 1; }
    let mut i = 0usize;
    while i < n {
        let a = from[i] as usize;
        let b = to[i] as usize;
        if a >= nn || b >= nn { i += 1; continue; }
        let p = ph[i];
        let cap_base = if bw[i] > 10.0 { bw[i] } else { 10.0 };
        let base_t = if bs[i] > 0.0 { bs[i] } else { 0.0 };
        let mut down = false;
        let mut mal = false;
        let mut flow = 0.0f32;
        if off[a] != 0 || off[b] != 0 {
            down = true;
        } else if mode == 3 && (i as i32) == failed_idx {
            down = true;
        }
        if !down {
            let wave = 1.0 + sinf(clock * 0.55 + p) * 0.055 + sinf(clock * 1.7 + p * 1.7) * 0.03;
            flow = base_t * wave;
            if mode == 1 {
                flow *= 1.68 + 0.1 * sinf(clock * 0.42 + p);
            } else if mode == 2 {
                if target_idx >= 0 && (a as i32 == target_idx || b as i32 == target_idx) {
                    mal = true;
                    let attack_flow = cap_base * (0.85 + 0.1 * sinf(clock * 2.1 + p));
                    if flow * 2.8 > attack_flow { flow = flow * 2.8; } else { flow = attack_flow; }
                } else {
                    flow *= 1.12;
                }
            } else if mode == 3 && failed_from >= 0 && failed_to >= 0 {
                let ff = failed_from as usize;
                let ft = failed_to as usize;
                if a == ff || b == ff || a == ft || b == ft { flow *= 1.26; }
            }
            if flow < 0.0 { flow = 0.0; }
            let cap = cap_base * 0.985;
            if flow > cap { flow = cap; }
        }
        let util = if down { 0.0 } else { flow / cap_base };
        let loss = if down {
            100.0
        } else if util > 0.85 {
            let v = (util - 0.85) * 72.0 + 1.0 + 0.7 * sinf(clock * 3.0 + p);
            if v > 16.0 { 16.0 } else { v }
        } else {
            let v = (util - 0.62) * 2.2;
            if v > 0.0 { v } else { 0.0 }
        };
        let lat_base = if lt[i] > 0.2 { lt[i] } else if lt[i] > 0.0 { lt[i] } else { 2.0 };
        let mut lat = if down { 0.0 } else { lat_base * (1.0 + util * util * util * 2.3) };
        if !down {
            if util > 0.85 { lat += (util - 0.85) * 95.0; }
            if mal { lat += 6.0; }
            if lat < 0.2 { lat = 0.2; }
        }
        let mut cnt = 2.0 + util * 6.0 + if mal { 1.0 } else { 0.0 } + if mode == 1 { 0.5 } else { 0.0 };
        cnt = roundf(cnt);
        if cnt < 2.0 { cnt = 2.0; }
        if cnt > 8.0 { cnt = 8.0; }
        flow_o[i] = flow;
        util_o[i] = util;
        loss_o[i] = loss;
        lat_o[i] = lat;
        cnt_o[i] = cnt as u8;
        flg_o[i] = (if down { 1u8 } else { 0u8 }) | (if mal { 2u8 } else { 0u8 });
        if !down {
            let split = 0.48 + (hf[i] - 0.5) * 0.14;
            nout[a] += flow * split;
            nin[a] += flow * (1.0 - split);
            nout[b] += flow * (1.0 - split);
            nin[b] += flow * split;
        }
        i += 1;
    }
    n as u32
}

/// 返回仿真缓冲区地址表指针（16 个 u32）：from,to,bw,base,lat,phase,hf,offline,flow,util,loss,latout,count,flags,nin,nout
#[no_mangle]
pub extern "C" fn cyril_sim_view() -> u32 {
    let v = unsafe { &mut *SVIEW.0.get() };
    v[0] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_FROM.0.get() }) as *const u32);
    v[1] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_TO.0.get() }) as *const u32);
    v[2] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_BW.0.get() }) as *const f32);
    v[3] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_BASE.0.get() }) as *const f32);
    v[4] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_LAT.0.get() }) as *const f32);
    v[5] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_PHASE.0.get() }) as *const f32);
    v[6] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_HF.0.get() }) as *const f32);
    v[7] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_OFF.0.get() }) as *const u8);
    v[8] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_FLOW.0.get() }) as *const f32);
    v[9] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_UTIL.0.get() }) as *const f32);
    v[10] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_LOSS.0.get() }) as *const f32);
    v[11] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_LATOUT.0.get() }) as *const f32);
    v[12] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_CNT.0.get() }) as *const u8);
    v[13] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_FLAGS.0.get() }) as *const u8);
    v[14] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_NIN.0.get() }) as *const f32);
    v[15] = addr_u32(core::ptr::addr_of!(*unsafe { &*S_NOUT.0.get() }) as *const f32);
    addr_u32(core::ptr::addr_of!(*v) as *const u32)
}

#[no_mangle]
pub extern "C" fn cyril_sin(x: f32) -> f32 { sinf(x) }
#[no_mangle]
pub extern "C" fn cyril_cos(x: f32) -> f32 { cosf(x) }
