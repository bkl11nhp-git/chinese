# Cơ chế hoạt động của app

Tài liệu này giải thích app tính toán như thế nào: thời gian học, chuỗi ngày, lịch ôn, điểm, lộ trình, thống kê, nhật ký, đồng bộ. Tên file ở cuối mỗi mục là chỗ để sửa.

## 1. Thời gian học

Đồng hồ **chỉ chạy khi đang ở trong một hoạt động học**:

| Có tính giờ | Không tính giờ |
|---|---|
| Học thẻ, học từ mới của bài, ôn thẻ | Trang Hôm nay, danh sách bài, trang chi tiết bài (cả phần ngữ pháp và MP3 trên trang đó) |
| Luyện tập của bài, luyện nhớ & viết, kiểm tra | Mục Cơ bản (pinyin, bộ thủ, nét) |
| Luyện kỹ năng (kể cả Học với hình ảnh, Luyện dịch) | Trang Thẻ, Thống kê, Cài đặt |
| Trò chơi, đọc bài khóa / bài đọc | |

Quy tắc:

1. Tab bị ẩn, khóa màn hình hoặc chuyển app khác thì dừng ngay. Quay lại thì chạy tiếp.
2. Không chạm, bấm, gõ, cuộn quá **2 phút** thì dừng, và chỉ tính **đến lần tương tác cuối**. Ví dụ bấm lần cuối lúc 10:05 rồi để máy đó đến 10:20: chỉ tính đến 10:05. Vì vậy nghe một bài dài mà không chạm màn hình sẽ bị tính thiếu.
3. Tự lưu mỗi **30 giây** và khi ẩn tab, nên tắt đột ngột mất nhiều nhất khoảng 30 giây.
4. Buổi dưới **1 giây** không được lưu.
5. Buổi qua nửa đêm tính trọn vào **ngày bắt đầu**.

Các mốc: *hôm nay* từ 0 giờ theo giờ máy; *7 ngày* và *30 ngày* gồm cả hôm nay. "Tuần này" ở trang Hôm nay dùng tổng 7 ngày gần nhất, còn hàng ngày T2–CN là tuần theo lịch.

Vòng mục tiêu = phút hôm nay ÷ mục tiêu phút mỗi ngày (mặc định 20, đổi trong Cài đặt).

→ `src/core/timer.js`, `src/core/stats.js`, `startTracking` trong `src/app.js`

## 2. Chuỗi ngày (streak)

- Một ngày được tính khi có ít nhất một buổi học đã lưu (từ 1 giây). Không cần đạt mục tiêu phút.
- Hôm nay chưa học thì chuỗi vẫn giữ đến hết ngày. Bỏ trọn một ngày thì về 0.

→ `streak()` trong `src/core/stats.js`

## 3. Thẻ và lịch ôn

Dùng thuật toán lặp lại ngắt quãng, biến thể của SM-2. Mỗi thẻ có *khoảng ôn* (ngày) và *hệ số dễ* (bắt đầu 2,5, thấp nhất 1,3).

| Bấm | Kết quả |
|---|---|
| **Chưa nhớ** | Khoảng ôn về 1 ngày, hệ số dễ giảm mạnh, hiện lại sau 3 thẻ trong cùng buổi (tối đa 2 lần) |
| **Đã nhớ** | Lần 1: 7 ngày → lần 2: 14 ngày → sau đó = khoảng cũ × hệ số dễ (14 → khoảng 35 ngày) |
| **Đã thuộc** | Ôn lại sau 21 ngày. Đến lần ôn đó vẫn bấm **Đã thuộc** (hai lần liền) thì từ **không cần ôn nữa** |
| **Quay lại** | Hoàn tác lần chấm trước |
| **Bỏ qua** | Không ghi gì |

Trạng thái: *Chưa học* (chưa chấm lần nào) → *Đang học* → *Đã thuộc* (khoảng ôn ≥ 21 ngày). Thẻ đã thuộc vẫn quay lại ôn theo lịch, và sai thì về lại *Đang học*. Thẻ đã thôi ôn vẫn tính là *Đã thuộc*; nếu làm sai từ đó ở phần luyện tập thì từ được đưa lại vào hàng ôn và tính tiếp từ mốc 21 ngày. Nút trên thẻ ghi trước kết quả, ví dụ "ôn sau 7 ngày" hoặc "không ôn nữa".

**Công thức** (`review()` trong `src/core/srs.js`). Điểm `q` theo thang 0–5: Chưa nhớ = 1, Đã nhớ = 4, Đã thuộc = 5. Từ mới bắt đầu với hệ số dễ `E = 2,5`, khoảng ôn `I = 0`, số lần nhớ liên tiếp `n = 0`.

- Nếu `q < 3` (sai): `n = 0`, `I = 1` ngày, số lần quên `lapses + 1`.
- Nếu `q ≥ 3` (đúng): `n = 0` → `I = 7`; `n = 1` → `I = 14`; từ lần 3 trở đi `I = max(14; làm tròn(I cũ × E))`. Sau đó `n + 1`. Hằng số `FIRST_DAYS = 7`, `SECOND_DAYS = 14`.
- Hệ số dễ luôn được cập nhật: `E mới = max(1,3; E + 0,1 − (5 − q) × (0,08 + (5 − q) × 0,02))`. Ví dụ `q = 5` thì E tăng 0,1; `q = 4` thì E giữ nguyên; `q = 1` thì E giảm 0,54.
- Ngày đến hạn `due_at = lúc chấm + I ngày`.
- **Đã thuộc** (`markMastered`): tính như `q = 5`, rồi `I = max(21, I)` và `n` ít nhất 3. Trường `mastered_streak` đếm số lần bấm Đã thuộc liền nhau (Đã nhớ hoặc Chưa nhớ đặt lại về 0). Đến 2 thì `retired = true` và `I = 36 500` ngày (`RETIRED_DAYS`, khoảng 100 năm), nên từ không bao giờ đến hạn. Dùng số lớn thay cho "vô hạn" để dữ liệu vẫn đồng bộ được.
- Từ đã thôi ôn: tác động nhẹ không đổi gì. Nếu bị đưa lại vào hàng ôn rồi chấm, khoảng ôn tính tiếp từ 21 ngày và `retired` về `false`.
- **Tác động nhẹ** (`reviewLight`, dùng cho luyện kỹ năng, trò chơi, luyện nhớ và viết): chỉ áp dụng cho từ đã chấm qua thẻ ít nhất một lần. Tính kết quả SM-2 đầy đủ như trên, rồi lấy trung bình với trạng thái cũ: `E = max(1,3; (E cũ + E mới) ÷ 2)`, `I = max(1; làm tròn((I cũ + I mới) ÷ 2))`. Không đổi `n` và `lapses`.

