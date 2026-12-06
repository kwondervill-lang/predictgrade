import React from 'react';
import { AiDiagnosisReport } from '../types';
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  BookOpenCheck,
  Target,
  CheckCircle2,
  Compass
} from 'lucide-react';

interface AiDiagnosisSectionProps {
  diagnosis: AiDiagnosisReport | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export const AiDiagnosisSection: React.FC<AiDiagnosisSectionProps> = ({
  diagnosis,
  loading,
  error,
  onRetry
}) => {
  return (
    <div className="mt-8 bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/60 rounded-2xl p-6 sm:p-7 border border-indigo-200/80 shadow-xs avoid-break">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-indigo-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              생디 AI 맞춤형 심층 입시 컨설팅 진단
            </h3>
            <p className="text-xs text-slate-500">
              입력된 성적 분포, 시험 난이도, 희망 진로 및 목표 학교 경쟁력을 종합 분석한 개인화 전략 리포트
            </p>
          </div>
        </div>

        {!loading && (
          <button
            type="button"
            onClick={onRetry}
            className="no-print inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>AI 진단 다시 생성</span>
          </button>
        )}
      </div>

      {loading && (
        <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-10 h-10 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
          <div>
            <p className="text-sm font-bold text-slate-800">
              생디 AI 입시 분석 엔진이 맞춤형 진단 리포트를 작성하고 있습니다...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              취약 교과 보완 전략과 목표 학교 합격 로드맵을 도출 중입니다.
            </p>
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-800 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">AI 심층 진단을 불러오지 못했습니다.</p>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="no-print shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>다시 시도</span>
          </button>
        </div>
      )}

      {!loading && !error && diagnosis && (
        <div className="space-y-5">
          {/* 핵심 헤드라인 & 총평 */}
          <div className="bg-white rounded-xl p-4 sm:p-5 border border-indigo-100 shadow-2xs">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold mb-2">
              <Compass className="w-3.5 h-3.5" />
              <span>AI 핵심 진단 요약</span>
            </div>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 mb-2">
              {diagnosis.headline}
            </h4>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {diagnosis.overallAssessment}
            </p>
          </div>

          {/* 교과별 내신 상승 & 세특 설계 전략 */}
          {diagnosis.subjectStrategies.length > 0 && (
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5 mb-2.5">
                <BookOpenCheck className="w-4 h-4 text-indigo-600" />
                <span>교과별 내신 보완 및 학생부 세특 설계 전략</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {diagnosis.subjectStrategies.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs"
                  >
                    <span className="inline-block text-[11px] font-black text-indigo-600 mb-1">
                      전략 0{idx + 1}
                    </span>
                    <h5 className="text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
                      {item.title}
                    </h5>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 목표 학교/대학별 합격 포인트 */}
          {diagnosis.targetSchoolInsights.length > 0 && (
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5 mb-2.5">
                <Target className="w-4 h-4 text-purple-600" />
                <span>목표 학교·대학별 맞춤 합격 포인트</span>
              </h4>
              <div className="space-y-2.5">
                {diagnosis.targetSchoolInsights.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl p-3.5 sm:p-4 border border-purple-100 flex flex-col sm:flex-row sm:items-start gap-2.5"
                  >
                    <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-xs font-extrabold">
                      {item.schoolName}
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {item.strategy}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 다음 학기 / 방학 3단계 실행 로드맵 */}
          {diagnosis.nextSemesterActionPlan.length > 0 && (
            <div className="bg-slate-900 text-white rounded-xl p-4 sm:p-5">
              <h4 className="text-xs sm:text-sm font-extrabold text-indigo-200 flex items-center gap-1.5 mb-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>다음 학기 · 방학 핵심 실행 로드맵</span>
              </h4>
              <ol className="space-y-2">
                {diagnosis.nextSemesterActionPlan.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
