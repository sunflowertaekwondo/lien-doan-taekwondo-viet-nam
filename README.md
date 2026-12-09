# Website Liên đoàn Taekwondo Việt Nam (VTF)

Website tĩnh, nội dung theo **Điều lệ (sửa đổi, bổ sung)** do Đại hội nhiệm kỳ VI (2022 – 2026) thông qua ngày 19/08/2022, Bộ Nội vụ phê duyệt theo Quyết định số 2/QĐ-BNV ngày 03/01/2023.

- Bản trực tuyến: https://sunflowertaekwondo.github.io/lien-doan-taekwondo-viet-nam/
- Thư mục trên máy: `P:\Data10\Website VTF`

## Tính năng
- **12 trang**: trang chủ, giới thiệu, quyền hạn và nhiệm vụ, cơ cấu tổ chức (sơ đồ), lịch thi đấu, Đại hội Thể thao toàn quốc lần thứ X (môn Taekwondo), hội viên (kèm hỏi đáp), toàn văn Điều lệ, văn bản pháp lý, tin tức, liên hệ, quyền riêng tư.
- **Lịch thi đấu**: các giải quốc gia và quốc tế tại Việt Nam, xếp theo tháng, có nhãn và bộ lọc Quốc gia/Quốc tế, ghi rõ văn bản nguồn. Trang chủ có lịch rút gọn.
- **Nhận diện**: logo chính thức (bản chữ tối cho nền sáng, bản chữ trắng cho chân trang và giao diện tối), địa chỉ, điện thoại, email ở chân trang và trang Liên hệ (kèm địa chỉ tiếng Anh, nút xem bản đồ).
- **Điều lệ**:
  - Toàn văn khớp từng chữ với bản PDF.
  - Tìm kiếm: gõ không dấu thì khớp mọi thanh điệu; gõ có dấu thì khớp đúng dấu. Tìm được số Điều ("Điều 5", "khoản 3"). Kết quả được tô sáng.
  - Sao chép liên kết từng Điều, mục lục bám theo khi cuộn, thanh tiến độ đọc.
  - Bản in luôn đủ 29 điều, kể cả khi đang lọc tìm kiếm. Có nút tải PDF.
- **Tin tức**: viết bằng tệp Markdown. Web tự tạo danh sách có phân trang, trang bài và nguồn RSS. Bài có ảnh thì dùng ảnh đó khi chia sẻ Facebook.
- **Giao diện và truy cập**:
  - Chế độ sáng/tối, tự theo máy khi chưa chọn.
  - Đạt chuẩn WCAG 2.2 AA: tương phản, bàn phím, menu điện thoại giữ phím Tab trong menu, vùng chạm 44px, không tràn ngang từ 320px, chế độ tương phản cao của Windows, giảm chuyển động.
- **SEO và chia sẻ**: ảnh chia sẻ riêng từng trang (có logo), canonical, sitemap (ngày cập nhật thật), dữ liệu có cấu trúc (tổ chức thể thao kèm địa chỉ, breadcrumb, hỏi đáp, tin bài).
- **Hiệu năng**:
  - Font tự host. Chỉ gọi máy chủ nội dung của Liên đoàn (Google Apps Script) khi đã cài trang quản trị.
  - Tài nguyên gắn mã băm.
  - Cài được như ứng dụng (PWA). Khi mất mạng vẫn đọc được trang đã xem.

