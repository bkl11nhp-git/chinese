import { describe, it, expect } from 'vitest';
import { matchStroke, resample, strokeName, medianToScreen } from '../src/core/strokematch.js';

// Nét ngang của 一 (toạ độ dữ liệu y hướng lên, gốc 900)
const heng = [[120, 420], [500, 430], [900, 440]];
const H = medianToScreen(heng);
describe('chấm nét', () => {
  it('nét đúng vị trí, đúng chiều thì đạt (kể cả run tay)', () => {
    const user = [[130, 470], [300, 480], [520, 462], [700, 478], [880, 455]];
    expect(matchStroke(user, H).ok).toBe(true);
  });
  it('viết ngược chiều thì báo dir', () => {
    expect(matchStroke([[880, 460], [500, 470], [130, 470]], H)).toEqual({ ok: false, reason: 'dir' });
  });
  it('lệch xa thì báo far', () => {
    expect(matchStroke([[130, 150], [880, 150]], H).reason).toBe('far');
  });
  it('resample giữ đầu cuối và đủ điểm', () => {
    const r = resample([[0, 0], [100, 0]], 5);
    expect(r).toHaveLength(5);
    expect(r[2][0]).toBeCloseTo(50);
    expect(r[4][0]).toBeCloseTo(100);
  });
  it('gọi tên nét cơ bản', () => {
    expect(strokeName(heng)).toBe('Ngang');
    expect(strokeName([[500, 800], [505, 400], [510, 0]])).toBe('Sổ');
    expect(strokeName([[500, 500], [540, 470]])).toBe('Chấm');
  });
});
