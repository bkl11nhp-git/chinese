import { describe, it, expect } from 'vitest';
import { chainIndex, secretHints } from '../src/features/games/games3.js';
import { searchCards } from '../src/ui/lookup.js';

const cards = [
  { id: 1, hanzi: '学生', pinyin: 'xuésheng', meaning: 'học sinh' },
  { id: 2, hanzi: '生活', pinyin: 'shēnghuó', meaning: 'cuộc sống' },
  { id: 3, hanzi: '活动', pinyin: 'huódòng', meaning: 'hoạt động' },
  { id: 4, hanzi: '声音', pinyin: 'shēngyīn', meaning: 'âm thanh' },
  { id: 5, hanzi: '你', pinyin: 'nǐ', meaning: 'bạn' },
];
const syl = { 学: 'xué', 生: 'shēng', 活: 'huó', 动: 'dòng', 声: 'shēng', 音: 'yīn' };
const sylOf = (w) => [...w].map((c) => syl[c] || '');

describe('chainIndex', () => {
  it('nối theo chữ cuối và đồng âm, bỏ từ một chữ và từ đã dùng', () => {
    const idx = chainIndex(cards, sylOf);
    expect(idx.words.map((w) => w.hz)).not.toContain('你');
    const xs = idx.words.find((w) => w.hz === '学生');
    expect(idx.next(xs, new Set(['学生'])).map((w) => w.hz).sort()).toEqual(['声音', '生活']);
    expect(idx.next(xs, new Set(['学生', '生活'])).map((w) => w.hz)).toEqual(['声音']);
  });
});

describe('secretHints', () => {
  it('4 gợi ý theo thứ tự khó → dễ', () => {
    const hs = secretHints(cards[1], null);
    expect(hs.map((x) => x.kind)).toEqual(['shape', 'meaning', 'pinyin', 'audio']);
    expect(hs[0].text).toMatch(/^2 chữ/);
  });
});

describe('searchCards', () => {
  it('tìm theo chữ Hán, pinyin không dấu và nghĩa tiếng Việt không dấu', () => {
    expect(searchCards(cards, '生')[0].hanzi).toBe('生活');
    expect(searchCards(cards, 'shenghuo')[0].hanzi).toBe('生活');
    expect(searchCards(cards, 'cuoc song')[0].hanzi).toBe('生活');
    expect(searchCards(cards, '')).toEqual([]);
  });
});