Hoạt động khác ảnh hưởng đến lịch ôn:

- **Luyện kỹ năng, trò chơi, luyện nhớ & viết**: tác động bằng một nửa, và chỉ với từ đã học qua thẻ.
- **Luyện tập và kiểm tra của bài**: không đổi khoảng ôn.
- Từ làm sai trong luyện kỹ năng, luyện nhớ & viết, luyện tập, kiểm tra được đưa vào hàng **đến hạn ngay**.
- **Tập viết theo mẫu** và **luyện từng nét**: chỉ ghi lượt.

→ `src/core/srs.js`, `recordReview` trong `src/db/repo.js`

## 4. Từ mới mỗi ngày

- Mặc định 10 từ/ngày, đã trừ số từ học hôm nay. Thứ tự: từ bạn lưu khi đọc → từ của bài đang học → các bài sau.
- Bấm **Học từ mới** trong một bài thì học **hết từ còn lại của bài đó**, không theo giới hạn này.
- Buổi "Học thẻ" chứa tối đa 40 thẻ ôn, cứ 5 thẻ ôn chèn 1 từ mới, thêm vài câu bài tập và một trò chơi, không vượt 120% mục tiêu phút.

→ `src/core/planner.js`, `newCardQueue` trong `src/core/lessons.js`

## 5. Một bài học

- **Kiểm tra khi học từ mới** (Cài đặt → *Kiểm tra khi học từ mới*): *Học 1 từ → hỏi ngay* (mỗi thẻ mới 1 câu), *Học 3 từ → hỏi 3 câu* (mặc định, kèm 1 câu đặt câu với từ cuối nhóm), hoặc *Không hỏi*. Câu hỏi về đúng những từ vừa học, **đan xen kỹ năng** theo vòng: nghĩa của chữ → nghe chọn chữ → điền từ vào câu ví dụ / câu bài khóa → viết chữ → nghe câu hỏi trong bài chọn câu trả lời → gõ pinyin → đọc to → nghĩa chọn chữ; dạng nào không làm được với từ đó (không có câu chứa từ, từ quá dài để viết…) thì lấy dạng kế tiếp. Câu kiểm tra không đổi lịch ôn; trả lời sai thì từ đó được học lại sau vài thẻ. (`src/core/check.js`)


| Bước | Xong khi |
|---|---|
| Học từ mới | Mọi từ đã chấm ít nhất 1 lần |
| Học với hình ảnh | Điểm cao nhất ≥ ngưỡng (hiện khi bài có từ 4 từ có hình) |
| Luyện nhớ & viết | ≥ 70% |
| Bài khóa | Đọc đến câu cuối |
| Hỏi đáp | ≥ ngưỡng |
| Ngữ pháp | Đánh dấu "Đã hiểu" mọi điểm |
| Luyện dịch | ≥ ngưỡng (hiện khi bài có từ 2 câu phù hợp) |
| Luyện tập | ≥ ngưỡng |
| **Kiểm tra cuối bài** | ≥ ngưỡng → **hoàn thành bài** |

- Ngưỡng mặc định **70%**. Chỉ bài kiểm tra quyết định một bài hoàn thành; các bước khác là luyện thêm.
- Đề kiểm tra: tối đa 10 câu từ vựng + 3 câu bài tập + 4 câu bài khóa, chấm ở cuối.
- Điểm luôn giữ **lần cao nhất**.
- Trong lúc luyện, câu làm lại không đổi điểm: chỉ lần đầu được tính.
- Thoát giữa chừng thì làm tiếp được trong 14 ngày (lưu trên máy đó).
- Bấm "Đã hiểu" ở một điểm ngữ pháp thì dòng Ngữ pháp cập nhật ngay, không cần tải lại trang. App lưu thêm **lúc bấm** (`grammar_at`) để nhật ký biết hôm nào hiểu điểm nào.
- **Luyện tập của bài**: câu chữ → nghĩa tự sinh, ghép cặp, câu sách bài tập, và 3–4 câu hình (xem mục 6). Tối đa 12 câu.
- **Luyện nhớ & viết** có 3 chế độ:

  | Chế độ | Trình tự cho mỗi từ |
  |---|---|
  | **Từng nét** (mặc định) | Xem từ → luyện từng nét rồi ghép chữ (mục 11) → viết theo mẫu → ẩn mẫu tự viết → nghe viết → kiểm tra |
  | Tập viết | Như trên nhưng bỏ bước luyện từng nét |
  | Luyện tập | Mỗi từ một trang viết 6 lần (các ô đầu có mẫu mờ) |

→ `src/core/lessons.js`, `src/core/lessontest.js`, `src/core/recall.js`, `src/features/lessons/lessons.js`, `lessonExercises` trong `src/features/exercises/runner.js`

## 6. Học với hình ảnh

- 494 trên 734 từ khác nhau có hình. Từ trừu tượng (trợ từ, phó từ…) không có hình.
- Dạng câu: nhìn hình chọn chữ, chọn hình đúng, nghe và chọn hình, nhìn hình viết chữ, nhìn hình và nói, nhìn hình đặt câu, nhìn chuỗi hình ghép câu, chọn câu hợp với tranh bài học.
- Hình còn hiện ở mặt sau thẻ, thẻ xem từ mới và danh sách từ của bài.
- **Xen vào bài luyện tập của bài** (và phần bài tập trong buổi Học thẻ): lấy tối đa 4 từ của bài có hình (khoảng 1/3 số từ), xen kẽ "nhìn hình chọn chữ" và "nhìn chữ chọn hình". Các câu này thay cho câu chữ → nghĩa của đúng những từ đó, để không hỏi một từ hai lần. Khi rút gọn còn 12 câu vẫn giữ lại tối đa 3 câu hình.
- Các phương án sai lấy từ trong phạm vi đang luyện trước, và tránh hình giống nhau hoặc từ gần nghĩa.
- Thêm hoặc đổi hình: sửa `scripts/pictures-map.txt` rồi chạy `node scripts/build-pictures.js <icons.json>` (lấy `icons.json` trong gói npm `@iconify-json/fluent-emoji-flat`).

