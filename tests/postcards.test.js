import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { dailyPostcard, postcards } from '../src/core/postcards.js';

describe('Bưu thiếp mỗi ngày', () => {
  it('mỗi tranh đi kèm câu có trong bài và một đáp án duy nhất', () => {
    for (const card of postcards) {
      const lesson = JSON.parse(readFileSync('data/lessons/' + card.id + '.json', 'utf8'));
      expect(lesson.texts.flatMap(t => t.lines.map(l => l.zh))).toContain(card.zh);
      expect(existsSync('public/lessons/' + card.id + '.webp')).toBe(true);
      expect(card.zh.split(card.word)).toHaveLength(2);
      expect(new Set([card.answer, ...card.others]).size).toBe(3);
    }
  });
  it('đổi tranh qua năm mới và đủ 30 tranh trước khi lặp', () => {
    const days = Array.from({ length: 31 }, (_, i) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10));
    const cards = days.map(dailyPostcard);
    expect(new Set(cards.slice(0, 30).map(c => c.id)).size).toBe(30);
    expect(cards[30].id).toBe(cards[0].id);
    cards.forEach((card, i) => {
      expect(card.choices).toContain(card.answer);
      expect(dailyPostcard(days[i])).toEqual(card);
    });
  });
});
