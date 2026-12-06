# Quiz ManhNhom — release C/D

## Ba giao diện mèo: cuối Home, kết quả, làm bài — 06/12/2026

- Phạm vi: chỉnh đúng ba khu vực theo ba ảnh thiết kế; giữ hero/header đầu Home, Admin, Backend, hợp đồng API, database và công thức chấm điểm. Không migration, không deploy Render, không đổi domain/secret.
- Component/file: `HomeScreen.tsx` + `HomeClosing.css` (banner, thống kê và footer email); `ResultScreen.tsx` + `ResultScreen.css` (mèo cổ vũ, điểm thật, thống kê 4+2, review); `QuizScreen.tsx` + `QuizCats.css` (sticker, banner cổ vũ, cột 65/35 và palette cuộn). Cả sáu file ở `frontend/src/screens/`. Các selector CSS mới được giới hạn theo từng màn hình.
- Home dùng đúng nội dung banner và mailto `quangmanh12082005@gmail.com`; bỏ khu vực điểm nổi bật ở cuối Home, giữ bảng xếp hạng riêng. Footer bỏ tiểu sử/điện thoại/địa chỉ/social; tùy chọn tắt thống kê hiện có được giữ dưới mục thu gọn. Nút AI tránh cả tìm kiếm lẫn email liên hệ.
- Thống kê câu hỏi/lượt làm bài lấy từ API. Repository chưa có dữ liệu số đề thi do USER tạo hoặc nhiệm vụ hoàn thành; hai thẻ này hiển thị `—` cùng thông báo chưa có dữ liệu, không đổi số chủ đề/nhóm môn thành số liệu giả.
- Result giữ đủ review, đáp án đã chọn/đúng (kể cả nhiều đáp án), ba dạng, giải thích, AI, làm lại/về Home/bảng xếp hạng; chính sách chỉ xem điểm vẫn được giữ. Tiêu đề/câu động viên luôn tích cực kể cả điểm 0; confetti dừng sau 2,8 giây và tôn trọng reduced-motion.
- Quiz giữ nguyên các handler/state đồng hồ, đáp án, đánh dấu, chuyển câu, lưu nháp và nộp bài. Sticker có ô riêng, thu nhỏ cho câu dài; bảng 50–200 câu và câu/đáp án dài cuộn bên trong, header/điều hướng/nộp vẫn truy cập được. Banner trang trí được ẩn khi Desktop cao tối đa 520px và trong drawer Mobile; đã sửa khả năng mở palette tại mốc 768px.
- Asset trong `frontend/public/images/`: `cat-sleep-books.webp` (banner), `cat-graduate.webp` (footer), `cat-result-cheer.webp` (kết quả), `cat-question-sticker.webp`, `cat-orange-cheer.webp` (làm bài). Dùng imagegen tích hợp để tách/hậu xử lý từ ba ảnh mẫu và ảnh mèo gốc đã cung cấp, sau đó chuyển WebP alpha chất lượng 94%; tổng khoảng 1,82 MiB, giảm khoảng 78% so với PNG trung gian. Không dùng nguyên ảnh UI làm nền, không lấy mèo trên Internet. Không thiếu asset để hiển thị; ảnh logo/hero đã duyệt giữ nguyên. Prompt đầy đủ và thông tin alpha/kích thước ở `backend/qa-results/cat-asset-prompts.json`, `cat-assets.json`.
- Cập nhật bốn E2E `frontend/e2e/home.spec.ts`, `quiz.spec.ts`, `startup.spec.ts`, `viewport.spec.ts` theo nội dung/selector mới và tỷ lệ 65/35. Không giảm các kiểm tra phân quyền, nộp/chấm/lưu kết quả, nhiều đáp án và Admin/import.
- Kiểm thử chính thức chạy trên checkout riêng `backend/qa-results/cats-three-release`: 26 unit test Frontend, TypeScript, production build và kiểm tra bundle đều đạt. `FullStackQaIT`: 2 test Java đạt; Playwright 39 ca đạt, 1 ca Desktop được bỏ qua trên Mobile; PostgreSQL tạm local, không ghi Production. Gồm đăng ký/login, Admin/USER, CRUD/import DOCX, ba dạng/nhiều đáp án, timer/F5/đánh dấu/chuyển/nộp/chấm, snapshot và chính sách ẩn đáp án. Lượt trước bị build khác ghi đè bundle QA đã được loại khỏi kết luận; checkout riêng đã chạy lại thành công.
- Kiểm tra riêng: Home ở 1920/1366/1440/768/390px; Result ở 1920/1366/768/390px, đủ 200 câu review và điểm 0; Quiz ở 1920/1366/1440/1024/768/440/390px, chiều cao thấp đến 450px, 200 câu và nội dung Việt/Hán dài. Không tràn ngang, không thiếu ảnh, không lỗi JavaScript trong các lượt này.
- Screenshot/biên nhận: `backend/qa-results/home-closing-*`, `result-cats-*`, `quiz-cats-*`; kết quả tích hợp ở `backend/qa-results/cats-three-release/backend/target/playwright-qa.log`, screenshot ở `cats-three-release/frontend/test-results/`. Chúng là dữ liệu QA/local. Bản Production sau phát hành được đối chiếu riêng theo bundle và version trong `backend/qa-results/cats-three-production.json`, `cloudflare-release-state.json`.
- Đã push code `7df0055` và deploy Cloudflare Worker `quiz-app`, version `b3cc5b82-9fc0-4bee-9370-8302aff1c4d1` phục vụ 100% lưu lượng; bundle `/assets/index-D6jOMY6v.js`. Kiểm tra Production lúc 10:37 ngày 06/12/2026 (GMT+7): HTML và năm asset HTTP 200, hash ảnh khớp; tải 6 chủ đề từ API mới, hai thống kê có dữ liệu khớp response, hai metric chưa hỗ trợ vẫn `—`; footer email thật, banner/tìm kiếm, Desktop/Tablet/Mobile không tràn ngang. Tải bài thật, chọn/đánh dấu/chuyển câu, lời động viên đổi đúng, drawer 768/390px và mở/hủy xác nhận nộp đều đạt; API chơi không lộ đáp án, khách vào API Admin nhận 403. Không có JS error/API lỗi/ảnh lỗi. Result đã qua kiểm thử nộp/chấm/xem lại hoàn chỉnh trên local; Production xác minh bundle/asset của Result, không tạo bài nộp Production trong đợt này. Không sửa/deploy Backend Render.
- Giới hạn còn lại: hai metric chưa có dữ liệu nêu trên; iPhone được mô phỏng bằng Chromium, chưa kiểm tra Safari/iPhone thật. Dependency Vite dev hiện có vẫn có cảnh báo npm audit đã ghi ở đợt trước; không nâng dependency trong phạm vi UI này. Các thay đổi analytics/IP cục bộ ngoài phạm vi không đưa vào bản phát hành.

