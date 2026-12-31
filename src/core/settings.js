// Giá trị mặc định của cài đặt (mục 9.10).
export const DEFAULT_SETTINGS = Object.freeze({
  new_per_day: 10,
  session_minutes: 20,
  reminder_time: '20:00',
  reminder_enabled: false,
  cat_enabled: false,
  games_enabled: true,
  tts_rate: 1,
  tts_source: 'auto',
  pass_threshold: 0.7,
  idle_minutes: 2,
  active_lesson_id: null,
  theme: 'auto', // auto | light | dark
  show_pinyin_front: false,
  sound_enabled: true,
  game_sound: true,
  learn_style: 'group', // kiểm tra khi học từ mới: each | group | off
  ime_inline: true, // gõ pinyin ngay trong ô, hiện thanh chữ gợi ý
  lookup_fab: true, // nút tra cứu nổi
});

export function withDefaults(stored = {}) {
  return { ...DEFAULT_SETTINGS, ...stored };
}
