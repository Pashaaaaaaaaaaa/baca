export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL?.trim() || 'https://baca.stei.fun';
const normalizedBaseUrl = configuredBaseUrl.replace(/\/+$/, '');

function validateBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('EXPO_PUBLIC_API_URL harus berupa URL yang valid.');
  }
  const isLocalHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '10.0.2.2'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('URL API harus memakai HTTPS; HTTP hanya diizinkan untuk localhost atau emulator lokal.');
  }
  return `${value}${value.endsWith('/api') ? '' : '/api'}`;
}

export const API_BASE_URL = validateBaseUrl(normalizedBaseUrl);

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export type AuthTokenResponse = { accessToken: string; tokenType: 'Bearer'; expiresIn: number };
export type ParentProfile = { id: string; name: string; email: string };
export type ChildProfile = { id: string; name: string; age: number; level: number; stars: number };
export type ChildList = { items: ChildProfile[]; count: number };
export type Lesson = { childId: string; level: number; module: string; lesson: string; targetWords: string[] };
export type Story = { id: string; level: number; tema: string; title: string; words: number; text: string };
export type LibraryResult = { count: number; nextCursor: string | null; stories: Story[] };
export type QuizQuestion = {
  questionId: string;
  childId: string;
  difficulty: number;
  prompt: string;
  options: { id: string; text: string }[];
};
export type QuizAnswerResult = {
  childId: string;
  recorded: boolean;
  correct: boolean;
  nextDifficulty: number;
  recommendation: string;
};
export type ReadingResult = { childId: string; storyId: string; accuracyPercent: number; recordedAt: string };
export type ChildProgress = {
  childId: string;
  streakDays: number;
  stars: number;
  masteredWords: number;
  weakLetters: string[];
  badges: string[];
};

export type ChildFeedMode = 'ok' | 'empty' | 'error' | 'slow';
export type FeedSourceStatus = { degraded: boolean; httpStatus: number | null; errorCode?: string };
export type BacaFeedSourceStatus = {
  degraded: boolean;
  endpoints: {
    nextPath: FeedSourceStatus;
    library: FeedSourceStatus;
    progress: FeedSourceStatus;
  };
};
export type CompositeChildFeed = {
  childId: string;
  mode: ChildFeedMode;
  degraded: boolean;
  data: {
    nextPath: Lesson | null;
    libraryStories: Story[];
    progress: ChildProgress | null;
    partnerStories: { id: string; title: string; theme?: string; level?: number; isMock?: boolean }[];
    recommendations: { id: string; title: string; reason?: string; isMock?: boolean }[];
  };
  sourceStatus: {
    baca: BacaFeedSourceStatus;
    partnerA: FeedSourceStatus;
    partnerB: FeedSourceStatus;
  };
};

const configuredIntegrationBase = process.env.EXPO_PUBLIC_INTEGRATION_API_URL?.trim() || 'http://127.0.0.1:8100';
const normalizedIntegrationBase = configuredIntegrationBase.replace(/\/+$/, '');
const integrationUrl = new URL(normalizedIntegrationBase);
const isLocalIntegrationHttp = integrationUrl.protocol === 'http:' &&
  ['localhost', '127.0.0.1', '10.0.2.2'].includes(integrationUrl.hostname);
if (integrationUrl.protocol !== 'https:' && !isLocalIntegrationHttp) {
  throw new Error('EXPO_PUBLIC_INTEGRATION_API_URL harus memakai HTTPS atau host lokal yang diizinkan.');
}
export const INTEGRATION_API_BASE_URL = normalizedIntegrationBase;

async function request<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  if (authenticated) {
    if (!accessToken) throw new ApiError('Sesi belum aktif. Silakan masuk kembali.', 401, 'UNAUTHORIZED');
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke layanan Baca. Periksa koneksi lalu coba lagi.', 0, 'NETWORK_ERROR');
  }

  const payload = await response.json().catch(() => null) as {
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok) {
    const code = payload?.error?.code;
    const message = response.status === 429
      ? 'Permintaan terlalu sering. Tunggu sebentar lalu coba lagi.'
      : response.status === 401
        ? 'Sesi berakhir atau data masuk tidak cocok. Silakan masuk kembali.'
        : payload?.error?.message ?? 'Layanan sedang mengalami kendala. Coba lagi nanti.';
    throw new ApiError(message, response.status, code);
  }
  return payload as T;
}

export const api = {
  register: (body: { name: string; email: string; password: string }) =>
    request<ParentProfile>('/auth/register', { method: 'POST', body: JSON.stringify(body) }, false),

  login: (body: { email: string; password: string }) =>
    request<AuthTokenResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }, false),

  listChildren: () => request<ChildList>('/children'),

  createChild: (body: { name: string; age: number; pin: string }) =>
    request<ChildProfile>('/children', { method: 'POST', body: JSON.stringify(body) }),

  getNextLesson: (childId: string) =>
    request<Lesson>(`/path/${encodeURIComponent(childId)}/next`),

  getLibrary: (options: { level?: number; tema?: string; limit?: number; cursor?: string } = {}) => {
    const query = new URLSearchParams();
    if (options.level !== undefined) query.set('level', String(options.level));
    if (options.tema) query.set('tema', options.tema);
    if (options.limit !== undefined) query.set('limit', String(options.limit));
    if (options.cursor) query.set('cursor', options.cursor);
    const queryString = query.toString();
    const suffix = queryString ? `?${queryString}` : '';
    return request<LibraryResult>(`/library${suffix}`);
  },

  getNextQuiz: (childId: string, difficulty = 1) => {
    const query = new URLSearchParams({ childId, difficulty: String(difficulty) });
    return request<QuizQuestion>(`/quiz/next?${query.toString()}`);
  },

  submitQuizAnswer: (body: { childId: string; questionId: string; selectedOptionId: string; letterFocus?: string }) =>
    request<QuizAnswerResult>('/quiz/answer', { method: 'POST', body: JSON.stringify(body) }),

  recordReading: (body: { childId: string; storyId: string; spokenText: string }) =>
    request<ReadingResult>('/practice/reading', { method: 'POST', body: JSON.stringify(body) }),

  getProgress: (childId: string) =>
    request<ChildProgress>(`/progress/${encodeURIComponent(childId)}`),

  getCompositeChildFeed: async (childId: string, mode: ChildFeedMode, token?: string | null) => {
    const query = new URLSearchParams({ childId, mode });
    const headers = new Headers({ Accept: 'application/json' });
    if (token) headers.set('Authorization', `Bearer ${token}`);

    let response: Response;
    try {
      response = await fetch(`${INTEGRATION_API_BASE_URL}/api/composite/child-feed?${query.toString()}`, { headers });
    } catch {
      throw new ApiError('Layanan integrasi lokal tidak dapat dijangkau. Pastikan integration-service berjalan.', 0, 'NETWORK_ERROR');
    }

    const payload = await response.json().catch(() => null) as { error?: string | { code?: string; message?: string } } | null;
    if (!response.ok) {
      const errorCode = typeof payload?.error === 'string' ? payload.error : payload?.error?.code;
      const message = typeof payload?.error === 'object' && payload.error?.message
        ? payload.error.message
        : response.status === 429
          ? 'Layanan integrasi membatasi permintaan. Coba lagi sebentar.'
          : 'Feed gabungan belum dapat dimuat.';
      throw new ApiError(message, response.status, errorCode);
    }
    return payload as CompositeChildFeed;
  },
};
