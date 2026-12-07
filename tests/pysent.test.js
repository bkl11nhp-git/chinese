import { describe, it, expect } from 'vitest';
import { gradePinyinSentence, buildSkillSet } from '../src/core/practice.js';
import { charPinyin } from '../src/core/pinyin-text.js';

const syl = ['wǒ', 'xìng', 'zhāng'];
describe('dịch bằng pinyin', () => {
  it('chấm cả câu: cách âm, gõ liền, không dấu đều đúng', () => {
    expect(gradePinyinSentence('wo xing zhang', syl).ok).toBe(true);
    expect(gradePinyinSentence('woxingzhang', syl).ok).toBe(true);
    expect(gradePinyinSentence('wǒ xìng zhāng。', syl).ok).toBe(true);
  });
  it('sai một âm tiết thì đánh dấu đúng âm đó', () => {
    const r = gradePinyinSentence('wo xin zhang', syl);
    expect(r.ok).toBe(false);
    expect(r.marks).toEqual([true, false, true]);
    expect(gradePinyinSentence('woxinzhang', syl).marks).toEqual([true, false, true]);
  });
  it('chế độ cả hai: pinyin trước rồi viết tay đúng các câu đó', () => {
    const sentences = [1, 2, 3, 4, 5, 6].map((i) => ({ vi: `câu ${i}`, zh: ['我姓张。', '你好吗？', '他是老师。', '我去学校。', '这是书。', '谢谢你。'][i - 1] }));
    const set = buildSkillSet('translate', { sentences, translateMode: 'both', pinyinOf: charPinyin, rand: () => 0.3 });
    expect(set).toHaveLength(10);
    expect(set.slice(0, 5).every((q) => q.type === 'pysent')).toBe(true);
    expect(set.slice(5).map((q) => q.answer)).toEqual(set.slice(0, 5).map((q) => q.zh));
    expect(set[0].chars.every((c) => c.py)).toBe(true);
    expect(buildSkillSet('translate', { sentences, translateMode: 'py', pinyinOf: charPinyin }).every((q) => q.type === 'pysent')).toBe(true);
    expect(buildSkillSet('translate', { sentences }).every((q) => q.type === 'boxes')).toBe(true);
  });
});
