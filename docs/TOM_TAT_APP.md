# Tóm tắt app "Chinese" (tự học tiếng Trung)

File này dùng để ôn trước khi trình bày hoặc phỏng vấn: app làm gì, kiến trúc, các thuật toán chính và lý do chọn. Con số chi tiết và tên file nằm ở [CO_CHE_APP.md](./CO_CHE_APP.md); lý do kỹ thuật ở [../DECISIONS.md](../DECISIONS.md).

## 1. Giới thiệu trong 30 giây

Chinese là app học tiếng Trung chạy trên trình duyệt (PWA), dùng tốt trên điện thoại, học được cả khi mất mạng. Nội dung lấy từ giáo trình Hán ngữ 1–2: 30 bài, khoảng 760 từ, bài khóa và ngữ pháp.

App có ba thứ chính:
- **Ôn từ theo lịch lặp lại ngắt quãng.**
- **Lộ trình học mỗi ngày** tự lập theo số phút người học chọn.
- **Luyện đủ kỹ năng**: nghe, nói, đọc, viết chữ tay, dịch, trò chơi.

Không đăng nhập vẫn dùng đủ tính năng. Đăng nhập thì tiến độ đồng bộ giữa nhiều máy qua một máy chủ nhỏ trên Cloudflare.

## 2. Công nghệ và lý do chọn

| Phần | Dùng gì | Vì sao |
|---|---|---|
| Giao diện | JavaScript thuần, không framework; một hàm `h()` nhỏ để tạo phần tử | Ít phụ thuộc, tải nhanh trên điện thoại, dễ đọc |
| Điều hướng | Router theo hash (`#/today`, `#/lesson/L05`) | Chạy được trên GitHub Pages và offline, không cần cấu hình máy chủ |
| Lưu trữ | IndexedDB (wrapper tự viết khoảng 300 dòng) | Dữ liệu lớn, lưu trên máy, học offline |
| Offline | Service worker (PWA) | Cài như app, mở khi mất mạng |
| Đóng gói | Vite | Build nhanh, chia nhỏ file, tải lười các phần nặng |
| Máy chủ | Cloudflare Workers + D1 (SQLite) | Miễn phí ở mức cá nhân, không phải quản lý máy chủ |
| Pinyin | pinyin-pro | Sinh pinyin theo ngữ cảnh câu (了 → le, 得 → de) |
| Thứ tự nét | Dữ liệu hanzi-writer-data, tải khi cần | Có đường tâm từng nét để chấm nét viết tay |
| Test | Vitest (207 test đơn vị), Playwright (luồng chính) | Logic thuần tách riêng nên test dễ |

## 3. Kiến trúc

```
src/core/      logic thuần, không đụng DOM → có test
               srs, planner, roadmap, lessons, exercises, practice, recall,
               strokematch, journal, stats, syncmerge, timer…
src/db/        IndexedDB: schema (phiên bản 4), migrations, repo
src/features/  từng màn hình: today, lessons, session, practice, exercises,
               journal, stats, account…
src/ui/        thành phần dùng chung: khung học toàn màn hình, nét chữ,
               luyện từng nét, bàn phím chữ Hán, icon
worker/        máy chủ đồng bộ (Cloudflare Worker + D1)
```

Nguyên tắc: **tính toán nằm ở `core/` (hàm thuần, truyền `now` vào), giao diện chỉ gọi và vẽ**. Nhờ vậy lịch ôn, lộ trình, chấm điểm, gộp dữ liệu, nhật ký đều test được mà không cần trình duyệt.

**Dữ liệu chính (các store IndexedDB):**
- `cards`, `lessons`, `exercises`: nội dung sách, đóng gói lúc build.
- `card_state`: trạng thái ôn của từng từ.
- `review_events`: mỗi lượt trả lời một dòng; là nguồn dữ liệu cho thống kê và nhật ký.
- `study_sessions`: buổi học và thời gian học thật.
- `lesson_progress`: điểm từng bước của bài, ngữ pháp đã hiểu.
- `journal`: nhật ký theo ngày.
- `settings`: cài đặt.
- `sync_meta`: mã băm của các bản đã đồng bộ.

## 4. Các cơ chế chính (để trả lời "logic app")