## Cập nhật nội dung
| Việc | Sửa ở đâu |
|---|---|
| Địa chỉ, điện thoại, email, website, Facebook/YouTube, danh sách lãnh đạo | `data/site.json`. Để trống thì web hiện "Đang cập nhật" |
| Logo | Đặt tệp PNG/SVG vào `src/`, ghi tên vào `logo` (bản chữ tối) và `logoNenToi` (bản chữ trắng) trong `data/site.json`, rồi chạy `node tools/og.mjs` để tạo lại ảnh chia sẻ và biểu tượng |
| Ngày cập nhật hiện ở chân trang và gửi Google | `ngayCapNhatNoiDung` trong `data/site.json`. Đổi mỗi khi sửa nội dung trang; không cần đổi khi chỉ đăng tin |
| Tình trạng hiệu lực văn bản | Bảng ở trang Văn bản pháp lý và `ngayRaSoatVanBan` trong `data/site.json`. Khi Đại hội nhiệm kỳ mới thông qua Điều lệ mới, cần cập nhật cả Điều lệ |
| Lịch thi đấu | `data/lich-thi-dau.json`: mỗi năm một mục (số, ngày công văn nguồn, danh sách giải với tên, cấp giải, thời gian, tháng, địa điểm, ghi chú). Chỉ đưa thông tin từ văn bản chính thức. Thêm năm mới thì chạy thêm `node tools/og.mjs` |
| Đại hội Thể thao toàn quốc X | `data/dai-hoi-x-2026.json`: chương trình, nội dung, check-in, liên hệ, đường link biểu mẫu, Ban Tổ chức (QĐ 94) và Ban Trọng tài (QĐ 173) (chép nguyên văn từ Điều lệ môn QĐ 9/QĐ-BTCĐHTTTQ, Sổ tay Check-in và các quyết định). File PDF trong `data/docs/`. Bảng thông báo ở trang chủ tự ẩn sau ngày kết thúc |
| Kết quả thi đấu Đại hội X (mục `#ket-qua`, trang Đại hội X) | `data/ket-qua-dai-hoi-x.json` + ảnh trong `src/img/` (tên `dai-hoi-x-2026-ket-qua-<nội dung>-N.jpg` và bản lớn `...-full.jpg`). Mỗi nội dung có kết quả thì thêm một mục vào `noiDung` (hc: V/B/D/TG; ảnh tùy chọn, tên tệp ảnh phải bắt đầu bằng `dai-hoi-x-2026-ket-qua-<id nội dung>-`; `maBaoCao` = mã nội dung trong báo cáo của Ban Tổ chức; nội dung đồng đội ghi thêm `doiHinh` = danh sách VĐV). `check.mjs` đối chiếu từng dòng huy chương, bảng tổng sắp và việc ráp ảnh với tệp này. Số liệu đầu mục và **bảng tổng sắp huy chương tự tính** từ danh sách này (`src/ket-qua.mjs`, CSS ở `src/ket-qua.css`, xem ảnh lớn ở `src/site.js`). Nhớ đổi `capNhat` trong tệp JSON và `ngayCapNhatNoiDung` trong `data/site.json`. |
| Lịch check-in Đại hội X (bảng khung giờ) | `data/check-in-lich.json`, **tạo tự động**: workflow `.github/workflows/dong-bo-check-in.yml` chạy `node tools/sync-check-in.mjs` **mỗi giờ**, chỉ commit khi bảng đăng ký của Ban Tổ chức thay đổi (rồi tự kích hoạt deploy). Chạy tay: `node tools/sync-check-in.mjs` rồi `node build.mjs`. Nút "Xem khung giờ còn trống" trỏ tới bảng công khai trên Drive (`lienKet.khungGio`); bảng gốc của BTC (`lienKet.khungGioGoc`) chỉ dùng làm nguồn đồng bộ, không gắn lên website. Công cụ chỉ lấy giờ, đơn vị, số thẻ, nội dung Quyền, trạng thái; **không bao giờ** đọc họ tên HLV, CCCD, số điện thoại, email. Bảng gốc phải ở chế độ "ai có liên kết xem được". |
| Văn bản quản lý thể thao (trang `/van-ban`) | `data/van-ban-qlnn.json` + tệp PDF ở `data/docs` (tên không dấu). Thêm văn bản: chép PDF vào `data/docs`, thêm một mục (số, ngày, trích yếu, cơ quan, tệp, số trang; ghi chú chỉ ghi điều có trong chính văn bản), rồi `node build.mjs`. Build tự từ chối tệp trùng nội dung, mục trùng số hiệu hoặc thiếu tệp. Không ghi "còn hiệu lực" khi chưa đối chiếu cơ sở dữ liệu pháp luật chính thức. Mọi tệp PDF ở tab Điều lệ & Văn bản tự có hai nút **Xem** (mở tab mới) và **Tải về** (thuộc tính `download`); `check.mjs` kiểm tra điều này. |
| Đăng tin | Chép `content/tin-tuc/_mau-bai-viet.md` thành tệp mới (tên không dấu, nối gạch ngang), sửa phần đầu, bỏ dòng `draft: true`. Ảnh đặt trong `content/tin-tuc/anh/` |
| Giao diện | `src/site.css`, theo quy tắc trong `DESIGN.md` |
| Tên miền riêng | Khai báo Custom domain trong Settings → Pages của repository. Quy trình tự động sẽ lấy địa chỉ mới; `siteUrl` trong `data/site.json` chỉ dùng khi tạo web trên máy |