→ `src/core/pictures.js`, `src/features/pictures/`

## 7. Luyện dịch

- Cho câu tiếng Việt, dịch sang tiếng Trung. Câu lấy từ ví dụ ngữ pháp, bài khóa và câu sách bài tập, dài 3–14 chữ. Nếu câu dùng một điểm ngữ pháp của bài thì có ô ngữ pháp mở ra xem.
- Vào là chọn chế độ (app nhớ lựa chọn lần trước):

  | Chế độ | Số câu | Cách làm |
  |---|---|---|
  | **Gõ pinyin** | 8 | Gõ pinyin cả câu |
  | **Viết tay** | 8 | Viết từng chữ vào ô |
  | **Cả hai** | 5 + 5 | 5 câu gõ pinyin trước, rồi viết tay lại **đúng 5 câu đó** (giữ nguyên thứ tự, không xáo) |

- **Chấm pinyin**: không cần dấu thanh, gõ cách hay gõ liền đều được (`wo xing zhang` = `woxingzhang`). Pinyin đúng sinh theo ngữ cảnh cả câu (pinyin-pro), nên 了 đọc *le*, 得 đọc *de*. Gõ đúng số âm tiết thì so từng âm; không thì dò từ trái sang phải, gặp âm sai thì nhảy qua để các âm sau vẫn so được. Câu đạt khi đúng **mọi** âm tiết. Kết quả tô xanh/đỏ từng âm ngay trên chữ Hán.
- **Viết tay**: một chữ đúng khi máy nhận ra đúng chữ và giống mẫu ≥ 70%; chữ đã xem gợi ý không tính. Câu đạt khi đúng ≥ 80% số chữ.
- **Gõ**: so từng chữ với đáp án, bỏ qua dấu câu, đạt khi giống ≥ 80%. App chỉ so với một đáp án, nên cách nói khác mà đúng vẫn có thể bị chấm sai.

→ `src/core/translate-set.js`, `gradePinyinSentence` và `buildSkillSet` trong `src/core/practice.js`, `src/features/exercises/boxes.js`, `renderSkill` trong `src/features/practice/practice.js`

## 8. Lộ trình gợi ý

Chọn **kiểu học** và **thời lượng** (10, 20, 30, 45 phút):

| Kiểu | Nội dung |
|---|---|
| Kết hợp | Thẻ đến hạn + bước tiếp của bài (khoảng 55% thời gian còn lại) + kỹ năng yếu |
| Theo bài | Thẻ đến hạn + các bước của bài, hết bài thì sang bài kế |
| Kỹ năng yếu | Thẻ đến hạn + kỹ năng xếp từ yếu nhất |
| Nghe – nói | Thẻ đến hạn + hình ảnh, nghe, nói, hỏi đáp, thanh điệu… |
| Đọc – viết | Thẻ đến hạn + đọc, viết chữ, luyện dịch, ghép câu… |

- Thẻ đến hạn chiếm nhiều nhất khoảng 1/3 thời lượng. Còn dư vài phút thì thêm trò chơi.
- **Kỹ năng yếu**: tỷ lệ đúng 30 ngày gần nhất, trừ thêm 3 điểm % cho mỗi ngày chưa luyện (tối đa 7 ngày). Kỹ năng chưa luyện tính như 55%. Kỹ năng đã luyện hôm nay xếp sau.
- Phút ghi ở mỗi bước là **ước tính**, không phải thời gian thật của bạn. Tổng các bước bằng số phút đã chọn; phút lẻ được chia vào các bước. Bài nhiều từ mà chọn thời lượng ngắn thì học trước một phần từ.
- Lộ trình giữ nguyên trong ngày, sang ngày mới tự lập lại. Đổi kiểu hoặc thời lượng thì các bước **đã xong được giữ** và trừ vào số phút mới, chỉ phần chưa làm được lập lại. “Thêm một lượt” thêm trọn số phút đã chọn. Nút ↻ đổi một kỹ năng.
- **Học từng phần → ôn → đi tiếp**: bài nhiều từ mà thời lượng ngắn thì chỉ học trước một phần, chừa 3 phút để thêm bước **Ôn phần vừa học** (trắc nghiệm từ vựng phạm vi "vừa học") ngay sau. Khi mới học một phần, lộ trình hôm đó **dừng phần bài ở đây**, không sang bước khác của bài hay bài kế vì các bước đó cần đủ từ. Học hết từ của bài thì vẫn ôn ngay, rồi đi tiếp hình ảnh → luyện viết → bài khóa → … → kiểm tra cuối bài, xong thì sang bài sau.
- Bước tự đánh dấu xong theo dữ liệu học thật. Riêng bước của bài được tính xong khi **đã làm** (không cần đạt ngưỡng), trừ kiểm tra thì phải đạt.

→ `src/core/roadmap.js`, `src/features/today/today.js`

## 9. Chọn câu không lặp

- Từ và câu **lâu chưa gặp** được ưu tiên, chưa gặp bao giờ đứng đầu. Có thêm ngẫu nhiên để không đoán trước được.
- Từ đến hạn ôn và từ vừa học được cộng điểm ưu tiên.
- Dữ liệu này lưu riêng trên từng máy, không đồng bộ.

→ `src/core/variety.js`

## 10. Thống kê

Trang Thống kê không lưu con số nào sẵn. Mỗi lần mở trang, app đọc lại dữ liệu gốc và tính từ đầu, nên mọi hoạt động mới đều hiện ngay.

### 10.1 Dữ liệu được lưu ở đâu

Tất cả nằm trong IndexedDB tên `chinese-study` trên máy. Nếu đăng nhập thì được đồng bộ lên tài khoản (mục 14).

