import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { chapters, wordArt } from '../src/core/chapters.js';
import { pictureKey, picOf, confusable, lessonPictureQuiz } from '../src/core/pictures.js';
import { voiceKey } from '../src/core/voice-key.js';
import pics from '../src/features/pictures/pics.json';

describe('Sách tranh', () => {
  it('mỗi trang dùng một nền và bốn hình SVG độc lập', () => {
    expect(new Set(chapters.map(c => c.id)).size).toBe(chapters.length);
    for (const c of chapters) {
      expect(existsSync('public/' + c.image)).toBe(true);
      expect(c.words).toHaveLength(4);
      expect(new Set(c.words.map(w => w.image)).size).toBe(4);
      for (const w of c.words) expect(w.image.endsWith('.svg')).toBe(true);
    }
  });
  it('từ có tranh, file nghe, câu mẫu và biểu tượng dự phòng', () => {
    for (const w of chapters.flatMap(c => c.words)) {
      expect(wordArt.get(w.word)).toBe(w.image);
      expect(existsSync('public/' + w.image)).toBe(true);
      expect(existsSync('public/voice/' + voiceKey(w.word) + '.mp3')).toBe(true);
      expect(pics.words[w.word]).toBeTruthy();
      expect(w.example).toContain(w.word);
      expect(w.reading && w.meaning && w.vi && w.py).toBeTruthy();
    }
  });
});

describe('Hình minh họa theo nghĩa trong bài', () => {
  it('phân biệt chú thích và loại đáp án đồng âm cùng chữ', () => {
    expect(wordArt.get('块（元）')).toContain('yuan.svg');
    expect(wordArt.get('块')).toContain('piece.svg');
    expect(picOf(pics.words, '块（元）')).toContain('flag-cn');
    expect(picOf(pics.words, '开（药）')).toContain('pill');
    expect(confusable(pics.words, '块', '块（元）')).toBe(true);
    expect(confusable(pics.words, '开', '开（药）')).toBe(true);
    for (const file of wordArt.values()) expect(existsSync('public/' + file), file).toBe(true);
  });
  it('giữ nghĩa mét và gạo khi trộn phương án', () => {
    const cards = ['L07-米','L23-米','L01-马','L08-苹果','L07-包子','L17-门'].map(id => ({ id, hanzi: id.split('-')[1], meaning: id }));
    const questions = lessonPictureQuiz(cards, cards, pics.words, { n: 6 });
    expect(questions).toHaveLength(5);
    for (const q of questions) {
      expect(q.options).not.toContain('门');
      expect(q.optionIds.map(id => id.split('-')[1])).toEqual(q.options);
      expect(q.optionIds[q.options.indexOf(q.answer)]).toBe(q.card_ids[0]);
    }
    expect(wordArt.get(pictureKey('米','L23-米'))).toContain('meter.svg');
    expect(wordArt.get(pictureKey('米','L07-米'))).toContain('market-1.svg');
  });
});
