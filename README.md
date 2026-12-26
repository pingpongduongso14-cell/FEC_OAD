# FEC — Facilities and Environmental Conditions (ISO/IEC 17025:2017 & OECD GLP)

Ứng dụng quản lý, giám sát điều kiện tiện nghi phòng thử nghiệm lĩnh vực **Sinh học (Vi sinh & SHPT)** và **Hóa học (Hóa cổ điển & Phân tích thực phẩm)** theo chuẩn **ISO/IEC 17025:2017 (§6.3)**, **OECD GLP**, và hướng dẫn kiểm soát nội bộ **HDVS 001 - LBH: 08** / **HDHH 001**.

## Tính năng chính

- **Dashboard tổng quan**: Theo dõi tỷ lệ tuân thủ thời gian thực, phân bổ khu vực/Labo, số phiếu CAPA đang mở và lịch sử quan trắc gần nhất.
- **Ghi nhận quan trắc chuẩn hóa (5 biểu mẫu)**:
  - Nhiệt độ & Độ ẩm (`BM-VS-001/0`, `BM-HH-001/0`)
  - Vi sinh bề mặt (`BHVS 001/1`)
  - Vi sinh không khí (`BHVS 001/2`)
  - Hiệu năng đèn cực tím UV (`BHVS 001/3` — *K. aerogenes ATCC 13048*)
  - Tiện nghi & An toàn phòng Hóa (`BHHH 001/1` — tủ hút, chênh áp, ánh sáng, nước loại I)
- **Cảnh báo & CAPA tự động**: Tự động đánh giá Đạt/Không đạt theo ngưỡng ISO 17025, khởi tạo phiếu CAPA kèm hành động khắc phục khuyến nghị, theo dõi tái kiểm và khóa trạng thái sau khi đóng phiếu.
- **Báo cáo tổng hợp & Xuất dữ liệu**: Tạo báo cáo định kỳ, xuất CSV (UTF-8 BOM tương thích Excel tiếng Việt) và in biên bản chuẩn hóa.
- **Danh mục dữ liệu (Master Data)**: Quản lý chuẩn hóa và liên kết 100% giữa:
  - **Khu vực & Phòng TN** phân theo 4 Labo chuẩn (`VSCĐ`, `SHPT`, `HCCĐ`, `PTTP`), hỗ trợ **gõ mã khu vực tiếng Việt có dấu** (bộ gõ Telex tích hợp & IME hệ thống, tìm kiếm không phân biệt dấu)
  - **Thiết bị & Hiệu chuẩn** (tự động cảnh báo hạn hiệu chuẩn ≤ 30 ngày / quá hạn)
  - **Ngưỡng chuẩn & Biểu mẫu** (tham chiếu ISO 17025/GLP & HDVS 001)
  - **Nhân sự phòng TN** (phân quyền vai trò và phạm vi Labo)
- **Sao lưu & Xuất bản (kèm Đồng bộ GitHub)**:
  - Xuất/khôi phục gói sao lưu JSON chuẩn `fec.v2` (tự động ghi đồng bộ lên Cloud Firestore khi đăng nhập) và xuất CSV tiếng Việt.
  - Xuất tệp dữ liệu chuẩn hóa `public/data/fec-shared-data.json` (tự động ẩn email Gmail cá nhân) để đẩy lên kho GitHub dùng chung, đồng thời nạp trực tiếp bản chuẩn từ kho hiện tại hoặc từ URL GitHub (`github.com/.../blob/...json` / `raw.githubusercontent.com/...`).
  - Phát hành phiên bản & liên kết trực tiếp (`?tab=...`) chia sẻ cho nhóm.