| Kho (store) | Mỗi dòng là | Các trường dùng cho thống kê | Ghi khi nào |
|---|---|---|---|
| `study_sessions` | Một buổi học | `started_at` (lúc bắt đầu), `active_ms` (số mili giây thật sự học), `kind` (session, game, …) | Khi vào một hoạt động có tính giờ (mục 1). Cập nhật mỗi 30 giây và khi thoát. Buổi dưới 1 giây bị xóa. |
| `review_events` | Một lượt trả lời | `card_id` (từ nào, có thể trống), `quality` (điểm 0–5), `activity` (hoạt động nào), `session_id`, `created_at` (lúc trả lời) | Mỗi lần trả lời một câu hoặc chấm một thẻ |
| `card_state` | Trạng thái một từ | `ease` (hệ số dễ), `interval_days` (khoảng ôn), `repetitions`, `lapses`, `due_at`, `last_reviewed_at` | Cùng lúc với `review_events` nếu hoạt động đó được đổi lịch ôn |
| `cards`, `lessons`, `lesson_progress` | Từ vựng, bài học, tiến độ bài | `lesson_progress.status = 'done'` | Khi học xong bài |
| `settings` | Một cài đặt | `session_minutes` (mục tiêu phút/ngày), `arena_played`, `game_stars`… | Khi đổi cài đặt hoặc chơi xong |

### 10.2 Một lượt trả lời được ghi như thế nào

Có hai hàm ghi, đều ở `src/db/repo.js`:

- **`recordReview({ cardId, quality, activity, sessionId, mode })`**: dùng cho câu gắn với một từ. Trong **cùng một giao dịch**, hàm thêm một dòng vào `review_events` và (tuỳ `mode`) cập nhật `card_state`.
- **`logActivity({ activity, quality, sessionId, item })`**: dùng cho câu không gắn với từ nào (dịch câu, đọc hiểu, nói…). Chỉ thêm một dòng `review_events` với `card_id = null` và lưu kèm nội dung câu (`item`) để Nhật ký biết đã luyện câu nào.

Hàm chung `recordAnswer()` trong `src/features/exercises/record.js` chọn một trong hai: câu có từ thì gọi `recordReview` **cho từng từ** (câu nối cặp gắn 4 từ thì ghi 4 lượt), không có từ thì gọi `logActivity` một lần.

**Điểm `quality` (thang 0–5)** theo nguồn:

| Nguồn | Đúng | Sai |
|---|---|---|
| Chấm thẻ | 4 (Đã nhớ), 5 (Đã thuộc) | 1 (Chưa nhớ) |
| Luyện kỹ năng, bài tập, kiểm tra, hỏi đáp, trò chơi, Đấu trường | 4 | 2 |
| Luyện nhớ và viết (tự viết, nghe viết…) | 4 | 1 |

**`mode` quyết định lịch ôn có đổi không**:

| `mode` | Tác động lên `card_state` | Dùng cho |
|---|---|---|
| `full` | Tính lại theo SM-2 đầy đủ (mục 3). Từ chưa có trạng thái thì được tạo mới. | Chấm thẻ trong buổi học thẻ |
| `mastered` | Như `full` với điểm 5, rồi khoảng ôn ít nhất 21 ngày | Nút "Đã thuộc" |
| `light` | Chỉ với từ đã học qua thẻ: lấy trung bình giữa trạng thái cũ và kết quả SM-2 (công thức ở mục 3). Từ chưa học thì không đổi. | Luyện kỹ năng, trò chơi, Đấu trường, luyện nhớ và viết |
| `none` / `log` | Không đổi gì, chỉ ghi lượt | Thẻ ôn lại trong cùng buổi (`relearn`), tập viết theo mẫu, luyện tập và kiểm tra của bài |

**Hoạt động (`activity`)**: mỗi nơi ghi một mã riêng, ví dụ `review`, `new`, `relearn` (thẻ), `practice-listen`, `practice-speak`… (luyện kỹ năng), `recall-write`, `recall-listen`… (luyện nhớ và viết), `exercise`, `test`, `qa`, `game` (mọi trò chơi, kể cả Đấu trường). Bảng ở mục 10.3 nói mã nào được gộp vào dòng kỹ năng nào.

**Đấu trường**: mỗi câu người chơi trả lời gọi `onResult(cardId, đúng/sai)`. `games-page.js` chuyển thành `recordReview({ quality: đúng ? 4 : 2, activity: 'game', mode: 'light' })`. Chơi 2 người thì ghi câu của cả hai người; đấu với máy thì không ghi câu của máy. Số trận mỗi chế độ được cộng vào cài đặt `arena_played` khi trận kết thúc.

### 10.3 Công thức từng khối trên trang

Quy ước chung: **một lượt đúng** là lượt có `quality ≥ 3`. Ngày tính theo giờ máy, từ 0 giờ đến 0 giờ hôm sau (`dayKey`, `startOfDay`). Phút = `active_ms ÷ 60 000`, làm tròn.

| Khối | Công thức | Hàm |
|---|---|---|
| **Vòng hôm nay** | Tỉ lệ = min(1, tổng `active_ms` của các buổi bắt đầu từ 0 giờ hôm nay ÷ (`session_minutes` × 60 000)). Chữ "Còn N phút" = max(1, `session_minutes` − phút hôm nay). | `timeTotals().today` |
| **Chuỗi ngày** | Đếm lùi từng ngày liên tiếp có ít nhất một buổi `active_ms > 0`, tính theo ngày bắt đầu buổi. Hôm nay chưa học thì bắt đầu đếm từ hôm qua. | `streak()` |
| **Tổng thời gian** | Tổng `active_ms` của mọi buổi | `timeTotals().all` |
| **Bài hoàn thành** | Số bài có trạng thái `done` ÷ tổng số bài | `statusById` trong `loadAll` |
| **Phút học 7 ngày** | Mỗi cột = tổng phút các buổi bắt đầu trong ngày đó. TB = tổng 7 cột ÷ 7. Đường kẻ ngang = mục tiêu phút. Cột đạt mục tiêu được tô đậm. | `dailySeries(…, 14)`, lấy 7 ngày cuối |
| **Lịch học 5 tuần** | 35 ô, bắt đầu từ thứ hai của 4 tuần trước. Mức màu theo phút trong ngày: 0 phút → mức 0 (hoặc mức 1 nếu ngày đó có lượt trả lời); dưới 6 → 1; dưới 16 → 2; dưới 31 → 3; từ 31 → 4. Di chuột vào ô thấy "phút · số lượt ôn". | `render` trong `stats.js` |
| **Từ vựng** | Mỗi từ được xếp một trạng thái: *Chưa học* (chưa có `card_state` hoặc chưa chấm lần nào), *Đã thuộc* (`interval_days ≥ 21`), còn lại là *Đang học*. "Đã học" = Đang học + Đã thuộc. | `cardStatus()`, `cardStatusCounts()` |
| **Tỷ lệ nhớ đúng (4 tuần)** | Chia 28 ngày gần nhất thành 4 khối 7 ngày, khối cuối kết thúc hết hôm nay. Mỗi khối: số lượt đúng ÷ số lượt trong khối. Không có lượt nào thì hiện "–". | `weeklyAccuracy()` |
| **Khả năng ghi nhớ** | Gộp **mọi lượt từ trước đến nay** theo `activity` (`accuracyByActivity()`), rồi cộng các mã thuộc cùng một kỹ năng theo bảng dưới. Tỷ lệ = đúng ÷ tổng. Dòng phụ: "N lượt · sai (tổng − đúng)". | `MEM_SKILLS` trong `stats.js` |