## Trang chủ ảnh mèo và sửa lỗi tải website — 06/12/2026

- Code: `5e0eb42`, `a11818a` đã push `main`. Chỉ phát hành Frontend; không sửa/deploy Backend, API server hoặc database trong đợt này. Không cần migration.
- Nguyên nhân: bundle đang chạy gọi Backend Render cũ, giới hạn tải chủ đề 20 giây và màn hình chờ/lỗi che toàn bộ ứng dụng. Public GET còn gửi JWT cũ và Content-Type JSON không cần thiết.
- Đã giữ trang chủ/header/đăng nhập/AI hiển thị khi tải dữ liệu; thêm trạng thái và Thử lại trong khu vực chủ đề. Hai GET công khai bỏ JWT, phục hồi có giới hạn 180 giây, timeout mỗi lần tối đa 45 giây, chờ 5/10 giây giữa các lần thử. Không tự gửi lại POST/PUT/PATCH/DELETE. Một lần kiểm thử Production lạnh vượt 135 giây nên đã nâng giới hạn lên 180 giây; test đồng hồ giả kiểm chứng phục hồi sau 165 giây và dừng đúng deadline.
- Header dùng ảnh mặt mèo; hero dùng nguyên hai ảnh gốc từ thư mục `anhmeo`, hòa bằng CSS mask/gradient. Nội dung, quote, nút, tìm kiếm và các thẻ giữ dữ liệu thật. Nút AI tự tránh ô tìm kiếm trong trang chủ. Admin/trang làm bài không đổi giao diện hoặc logic.
- File thay đổi: `frontend/src/App.tsx`; `frontend/src/screens/HomeScreen.tsx`, `HomeScreen.css`; `frontend/src/services/api.ts`, `startupFetch.ts`; `frontend/tests/startup.test.cjs`; `frontend/scripts/check-production.cjs`; `frontend/wrangler.jsonc`, `vite.config.ts`; ba ảnh `frontend/public/images/cat-blue-eyes.jpg`, `cat-duo.jpg`, `cat-logo.png`.
- Wrangler luôn build mới và kiểm tra bundle chỉ dùng `https://quiz-manhnhom-api.onrender.com/api`; từ chối localhost và host Render cũ. Phát hành từ checkout riêng, giữ nguyên các thay đổi analytics cục bộ khác chưa commit.
- Kiểm thử bản phát hành: 26 test đạt; TypeScript, Vite build và kiểm tra artifact đạt. Browser local đạt 1920×1080, 1366×768, 1440×900, 1920×720, 1366×650, 1024×768, 768×1024, 440×956, 390×844; không tràn ngang hoặc AI che ô tìm kiếm. Tình huống API trễ 21 giây, JWT cũ, lỗi rồi Thử lại, và tải muộn không chuyển khỏi Login đều đạt.
- Mốc Cloudflare đã kiểm thử: Worker `quiz-app`, version `0bd5a7bb-c197-457a-909f-c102420af833` phục vụ 100% lưu lượng lúc 09:41; bundle `/assets/index-BK7KCDK6.js`, domain giữ nguyên `https://quiz-app.quangmanh12082005.workers.dev/`. Version hiện hành sau lần phát hành cuối được ghi trong biên nhận riêng `backend/qa-results/cloudflare-release-state.json`.
- Sau push báo cáo, bản khác `1041a7f9-80d0-46c3-b5fe-f1ab78887c7d` lại chạy bundle `index-L4durI4y.js` gọi API cũ. Đã tái tạo chính xác hash này bằng source mới với biến build `VITE_API_URL` trỏ host Render cũ. `vite.config.ts` hiện sửa riêng cấu hình Production trỏ host đã nghỉ sang API hiện hành; build thử với biến cũ tạo đúng bundle `index-BK7KCDK6.js`, còn mode QA vẫn dùng được URL localhost. Không đổi giá trị secret trên Cloudflare. Người dùng đã xác nhận đổi Deploy command thành `npx wrangler versions upload` để build tự động không đổi bản đang phục vụ. Quyền OAuth Wrangler hiện có bị API quản lý Builds từ chối 403; chưa đối chiếu được cấu hình Builds trực tiếp qua API.
- Production kiểm tra lúc 09:41 ngày 06/12/2026 (GMT+7): HTML/ba ảnh HTTP 200, hash ảnh khớp nguyên bản; API chủ đề 200 với 6 chủ đề và CORS đúng domain. Browser đạt 1920/1366/1440/1024/768/440/390px, tìm kiếm, lọc nhóm, mở/đóng khung AI, mở Login, tải câu hỏi thật, chọn đáp án, đánh dấu, chuyển câu, mở/hủy xác nhận nộp và thoát về Home. API chơi không lộ đáp án đúng/giải thích trước nộp; khách gọi API Admin nhận 403. Không có JS error/API lỗi trong lượt kiểm tra cuối; không gửi thao tác ghi dữ liệu Production.
- Giới hạn: kiểm tra iPhone bằng viewport/UA trên Chromium, chưa chạy Safari/iPhone thật; kiểm tra AI đến bước mở khung, chưa gửi yêu cầu sinh câu trả lời. Đợt này không kiểm thử lại đăng nhập Admin/CRUD hoặc tạo bản nộp Production mới. Render Free vẫn có thời gian khởi động khi ngủ. `npm audit` còn cảnh báo high ở Vite devDependency hiện có; chưa nâng dependency trong phạm vi này.
- Biên nhận/screenshot riêng ở `backend/qa-results/home-cats-*`, `home-startup-browser.json`, `cloudflare-release-state.json`; không chứa token/mật khẩu. Một lệnh Wrangler chạy nhầm thư mục cha đã được dừng giữa upload; kiểm tra API Cloudflare xác nhận không tạo Worker ngoài ý muốn. Chỉ Worker `quiz-app` được phát hành.