- **Google Sheets**: Kết nối Google OAuth 2.0 (chỉ đọc/ghi bảng tính theo quyền) để tạo bảng tính FEC mới hoặc đồng bộ 5 sheet (`Quan_Trac`, `CAPA`, `Khu_Vuc`, `Thiet_Bi`, `Nhan_Su`) hai chiều.
- **Phân quyền đăng nhập (RBAC)**: Quản lý tài khoản theo 5 vai trò (`Admin`, `QA`, `Trưởng phòng`, `Kỹ thuật viên`, `Đánh giá viên`) và phạm vi Labo (`VSCĐ`, `SHPT`, `HCCĐ`, `PTTP`), cưỡng chế quyền ghi/xóa/đóng CAPA/khôi phục trực tiếp tại tầng dữ liệu.
- **Đồng bộ đám mây Firebase**: Hỗ trợ đăng nhập Google và lưu trữ đồng bộ qua Cloud Firestore với bộ quy tắc bảo mật nghiêm ngặt (`firestore.rules`), tự động dự phòng `localStorage` khi dùng thử cục bộ.

## Cấu trúc thư mục

```text
├── public/
│   └── data/
│       └── fec-shared-data.json  # Gói dữ liệu chuẩn hóa fec.v2 để chia sẻ dùng chung qua GitHub
├── src/
│   ├── components/               # 9 màn hình chính (Dashboard, MonitoringEntry, CapaView, ReportsView, DataCatalogView, SopReferenceView, BackupPublishView, GoogleSheetsView, AccessControlView)
│   ├── domain/                   # Logic nghiệp vụ thuần, dữ liệu chuẩn hóa & unit tests
│   │   ├── types.ts              # Định nghĩa kiểu dữ liệu (LaboCode, LabAreaConfig, MonitoringLog, CapaTicket, AccessPolicy, ...)
│   │   ├── isoRules.ts           # Bộ quy tắc đánh giá ISO 17025/GLP & 10 khu vực chuẩn theo 4 Labo
│   │   ├── catalogData.ts        # Danh mục Thiết bị, Nhân sự, Ngưỡng chuẩn & hàm xuất CSV
│   │   ├── vietnameseTelex.ts    # Bộ gõ Telex tiếng Việt và chuẩn hóa tìm kiếm không dấu cho Mã khu vực
│   │   ├── governanceData.ts     # Logic Sao lưu/Xuất bản, Google Sheets payload, RBAC & phân giải URL GitHub
│   │   ├── seedData.ts           # Dữ liệu mẫu chuẩn hóa khớp 100% khóa ngoại với Master Data
│   │   ├── isoRules.test.ts
│   │   ├── catalogData.test.ts
│   │   └── governanceData.test.ts
│   ├── lib/
│   │   ├── firebase.ts           # Khởi tạo Firebase SDK
│   │   ├── googleSheetsApi.ts    # Tích hợp Google Identity Services + Google Sheets REST API v4
│   │   └── labStore.tsx          # Store trạng thái React + cưỡng chế RBAC + đồng bộ Firestore / localStorage
│   ├── App.tsx
│   └── main.tsx
├── firestore.rules               # Quy tắc bảo mật Firestore (đã kiểm định ESLint)
├── firestore.rules.test.ts       # Bộ kiểm thử bảo mật Dirty Dozen cho Firestore rules
├── firebase-blueprint.json       # Lược đồ dữ liệu Firestore
├── security_spec.md              # Đặc tả bảo mật & tính bất biến dữ liệu
└── package.json
```

## Cài đặt & Chạy cục bộ

Yêu cầu **Node.js ≥ 20**.

```bash
npm install
npm run dev
```

Ứng dụng chạy tại `http://localhost:3000`.

### Các lệnh kiểm tra & build

```bash
npm run lint         # Kiểm tra kiểu TypeScript (tsc --noEmit)
npm run lint:rules   # Kiểm tra bảo mật firestore.rules bằng ESLint
npm test             # Chạy toàn bộ unit tests (ISO rules, Master Data, Telex, Governance/GitHub, Security rules)
npm run build        # Build bản sản phẩm vào thư mục dist/
```

## Cấu hình Firebase cho nhóm dùng chung

1. Tạo hoặc chọn Firebase Project và bật **Firebase Authentication (Google Sign-In)** cùng **Cloud Firestore**.
2. Cập nhật thông tin ứng dụng Web Firebase trong tệp `firebase-applet-config.json` (chỉ chứa khóa công khai phía trình duyệt; không lưu secret).
3. Triển khai quy tắc bảo mật Firestore từ tệp `firestore.rules`:

```bash
firebase deploy --only firestore:rules
```

