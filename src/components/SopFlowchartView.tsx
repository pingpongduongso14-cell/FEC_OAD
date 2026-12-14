import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { SOP_BRANCHES } from '../domain/sopData';
import { MonitoringCategory } from '../domain/types';

interface SopFlowchartViewProps {
  onQuickLog: (category: MonitoringCategory) => void;
}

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
                Lưu đồ Hướng dẫn Kiểm soát điều kiện và tiện nghi
              </h2>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 text-sm">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-1">MỤC ĐÍCH</h3>
            <p className="text-slate-700 leading-relaxed">
              Kiểm soát các điều kiện môi trường Lab Sinh (nhiệt độ, độ ẩm, vi sinh bề mặt, không khí, hiệu năng đèn UV, nước cất) và Lab Hóa (nhiệt độ, độ ẩm) nhằm giám sát và đảm bảo độ tin cậy trong phân tích theo yêu cầu ISO/IEC 17025.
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
                    {branch.domain}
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
                    <div className="font-semibold text-emerald-900">ĐẠT</div>
                    <p className="text-emerald-800 mt-0.5">{branch.passAction}</p>
                  </div>
                  <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded">
                    <div className="font-semibold text-rose-900">KHÔNG ĐẠT (KHẮC PHỤC)</div>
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
