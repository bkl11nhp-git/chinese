# Đăng nhập Google và đưa app lên Google Play

Phần mã đã có sẵn. Các bước dưới đây cần làm bằng tài khoản của chủ app.

Địa chỉ dùng trong tài liệu: web `https://bkl11nhp-git.github.io/chinese/`, gốc tên miền `https://bkl11nhp-git.github.io`.

---

## Phần A. Đăng nhập Google

### A1. Tạo Client ID

1. Vào <https://console.cloud.google.com> → tạo project.
2. **Google Auth Platform** (màn hình đồng ý OAuth) → loại **External** → điền tên app và email hỗ trợ. Không thêm quyền nào ngoài mặc định. Mục **Branding** điền:
   - Application home page: `https://bkl11nhp-git.github.io/chinese/`
   - Privacy policy: `https://bkl11nhp-git.github.io/chinese/privacy.html`
   - Terms of service: `https://bkl11nhp-git.github.io/chinese/terms.html`
   - Authorized domains: `bkl11nhp-git.github.io`
   - Không tải logo lên (có logo thì phải chờ Google xác minh).
3. **Clients → Create client → Web application**. Ở **Authorized JavaScript origins** thêm:
   - `https://bkl11nhp-git.github.io`
   - `http://localhost:5173` và `http://localhost`
4. Chép **Client ID** (dạng `….apps.googleusercontent.com`). Không cần Client secret.
5. Khi chạy thật: mục **Audience → Publish app**, nếu không chỉ tài khoản test đăng nhập được.

### A2. Cấu hình

Client ID đã điền sẵn trong `worker/wrangler.toml` và `src/sync.js` (mã này công khai, không phải bí mật).

1. `npm run worker:deploy` (chạy migration `0003_google.sql` rồi deploy máy chủ).
2. Push lên `main`. Nút Google hiện ở trang đăng nhập.
3. Đổi Client ID: sửa hai file trên, hoặc đặt biến `GOOGLE_CLIENT_ID` trong GitHub → Settings → Secrets and variables → Actions → Variables.

Deploy máy chủ **trước**, web **sau**.

### A3. Thử trên máy

```bash
GOOGLE_CLIENT_ID=… npm run sync-server
VITE_GOOGLE_CLIENT_ID=… npm run dev
```

(PowerShell: `$env:GOOGLE_CLIENT_ID='…'; npm run sync-server`.)

### A4. Cách hoạt động

Google trả về ID token cho trình duyệt → app gửi đến `POST /api/google` → máy chủ kiểm tra chữ ký, đúng ứng dụng, còn hạn → cấp phiên đăng nhập như tài khoản thường.

- Nhận diện bằng mã người dùng Google, không bằng email. Vì vậy tài khoản mật khẩu cũ **không tự gộp**: hãy đăng nhập bằng mật khẩu, vào trang Tài khoản và bấm nút Google để liên kết.
- Tài khoản chỉ dùng Google xác nhận xóa bằng chính Google.

---

## Phần B. Đưa lên Google Play

Cách chọn: **TWA (Trusted Web Activity)**, tức app Android mở bản web toàn màn hình bằng Chrome. Không phải viết lại app, web cập nhật thì app cập nhật theo, và đăng nhập Google, thông báo, micro vẫn dùng được. Không nên bọc bằng WebView vì Google chặn đăng nhập trong WebView.

### B0. Đọc trước: bản quyền nội dung

App đang chứa bài khóa, từ vựng, câu bài tập **chép từ giáo trình Hán ngữ** và MP3 của sách. Đưa công khai lên Play khi chưa có phép của nhà xuất bản có thể bị gỡ app hoặc khóa tài khoản nhà phát triển. Nên chọn một trong ba:

- xin phép nhà xuất bản;
- thay bằng câu và bài khóa tự soạn (danh sách từ, giải thích ngữ pháp tự viết, tranh, trò chơi giữ được);
- chỉ dùng **Internal testing** (tối đa 100 người mời) cho nhóm cá nhân. Cách này hạn chế việc phân phối nhưng không thay cho việc xin phép.

