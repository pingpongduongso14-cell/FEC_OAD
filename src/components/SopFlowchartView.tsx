import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { MonitoringCategory } from '../domain/types';

interface SopFlowchartViewProps {
  onQuickLog: (category: MonitoringCategory) => void;
}

interface SopBranch {
  id: MonitoringCategory;
  code: string;
  domain: string;
  title: string;
  step1: string[];
  step2: string[];
  step3: string[];
  passAction: string;
  failAction: string[];
  formRef: string;
}

const SOP_BRANCHES: SopBranch[] = [
  {
    id: 'temp_rh',
    code: '4.1',
    domain: 'Vi sinh & Hóa',
    title: 'Nhiệt độ & Độ ẩm',
    step1: [
      'Theo dõi hàng ngày (Sáng / Chiều).',
      'Áp dụng: Khu vực thử nghiệm Vi sinh/Hóa, Phòng cân/HPLC & Kho bảo quản hóa chất/môi trường.',
    ],
    step2: [
      'Ghi nhận nhiệt độ (°C) và độ ẩm (%RH) bằng nhiệt ẩm kế đã hiệu chuẩn tại từng khu vực.',
    ],
    step3: [
      'Khu vực thử nghiệm: 18–27 °C; Độ ẩm ≤ 70%.',
      'Kho hóa chất / MT chưa pha: ≤ 25 °C; Độ ẩm < 60%.',
      'Phòng cân / Sắc ký (Hóa): 20–25 °C; Độ ẩm 35–60%.',
    ],
    passAction: 'Duy trì theo dõi hàng ngày và ghi nhận vào Sổ theo dõi kiểm soát môi trường.',
    failAction: [
      'RH > 70% (thử nghiệm): Tăng cường kiểm tra TPC & nấm mốc.',
      'RH ≥ 60% (kho MT): Kiểm tra độ đông vón & hiệu năng môi trường sau pha.',
      'Phòng cân/HPLC vượt ngưỡng: Tạm ngưng cân chuẩn, ổn định HVAC & nội kiểm lại.',
    ],
    formRef: 'Sổ theo dõi Nhiệt độ - Độ ẩm (BM-VS-001/0 · BM-HH-001/0)',
  },
  {
    id: 'surface_micro',
    code: '4.2',
    domain: 'Vi sinh (HDVS 001)',
    title: 'Vi sinh bề mặt',
    step1: [
      'Thực hiện sau khử trùng, lau chùi (HDVS 002).',
      'TPC / Nấm men-mốc: 1 tuần/lần.',
      'VSV gây bệnh / DNA: 1 tháng/lần (hoặc khi có yêu cầu).',
    ],
    step2: [
      'Lấy mẫu 2–5 điểm/bàn, tủ:',
      'Đĩa tiếp xúc (25 cm², ấn 10–15 giây).',
      'Tăm bông (100 cm², 10 mL dịch).',
      'Gạc vải 2x2 cm (200 cm², 25 mL canh thang).',
    ],
    step3: [
      'Tủ an toàn sinh học (BSC): < 1 CFU/cm².',
      'Xử lý / cân / cấy / ly trích: ≤ 5 CFU/cm².',
      'Khu vực khác: ≤ 10 CFU/cm².',
      'VSV gây bệnh / DNA: Không được có.',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm tra vi sinh bề mặt BHVS 001/1.',
    failAction: [
      'Thực hiện lại quá trình lau chùi, khử trùng (HDVS 002) để tìm nguyên nhân và kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/1 - LBH: 08',
  },
  {
    id: 'air_micro',
    code: '4.3',
    domain: 'Vi sinh (HDVS 001)',
    title: 'Vi sinh không khí',
    step1: [
      'Thực hiện sau vận hành đèn UV (HDVS 002).',
      'TPC / Nấm men-mốc: 1 tuần/lần.',
      'VSV gây bệnh / DNA: 1 tháng/lần (hoặc khi có yêu cầu).',
    ],
    step2: [
      'Lắng bụi: đặt đĩa mở nắp (PCA, YGC/DG18/DRBC) + mẫu trắng.',
      'Hút bụi: máy hút không khí (CFU/m³).',
      'DNA ngoại nhiễm: ống 0,5 mL BPW mở 30 phút.',
    ],
    step3: [
      'Mẫu trắng (Blank): 0 | 0.',
      'Tủ ATSH: < 1 CFU/30p | < 1 CFU/m³.',
      'Xử lý / cấy / ly trích: ≤ 5 CFU/15p | ≤ 10 CFU/m³.',
      'Khu vực khác: ≤ 15 CFU/15p | ≤ 30 CFU/m³ (Nấm ≤ 5).',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm tra vi sinh không khí BHVS 001/2.',
    failAction: [
      'Khử trùng lại bằng 1 trong 3 cách:',
      '1. Chiếu UV 30 phút – 1 giờ.',
      '2. Xông Formol 40% (40 mL) + KMnO4 (20 g)/m³ (15–20 phút).',
      '3. Xịt phòng + lau sàn (HDVS 002) & kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/2 - LBH: 08',
  },
  {
    id: 'uv_efficacy',
    code: '5',
    domain: 'Vi sinh (HDVS 001)',
    title: 'Hiệu năng đèn UV',
    step1: [
      'Định kỳ: 1 tháng/lần.',
      'Chủng chuẩn Klebsiella aerogenes ATCC 13048 (0,5 mL chứa 200–250 CFU).',
      '4 đĩa thạch PCA (~20 mL/đĩa).',
    ],
    step2: [
      'Trải 0,5 mL dịch chủng lên 4 đĩa PCA, mở nắp.',
      '02 đĩa đặt dưới đèn UV (B); 02 đĩa ở ánh sáng thường (A) trong 2 phút.',
      'Đậy nắp, ủ ở 35 °C trong 24–48 giờ.',
    ],
    step3: [
      'Đếm số khuẩn lạc trung bình trên 2 nhóm đĩa A và B.',
      'Tỷ lệ diệt khuẩn (%) = [(A) - (B)] / A × 100%.',
      'Tiêu chí đạt: Tỷ lệ giảm ≥ 80%.',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm soát hiệu năng đèn cực tím BHVS 001/3.',
    failAction: [
      'Tỷ lệ diệt khuẩn < 80%: Tiến hành thay thế bóng đèn UV mới và kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/3 - LBH: 00',
  },
  {
    id: 'chem_comfort',
    code: '6',
    domain: 'Hóa học (ISO 17025/GLP)',
    title: 'Tiện nghi & Tủ hút Hóa',
    step1: [
      'Theo dõi hàng ngày / trước khi thao tác hóa chất độc hại và phân tích sắc ký.',
      'Áp dụng: Tủ hút khí độc, Phòng cân/HPLC, Phòng thử nghiệm Hóa lý.',
    ],
    step2: [
      'Đo tốc độ dòng khí mặt tủ hút bằng máy đo vận tốc gió hiệu chuẩn.',
      'Kiểm tra đồng hồ chênh áp phòng, độ rọi bàn thao tác và độ dẫn nước siêu sạch.',
    ],
    step3: [
      'Tốc độ gió tủ hút (Face velocity): 0,40–0,60 m/s.',
      'Chênh áp: Phòng Hóa âm (-15 đến -5 Pa); Phòng cân/HPLC dương (+5 đến +15 Pa).',
      'Độ rọi ánh sáng: ≥ 500 lux · Nước loại I: ≤ 0,100 µS/cm.',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm soát tiện nghi & an toàn phòng Hóa BHHH 001/1.',
    failAction: [
      'Tạm ngưng thao tác hóa chất bay hơi, chỉnh cửa kính (sash) và kiểm tra quạt hút / lọc.',
      'Kiểm tra lõi lọc nước siêu sạch, cân bằng HVAC & thực hiện tái kiểm chứng.',
    ],
    formRef: 'Biểu mẫu: BHHH 001/1 - LBH: 02',
  },
];

export function SopFlowchartView({ onQuickLog }: SopFlowchartViewProps) {
  return (
    <div className="space-y-6">
      {/* SOP Document Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Lưu đồ Hướng dẫn Kiểm soát Điều kiện Tiện nghi (HDVS 001 &amp; GLP Hóa học)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Phòng: Vi sinh – SHPT &amp; Hóa học Phân tích · Mã TL: <span className="font-mono text-slate-800">HDVS 001 - LBH: 08</span> · Ngày ban hành: <span className="font-mono text-slate-800">18.03.2024</span>
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 text-sm">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-1">MỤC ĐÍCH</h3>
            <p className="text-slate-700 leading-relaxed">
              Kiểm soát các điều kiện môi trường PTN Vi sinh – SHPT (nhiệt độ, độ ẩm, vi sinh bề mặt, không khí, hiệu năng đèn UV) và PTN Hóa học (tủ hút khí độc, chênh áp, ánh sáng, nước siêu sạch, nhiệt ẩm phòng cân/sắc ký) nhằm giám sát và đảm bảo độ tin cậy trong phân tích theo ISO/IEC 17025:2017 &amp; GLP.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-1">TRÁCH NHIỆM</h3>
            <p className="text-slate-700 leading-relaxed">
              Trưởng Labo có trách nhiệm giám sát, kiểm tra việc thực hiện và phê duyệt hành động khắc phục (CAPA) của nhân viên trong Labo theo sự phân công, chỉ định của Trưởng phòng.
            </p>
          </div>
        </div>
      </section>

      {/* 5-Branch Structured Flowchart Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        {SOP_BRANCHES.map((branch) => (
          <article
            key={branch.id}
            className="bg-white border border-slate-200 rounded-lg flex flex-col justify-between"
          >
            <div className="p-5 space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-teal-700 font-semibold">
                    Mục {branch.code} · {branch.domain}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{branch.title}</h3>
                </div>
              </div>

              <div className="space-y-3 text-xs leading-relaxed">
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Bước 1: Tần suất &amp; Phạm vi</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                    {branch.step1.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-1">Bước 2: Kỹ thuật lấy mẫu / Đo kiểm</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                    {branch.step2.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-semibold text-slate-900 mb-1">Bước 3: Ngưỡng chấp nhận</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 font-mono text-[11px]">
                    {branch.step3.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded">
                    <div className="font-semibold text-emerald-900">● KHI ĐẠT</div>
                    <p className="text-emerald-800 mt-0.5">{branch.passAction}</p>
                  </div>
                  <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded">
                    <div className="font-semibold text-rose-900">✖ KHI KHÔNG ĐẠT (KHẮC PHỤC)</div>
                    <ul className="space-y-0.5 text-rose-800 mt-0.5">
                      {branch.failAction.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 rounded-b-lg">
              <span className="text-[11px] font-mono text-slate-600 truncate" title={branch.formRef}>
                {branch.formRef}
              </span>
              <button
                type="button"
                onClick={() => onQuickLog(branch.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
              >
                Ghi nhận ngay
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
