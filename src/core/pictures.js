// Học với hình: chọn từ có hình, tránh hình dễ nhầm, tạo câu hỏi "Học với hình ảnh". Hàm thuần.
// pics: { từ: [icon chính, icon phụ?] } (src/features/pictures/pics.json).

import { shuffle } from './exercises.js';

export const cleanWord = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();
export const picOf = (pics, hanzi) => (pics ? pics[hanzi] || pics[cleanWord(hanzi)] || null : null);

// Không minh họa nghĩa ngữ pháp hoặc họ người bằng hình của từ đồng âm.
const noPicture = new Set(['L17-门', 'TR1-关', 'L22-对', 'L30-好']);
export function pictureKey(hanzi, cardId) {
  if (noPicture.has(cardId)) return null;
  return cardId === 'L23-米' ? cardId : hanzi;
}
function hasPicture(pics, c) {
  return c && pictureKey(c.hanzi, c.id) && picOf(pics, c.hanzi);
}
// Câu ghép không có mã thẻ để phân biệt nghĩa của từng từ.
const ambiguous = new Set(['米', '块', '门', '关', '对', '好', '开', '打', '点', '分']);
const storyPicture = (pics, w) => !ambiguous.has(w) && picOf(pics, w);

// Giữ mã thẻ khi các phương án được chuyển thành chữ để chấm bài.
function pictureOptions(cards, rand) {
  const choices = shuffle(cards, rand);
  return { options: choices.map(c => c.hanzi), optionIds: choices.map(c => c.id) };
}
// Từ gần nghĩa: hình khác nhau nhưng dễ chọn nhầm, không đặt cạnh nhau làm phương án.
const NEAR = [
  ['快', '块', '块（元）'], ['笔', '写'], ['日', '月', '年'], ['杯', '水', '牛奶'], ['公园', '花'],
  ['高兴', '快乐', '愉快', '喜欢', '满意', '笑', '好', '心情', '感兴趣', '有意思'], ['难过', '哭', '寂寞', '失眠', '疼', '头疼'],
  ['大夫', '看病', '检查', '医院', '病', '病人', '感冒', '发烧', '咳嗽', '化验'], ['超市', '商店', '买', '卖', '东西', '书店'],
  ['书', '读', '念', '课文', '阅读', '词典', '图书馆', '预习', '复习', '学习', '学'], ['信', '寄', '发', '收', '回信', '伊妹儿', '邮局', '邮票', '包裹', '邮包'],
  ['说', '谈', '聊天儿', '会话', '口语', '问', '打听', '流利', '语言', '叫'], ['老师', '教', '教授', '课', '上课', '教室'], ['懂', '知道', '灯', '记住', '记', '想'],
  ['房子', '家', '住', '宿舍', '房间'], ['努力', '锻炼', '运动', '体育', '重'], ['考', '考试', '成绩', '练习', '功课'],
  ['我', '我们', '参加', '人', '你', '您', '他', '她', '他们', '大家', '朋友', '同学', '女', '男', '谁'], ['学生', '留学生', '留学', '大学', '学校', '毕业', '开学'],
  ['楼', '公司', '办公室', '办公', '职员', '工作', '秘书', '营业员'], ['电话', '手机', '打（电话）', '喂', '开机', '关机'], ['休息', '睡觉', '起床', '午觉', '床', '卧室', '同屋'],
  ['请', '谢谢', '感谢', '对不起', '帮', '您'], ['表演', '节目', '京剧', '电视剧', '电影', '文化', '电视', '电视台'],
  ['贵', '钱', '块（元）', '人民币', '便宜', '打折', '房租', '取', '换'], ['来', '去', '散步', '跑', '跑步', '出发', '赶', '下课'], ['见', '再见', '你好', '欢迎', '接'],
  ['早上', '早', '上午', '中午', '下午', '晚上', '晚', '日', '阳光', '气候'], ['点（钟）', '点', '半', '时间', '小时', '分（钟）', '等'],
  ['吃', '饭', '米饭', '早饭', '午饭', '晚饭', '食堂'], ['爸爸', '哥哥', '先生'], ['妈妈', '姐姐', '小姐', '阿姨', '妻子'], ['北京', '天安门', '博物馆', '参观', '礼堂'],
];
const nearOf = new Map();
NEAR.forEach((g, i) => g.forEach((w) => nearOf.set(cleanWord(w), [...(nearOf.get(cleanWord(w)) || []), i])));