### B1. Chuẩn bị

- Tài khoản Google Play Console: phí một lần 25 USD, xác minh danh tính.
- Node.js, JDK 17 và Android SDK (Bubblewrap tự đề nghị cài khi chạy lần đầu).

### B2. Tạo gói Android

```bash
npm i -g @bubblewrap/cli
mkdir android-app && cd android-app
bubblewrap init --manifest https://bkl11nhp-git.github.io/chinese/manifest.webmanifest
bubblewrap build
```

Khi được hỏi:

- **Package ID**: ví dụ `io.github.bkl11nhp_git.chinese`. Không đổi được sau khi đăng.
- **Start URL**: `/chinese/#/today`
- **Notification delegation**: Yes
- **Signing key**: tạo mới, đặt mật khẩu.

Kết quả: `app-release-bundle.aab` để tải lên Play, `app-release-signed.apk` để cài thử.

> Giữ kỹ file `android.keystore` và mật khẩu, không commit lên GitHub.

Kiểm tra `targetSdkVersion` trong `app/build.gradle` phải **từ 36** (Android 16): từ 31/8/2026 app mới và bản cập nhật đều bắt buộc. Nếu thấp hơn, cập nhật Bubblewrap, hoặc sửa số này rồi build lại.

### B3. Xác minh tên miền (để ẩn thanh địa chỉ)

File phải nằm ở **gốc tên miền**, nên cần thêm một repo riêng:

1. Tạo repo tên đúng `bkl11nhp-git.github.io`, bật Pages.
2. Thêm file rỗng `.nojekyll` (không có thì thư mục `.well-known` không được xuất bản).
3. Thêm `.well-known/assetlinks.json`:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "io.github.bkl11nhp_git.chinese",
    "sha256_cert_fingerprints": ["SHA256_KHOA_CUA_PLAY", "SHA256_KHOA_UPLOAD"]
  }
}]
```

- Khóa của Play: Play Console, mục **App signing**. Đây là khóa quyết định khi người dùng cài từ Play.
- Khóa upload: `keytool -list -v -keystore android.keystore`, dùng khi cài thử file APK.

Mở `https://bkl11nhp-git.github.io/.well-known/assetlinks.json` thấy nội dung là được.

### B4. Khai báo trên Play Console

| Mục | Điền |
|---|---|
| Privacy policy | `https://bkl11nhp-git.github.io/chinese/privacy.html` |
| Account deletion URL | `https://bkl11nhp-git.github.io/chinese/privacy.html#xoa` |
| Data safety | Tên đăng nhập, mã người dùng Google, hoạt động trong app (tiến độ). Mã hóa khi truyền: có. Xóa được: có. Chia sẻ cho quảng cáo: không |
| Ads | Không |
| Target audience | Nên chọn từ 13 tuổi trở lên (chọn trẻ em có thêm yêu cầu) |
| App access | Dùng được không cần đăng nhập |
| Store listing | Icon 512×512, ảnh bìa 1024×500, ít nhất 2 ảnh chụp điện thoại |

### B5. Phát hành

1. **Internal testing**: tải `.aab` lên, tự cài thử. Kiểm tra: không có thanh địa chỉ, đăng nhập Google, micro, thông báo, học khi tắt mạng.
2. **Closed testing**: tài khoản **cá nhân tạo sau 13/11/2023** phải có ít nhất **12 người test tham gia liên tục 14 ngày** mới được xin phát hành.
3. **Production**: xin quyền rồi gửi duyệt.

### B6. Cập nhật về sau

- Đổi nội dung hoặc giao diện: chỉ cần push lên `main`, không phải gửi lại Play.
- Đổi icon, tên, quyền, target SDK: `bubblewrap update`, `bubblewrap build`, tải `.aab` mới.

---

Nguồn: [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) · [Yêu cầu test cho tài khoản cá nhân](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start)