## Trang quản trị (`/admin.html`)
Sửa mọi chữ, ảnh (tải lên hoặc dán link), liên kết, video YouTube và các danh sách (thêm/xóa/sắp thứ tự) ngay trên trình duyệt, không cần sửa mã. Bên trái là form theo từng khu, bên phải là khung xem trước trực tiếp; có Lưu tất cả, Hoàn tác, xem thử máy tính/điện thoại, cảnh báo khi rời trang lúc chưa lưu.
- **Nguyên tắc**: HTML gốc là nội dung mặc định, admin chỉ đè lên; xóa trắng một ô là trả về mặc định. Bố cục và công thức vẫn sửa trong mã.
- **Lưu trữ**: Google Sheet qua Google Apps Script (`apps-script/Code.gs`), ảnh lưu Google Drive. Không lưu localStorage, không ghi cứng trong mã. Đăng nhập bằng tài khoản + mật khẩu (chỉ lưu mã băm), khóa 15 phút sau 5 lần sai.
- **Bảo mật**: chữ chỉ nhận `b i u span a br`; chặn `javascript:`; ảnh chỉ http(s); video chỉ YouTube. Lọc ở cả trình duyệt lẫn máy chủ.
- **Cài đặt một lần** (10 phút): `apps-script/HUONG-DAN.md`. Chưa cài thì `data/cms.json` để trống: website chạy như cũ, không gọi máy chủ nào.
- Kiểm thử: `node apps-script/test.mjs` (máy chủ, chạy nguyên văn `Code.gs` trong bản mô phỏng) và `node check.mjs` (cả trình duyệt thật).

## Biểu mẫu đăng ký (hội viên, liên hệ, nhận tin)
Có địa chỉ máy chủ trong `data/cms.json` (`endpoint`) thì website tự có 3 biểu mẫu: **Hội viên → Gửi thông tin đăng ký gia nhập**, **Liên hệ → Gửi tin nhắn**, **Tin tức → Đăng ký nhận tin**; trang Quyền riêng tư tự thêm mục mô tả dữ liệu thu thập. Để trống thì không có biểu mẫu nào và website không gọi ra ngoài.
- **Nơi lưu**: 3 Google Sheet **riêng tư** trong thư mục con `Du lieu dang ky (RIENG TU)` của thư mục Drive `Web_VTF` (thư mục gốc đang công khai nên không để dữ liệu cá nhân ở đó): `VTF - Hội viên đăng ký`, `VTF - Khách hàng liên hệ`, `VTF - Người truy cập nhận tin`. Ghi theo tên cột nên thêm cột/đổi thứ tự được.
- **An toàn**: script từ chối ghi nếu tệp bị chia sẻ công khai, không tự tạo tệp dữ liệu ở thư mục công khai, chống chèn công thức vào Sheet, ô bẫy + đo thời gian điền + giới hạn tốc độ chống thư rác, phản hồi không trả lại dữ liệu cá nhân. Người gửi phải tích ô đồng ý (liên kết tới chính sách).
- Biểu mẫu có thuộc tính `data-cms-skip` nên trang quản trị không sửa được/không xóa nhầm ô của biểu mẫu.
- Cài đặt: `apps-script/HUONG-DAN.md`. Kiểm thử: `node apps-script/test.mjs` (máy chủ) và `node check.mjs` (dựng `dist-forms` và gửi từng biểu mẫu bằng trình duyệt thật).