const family = (n) => n.replace(/^(man|woman|person)-/, '').replace(/^.*book.*$/, 'book').replace(/^.*(?:^|-)bed$/, 'bed');

/** Hai từ có hình / nghĩa quá giống để đặt chung một câu hỏi. */
export function confusable(pics, a, b) {
  const pa = picOf(pics, a), pb = picOf(pics, b);
  if (!pa || !pb || cleanWord(a) === cleanWord(b)) return true;
  const fa = pa.map(family), fb = pb.map(family);
  if (fa[0] === fb[0] || fa.includes(fb[0]) || fb.includes(fa[0])) return true;
  return (nearOf.get(cleanWord(a)) || []).some((i) => (nearOf.get(cleanWord(b)) || []).includes(i));
}

/** Tối đa k từ nhiễu có hình khác rõ với c và khác nhau. */
/** near: kho ưu tiên (từ cùng phạm vi), pool: kho bổ sung. */
export function picDistractors(pics, c, pool, k = 3, rand = Math.random, near = []) {
  const out = [];
  for (const x of [...shuffle(near, rand), ...shuffle(pool, rand)]) {
    if (out.length >= k) break;
    if (x.hanzi === c.hanzi || x.meaning === c.meaning) continue;
    if ([c, ...out].some((y) => confusable(pics, x.hanzi, y.hanzi))) continue;
    out.push(x);
  }
  return out;
}

const HAN = /^[㐀-鿿]+$/;

/**
 * Câu hỏi hình cho một bài (xen vào bài luyện của bài): lần lượt hình → chọn chữ, chữ → chọn hình.
 * cards: từ của bài; pool: kho từ lấy nhiễu.
 */