Màu chung cho các tỷ lệ: **xanh** từ 80%, **hồng (màu chủ đạo)** từ 50% đến dưới 80%, **đỏ** dưới 50%, **xám** khi chưa có lượt nào.

Dòng kỹ năng trong "Khả năng ghi nhớ" và các mã được gộp:

| Dòng | Mã `activity` |
|---|---|
| Nhận mặt chữ (thẻ) | `review`, `new`, `relearn` |
| Từ vựng và thanh điệu | `practice-vocab`, `practice-tones`, `practice-typing`, `practice` |
| Học với hình ảnh | `practice-picture` |
| Tập viết theo mẫu | `recall-copy` |
| Tự viết từ nghĩa | `recall-write` |
| Viết từ pinyin | `recall-pinyin`, `recall-missing` |
| Nghe rồi viết | `recall-listen` |
| Nhớ từ cũ | `recall-review` |
| Cấu tạo chữ | `recall-compose`, `practice-parts` |
| Nghe hiểu | `practice-listen` |
| Nói | `practice-speak` |
| Đọc hiểu và ghép câu | `practice-reading`, `practice-sentence` |
| Hỏi đáp | `qa` |
| Luyện dịch | `practice-translate` |
| Đặt câu và viết câu | `recall-sentence`, `practice-compose` |
| Bài tập và kiểm tra | `exercise`, `test` |
| Trò chơi | `game` (gồm cả Đấu trường) |

Mã không có trong bảng (ví dụ `recall-strokes`, luyện từng nét) vẫn được ghi và vẫn tính vào "Tỷ lệ nhớ đúng" và Nhật ký, nhưng không có dòng riêng.

**Ví dụ.** Tuần này bạn chấm 30 thẻ (24 Đã nhớ, 6 Chưa nhớ) và chơi một trận Đua tốc độ với máy, trả lời 12 câu, sai 2. `review_events` có thêm 30 + 12 = 42 dòng, trong đó 24 + 10 = 34 dòng có `quality ≥ 3`. Cột "Tuần này" của Tỷ lệ nhớ đúng = 34 ÷ 42 ≈ 81% (xanh). Dòng "Trò chơi" trong Khả năng ghi nhớ tăng thêm 12 lượt, sai 2.

### 10.4 Các thành phần

| File | Vai trò |
|---|---|
| `src/db/schema.js` | Khai báo các kho IndexedDB và chỉ mục (`review_events` có chỉ mục `created_at`, `card_id`, `session_id`) |
| `src/db/repo.js` | `recordReview`, `logActivity`, `undoReview` (nút Quay lại: trả `card_state` về như cũ và xoá dòng `review_events`), `getAll` |
| `src/app.js` | `startTracking`: tạo và cập nhật dòng `study_sessions` |
| `src/core/timer.js` | Đồng hồ: dừng khi ẩn tab hoặc không tương tác 2 phút |
| `src/core/srs.js` | Công thức SM-2: `review`, `reviewLight`, `markMastered`, `cardStatus` |
| `src/features/exercises/record.js` | `recordAnswer`: chọn ghi theo từ hay ghi lượt chung, đặt `quality` 4/2 |
| `src/features/games/games-page.js` | Hàm `record` cho mọi trò chơi và Đấu trường |
| `src/core/stats.js` | Hàm thuần tính số liệu: `timeTotals`, `dailySeries`, `streak`, `cardStatusCounts`, `weeklyAccuracy`, `accuracyByActivity` |
| `src/features/stats/stats.js` | Trang Thống kê: đọc dữ liệu, gọi các hàm trên, vẽ các khối và bảng `MEM_SKILLS` |

## 11. Chấm nói và viết

- **Nói**: giữ nút micro để nói, thả ra là chấm (chạm nhanh thì bật, chạm lần nữa thì dừng). Đúng khi trùng ≥ 70% số chữ theo thứ tự, hoặc trùng ≥ 70% số âm (pinyin có thanh) vì máy hay ghi chữ đồng âm. Máy tự đoán chữ theo ngữ cảnh nên **không đánh giá chính xác từng thanh điệu**. Nhận dạng cần mạng. Máy không hỗ trợ (thường gặp ở app đã cài trên iPhone) thì ghi âm để nghe lại và tự đánh giá.
- **Viết chữ**, hai bước:
  1. *Nhận dạng*: nét viết được so với 3758 chữ ngay trên máy, không cần mạng. Nhận ra chữ khác, hoặc không rõ chữ gì, thì tính là sai dù % cao.
  2. *Độ giống*: đúng chữ rồi mới xét hình dáng so với mẫu, đạt từ 70%. Mẫu tô và mẫu chấm dùng **cùng hình nét với phần xem thứ tự nét** (hanzi-writer-data), nên nhìn một kiểu, viết một kiểu. Chưa tải được dữ liệu nét (mất mạng lần đầu) thì tạm dùng font máy.

  Không bắt buộc đúng thứ tự nét; số nét khác mẫu thì hiện để biết. Xem gợi ý thì tính là chưa nhớ. Luyện dịch và trang tập viết cũng áp dụng bước nhận dạng.
