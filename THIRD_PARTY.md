# Dữ liệu bên thứ ba

| Dữ liệu | Dùng cho | Giấy phép |
|---|---|---|
| [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) – `dictionary.txt` | Cấu tạo chữ, bộ thủ, gợi ý nhớ (`data/decomp.json`) | LGPL-3.0 (dữ liệu từ Unihan + CJKlib) |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) | Thứ tự nét (tải từ CDN khi dùng); nhận dạng chữ viết (`src/features/ink/ink-data.json`, đường tâm nét đã rút gọn) | Arphic Public License |
| [hanviet-pinyin-wordlist](https://github.com/ph0ngp/hanviet-pinyin-wordlist) | Âm Hán Việt theo từng cách đọc (trường `hv` trong `data/decomp.json`), dựa trên *Hán Việt tự điển* – Thiều Chửu (1942) | MIT (xem dưới) |
| [Unicode Unihan](https://www.unicode.org/charts/unihan.html) – `Unihan_Variants.txt` | Đổi chữ giản thể sang phồn thể để tra âm Hán Việt | Unicode License v3 |
| Giọng thần kinh Microsoft Edge (Xiaoxiao, Yunxi), tạo qua [edge-tts](https://github.com/rany2/edge-tts) | Tạo file tiếng `public/voice/*.mp3` (từ 31/12/2026) | Dịch vụ đọc của Microsoft, không phải mã nguồn mở; chỉ dùng cho app cá nhân |
| [Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) (chạy qua sherpa-onnx) | Bộ file tiếng cũ, script `scripts/build-voice.py` | Apache-2.0 |
| [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (Flat, qua `@iconify-json/fluent-emoji-flat`) | Hình minh họa từ vựng (`src/features/pictures/pics.json`); cờ, chấm màu và vài hình khác tự vẽ | MIT, Copyright (c) Microsoft Corporation |

## hanviet-pinyin-wordlist – MIT License

Copyright (c) 2024 Phong Phan

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.