export function lessonPictureQuiz(cards, pool, pics, { n = 4, rand = Math.random, lessonId = null } = {}) {
  if (!pics) return [];
  const has = (c) => c?.hanzi && c.meaning && hasPicture(pics, c);
  const words = shuffle(cards.filter(has), rand).slice(0, n);
  const poolW = pool.filter(has);
  const out = [];
  words.forEach((c, i) => {
    const o = picDistractors(pics, c, poolW, 3, rand, cards.filter(has));
    if (o.length < 2) return;
    const options = pictureOptions([c, ...o], rand);
    const base = { id: `auto-pic-${c.id}-${i % 2 ? 'p' : 'w'}`, lesson_id: lessonId ?? c.lesson_id, type: 'choose', answer: c.hanzi, ...options, card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin}): ${c.meaning}`, auto: true };
    out.push(i % 2 ? { ...base, prompt: c.hanzi, speak: c.hanzi, optionPics: true } : { ...base, prompt: '', pic: c.hanzi });
  });
  return out;
}

/**
 * Bộ câu "Học với hình ảnh": hình → chữ, chữ → hình, nghe → hình, hình → viết, hình → nói, hình → đặt câu,
 * chuỗi hình → ghép câu, tranh bài học → câu phù hợp.
 * scenes: [{ id, title, title_vi }] bài có tranh; lines: [{ zh, vi, tokens }].
 */
export function buildPictureSet({ cards = [], pool = cards, lines = [], scenes = [], allScenes = scenes, pics = null, rand = Math.random, n = 10, order = null }) {
  if (!pics) return [];
  const ord = order || ((a) => shuffle(a, rand));
  const has = (c) => c?.hanzi && c.meaning && c.pinyin && hasPicture(pics, c);
  const words = ord(cards.filter(has), 'word');
  const poolW = pool.filter(has);
  if (words.length < 2) return [];
  const out = [];
  const base = (c) => ({ activity: 'practice-picture', card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin}): ${c.meaning}` });
  const opts = (c) => { const o = picDistractors(pics, c, poolW, 3, rand, words); return o.length < 2 ? null : pictureOptions([c, ...o], rand); };
  const make = {
    word: (c) => { const options = opts(c); return options && { type: 'choose', prompt: '', pic: c.hanzi, answer: c.hanzi, ...options, ...base(c) }; },
    pic: (c) => { const options = opts(c); return options && { type: 'choose', prompt: c.hanzi, speak: c.hanzi, optionPics: true, answer: c.hanzi, ...options, ...base(c) }; },
    listen: (c) => { const options = opts(c); return options && { type: 'listen', prompt: '', speak: c.hanzi, optionPics: true, answer: c.hanzi, ...options, ...base(c) }; },
    draw: (c) => { const hz = cleanWord(c.hanzi); return !HAN.test(hz) || [...hz].length > 2 ? null : { type: 'draw', mode: 'picture', pic: c.hanzi, hanzi: hz, pinyin: c.pinyin, meaning: c.meaning, answer: hz, ...base(c) }; },
    say: (c) => ({ type: 'speak', prompt: '', pic: c.hanzi, hideTarget: true, target: cleanWord(c.hanzi), pinyin: c.pinyin, meaning: c.meaning, ...base(c) }),
    free: (c) => {
      const s = lines.find((l) => l.zh?.includes(cleanWord(c.hanzi)));
      return { type: 'freewrite', pic: c.hanzi, word: cleanWord(c.hanzi), pinyin: c.pinyin, meaning: c.meaning, answer: cleanWord(c.hanzi), prompt: '', sample: s ? { zh: s.zh, vi: s.vi } : null, ...base(c) };
    },
  };
  // Tranh bài học: câu nào hợp với tranh.
  const sc = shuffle(scenes, rand)[0];
  if (sc && allScenes.length >= 3) {
    const others = shuffle(allScenes.filter((x) => x.id !== sc.id), rand).slice(0, 2).map((x) => x.title);
    out.push({ type: 'choose', activity: 'practice-picture', prompt: '', scene: sc.id, answer: sc.title, options: shuffle([sc.title, ...others], rand), explanation: `${sc.title}: ${sc.title_vi || ''}`, card_ids: [] });
  }
  // Chuỗi hình → ghép thành câu.
  const story = ord(lines.filter((l) => {
    const w = (l.tokens || []).filter((t) => t.word).map((t) => t.text);
    return l.vi && w.length >= 3 && w.length <= 7 && new Set(w).size === w.length && !/[，,、]/.test(l.zh) && w.filter((x) => storyPicture(pics, x)).length >= 2;
  }), 'line').slice(0, 2);
  for (const l of story) {
    const w = l.tokens.filter((t) => t.word).map((t) => t.text);
    out.push({ type: 'reorder', activity: 'practice-picture', prompt: `“${l.vi}”`, pics: w.filter((x) => storyPicture(pics, x)).slice(0, 4), options: w, answer: w, speak: l.zh, explanation: `${l.zh} ${l.vi}`, card_ids: [] });
  }
  const plan = ['word', 'pic', 'listen', 'draw', 'word', 'say', 'listen', 'pic', 'free', 'word'];
  let k = 0;
  for (const c of words) {
    if (out.length >= n) break;
    out.push(make[plan[k % plan.length]](c) || make.word(c) || make.say(c));
    k++;
  }
  return out;
}

/** Số từ có hình trong một nhóm thẻ. */
export const pictureCount = (pics, cards) => cards.filter((c) => hasPicture(pics, c)).length;