- **Luyện viết theo bài chia nhóm 3 từ**: xem + viết theo mẫu (hoặc từng nét) từng từ trong nhóm, rồi tự viết lại ngay cả nhóm nhìn nghĩa (thứ tự xáo trộn), xong mới sang nhóm sau. Cuối bài mới có nghe rồi viết và kiểm tra tổng hợp xen từ cũ.
- **Luyện từng nét**: dùng dữ liệu nét của hanzi-writer-data (đường tâm từng nét), tải khi cần rồi lưu cache.
  1. *Từng nét*: nét đang học tô hồng và chạy mẫu, kèm tên nét đoán theo hình dạng (Ngang, Sổ, Phẩy, Mác, Hất, Chấm, Nét gập). Mỗi nét viết đúng **2 lần** mới sang nét sau.
  2. *Ghép chữ*: tự viết cả chữ theo thứ tự, không có mẫu. Sai 2 lần ở một nét thì hiện gợi ý nét đó.

  Chấm một nét: lấy lại 16 điểm cách đều trên nét viết và trên nét mẫu, rồi tính khoảng cách trung bình (khung chữ 1024). Lệch quá 150 (chấm, nét ngắn: 190) là *lệch vị trí*. Viết khớp chiều ngược hơn chiều xuôi là *ngược chiều*. Ngắn hơn 40% nét mẫu là *quá ngắn*, dài hơn 2,4 lần là *quá dài*. Cả từ đạt khi số lần sai ở chặng ghép chữ ≤ 1/4 số nét (ít nhất được sai 1 lần).
- **Viết câu**: so từng chữ, đạt ≥ 80%.
- **Đặt câu**: kiểm tra có dùng từ và đủ dài, kèm bản dịch máy để tự đối chiếu. Không chấm ngữ pháp.

→ `src/core/ink.js`, `src/core/strokematch.js`, `src/ui/stroke-drill.js`, `src/core/practice.js`, `src/ui/mic.js`, `src/features/exercises/handwriting.js`

## 12. Phát tiếng

- **iPhone, iPad và máy không có giọng tiếng Trung**: phát file tiếng đóng sẵn (từ vựng, câu bài khóa, ví dụ, bài đọc; câu hội thoại có thêm giọng nam).
- **iPhone, từ không có file** (vd từ người dùng tự thêm như 女儿): nếu chưa nạp được giọng tiếng Trung của máy, Safari sẽ đọc bằng giọng mặc định (nghe như tiếng Pháp/Anh). Khi đó dùng giọng trực tuyến trước; mất mạng thì ghép file của từng chữ; cuối cùng mới tới giọng máy.
- **Cài đặt → Giọng đọc** (`tts_source`), mặc định **Tự động**:
  1. Có **file thu sẵn** trong app thì phát file. File được tạo bằng giọng thần kinh Microsoft Edge: Xiaoxiao (nữ), Yunxi (nam, cho câu hội thoại; đọc chậm hơn mặc định 12% vì giọng này vốn nhanh hơn giọng nữ). Giọng đọc theo ngữ cảnh nên đúng thanh điệu và biến điệu (你好, 一个, 不是).
  2. Không có file (từ tự thêm…) mà máy có giọng tiếng Trung **chuẩn** thì dùng giọng máy. Giọng chuẩn là giọng thần kinh, tên có Natural, Online, Neural, Google, Premium, Enhanced, Siri; ví dụ Edge "Microsoft Xiaoxiao Online (Natural)", Chrome "Google 普通话".
  3. Không có thì dùng **giọng trực tuyến**: Youdao trước, Google dịch sau.
  4. Cuối cùng mới tới giọng máy đời cũ (Windows Huihui, Kangkang, Yaoyao, eSpeak). Các giọng này hay đọc sai thanh và ngắt chữ.
  
  Các lựa chọn khác: *Giọng thu sẵn trong app*, *Giọng trực tuyến*, *Giọng của máy* (luôn dùng nguồn đó trước, không có thì lùi về nguồn kế tiếp). Dòng gợi ý trong Cài đặt cho biết tên giọng của máy và ghi "(chưa chuẩn)" nếu đó là giọng đời cũ.
- Giọng máy không phát được sau 3 giây thì chuyển sang file có sẵn hoặc giọng trực tuyến.
- File tải khi nghe lần đầu rồi lưu lại, sau đó nghe được khi mất mạng.
- **Cài đặt → Thử tiếng** phát 你好 và cho biết đang dùng nguồn nào.
- Thêm từ hoặc câu mới: `node scripts/voice-list.js voice.json`, rồi `python scripts/build-voice-edge.py voice.json public/voice` (cần mạng; chỉ tạo file còn thiếu, `--force` để tạo lại tất cả), cuối cùng `node scripts/voice-index.js`. Từ một chữ đọc nhiều cách (长, 教, 数) mà cách đọc mặc định khác pinyin trong sách thì script đọc bằng chữ đồng âm chỉ có một cách đọc (长 cháng → 常). Script cũ `build-voice.py` (Kokoro, offline) vẫn giữ nhưng thanh điệu kém hơn.
- Đổi bộ file tiếng thì tăng `VERSION` trong `public/sw.js` để máy người dùng xoá file cũ đã lưu.

→ `src/ui/speech.js` (`voiceQuality`, `pickVoice`, `setVoiceSource`), `public/voice/`

## 13. Nhắc học

- App đang mở: đến giờ nhắc mà hôm nay chưa học quá 30 giây thì hiện thông báo.
- Đã đăng nhập và bật nhắc: máy chủ kiểm tra mỗi 15 phút, gửi tối đa 1 thông báo mỗi ngày kể cả khi đóng app.

→ `src/reminder.js`, `worker/src/push.js`

## 14. Lưu trữ và đồng bộ

- Dữ liệu nằm **trên máy** (IndexedDB), không đăng nhập vẫn học và học offline được.
- Đăng nhập (mật khẩu hoặc Google): tự đồng bộ khi mở app, khi ẩn tab và mỗi phút.
- Học trên hai máy thì gộp: thẻ lấy lần ôn mới hơn; điểm bài lấy điểm cao nhất; buổi học và lượt ôn cộng dồn không trùng; cài đặt lấy bản sửa sau; nhật ký gộp từng ô (mục 16).
- Cách đồng bộ: mỗi bản ghi lưu trên máy chủ dạng JSON theo (tài khoản, store, khóa), có số thứ tự tăng dần `seq`. Máy **kéo** các bản ghi có `seq` lớn hơn lần trước rồi gộp, sau đó **đẩy** bản ghi nào có mã băm khác lần đồng bộ trước (bảng `sync_meta`), mỗi lần tối đa một gói.
- Loại dữ liệu mới (bài đọc tự thêm, nhật ký) mà máy chủ cũ chưa nhận thì máy giữ lại gửi lần sau, các dữ liệu khác vẫn đồng bộ bình thường. Muốn nhật ký lên tài khoản thì chạy `npm run worker:deploy` một lần.
- Không đồng bộ: bài đang làm dở và danh sách đã gặp (mục 9).
- Mật khẩu chỉ lưu dạng băm. Với Google, máy chủ chỉ lưu mã định danh Google và một tên hiển thị lấy từ phần trước @ của email.
- Nội dung bài tự cập nhật khi app có bản mới, tiến độ giữ nguyên.

