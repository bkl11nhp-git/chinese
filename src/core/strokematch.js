// So một nét viết tay với nét mẫu (đường tâm "median" của hanzi-writer-data). Hàm thuần.
// Toạ độ đều là hệ màn hình 0–1024 (y hướng xuống). Chấm: vị trí, hướng viết, độ dài.

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const pathLen = (pts) => pts.reduce((s, p, i) => (i ? s + dist(p, pts[i - 1]) : 0), 0);

/** Lấy lại n điểm cách đều theo độ dài đường. */
export function resample(pts, n = 16) {
  if (!pts.length) return [];
  if (pts.length === 1) return Array.from({ length: n }, () => [...pts[0]]);
  const total = pathLen(pts) || 1;
  const step = total / (n - 1);
  const out = [[...pts[0]]];
  let acc = 0;
  let prev = pts[0];
  for (let i = 1; i < pts.length && out.length < n; i++) {
    let cur = pts[i];
    let d = dist(prev, cur);
    while (acc + d >= step && out.length < n) {
      const t = (step - acc) / d;
      const q = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])];
      out.push(q);
      prev = q; d = dist(prev, cur); acc = 0;
    }
    acc += d; prev = cur;
  }
  while (out.length < n) out.push([...pts.at(-1)]);
  return out;
}

const avgDist = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;

/** Đổi median của dữ liệu (y hướng lên, gốc 900) sang toạ độ màn hình. */
export const medianToScreen = (m) => m.map(([x, y]) => [x, 900 - y]);

/**
 * user, median: mảng điểm [x, y] cùng hệ màn hình 0–1024.
 * Trả về { ok, reason: null | 'far' | 'dir' | 'short' | 'long' }.
 */
export function matchStroke(user, median) {
  if (user.length < 2) user = [user[0], user[0]];
  const ml = pathLen(median), ul = pathLen(user);
  const short = ml < 160; // chấm, nét rất ngắn
  const u = resample(user), m = resample(median);
  const fwd = avgDist(u, m), back = avgDist(u, [...m].reverse());
  const tol = short ? 190 : 150;
  if (Math.min(fwd, back) > tol) return { ok: false, reason: 'far' };
  if (!short && back < fwd * 0.75) return { ok: false, reason: 'dir' };
  if (fwd > tol) return { ok: false, reason: 'far' };
  if (!short && ul < ml * 0.4) return { ok: false, reason: 'short' };
  if (ul > Math.max(ml * 2.4, 260)) return { ok: false, reason: 'long' };
  return { ok: true, reason: null };
}

/** Tên nét theo hình dạng median (gần đúng, để gọi tên khi luyện). */
export function strokeName(median) {
  const m = resample(medianToScreen(median), 12);
  const [a, b] = [m[0], m.at(-1)];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = pathLen(m);
  if (len < 160) return 'Chấm';
  // Có gập: tìm điểm đổi hướng mạnh
  for (let i = 1; i < m.length - 1; i++) {
    const v1 = [m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]], v2 = [m[i + 1][0] - m[i][0], m[i + 1][1] - m[i][1]];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1);
    if (cos < 0.2) return 'Nét gập';
  }
  if (Math.abs(dy) < Math.abs(dx) * 0.4) return 'Ngang';
  if (Math.abs(dx) < Math.abs(dy) * 0.35) return 'Sổ';
  if (dx < 0 && dy > 0) return 'Phẩy';
  if (dx > 0 && dy > 0) return 'Mác';
  if (dx > 0 && dy < 0) return 'Hất';
  return 'Nét';
}