## Tài khoản Render mới ngày 06/12/2026

- Workspace: `tea-dca4me17lnhs73abh2gg`.
- Backend mới: `https://quiz-manhnhom-api.onrender.com`, service `srv-dca4teek1f9s738poofg`, Free, Singapore.
- PostgreSQL mới: `quiz-manhnhom-db`, instance `dpg-dca4n42vcj2c73df0170-a`, Free, PostgreSQL 18. Hạn Free hiển thị theo giờ Việt Nam: 05/01/2027.
- Người dùng đã xác nhận dùng database mới, không chuyển dữ liệu cũ. Không xóa tài nguyên cũ.
- Khởi tạo một lần bằng `db/bootstrap/empty-postgres.sql` với SQL init, giữ `DDL_AUTO=validate`. Script từ chối database đã có bảng Quiz. Sau lần đầu thành công, đã đặt `SPRING_SQL_INIT_MODE=never`, `SEED_ENABLED=false` và deploy lại thành công.
- Dữ liệu khởi tạo: 3 nhóm môn, 6 chủ đề, 124 câu hỏi từ QuestionSeeder có sẵn. Tài khoản Admin là `admin`; mật khẩu ngẫu nhiên nằm trong biến `SEED_ADMIN_PASSWORD` của Environment trên service mới. Không ghi mật khẩu vào Git hoặc báo cáo.
- Blueprint `exs-dca4t7p7lnhs73ac3f70`, file `render.yaml`, auto-sync và auto-deploy đều tắt. Database chỉ được tham chiếu, không do Blueprint tạo lại. Secret do Render sinh hoặc lấy qua `fromDatabase`.
- Deploy đầu `dep-dca4temk1f9s738popcg` và deploy tắt bootstrap `dep-dca4vdrm8hqs73aa4hpg` đều Live. Commit thứ hai: `f87e827`.
- Kiểm tra thực tế API: nhóm/chủ đề HTTP 200; đăng ký, đăng nhập, nộp bài chấm 100 điểm cho một câu đúng; lưu `ket_qua_chi_tiet`; USER và khách bị từ chối API Admin (403); CORS đúng domain Worker. Một tài khoản QA và các bài nộp kiểm thử được giữ trong database mới. Bài browser chọn nhanh một câu được 300 điểm theo công thức thưởng thời gian; đã kiểm tra số điểm hiển thị cuối cùng khớp response Backend. Chưa kiểm thử đăng nhập Admin Production vì chưa đọc mật khẩu Render sinh.
- Kiểm thử trước deploy: 51 test Backend và Maven package đạt; 17 test Frontend, TypeScript và build trỏ API mới đạt.
- Frontend đã deploy giữ nguyên domain Worker, version cuối `91d155c5-90b3-48bd-bd64-36f95157a8c6`. Đã xác thực đúng tài khoản Cloudflare trước phát hành.
- Kiểm thử trình duyệt Production: tải 6 chủ đề từ API mới; chọn đáp án, đánh dấu, chuyển câu, nộp bài và xem kết quả đạt. Không có JS error/API lỗi; không tràn ngang ở 1366/1440/1920/390px. SQL đối chiếu xác nhận bài nộp có snapshot. Biên nhận riêng trong `backend/qa-results/render-move-*.json`, không chứa token/mật khẩu.
- Một phiên deploy khác ghi đè bản Frontend ban đầu. Người dùng đã xác nhận dừng phiên đó; sau phát hành lại đã xác minh HTML và browser chỉ gọi `quiz-manhnhom-api.onrender.com`. Giữ một phiên phát hành tại một thời điểm để tránh ghi đè.