→ `src/sync.js`, `src/core/syncmerge.js`, `worker/src/`

## 15. Phương án sai (đáp án nhiễu)

- Lấy theo thứ tự ưu tiên: **cùng loại từ** (danh từ với danh từ…) → cùng nhóm → nếu chưa đủ mới lấy loại khác.
- **Tên riêng** (Yamamoto, Mary, Bắc Kinh… có nhãn "tên riêng") chỉ làm phương án sai cho câu hỏi về tên riêng. Trước đây câu "美国 nghĩa là gì?" lẫn "Yamamoto" vì lấy ngẫu nhiên cả kho.
- Không trùng nghĩa/chữ với đáp án. Áp dụng cho luyện tập, kiểm tra, luyện kỹ năng và trò chơi.

→ `distractors` trong `src/core/exercises.js`

## 16. Nhật ký học tập

- Mỗi ngày một trang (khóa `YYYY-MM-DD`). Vào từ thẻ "Nhật ký hôm nay" ở trang Hôm nay, nút Nhật ký ở Thống kê, hoặc trang Tài khoản.
- **Phần máy tự ghi** tổng hợp từ lượt trả lời, buổi học và tiến độ bài của ngày đó:

  | Mục | Lấy từ đâu |
  |---|---|
  | Bài đã học | Tiến độ bài có cập nhật trong ngày |
  | Từ mới | Lượt "học từ mới" (chữ, pinyin, nghĩa) |
  | Ngữ pháp đã hiểu | Điểm ngữ pháp có `grammar_at` trong ngày |
  | Đã luyện | Gom theo kỹ năng. Mỗi kỹ năng có các **từ** đã luyện (kết quả lần cuối, số lần sai) và các **câu** đã luyện (câu tiếng Trung + nghĩa) |
  | Từ cần nhớ lại | Từ sai ≥ 2 lần trong ngày, hoặc lần cuối vẫn sai |

- Câu không gắn với từ nào (dịch, đọc, nói, hỏi đáp, bài tập) được lưu kèm nội dung câu khi làm, nên nhật ký biết đã luyện câu nào. Các lượt làm trước khi có tính năng này không có nội dung câu.
- **Phần tự viết**: Làm được / Điều mới / Cần lưu ý / Ghi chép. Gõ là tự lưu (sau 0,6 giây ngừng gõ).
- Phần tự ghi được **chụp lại** vào nhật ký mỗi lần mở trang ngày đó, nên vẫn xem được ở máy khác sau khi đồng bộ.
- Gộp hai máy: mỗi ô tự viết lấy bản **sửa sau** (theo giờ sửa từng ô); phần tự ghi lấy bản **đầy đủ hơn**.
- "Các ngày đã học" hiện 10 ngày gần nhất.

→ `src/core/journal.js`, `src/features/journal/journal.js`, `exItem` trong `src/features/exercises/record.js`

## 17. Gõ chữ Hán và quay về sau khi học

- **Gõ pinyin ra chữ Hán ngay trong ô** (Cài đặt → *Gõ pinyin ra chữ Hán*, mặc định bật): gõ "xiexie" như bình thường, thanh chữ gợi ý hiện sát ô (trên ô, thiếu chỗ thì dưới). Chạm một chữ để thay đoạn pinyin vừa gõ (đoạn chữ Latin liền trước con trỏ); không chạm thì chữ Latin giữ nguyên, nên gõ tiếng Việt vẫn bình thường. Có thêm vài dấu câu Trung. Từ điển dựng từ từ vựng và chữ trong bài, chạy offline. Ô gõ pinyin, ô gõ tiếng Việt (`data-ime="off"`) và ô tên đăng nhập không bật.
- **Nút tra cứu nổi** (Cài đặt → *Nút tra cứu nổi*): mở bảng tra từ giống bảng tra ở bài khóa. Tìm theo chữ Hán, pinyin có/không dấu, nghĩa tiếng Việt có/không dấu. Chi tiết gồm pinyin, nghe, nghĩa, từng chữ (âm Hán Việt + nghĩa), ví dụ, đánh dấu Chưa nhớ/Đã nhớ, link tới bài. Chữ chưa có trong từ vựng thì dịch máy. Nút kéo đi chỗ khác được; ẩn khi làm kiểm tra và khi chơi trò chơi.
- **Đóng màn học** (buổi học, luyện tập, kiểm tra, luyện viết, kỹ năng, trò chơi) thì quay về **đúng trang đứng trước đó** (lưu trong sessionStorage), không mặc định về Hôm nay.

- **Bài hát / thoại có video**: video bắt đầu từ 0 giây. Nếu câu 1 không bắt đầu ở 0 giây thì có dòng **Dạo nhạc 0:00** trước câu 1; "Nghe cả bài" từ câu đầu phát từ 0 giây, kể cả phần dạo nhạc.

→ `src/ui/zh-keyboard.js`, `src/ui/lookup.js`, `src/features/reading/reading.js`, `rememberPage` / `returnTarget` trong `src/ui/focus.js`

## 18. Trò chơi đối kháng mới

