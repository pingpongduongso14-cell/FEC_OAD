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
  - **Khu vực & Phòng TN** phân theo 4 Labo chuẩn (`VSCĐ`, `SHPT`, `HCCĐ`, `PTTP`)
  - **Thiết bị & Hiệu chuẩn** (tự động cảnh báo hạn hiệu chuẩn ≤ 30 ngày / quá hạn)
  - **Ngưỡng chuẩn & Biểu mẫu** (tham chiếu ISO 17025/GLP & HDVS 001)
  - **Nhân sự phòng TN** (phân quyền vai trò và phạm vi Labo)
- **Đồng bộ đám mây Firebase**: Hỗ trợ đăng nhập Google và lưu trữ đồng bộ qua Cloud Firestore với bộ quy tắc bảo mật nghiêm ngặt (`firestore.rules`), tự động dự phòng `localStorage` khi dùng thử cục bộ.

## Cấu trúc thư mục

```text
├── src/
│   ├── components/          # Các màn hình chính (Dashboard, MonitoringEntry, CapaView, ReportsView, DataCatalogView, SopReferenceView)
│   ├── domain/              # Logic nghiệp vụ thuần, dữ liệu chuẩn hóa & unit tests
│   │   ├── types.ts         # Định nghĩa kiểu dữ liệu (LaboCode, LabAreaConfig, MonitoringLog, CapaTicket, ...)
│   │   ├── isoRules.ts      # Bộ quy tắc đánh giá ISO 17025/GLP & 10 khu vực chuẩn theo 4 Labo
│   │   ├── catalogData.ts   # Danh mục Thiết bị, Nhân sự, Ngưỡng chuẩn & hàm xuất CSV
│   │   ├── seedData.ts      # Dữ liệu mẫu chuẩn hóa khớp 100% khóa ngoại với Master Data
│   │   ├── isoRules.test.ts
│   │   └── catalogData.test.ts
│   ├── lib/
│   │   ├── firebase.ts      # Khởi tạo Firebase SDK
│   │   └── labStore.tsx     # Store trạng thái React + đồng bộ Firestore / localStorage
│   ├── App.tsx
│   └── main.tsx
├── firestore.rules          # Quy tắc bảo mật Firestore (đã kiểm định ESLint)
├── firestore.rules.test.ts  # Bộ kiểm thử bảo mật Dirty Dozen cho Firestore rules
├── firebase-blueprint.json  # Lược đồ dữ liệu Firestore
├── security_spec.md         # Đặc tả bảo mật & tính bất biến dữ liệu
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
npm test             # Chạy toàn bộ unit tests (ISO rules, tính toàn vẹn Master Data, security rules)
npm run build        # Build bản sản phẩm vào thư mục dist/
```

## Cấu hình Firebase cho nhóm dùng chung

1. Tạo hoặc chọn Firebase Project và bật **Firebase Authentication (Google Sign-In)** cùng **Cloud Firestore**.
2. Cập nhật thông tin ứng dụng Web Firebase trong tệp `firebase-applet-config.json` (chỉ chứa khóa công khai phía trình duyệt; không lưu secret).
3. Triển khai quy tắc bảo mật Firestore từ tệp `firestore.rules`:

```bash
firebase deploy --only firestore:rules
```

## Đồng bộ & Chia sẻ qua GitHub

- **Từ Google AI Studio**: Nhấn nút **Save to GitHub** trên thanh công cụ để tạo hoặc đồng bộ trực tiếp kho mã nguồn này lên tài khoản GitHub của bạn, sau đó mời thành viên nhóm vào repository.
- **Từ máy cá nhân (CLI)**: Sau khi tải mã nguồn về máy, khởi tạo Git và đẩy lên kho GitHub dùng chung:

```bash
git init
git add .
git commit -m "feat: standardize FEC ISO 17025/GLP master data and prepare GitHub release"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
git push -u origin main
```
