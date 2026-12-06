import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  SchoolLevel,
  StudentProfile,
  Semester,
  GradeEntry,
  MiddleSchoolPrediction,
  HighSchoolPrediction,
  AiDiagnosisReport
} from './types';
import {
  createEmptyMiddleGrades,
  createEmptyHighGrades
} from './data/universityData';
import {
  calculateMiddleSchoolPrediction,
  calculateHighSchoolPrediction
} from './utils/gradeCalculation';
import { Header } from './components/Header';
import { StudentInfoForm } from './components/StudentInfoForm';
import { GradeInputTable } from './components/GradeInputTable';
import { ReportContainer } from './components/ReportContainer';
import {
  Calculator,
  Sparkles,
  ArrowRight,
  AlertCircle
} from 'lucide-react';

const INITIAL_PROFILE: StudentProfile = {
  schoolLevel: 'middle',
  grade: 3,
  careerGoal: '',
  middleTargetHighSchools: [
    { id: 'th-1', name: '', type: '일반고', region: '일반 평준화 지역', competitiveLevel: '중' },
    { id: 'th-2', name: '', type: '일반고', region: '일반 평준화 지역', competitiveLevel: '중' },
    { id: 'th-3', name: '', type: '일반고', region: '일반 평준화 지역', competitiveLevel: '중' }
  ],
  currentHighSchool: {
    name: '',
    type: '일반고',
    region: '일반 평준화 지역',
    competitiveLevel: '중'
  },
  highTargetUniversities: [
    { id: 'u-1', university: '', department: '', admissionType: '학생부교과전형', cut2024: '', cut2025: '', minSatRequirement: '' },
    { id: 'u-2', university: '', department: '', admissionType: '학생부교과전형', cut2024: '', cut2025: '', minSatRequirement: '' },
    { id: 'u-3', university: '', department: '', admissionType: '학생부교과전형', cut2024: '', cut2025: '', minSatRequirement: '' }
  ]
};