## Gate trước deploy Production

Auto-Deploy Render đã được người dùng xác nhận tắt trước khi push. Giữ tắt cho tới khi migration được phê duyệt riêng và Backend kiểm tra schema thành công.

Không chạy ứng dụng mới với `DDL_AUTO=update` để thay cho migration. Mặc định mới là `validate`; seed dữ liệu tự động mặc định tắt. Frontend chỉ deploy sau khi Backend mới đã chạy và kiểm tra đủ API.

## Biến môi trường Render

- `DB_URL`: JDBC PostgreSQL, dạng `jdbc:postgresql://HOST:5432/DATABASE?sslmode=require`. Không đặt `postgres://...` hoặc URL web vào trường này. Username/password đặt riêng, không nhúng trong URL.
- `DB_USERNAME`, `DB_PASSWORD`: giữ trong Render Environment; không commit hay chép vào báo cáo.
- `JWT_SECRET`: chuỗi ngẫu nhiên tối thiểu 32 byte UTF-8, giữ trong Render Environment. Thay key làm các JWT cũ hết hiệu lực; người dùng đăng nhập lại.
- `RENDER=true` (Render tự cung cấp): buộc Backend từ chối khởi động khi thiếu JWT_SECRET.
- `DDL_AUTO=validate`, `SEED_ENABLED=false`.
- `CORS_ALLOWED_ORIGINS=https://quiz-app.quangmanh12082005.workers.dev` nếu chỉ cho Production. Default còn có các origin dev cục bộ.
- Các API key AI giữ nguyên ở Environment; không bắt buộc cho quiz/import.