## Địa chỉ duy nhất: https://tkdai.vn
Website chỉ có **một địa chỉ chính** là `https://tkdai.vn` (Vercel phục vụ). Các địa chỉ cũ chỉ còn chuyển hướng về đó, giữ nguyên đường dẫn và `?query`:
- `lien-doan-taekwondo-viet-nam.vercel.app` → chuyển hướng vĩnh viễn (308) bằng `redirects` trong `vercel.json`, chỉ áp dụng cho đúng tên miền này (bản xem thử của Vercel không bị ảnh hưởng).
- `sunflowertaekwondo.github.io/lien-doan-taekwondo-viet-nam` → GitHub Pages không có chuyển hướng máy chủ nên workflow `deploy.yml` vẫn build + kiểm tra bản đầy đủ rồi chỉ công bố bản chuyển hướng do `tools/redirect-pages.mjs` tạo (meta refresh + JavaScript + canonical).
- Kiểm tra trực tiếp sau khi đưa lên: dùng `https://tkdai.vn` (chạy `node check.mjs https://tkdai.vn`). Không chạy `check.mjs` vào hai địa chỉ cũ vì chúng chỉ còn chuyển hướng.
- Muốn thêm `www.tkdai.vn`: thêm tên miền trong Vercel (Domains) và đặt chuyển hướng về `tkdai.vn`; việc này làm trên trang quản lý Vercel, không cần sửa mã.

## Lệnh (chạy trong thư mục `P:\Data10\Website VTF`)
```bash
npm ci               # cài công cụ kiểm tra (một lần)
node build.mjs       # tạo website trong dist/
node serve.mjs       # xem thử tại http://localhost:8700
node check.mjs       # kiểm tra toàn bộ, 29 mục (cần Chrome)
node tools/og.mjs    # tạo lại ảnh chia sẻ, biểu tượng (khi đổi logo hoặc tên trang)
```
Muốn thử bản có đường dẫn con như GitHub Pages: `SITE_BASE=/lien-doan-taekwondo-viet-nam SITE_OUT=dist-pages node build.mjs`. Trong Git Bash phải thêm `MSYS_NO_PATHCONV=1` ở đầu lệnh, nếu không Git Bash sẽ đổi đường dẫn thành đường dẫn Windows và lệnh build sẽ báo lỗi.

## Đưa lên mạng
Đẩy (push) lên nhánh `main` của repository, GitHub Actions sẽ tự làm phần còn lại (khoảng 2–3 phút):
1. Lấy địa chỉ và đường dẫn con từ cấu hình Pages.
2. Tạo web với ngày theo giờ Việt Nam.
3. Chạy toàn bộ 29 mục kiểm tra trên đúng bản sẽ đưa lên.
4. Đạt hết mới đưa lên GitHub Pages. Nếu kiểm tra không đạt, bản cũ vẫn được giữ.

**Google, Bing**: web nằm ở đường dẫn con nên `robots.txt` không có tác dụng. Hãy khai báo địa chỉ sơ đồ trang `https://sunflowertaekwondo.github.io/lien-doan-taekwondo-viet-nam/sitemap.xml` trong Google Search Console (loại "Tiền tố URL") và Bing Webmaster Tools. Khi chuyển sang tên miền riêng thì `robots.txt` có tác dụng trở lại.

## Giấy phép thành phần
- **Logo**: biểu trưng chính thức của Liên đoàn (Điều 1 khoản 4 Điều lệ: được đăng ký bản quyền). Chỉ dùng cho website của Liên đoàn.
- **Font**: Be Vietnam Pro, giấy phép SIL Open Font License 1.1 (`src/fonts/OFL.txt`).
- **Icon, ảnh chia sẻ, giao diện**: thiết kế riêng cho website này.
- **Văn bản Điều lệ và Quyết định**: văn bản chính thức của Liên đoàn.

## Trợ lý ảo LinhKate (chatbot, dùng API Kira AI)

Khung chat "Hỏi LinhKate" ở góc phải mọi trang: LinhKate xưng "em", là thư ký VTF, trả lời **chỉ theo nội dung website**, kèm liên kết trang liên quan, tệp/liên kết có trong trang và hình ảnh đã đăng trên website.

