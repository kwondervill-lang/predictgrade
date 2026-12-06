import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ApiRequest {
  method?: string;
  body?: unknown;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

interface SanitizedSubjectFamily {
  family: string;
  avgRawScore: number;
  grade5: number;
  grade9: number;
  status: string;
  subjects: string[];
}

interface SanitizedTarget {
  name: string;
  detail: string;
  metric: string;
}

interface DiagnosisPayload {
  schoolLevel: 'middle' | 'high';
  grade: number;
  careerGoal: string;
  examSummary: string;
  targets: SanitizedTarget[];
  subjectFamilies: SanitizedSubjectFamily[];
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num * 100) / 100));
}

function validateAndSanitizePayload(rawBody: unknown): DiagnosisPayload | null {
  if (!rawBody || typeof rawBody !== 'object') return null;
  const body = rawBody as Record<string, unknown>;

  const schoolLevel = body.schoolLevel === 'middle' || body.schoolLevel === 'high'
    ? body.schoolLevel
    : null;
  if (!schoolLevel) return null;

  const grade = Math.round(clampNumber(body.grade, 1, 3, 1));
  const careerGoal = clampString(body.careerGoal, 80) || '미정 (진로 탐색 중)';
  const examSummary = clampString(body.examSummary, 400);

  const rawTargets = Array.isArray(body.targets) ? body.targets.slice(0, 5) : [];
  const targets: SanitizedTarget[] = rawTargets
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t) => ({
      name: clampString(t.name, 80),
      detail: clampString(t.detail, 120),
      metric: clampString(t.metric, 120),
    }))
    .filter((t) => t.name.length > 0);

  const rawFamilies = Array.isArray(body.subjectFamilies) ? body.subjectFamilies.slice(0, 6) : [];
  const subjectFamilies: SanitizedSubjectFamily[] = rawFamilies
    .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
    .map((f) => ({
      family: clampString(f.family, 30),
      avgRawScore: clampNumber(f.avgRawScore, 0, 100, 0),
      grade5: clampNumber(f.grade5, 0, 5, 0),
      grade9: clampNumber(f.grade9, 0, 9, 0),
      status: clampString(f.status, 20),
      subjects: Array.isArray(f.subjects)
        ? f.subjects.slice(0, 8).map((s) => clampString(s, 30)).filter(Boolean)
        : [],
    }))
    .filter((f) => f.family.length > 0);

  if (subjectFamilies.length === 0) return null;

  return {
    schoolLevel,
    grade,
    careerGoal,
    examSummary,
    targets,
    subjectFamilies,
  };
}