- **Trò nối cặp cuối buổi học**: ưu tiên đúng các từ vừa gặp trong buổi (từ trả lời sai trước, rồi từ mới, rồi từ ôn). Không đủ 6 từ mới lấy thêm từ khác.
- **Đấu nối từ (词语接龙)**: 2 người cùng máy theo lượt, hoặc đấu với máy. Màn bắt đầu chọn đối thủ, thời gian mỗi lượt (10/15/20 giây, mặc định 15) và số ván thắng (3/5). Mỗi lượt **tự gõ từ**: gõ chữ Hán (gõ pinyin ra chữ ngay trong ô) hoặc gõ thẳng pinyin không dấu của từ. Bấm **Gợi ý** mới hiện 6 ô chọn (1–2 từ đúng + từ "bẫy" chứa chữ đó nhưng không đứng đầu); dùng gợi ý thì từ đó tính là chưa nhớ. Từ hợp lệ: bắt đầu bằng chữ cuối của từ trước, hoặc **cùng âm** với chữ đó (vd 公斤 → 今年). Từ chưa có trong vốn từ hoặc đã dùng thì báo và cho gõ lại (vẫn tính giờ). Nối sai hoặc hết giờ thì đối thủ thắng ván, rồi hiện vài từ nối được để học. Bỏ từ kết thúc bằng 儿 cuốn lưỡi (这儿, 点儿) vì không nối tiếp được. Vốn từ không còn từ nối được thì đổi từ mới, không ai mất điểm. Máy càng nối dài càng dễ "bí từ".
- **Truy tìm từ bí mật (猜词挑战)**: chia đôi màn hình như Đấu trường. Mỗi 5 giây lộ thêm một gợi ý, từ khó đến dễ: số chữ + bộ thủ / thành phần chữ đầu → nghĩa → pinyin → âm thanh. Đoán đúng được điểm bằng 4 − số gợi ý đã lộ + 1 (4, 3, 2, 1). Đoán sai không bị trừ điểm, chỉ mất quyền đoán từ đó. Phương án nhiễu ưu tiên cùng bộ và cùng số chữ. 8 từ một trận.
- **Tạm dừng / chơi tiếp** (2 trò trên): bấm X khi đang chơi thì đồng hồ dừng, hiện *Tạm dừng* (Chơi tiếp / Thoát). Thoát, hoặc rời trang giữa ván, thì lưu ván trên máy (localStorage, giữ 3 ngày); vào lại hỏi *Chơi tiếp* hay *Chơi mới*. Chơi xong ván thì xóa bản lưu.

→ `src/features/games/games3.js`, `src/features/games/games-page.js`, `src/features/session/session.js`

## 19. Đấu trường (`src/features/games/arena.js`)

Vào từ thẻ "Đấu trường 2 người" ở mục Trò chơi (`#/arena`). Có 4 chế độ, mỗi chế độ có màn bắt đầu riêng gồm hình minh hoạ, luật chơi và lựa chọn **2 người** hoặc **Đấu với máy**. Trước khi chơi có đếm ngược 3‑2‑1. Khi kết thúc có màn thắng với nhân vật nhảy và pháo giấy. Đề bài luôn nằm trên khung trò chơi.

**Cách chia màn hình:**
- **2 người, chơi cùng lúc:** chia đôi màn hình.
- **2 người, chơi lần lượt:** tự dùng cho Câu cá và Săn kho báu trên điện thoại dọc, vì chia đôi thì quá nhỏ. Mỗi lượt dùng cả màn hình, người kia thu thành thanh nhỏ. Đổi lượt có bảng "Lượt của Đỏ/Xanh".
- **Đấu với máy:** bạn chơi toàn màn hình. Máy trả lời mỗi 3 đến 6 giây và đúng khoảng 2/3 số câu.

| Chế độ | Luật |
|---|---|
| Đua tốc độ | Trả lời đúng tiến 1 bước, đúng liền 3 câu tiến 2 bước, sai chỉ vấp, không mất bước. Ai về đích 10 bước trước thì thắng. |
| Đại chiến | Mỗi bên có 100 máu. Trả lời đúng đánh đối thủ 10, 15 hoặc 20 máu tuỳ chuỗi đúng. Sai không mất máu. |
| Câu cá | 4 con cá bơi trong hồ, mỗi con mang một đáp án. Bấm đúng con thì dây câu kéo cá lên bỏ vào xô, bấm sai thì cá bỏ chạy. Cỡ cá theo độ khó của từ: HSK 1–2 là 1 kg, HSK 3–4 là 2 kg, HSK 5–6 là 3 kg (không có cấp HSK thì tính theo số chữ). Đúng liền 3 câu được thêm 0,5 kg. Chơi cùng lúc thì trong 90 giây, chơi lần lượt thì mỗi người 8 lượt. |
| Săn kho báu | Mỗi người có bãi 3×3, giấu 2 bom, các ô còn lại là vàng. Trả lời đúng được tự chọn 1 ô để đào (đúng liền 3 câu được 2 ô), bằng chạm, chuột hoặc phím 3×3: Đỏ Q W E / A S D / Z X C, Xanh U I O / J K L / M , . Số trên ô vàng là số bom ở các ô sát bên. Có 3 ô vàng thẳng hàng (ngang, dọc, chéo) thì thắng. Trúng bom thì ô đó hỏng; khi chơi cùng lúc còn phải đứng yên 2 giây. |

Câu hỏi luân phiên 3 dạng: nghĩa → chữ Hán, pinyin → chữ Hán, chữ Hán → nghĩa. Trên máy tính, Đỏ bấm Q W A S, Xanh bấm I O K L; chữ phím hiện ngay trên ô đáp án hoặc trên con cá.

**Thống kê**: mỗi câu người chơi trả lời được ghi `quality` 4 (đúng) hoặc 2 (sai), `activity: 'game'`, `mode: 'light'` (chơi 2 người thì ghi câu của cả hai; đấu với máy thì không ghi câu của máy). Số trận mỗi chế độ lưu ở cài đặt `arena_played` và hiện trên thẻ ở trang Đấu trường. Chi tiết công thức ở mục 10.

**Âm thanh trò chơi** (`src/ui/sfx.js`): các âm được tổng hợp bằng Web Audio, gồm đếm ngược, đúng, sai, chạy, tăng tốc, vấp, đấm, quay cần, nước bắn, cá chạy, đào đất, xu, bom, đổi lượt và chiến thắng. Nút loa trên thanh trên cùng của mọi trò chơi dùng để bật hoặc tắt (cài đặt `game_sound`). Khi tắt thì cả âm báo đúng/sai của các trò khác cũng im.

**Trò đã ẩn khỏi danh sách** vì đã có trong Luyện tập: Ghép chữ Hán (kỹ năng Cấu tạo chữ), Nghe chọn chữ (Nghe), Sắp xếp câu (Ghép câu). Đường dẫn cũ vẫn chạy.

Thẻ Pinyin đã gộp vào kỹ năng "Pinyin và thanh điệu", nên Luyện tập còn 12 kỹ năng.