## Đồng bộ & Chia sẻ dữ liệu qua GitHub

1. **Chuẩn bị gói dữ liệu chia sẻ**:
   - Kho mã nguồn đã đi kèm tệp chuẩn hóa sẵn `public/data/fec-shared-data.json` (đã loại bỏ email Gmail cá nhân).
   - Khi có số liệu mới, vào mục **Sao lưu & Xuất bản → Đồng bộ dữ liệu lên GitHub để chia sẻ dùng chung**, nhấn **Xuất fec-shared-data.json cho GitHub** và lưu đè vào `public/data/fec-shared-data.json`.
2. **Đẩy mã nguồn và dữ liệu lên GitHub**:
   - **Từ Google AI Studio**: Nhấn nút **Save to GitHub** trên thanh công cụ để tạo hoặc đồng bộ trực tiếp kho mã nguồn này lên tài khoản GitHub của bạn, sau đó mời thành viên nhóm vào repository.
   - **Từ máy cá nhân (CLI)**: Sau khi tải mã nguồn về máy, khởi tạo Git và đẩy lên kho GitHub dùng chung:

```bash
git init
git add .
git commit -m "feat: fix RBAC/cloud restore/sheets sync and publish shared FEC dataset"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
git push -u origin main
```

3. **Thành viên nhóm nhận dữ liệu dùng chung**:
   - Vào **Sao lưu & Xuất bản → Đồng bộ dữ liệu lên GitHub**, nhấn **Tải bản chuẩn từ kho hiện tại** hoặc dán đường dẫn tệp `public/data/fec-shared-data.json` trên GitHub để kiểm tra và khôi phục đồng bộ.

## Triển khai tự động lên GitHub Pages

Kho mã nguồn đã tích hợp sẵn `.npmrc` (`legacy-peer-deps=true` để tránh lỗi `ERESOLVE` khi cài đặt trên CI), `.github/workflows/deploy-pages.yml` (hỗ trợ cả nhánh `main` và `master`) và cấu hình đường dẫn tương đối (`base: './'` trong `vite.config.ts`):

1. Trên GitHub repository, mở **Settings → Pages**.
2. Tại mục **Build and deployment → Source**, chọn **GitHub Actions**.
3. Đẩy mã nguồn lên nhánh `main` (hoặc `master`), hoặc vào tab **Actions → Deploy to GitHub Pages → Run workflow**. Ứng dụng sẽ tự động build vào `dist/` bằng Node.js 22 và xuất bản tại `https://<tai-khoan>.github.io/<ten-repo>/`.
4. *(Nếu dùng đăng nhập Firebase/Google Cloud)*: Vào **Firebase Console → Authentication → Settings → Authorized domains** và thêm tên miền `<tai-khoan>.github.io`.

## Triển khai chia sẻ dùng chung lên Vercel

Kho mã nguồn đã kèm sẵn tệp `vercel.json` cấu hình sẵn lệnh cài đặt, build Vite (`dist/`), SPA rewrites và cache ngắn cho `public/data/fec-shared-data.json`:

1. Đăng nhập **Vercel** (vercel.com) → chọn **Add New → Project** → chọn repository GitHub vừa đẩy.
2. Vercel sẽ tự nhận diện `vercel.json` (`framework: vite`, `outputDirectory: dist`). Nhấn **Deploy**.
3. Sau khi hoàn tất, chia sẻ đường dẫn `https://<ten-du-an>.vercel.app` cho các thành viên nhóm.
4. *(Bắt buộc khi đăng nhập Google/Firebase)*: Vào **Firebase Console → Authentication → Settings → Authorized domains** và thêm tên miền `<ten-du-an>.vercel.app`.

> **Lưu ý dữ liệu sạch**: Bộ dữ liệu phát hành mặc định `public/data/fec-shared-data.json` và trạng thái khởi tạo ứng dụng đã được **xóa toàn bộ dữ liệu mẫu** (nhật ký quan trắc, CAPA, báo cáo, bản ghi xuất bản mẫu), chỉ giữ lại **dữ liệu cấu hình chuẩn** (9 khu vực, 8 thiết bị, 6 nhân sự, tiêu chuẩn ISO/GLP và phân quyền).
