"""Tạo file tiếng đóng sẵn public/voice/*.mp3 bằng giọng thần kinh Microsoft Edge (Xiaoxiao nữ, Yunxi nam).

    pip install edge-tts pypinyin
    node scripts/voice-list.js voice.json
    python scripts/build-voice-edge.py voice.json public/voice [--force]
    node scripts/voice-index.js

Cần mạng khi tạo. Giọng đọc theo ngữ cảnh nên đúng thanh điệu, kể cả biến điệu (你好, 一个, 不是).
Từ một chữ có nhiều cách đọc (长, 了, 得…): nếu cách đọc mặc định khác pinyin trong sách thì đọc bằng chữ đồng âm
chỉ có một cách đọc, để máy đọc đúng âm của sách.
--force: tạo lại cả file đã có (mặc định bỏ qua file đã có). --only-male: chỉ làm câu giọng nam.
"""
import asyncio, json, os, sys, unicodedata
import edge_tts
from pypinyin import pinyin, Style
from pypinyin.constants import PINYIN_DICT

src, out = sys.argv[1:3]
FORCE = '--force' in sys.argv
FEMALE, MALE = 'zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural'
# Yunxi mặc định đọc nhanh hơn Xiaoxiao: chậm lại để hai giọng cùng nhịp, người học nghe kịp.
RATE = {FEMALE: '+0%', MALE: '-12%'}
ONLY_MALE = '--only-male' in sys.argv
items = json.load(open(src, encoding='utf8'))
if ONLY_MALE: items = [x for x in items if x['male']]

def norm(p):
    return unicodedata.normalize('NFC', p.strip().lower())

# âm có thanh → chữ thường gặp chỉ có đúng một cách đọc (để thay chữ đa âm)
single = {}
for code, reads in PINYIN_DICT.items():
    r = reads.split(',')
    if len(r) == 1 and 0x4E00 <= code <= 0x9FFF: single.setdefault(norm(r[0]), []).append(chr(code))
# ưu tiên chữ có trong giáo trình (chữ thông dụng, máy chắc chắn đọc được)
common = {ch for it in items for ch in it['text']}
for k in single: single[k].sort(key=lambda ch: (ch not in common, ch))

def spoken(it):
    text = it['say'].strip() or it['text']
    if len(it['text']) == 1:
        book = norm((it.get('pinyin') or '').split('/')[0].split('(')[0])
        guess = norm(pinyin(it['text'], style=Style.TONE)[0][0])
        if book and ' ' not in book and book != guess:
            alt = single.get(book)
            if alt: return alt[0], f"{it['text']} {book} → {alt[0]}"
    return text, None

async def one(it, sem, stats):
    f = f"{out}/{it['key']}.mp3"
    if os.path.exists(f) and not FORCE: stats['skip'] += 1; return
    text, swap = spoken(it)
    if swap: stats['swaps'].append(swap)
    async with sem:
        for attempt in range(4):
            try:
                data = b''
                voice = MALE if it['male'] else FEMALE
                comm = edge_tts.Communicate(text, voice, rate=RATE[voice])
                async for ch in comm.stream():
                    if ch['type'] == 'audio': data += ch['data']
                if not data: raise RuntimeError('rỗng')
                open(f, 'wb').write(data)
                stats['done'] += 1
                if stats['done'] % 100 == 0: print('đã tạo', stats['done'], flush=True)
                return
            except Exception as e:  # mạng chập chờn: thử lại
                if attempt == 3: stats['fail'].append(f"{it['text']}: {e}")
                await asyncio.sleep(1.5 * (attempt + 1))

async def main():
    os.makedirs(out, exist_ok=True)
    stats = {'done': 0, 'skip': 0, 'fail': [], 'swaps': []}
    sem = asyncio.Semaphore(6)
    await asyncio.gather(*(one(it, sem, stats) for it in items))
    print(f"xong: tạo {stats['done']}, bỏ qua {stats['skip']}, lỗi {len(stats['fail'])}")
    for s in stats['swaps']: print('thay chữ:', s)
    for s in stats['fail']: print('lỗi:', s)

if '--check' in sys.argv:
    for it in items:
        t, sw = spoken(it)
        if sw: print(sw)
    sys.exit()
asyncio.run(main())