### 4.1 Lịch ôn (SRS, biến thể SM-2)
- Mỗi từ có *khoảng ôn* và *hệ số dễ* (bắt đầu 2,5, thấp nhất 1,3).
- **Đã nhớ**: 1 ngày → 6 ngày → khoảng cũ × hệ số dễ.
- **Chưa nhớ**: về 1 ngày, giảm hệ số dễ, hiện lại trong buổi.
- **Đã thuộc**: khoảng ôn ít nhất 21 ngày.
- Trò chơi và luyện kỹ năng chỉ tác động **một nửa** (lấy trung điểm giữa trạng thái cũ và mới), để không làm lịch ôn sai lệch vì một câu trắc nghiệm đoán mò.
- Từ làm sai ở bất kỳ đâu được đưa vào hàng **đến hạn ngay**.

### 4.2 Đo thời gian học thật
- Chỉ chạy trong màn học. Ẩn tab thì dừng.
- Không tương tác quá 2 phút thì chỉ tính **đến lần tương tác cuối**.
- Tự lưu mỗi 30 giây.
- Lý do: số phút phản ánh học thật, không phải để máy mở.

### 4.3 Lộ trình hằng ngày
- Người học chọn kiểu (Kết hợp, Theo bài, Kỹ năng yếu, Nghe – nói, Đọc – viết) và số phút.
- App ghép các bước sao cho **tổng đúng bằng số phút**: thẻ đến hạn (tối đa khoảng 1/3), bước tiếp của bài, kỹ năng yếu nhất.
- **Học từng phần → ôn ngay → đi tiếp**: bài nhiều từ thì học trước một phần, ngay sau là bước "Ôn phần vừa học". Chưa học đủ từ thì không sang bước khác của bài. Đủ rồi thì đi tiếp đến kiểm tra cuối bài, rồi sang bài sau.
- **Kỹ năng yếu** = tỷ lệ đúng 30 ngày, trừ thêm điểm cho mỗi ngày chưa luyện.
- Đổi kiểu hay đổi số phút thì giữ các bước đã xong.

### 4.4 Bài học
- Một bài có các bước: từ mới → hình ảnh → luyện nhớ & viết → bài khóa → hỏi đáp → ngữ pháp → luyện dịch → luyện tập → kiểm tra.
- **Chỉ kiểm tra cuối bài (≥ 70%) quyết định hoàn thành.** Các bước khác là luyện thêm; điểm giữ lần cao nhất.

### 4.5 Chấm bài
- **Phương án sai**: cùng loại từ trước, tên riêng chỉ đi với tên riêng (sửa lỗi "美国" có đáp án "Yamamoto").
- **Pinyin cả câu**: không cần dấu thanh; gõ liền hay cách đều được; so từng âm tiết, gặp âm sai thì nhảy qua để so tiếp.
- **Viết chữ tay**, hai bước: nhận dạng chữ ngay trên máy (3758 chữ, không cần mạng), rồi so độ giống mẫu ≥ 70%.
- **Luyện từng nét**:
  - Lấy lại 16 điểm cách đều trên nét viết và trên nét mẫu, tính khoảng cách trung bình. Từ đó báo lệch vị trí, ngược chiều, quá ngắn hoặc quá dài.
  - Mỗi nét viết đúng 2 lần, rồi ghép cả chữ không có mẫu.
- **Nói**: nhận dạng giọng của trình duyệt, so theo chữ hoặc theo âm (vì máy hay ghi chữ đồng âm). Máy không hỗ trợ thì ghi âm để tự nghe lại.

### 4.6 Nhật ký học tập
- Mỗi ngày một trang, **tự tổng hợp từ `review_events`**:
  - bài đã học, từ mới (chữ, pinyin, nghĩa), ngữ pháp đã hiểu;
  - từ và câu đã luyện theo từng kỹ năng, đúng hay sai, sai mấy lần;
  - từ cần nhớ lại.
- Người học tự viết thêm 4 ô: Làm được / Điều mới / Cần lưu ý / Ghi chép.
- Câu không gắn với từ (dịch, đọc…) được lưu kèm nội dung câu lúc làm, nên nhật ký biết đã luyện câu nào.
- Phần tự ghi được chụp lại vào nhật ký, nên xem được ở máy khác.