Lỗi 08001 quan sát trong môi trường local là `No suitable driver found`, DB_URL không bắt đầu `jdbc:postgresql:`. Điều này không chứng minh DB Production có cùng cấu hình lỗi. Cần xem Environment/log Render qua quyền quản trị để đối chiếu, không gửi secrets trong chat.

## Sao lưu, migration và rollback

1. Chọn maintenance window và ngừng các thao tác ghi trong lúc sao lưu/migration.
2. Tạo backup PostgreSQL custom-format bằng `pg_dump` với secrets qua môi trường/file pass riêng và xác nhận restore được **vào database thử nghiệm khác**. Ghi bản PostgreSQL, commit đang chạy, vị trí backup trong nơi riêng tư.
3. Chạy `backend/src/main/resources/db/migration/V20261013__phase_d.sql` trên bản sao staging với `ON_ERROR_STOP=1`. Kiểm tra số dòng chủ đề/câu/đáp án/kết quả trước và sau, nhóm được backfill, các cột/constraints. Script transaction nên lỗi trước COMMIT rollback toàn bộ; script có thể chạy lặp.
4. Xin phê duyệt riêng cho migration Production trên bản script đã test. Chưa có phê duyệt này thì dừng deploy Backend.
5. Sau phê duyệt, chạy migration đúng script bằng công cụ PostgreSQL có quyền, không khởi động Hibernate update. Rà soát chủ đề thiếu danh mục cũ (fallback Khoa học).
6. Deploy Render commit mới, kiểm tra startup validate, auth, nhóm, play/nộp bài và API Admin/import. Chỉ sau đó deploy Cloudflare từ `frontend/dist` với Wrangler hiện có.

Rollback ứng dụng ưu tiên redeploy commit cũ. Các cột/bảng thêm mới được giữ để tránh mất dữ liệu; backend cũ bỏ qua chúng. Không tự chạy DROP hoặc restore đè Production. Nếu cần phục hồi dữ liệu từ backup phải được duyệt riêng, kiểm chứng trên DB khác và thống nhất mất dữ liệu phát sinh sau backup. Chưa triển khai hay kiểm thử restore backup Production trong phiên này.

## Kiểm thử cục bộ

Java 17 + Maven; Backend dùng cache Maven workspace nếu cần. `mvn package` chạy các unit/JPA/security/migration tests. PostgreSQL test là instance ephemeral qua Zonky, chỉ listen loopback; không sử dụng DB_URL Production.

Frontend: `npm ci`, `npm test`, `npx tsc --noEmit`, `npm run build`, `node scripts/check-production.cjs`.

E2E tích hợp chạy riêng bằng `mvn -Dtest=FullStackQaIT test`: nó tạo PostgreSQL + tài khoản ngẫu nhiên cục bộ, chạy Backend random port và Playwright Desktop/Mobile trên Vite preview build mode QA. Chuẩn bị `npm ci` và `npx playwright install chromium` trong frontend trước. Renderer CPU tránh lỗi GPU process của môi trường headless Windows. Không chạy các test ghi dữ liệu vào Production.

## Deployment

Backend dùng Dockerfile hiện có: Maven build Java 17, Java 17 runtime. Không thay cấu trúc hosting. Render cần deploy commit SHA cụ thể qua phương thức service đang cấu hình sau khi qua gate.

Frontend `.env.production` chỉ chứa API URL công khai `https://quiz-manhnhom-api.onrender.com/api`. Chạy build rồi kiểm tra bundle, tiếp theo `wrangler deploy` từ thư mục frontend khi tài khoản đã xác thực. `wrangler.jsonc` tiếp tục tên worker quiz-app, assets dist.

URL kiểm tra: https://quiz-app.quangmanh12082005.workers.dev/ và https://quiz-manhnhom-api.onrender.com/api/chude/thongke . HTTP 200 HTML không thay thế kiểm tra chức năng/API.