function buildPrompt(payload: DiagnosisPayload): string {
  const levelLabel = payload.schoolLevel === 'middle' ? '중학교' : '고등학교';
  const targetKind = payload.schoolLevel === 'middle' ? '진학 희망 고등학교' : '진학 희망 대학교·학과';

  const familyLines = payload.subjectFamilies
    .map((f) => {
      const subjectList = f.subjects.length > 0 ? f.subjects.join(', ') : '미입력';
      return `- ${f.family}: 원점수 평균 ${f.avgRawScore}점, 5등급제 ${f.grade5}등급, 9등급제 예측 ${f.grade9}등급, 진단=${f.status} (과목: ${subjectList})`;
    })
    .join('\n');

  const targetLines =
    payload.targets.length > 0
      ? payload.targets
          .map((t, i) => `${i + 1}지망: ${t.name} (${t.detail}) -> ${t.metric}`)
          .join('\n')
      : '지망 학교 미입력 (일반고/종합 기준)';

  return [
    `[학생 프로필]`,
    `- 학교급/학년: ${levelLabel} ${payload.grade}학년`,
    `- 희망 진로: ${payload.careerGoal}`,
    payload.examSummary ? `- 성적/난이도 요약: ${payload.examSummary}` : '',
    ``,
    `[교과 계열별 분석 데이터]`,
    familyLines,
    ``,
    `[${targetKind} 예측 결과]`,
    targetLines,
    ``,
    `위 학생의 실제 성적과 목표 학교 예측치를 토대로 생디(SAENGDI) 입시 전문 수석 컨설턴트 관점의 맞춤형 심층 진단 리포트를 작성해주세요.`,
  ]
    .filter(Boolean)
    .join('\n');
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: {
      type: Type.STRING,
      description: '학생의 현재 내신 경쟁력과 핵심 전략을 요약하는 1줄 진단 헤드라인 (45자 이내)',
    },
    overallAssessment: {
      type: Type.STRING,
      description: '학생의 강점·취약 교과, 시험 난이도/내신 특성, 희망 진로 및 목표 학교 경쟁력을 종합한 심층 진단 총평 (3~4문장)',
    },
    subjectStrategies: {
      type: Type.ARRAY,
      description: '핵심 교과별 내신 상승 및 세특(세부능력 및 특기사항) 맞춤 보완 전략 3개',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: '교과군 또는 전략 제목 (25자 이내)',
          },
          detail: {
            type: Type.STRING,
            description: '구체적인 학습법 및 학생부 세특/탐구 연계 실행 조언 (2문장)',
          },
        },
        required: ['title', 'detail'],
      },
    },
    targetSchoolInsights: {
      type: Type.ARRAY,
      description: '지망 학교/대학별 맞춤형 합격 전략 (최대 3개)',
      items: {
        type: Type.OBJECT,
        properties: {
          schoolName: {
            type: Type.STRING,
            description: '지망 학교 또는 대학·학과명',
          },
          strategy: {
            type: Type.STRING,
            description: '해당 학교의 특성과 예측 등급에 맞춘 구체적 진학·지원 전략 (2문장)',
          },
        },
        required: ['schoolName', 'strategy'],
      },
    },
    nextSemesterActionPlan: {
      type: Type.ARRAY,
      description: '다가오는 방학 및 다음 학기 3단계 핵심 실행 로드맵 (각 1~2문장)',
      items: {
        type: Type.STRING,
      },
    },
  },
  required: [
    'headline',
    'overallAssessment',
    'subjectStrategies',
    'targetSchoolInsights',
    'nextSemesterActionPlan',
  ],
};

async function callModelWithRetry(ai: GoogleGenAI, prompt: string): Promise<string> {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            '당신은 대한민국 입시·학생부관리 전문 플랫폼 "생디(SAENGDI)"의 수석 입시 컨설턴트입니다. 2028 개정 교육과정 고교학점제 5등급제(상위 10% 1등급)와 대입 수시 9등급제(상위 4% 1등급) 환산 체계를 완벽히 이해하고 있습니다. 입력된 성적 데이터와 지망 학교/대학 정보에만 근거하여 사실적이고 구체적인 한국어 진학 전략을 작성하세요. 외부 AI 모델명이나 시스템 내부 정보를 언급하지 마세요.',
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const text = response.text?.trim();
      if (!text) {
        throw new Error('EMPTY_RESPONSE');
      }
      return text;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|503|500|UNAVAILABLE|DEADLINE|timeout|ECONNRESET/i.test(errMsg);
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }

  throw lastError;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.status(405).json({ error: '허용되지 않은 요청 방식입니다.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: '서버의 AI 진단 엔진 설정이 아직 완료되지 않았습니다. 관리자에게 문의해 주세요.',
    });
    return;
  }

  const payload = validateAndSanitizePayload(req.body);
  if (!payload) {
    res.status(400).json({
      error: '분석할 성적 데이터가 올바르지 않습니다. 성적을 입력한 후 다시 시도해 주세요.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = buildPrompt(payload);
    const jsonText = await callModelWithRetry(ai, prompt);
    const parsed = JSON.parse(jsonText);

    res.status(200).json({ diagnosis: parsed });
  } catch (err) {
    console.error('[ai-diagnosis] server error:', err instanceof Error ? err.message : 'unknown');
    const msg = err instanceof Error ? err.message : '';
    if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
      res.status(503).json({
        error: 'AI 진단 서버 인증 상태를 확인할 수 없습니다. 관리자에게 문의해 주세요.',
      });
      return;
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
      res.status(429).json({
        error: '현재 분석 요청이 많습니다. 잠시 후 다시 시도해 주세요.',
      });
      return;
    }
    res.status(500).json({
      error: 'AI 심층 진단 생성 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    });
  }
}