| Thành phần | Tệp |
|---|---|
| Giao diện khung chat | `src/chat.js`, `src/chat.css` (nút chỉ hiện khi máy chủ báo sẵn sàng) |
| Máy chủ (Vercel Function) | `api/chat.js` + `api/_lib/*.mjs` — giữ khóa, tìm đoạn nội dung, gọi Kira, lọc kết quả |
| Cơ sở kiến thức | `dist/chat-kb.json`, **tự tạo mỗi lần build** từ toàn bộ trang (`tools/build-chat-kb.mjs`), nên đăng tin/sửa trang xong là LinhKate biết ngay |
| Nội dung các văn bản PDF cho LinhKate | `data/kb-docs/*.txt` (đầu tệp có tiêu đề, trang, neo, đường dẫn PDF). Thêm văn bản PDF có lớp chữ lên web thì tạo thêm tệp ở đây để LinhKate trả lời được nội dung bên trong: `python -I tools/pdf-to-kb-text.py <pdf> <txt> "<tiêu đề>" /van-ban van-ban-the-thao /docs/<tên>.pdf` (Quyết định 152/2025 lấy từ bản Word đã chuẩn hóa: `chuan-hoa-van-ban/docx_to_text.py`). Bản quét ảnh không có chữ thì bỏ qua. |
| Kiểm thử | `tools/check-chat.mjs` (chạy trong `node check.mjs`), `tools/test-chat.mjs`, `tools/chat-eval.mjs`, Kira "giả" `tools/mock-kira.mjs` |

**Cài khóa (làm một lần, KHÔNG ghi khóa vào mã nguồn):** Vercel → dự án `lien-doan-taekwondo-viet-nam` → Settings → Environment Variables → thêm `KIRA_API_KEY` = khóa dạng `kira_…` (chọn Production) → Deployments → Redeploy. Chưa cài khóa thì website tự ẩn nút chat. Muốn tắt chatbot: xóa biến này rồi Redeploy.

Biến tùy chọn: `KIRA_MODEL` (mặc định `kira-3.5-flash`: thử thật cho thời gian trả lời ổn định 2–4 giây; `kira-chatbox` rẻ hơn nhưng lúc nhanh lúc chậm tới 25–45 giây nên không dùng), `CHAT_RPM` (số câu/phút/người, mặc định 10), `CHAT_DAILY_PER_IP` (60), `CHAT_DAILY_CAP` (3000 câu/ngày cho cả website — chặn tốn tiền khi bị lạm dụng), `CHAT_MAX_TOKENS` (1500: mô hình có "suy nghĩ" như `kira-2.5-flash` tính cả phần suy nghĩ vào giới hạn này, mức 600 cũ làm câu trả lời bị cụt giữa câu; khi Kira vẫn báo hết token, máy chủ hỏi lại cùng mô hình với giới hạn gấp đôi, nếu hết thời gian thì bỏ phần câu dở dang), `CHAT_ATTEMPT_MS` (13000: mỗi lần gọi Kira chậm hơn mức này thì thử lại 1 lần), `CHAT_PAUSE_MS` (10 phút: khi Kira báo hết số dư hoặc từ chối khóa, trợ lý tự ẩn nút chat rồi thử lại sau). Kira thỉnh thoảng báo lỗi 500 vài phút: máy chủ thử tối đa 3 lần, lần 2–3 đổi sang mô hình dự phòng `KIRA_FALLBACK_MODELS` (mặc định `kira-2.5-flash,kira-flash`); khách còn thấy nút "Thử lại".

**Chi phí:** mỗi câu hỏi tốn khoảng 2–3 nghìn token đầu vào (khoảng 30–40đ/câu với kira-3.5-flash, tính từ ví VND). Tài khoản Kira cần còn gói hoặc số dư ví (gói Standard 50.000đ/tháng cho 5 triệu token ≈ vài nghìn câu hỏi); hết số dư thì chatbot tự ẩn, các phần khác của website không ảnh hưởng. LinhKate còn tự loại số điện thoại/email/đường dẫn không có trên website khỏi câu trả lời (`api/_lib/guard.mjs`).

Chạy thử trên máy: `CHAT_MOCK=1 node serve.mjs` (Kira giả, không tốn tiền) hoặc `KIRA_API_KEY=… node serve.mjs` (Kira thật; đừng lưu khóa vào tệp trong dự án). Đổi giọng điệu/quy tắc của LinhKate: sửa `api/_lib/prompt.mjs`.
