import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { chapters, wordArt } from '../src/core/chapters.js';
import { voiceKey } from '../src/core/voice-key.js';
import pics from '../src/features/pictures/pics.json';

describe('Sách tranh', () => {
  it('mỗi trang có bốn vùng chạm liền kề và phủ đủ chiều ngang', () => {
    expect(new Set(chapters.map(c => c.id)).size).toBe(chapters.length);
    for (const c of chapters) {
      expect(existsSync('public/' + c.image)).toBe(true);
      expect(c.words).toHaveLength(4);
      let end = 0;
      for (const w of c.words) {
        expect(w.left).toBeCloseTo(end);
        expect(w.width).toBeGreaterThan(15);
        end += w.width;
      }
      expect(end).toBeCloseTo(100);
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