export default function App() {
  const [profile, setProfile] = useState<StudentProfile>(INITIAL_PROFILE);
  const [grades, setGrades] = useState<Record<Semester, GradeEntry[]>>(createEmptyMiddleGrades());
  const [currentView, setCurrentView] = useState<'input' | 'report'>('input');
  const [middlePrediction, setMiddlePrediction] = useState<MiddleSchoolPrediction | null>(null);
  const [highPrediction, setHighPrediction] = useState<HighSchoolPrediction | null>(null);
  const [aiDiagnosis, setAiDiagnosis] = useState<AiDiagnosisReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const isInitialMount = useRef(true);

  // 외부 iframe 삽입 시 높이만 조용히 동기화 (입력 중 스크롤 이동 절대 발생하지 않도록 분리)
  const notifyHeight = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        const rootEl = document.getElementById('root');
        const body = document.body;
        const doc = document.documentElement;

        const measuredHeight = Math.max(
          body ? body.scrollHeight : 0,
          body ? body.offsetHeight : 0,
          doc ? doc.scrollHeight : 0,
          doc ? doc.offsetHeight : 0,
          rootEl ? rootEl.scrollHeight : 0,
          rootEl ? rootEl.offsetHeight : 0
        );

        if (measuredHeight > 100) {
          window.parent.postMessage(
            {
              type: 'SAENGDI_FRAME_RESIZE',
              height: measuredHeight + 120
            },
            '*'
          );
        }
      }
    } catch {
      // cross-origin safe ignore
    }
  }, []);

  // 마운트 시 1회 ResizeObserver 등록 (입력 상태 변경에 영향받지 않음)
  useEffect(() => {
    notifyHeight();
    const t1 = setTimeout(notifyHeight, 250);
    const t2 = setTimeout(notifyHeight, 900);

    const observer = new ResizeObserver(() => {
      notifyHeight();
    });
    if (document.body) {
      observer.observe(document.body);
    }
    const rootEl = document.getElementById('root');
    if (rootEl) {
      observer.observe(rootEl);
    }

    window.addEventListener('resize', notifyHeight);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      observer.disconnect();
      window.removeEventListener('resize', notifyHeight);
    };
  }, [notifyHeight]);

  // 화면 전환(입력 <-> 리포트) 시에만 상단으로 1회 스크롤
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notifyHeight();

    if (currentView === 'report') {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'SAENGDI_VIEW_CHANGE', view: 'report' }, '*');
        }
      } catch {
        // cross-origin safe ignore
      }
    }
  }, [currentView, notifyHeight]);

  // Serverless AI API(/api/ai-diagnosis) 호출
  const requestAiDiagnosis = useCallback(
    async (
      targetProfile: StudentProfile,
      midPred: MiddleSchoolPrediction | null,
      highPred: HighSchoolPrediction | null
    ) => {
      setAiLoading(true);
      setAiError(null);

      try {
        const payload =
          targetProfile.schoolLevel === 'middle' && midPred
            ? {
                schoolLevel: 'middle' as const,
                grade: targetProfile.grade,
                careerGoal: targetProfile.careerGoal,
                examSummary: `성취도 A 평균 비율 ${midPred.examDifficultyAnalysis.avgAchievementA}% (${midPred.examDifficultyAnalysis.difficultyLevel})`,
                targets: midPred.targetSchoolPredictions.map((p, idx) => ({
                  name: p.school.name || `지망 고교 ${idx + 1}`,
                  detail: `${p.school.type} / ${p.school.region}${p.school.nonStandardTier ? ` (${p.school.nonStandardTier})` : ''}`,
                  metric: `5등급제 예상 ${p.predictedGrade5Average}등급, 9등급제 예상 ${p.predictedGrade9Average}등급 (상위 ${p.predictedPercentile}%)`
                })),
                subjectFamilies: midPred.subjectFamilies.map((f) => ({
                  family: f.family,
                  avgRawScore: f.avgRawScore,
                  grade5: f.grade5,
                  grade9: f.grade9,
                  status: f.status,
                  subjects: f.subjects
                }))
              }
            : targetProfile.schoolLevel === 'high' && highPred
            ? {
                schoolLevel: 'high' as const,
                grade: targetProfile.grade,
                careerGoal: targetProfile.careerGoal,
                examSummary: `현재 고교: ${targetProfile.currentHighSchool.name || '미입력'} (${targetProfile.currentHighSchool.type}, ${targetProfile.currentHighSchool.region}) / 5등급제 전과목 평균 ${highPred.grade5Stats.allSubjectsAverage}등급 / 9등급제 환산 평균 ${highPred.grade9Stats.allSubjectsPredictedAverage}등급`,
                targets: highPred.universityAdmissions.map((u, idx) => ({
                  name: `${u.target.university || `지망 대학 ${idx + 1}`} ${u.target.department || ''}`.trim(),
                  detail: `${u.target.admissionType} (최근 2개년 70%컷 평균 ${u.cutAvg}등급)`,
                  metric: `환산 ${u.studentPredictedGrade}등급, 합격가능성 ${u.passProbability}% (${u.verdict})`
                })),
                subjectFamilies: highPred.subjectFamilies.map((f) => ({
                  family: f.family,
                  avgRawScore: f.avgRawScore,
                  grade5: f.grade5,
                  grade9: f.grade9,
                  status: f.status,
                  subjects: f.subjects
                }))
              }
            : null;

        if (!payload) {
          setAiLoading(false);
          return;
        }

        const response = await fetch('/api/ai-diagnosis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.diagnosis) {
          throw new Error(data?.error || 'AI 심층 진단을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }

        setAiDiagnosis(data.diagnosis as AiDiagnosisReport);
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'AI 심층 진단 서버와 통신할 수 없습니다. 잠시 후 다시 시도해 주세요.';
        setAiError(message);
        setAiDiagnosis(null);
      } finally {
        setAiLoading(false);
      }
    },
    []
  );

  // 학교급(중학생/고등학생) 변경 시 성적 입력표 형식 동기화
  const handleProfileChange = (newProfile: StudentProfile) => {
    if (newProfile.schoolLevel !== profile.schoolLevel) {
      if (newProfile.schoolLevel === 'middle') {
        setGrades(createEmptyMiddleGrades());
      } else {
        setGrades(createEmptyHighGrades());
      }
      setMiddlePrediction(null);
      setHighPrediction(null);
      setAiDiagnosis(null);
      setAiError(null);
    }
    setProfile(newProfile);
    setValidationError(null);
  };

  // '내신 등급 예측' 실행
  const handleRunPrediction = () => {
    // 입력된 과목이 1개라도 있는지 유효성 검사
    const enteredSubjects = Object.values(grades)
      .flat()
      .filter((g) => g.rawScore !== '' && g.rawScore !== null && !isNaN(Number(g.rawScore)));

    if (enteredSubjects.length === 0) {
      setValidationError('성적 정보를 최소 1개 과목 이상 입력해 주세요. 학생이 보유한 성적만으로 정밀 예측이 진행됩니다.');
      return;
    }

    setValidationError(null);
    setIsAnalyzing(true);
    setAiDiagnosis(null);
    setAiError(null);

    setTimeout(() => {
      if (profile.schoolLevel === 'middle') {
        const result = calculateMiddleSchoolPrediction(profile, grades);
        setMiddlePrediction(result);
        setHighPrediction(null);
        setIsAnalyzing(false);
        setCurrentView('report');
        void requestAiDiagnosis(profile, result, null);
      } else {
        const result = calculateHighSchoolPrediction(profile, grades);
        setHighPrediction(result);
        setMiddlePrediction(null);
        setIsAnalyzing(false);
        setCurrentView('report');
        void requestAiDiagnosis(profile, null, result);
      }
    }, 350);
  };

  // 입력된 유효 과목 수 카운트
  const validSubjectsCount = Object.values(grades)
    .flat()
    .filter((g) => g.rawScore !== '' && g.rawScore !== null && !isNaN(Number(g.rawScore))).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased">
      {/* 글로벌 상단 헤더 */}
      <Header
        onLoadPreset={() => {}}
        activeLevel={profile.schoolLevel}
        hasReport={!!(middlePrediction || highPrediction)}
        onViewReport={() => setCurrentView('report')}
      />

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {currentView === 'report' ? (
          <ReportContainer
            profile={profile}
            middlePrediction={middlePrediction || undefined}
            highPrediction={highPrediction || undefined}
            aiDiagnosis={aiDiagnosis}
            aiLoading={aiLoading}
            aiError={aiError}
            onRetryAi={() => void requestAiDiagnosis(profile, middlePrediction, highPrediction)}
            onBackToInput={() => setCurrentView('input')}
          />
        ) : (
          <div className="space-y-8">
            {/* 상단 인트로 히어로 배너 */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-9 text-white shadow-xl relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
              
              <div className="relative z-10 max-w-3xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-indigo-200 text-xs font-semibold backdrop-blur-sm border border-white/10 mb-4">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  생디 학생부관리 입시컨설팅 AI 플랫폼
                </div>
                
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white mb-3">
                  내신 등급 정밀 예측 프로그램
                </h1>
                
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed font-light mb-6">
                  학생이 현재 보유하고 있는 원점수, 평균, 성취도별 분포비율(A~E) 데이터를 바탕으로
                  시험 출제 난이도(A% 거품도)를 분석하고, 목표 고교 및 대학교 합격 가능성을 정밀 예측합니다.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">중학생 분석</span>
                    <span className="font-bold text-white">5등급제·9등급제 예측</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">비평준화 고교</span>
                    <span className="font-bold text-white">학력군 수준별 보정</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">지필 난이도 진단</span>
                    <span className="font-bold text-white">A% 내신 거품도 판정</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">고등학생 분석</span>
                    <span className="font-bold text-white">수시 교과 70% 컷 비교</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 1단계: 학생 기본 정보 입력 (중학생/고등학생, 희망 진로, 3개 목표 학교 직접 입력) */}
            <StudentInfoForm
              profile={profile}
              onChange={handleProfileChange}
            />

            {/* 2단계: 현재 성적 정보 입력표 (비어있는 초기 상태, 중학생은 5과목 국수영사과) */}
            <GradeInputTable
              schoolLevel={profile.schoolLevel}
              grades={grades}
              onChange={setGrades}
            />

            {/* 유효성 경고 알림 */}
            {validationError && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-800 text-sm animate-shake">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <span className="font-semibold">{validationError}</span>
              </div>
            )}

            {/* 3단계: 내신 등급 예측 실행 버튼 */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-200 text-center space-y-4">
              <div className="max-w-md mx-auto">
                <h3 className="text-lg font-bold text-slate-900 mb-1">
                  입력된 성적 정보로 등급 예측을 진행하시겠습니까?
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  현재 입력된 성적 과목: <strong className="text-indigo-600 font-bold">{validSubjectsCount}개</strong>
                  {validSubjectsCount === 0 && ' (성적 정보를 1개 이상 입력해주세요)'}
                </p>
                
                <button
                  type="button"
                  onClick={handleRunPrediction}
                  disabled={isAnalyzing}
                  className="w-full sm:w-auto min-w-[260px] py-4 px-8 rounded-xl font-bold text-base bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20 hover:shadow-indigo-600/30 transition-all flex items-center justify-center gap-2.5 mx-auto cursor-pointer disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>생디 AI 정밀 분석 중...</span>
                    </>
                  ) : (
                    <>
                      <Calculator className="w-5 h-5" />
                      <span>내신 등급 예측 리포트 확인하기</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 하단 푸터 */}
      <footer className="no-print mt-12 bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span>© 2026 생디 (SaengDi) 학생부관리 입시컨설팅 AI 플랫폼.</span>
            <span className="text-slate-300">|</span>
            <span>공식 웹사이트:</span>
            <a
              href="https://www.sangdi.net"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:text-indigo-800 font-bold underline"
            >
              www.sangdi.net
            </a>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span>2028 대입 개편 5등급제 완벽 호환</span>
            <span>·</span>
            <span>중등 성취도 A% 거품 분석 모델 탑재</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
