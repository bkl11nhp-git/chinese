// Ghi kết quả từng câu vào review_events để thống kê "Khả năng ghi nhớ" và tỷ lệ nhớ đúng luôn cập nhật.
// Câu gắn với từ: ghi theo từng từ (mode quyết định có đổi lịch ôn hay không). Câu không gắn từ: ghi một lượt chung.

const HAN = /[㐀-鿿]/;
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Nội dung ngắn của một câu hỏi: { zh, vi } (câu tiếng Trung + nghĩa) hoặc null. */
export function exItem(ex) {
  if (!ex) return null;
  const ans = Array.isArray(ex.answer) ? (ex.type === 'reorder' ? ex.answer.join('') : ex.answer[0]) : ex.answer;
  const zh = [ex.zh, ex.qa?.a?.zh, ex.target, ex.speak, ans, ex.word].find((x) => typeof x === 'string' && HAN.test(x));
  if (!zh) return null;
  const vi = [ex.qa?.a?.vi, ex.meaning, ex.prompt].find((x) => typeof x === 'string' && x.trim() && !HAN.test(x));
  return { zh: cut(zh.trim(), 40), vi: vi ? cut(vi.trim(), 80) : null };
}

/**
 * @param {object} repo
 * @param {Array<string>} cardIds  từ liên quan (có thể rỗng)
 * @param {boolean} ok
 * @param {{activity:string, sessionId?:string, mode?:'light'|'log'|'full'}} o
 *   mode 'light': từ đã học được cập nhật nhẹ lịch ôn; 'log': chỉ ghi lượt, không đổi lịch ôn.
 */
export async function recordAnswer(repo, cardIds, ok, { activity, sessionId = null, mode = 'light', ex = null }) {
  const quality = ok ? 4 : 2;
  const ids = [...new Set(cardIds || [])].filter(Boolean);
  // Câu không gắn từ (dịch, đọc, nói…): ghi kèm nội dung câu để nhật ký biết đã luyện câu nào.
  if (!ids.length) return repo.logActivity({ activity, quality, sessionId, item: exItem(ex) });
  for (const id of ids) await repo.recordReview({ cardId: id, quality, activity, sessionId, mode });
}