### 4.7 Đồng bộ nhiều máy (local-first)
- Máy chủ chỉ có một bảng chung `records(user, store, key, data JSON, seq)`. Thêm loại dữ liệu mới không phải đổi cấu trúc bảng.
- Mỗi lần đồng bộ:
  1. **Kéo** các bản ghi có `seq` lớn hơn lần trước.
  2. **Gộp** theo luật riêng từng loại.
  3. **Đẩy** bản ghi nào có mã băm khác lần trước.
- Luật gộp:
  - trạng thái ôn: lấy lần ôn mới hơn;
  - điểm bài: lấy cao nhất;
  - lượt trả lời: không bao giờ sửa, chỉ thêm;
  - cài đặt: lấy bản sửa sau;
  - nhật ký: từng ô lấy bản sửa sau.
- Máy chủ cũ chưa nhận loại dữ liệu mới thì máy giữ phần đó lại gửi sau, phần còn lại vẫn đồng bộ.
- Bảo mật:
  - mật khẩu băm PBKDF2-SHA256 100.000 vòng, có salt;
  - token phiên lưu dạng băm, hết hạn sau 180 ngày;
  - khóa tạm sau 10 lần đăng nhập sai;
  - đăng nhập Google chỉ lưu mã định danh Google.

## 5. Câu hỏi hay gặp và cách trả lời

**Vì sao không dùng React/Vue?**
App chủ yếu là các màn hình độc lập, không có state phức tạp dùng chung. Dùng JavaScript thuần với một hàm `h()` thì nhẹ, tải nhanh trên điện thoại yếu, ít phụ thuộc phải cập nhật. Đổi lại phải tự vẽ lại màn hình khi dữ liệu đổi. Mình xử lý bằng cách mỗi trang tự `render` lại từ dữ liệu.

**Vì sao local-first?**
Người học hay học trên xe, chỗ sóng yếu. Mọi thứ ghi vào IndexedDB trước nên không bao giờ mất một lượt học. Đồng bộ là việc chạy nền.

**Hai máy cùng sửa thì sao?**
Mỗi loại dữ liệu có luật gộp riêng, viết thành hàm thuần `mergeRecord` có test. Nguyên tắc là không làm mất tiến bộ: điểm lấy cao nhất, sự kiện chỉ thêm không sửa, chỗ nào người dùng tự sửa thì lấy bản sửa sau.

**Làm sao biết người dùng học thật bao nhiêu phút?**
Đồng hồ chỉ chạy trong màn học, dừng khi ẩn tab, không tương tác 2 phút thì cắt về lần tương tác cuối.

**Chấm chữ viết tay thế nào khi không có mạng?**
Nhận dạng chữ ngay trên máy với bộ dữ liệu khoảng 3758 chữ, rồi so hình với mẫu. Luyện từng nét thì so đường đi của nét với đường tâm nét mẫu: vị trí, chiều viết, độ dài.

**Lộ trình mỗi ngày lập thế nào?**
Hàm thuần `buildRoadmap` nhận số phút, số thẻ đến hạn, các bước còn lại của bài và thứ hạng kỹ năng yếu. Nó xếp theo thứ tự ưu tiên, cắt phần từ mới cho vừa thời gian, chèn bước ôn ngay sau, rồi chia phút lẻ để tổng đúng bằng số phút đã chọn.

**Test thế nào?**
Logic nằm ở `core/` nên test bằng Vitest, không cần trình duyệt (207 test). IndexedDB test bằng `fake-indexeddb`. Luồng chính test bằng Playwright trên khung iPhone. Mỗi lần push, GitHub Actions chạy test rồi mới deploy.

**Khó nhất là gì?**
Chọn một ý để kể kỹ:
- Đồng bộ khi máy chủ chưa biết loại dữ liệu mới.
- Pinyin đúng theo ngữ cảnh câu.
- Chấm nét viết tay mà vẫn dễ chịu với người mới tập.
- Lộ trình luôn cộng đúng số phút dù nội dung còn lại ít hay nhiều.

## 6. Giới hạn hiện tại và hướng phát triển

- Chấm nói không đánh giá chính xác từng thanh điệu (máy tự đoán chữ theo ngữ cảnh).
- Luyện dịch chỉ so với một đáp án, nên cách nói khác mà đúng vẫn có thể bị chấm sai.
- Danh sách "đã gặp" (để chọn câu không lặp) chỉ lưu trên từng máy.
- Hướng tiếp: thêm giáo trình HSK, tích hợp với Personal Secretary (nhắc học, Pomodoro, ghi chú).
