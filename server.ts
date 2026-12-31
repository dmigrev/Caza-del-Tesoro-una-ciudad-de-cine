import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase projectId for ID-token verification only (no IAM required).
function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
    const id = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    if (!id || id === 'remixed-project-id') return null;
    return id;
  } catch {
    return null;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

const ADMIN_EMAIL = 'diegomiguelrevilla@gmail.com';
const DAILY_AI_LIMIT = 2;
const QUOTA_TIMEZONE = 'Europe/Madrid';
const QUOTA_FILE_PATH = path.resolve(__dirname, '.ai-usage-quota.json');

interface DailyQuotaInfo {
  limit: number | null;
  used: number;
  remaining: number | null;
  unlimited: boolean;
  isAdmin: boolean;
  dateKey: string;
  timeZone: string;
}

interface VerifiedTeacher {
  uid: string;
  isAdmin: boolean;
}

type QuotaStore = Record<string, Record<string, number>>;

function getSpainDateKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: QUOTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

let quotaStore: QuotaStore = (() => {
  try {
    if (!fs.existsSync(QUOTA_FILE_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE_PATH, 'utf8')) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as QuotaStore;
  } catch {
    return {};
  }
})();

function persistQuotaStore(todayKey: string): void {
  // Keep only today's bucket so the file stays tiny over time.
  const pruned: QuotaStore = {};
  if (quotaStore[todayKey]) {
    pruned[todayKey] = quotaStore[todayKey];
  }
  quotaStore = pruned;

  try {
    fs.writeFileSync(QUOTA_FILE_PATH, JSON.stringify(quotaStore), 'utf8');
  } catch {
    // Non-fatal fallback: keep counter in memory if filesystem is read-only.
  }
}

function getDailyQuota(teacher: VerifiedTeacher): DailyQuotaInfo {
  const dateKey = getSpainDateKey();
  if (teacher.isAdmin) {
    return {
      limit: null,
      used: 0,
      remaining: null,
      unlimited: true,
      isAdmin: true,
      dateKey,
      timeZone: QUOTA_TIMEZONE,
    };
  }
  const used = Math.max(0, Number(quotaStore[dateKey]?.[teacher.uid] ?? 0));
  return {
    limit: DAILY_AI_LIMIT,
    used,
    remaining: Math.max(0, DAILY_AI_LIMIT - used),
    unlimited: false,
    isAdmin: false,
    dateKey,
    timeZone: QUOTA_TIMEZONE,
  };
}

function consumeDailyQuota(teacher: VerifiedTeacher): DailyQuotaInfo {
  if (teacher.isAdmin) {
    return getDailyQuota(teacher);
  }
  const dateKey = getSpainDateKey();
  const dayBucket = { ...(quotaStore[dateKey] ?? {}) };
  dayBucket[teacher.uid] = Math.max(0, Number(dayBucket[teacher.uid] ?? 0)) + 1;
  quotaStore = { ...quotaStore, [dateKey]: dayBucket };
  persistQuotaStore(dateKey);
  return getDailyQuota(teacher);
}

// Shared server-side Gemini client (API key stays strictly on the server).
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY_MISSING');
    err.name = 'GeminiConfigError';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Limits mirrored verbatim from firebase-blueprint.json / src/types.ts
const LIMITS = {
  HUNT_TITLE_MAX: 120,
  HUNT_DESC_MAX: 1000,
  CITY_NAME_MAX: 80,
  STAGE_TITLE_MAX: 120,
  STAGE_CLUE_MAX: 2000,
  STAGE_HINT_MAX: 600,
  PHOTO_PROMPT_MAX: 500,
  MCQ_QUESTION_MAX: 800,
  MCQ_EXPLANATION_MAX: 600,
  MCQ_OPTION_MAX: 180,
  MCQ_OPTIONS_MAX: 5,
} as const;

type StageTaskType = 'checkin' | 'mcq' | 'photo' | 'mcq_and_photo';
type TaskPreference = 'mixed' | StageTaskType;

interface GenerateHuntRequest {
  city?: unknown;
  area?: unknown;
  stageCount?: unknown;
  gradeLevel?: unknown;
  subject?: unknown;
  theme?: unknown;
  duration?: unknown;
  taskPreference?: unknown;
  tone?: unknown;
  allowManualCheckIn?: unknown;
  instructions?: unknown;
}

interface GeneratedStage {
  title: string;
  clue: string;
  hint: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  points: number;
  taskType: StageTaskType;
  photoPrompt: string;
  mcqQuestion: string;
  mcqOptions: string[];
  mcqCorrectIndex: number;
  mcqExplanation: string;
}

interface GeneratedHuntResponse {
  title: string;
  description: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn: boolean;
  stages: GeneratedStage[];
}

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, max);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidTaskType(v: unknown): v is StageTaskType {
  return v === 'checkin' || v === 'mcq' || v === 'photo' || v === 'mcq_and_photo';
}

function isValidTaskPreference(v: unknown): v is TaskPreference {
  return v === 'mixed' || isValidTaskType(v);
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number } | null)?.status;
  if (typeof status === 'number' && status >= 500 && status < 600) return true;
  return /ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE|DEADLINE_EXCEEDED/i.test(msg);
}

const HUNT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Título atractivo y claro de la caza del tesoro en español (máx. 100 caracteres).',
    },
    description: {
      type: 'string',
      description: 'Presentación narrativa breve dirigida al alumnado explicando su misión (máx. 600 caracteres).',
    },
    cityName: {
      type: 'string',
      description: 'Nombre oficial de la ciudad o localidad donde se desarrolla la ruta.',
    },
    stages: {
      type: 'array',
      description: 'Lista ordenada de paradas reales y caminables en la ciudad indicada.',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Nombre real del lugar o monumento de la etapa (sin numeración).',
          },
          clue: {
            type: 'string',
            description: 'Pista narrativa y didáctica para orientar al alumnado hacia el lugar sin perder la motivación.',
          },
          hint: {
            type: 'string',
            description: 'Ayuda breve opcional para quienes se atasquen buscando la parada.',
          },
          lat: {
            type: 'number',
            description: 'Latitud real en grados decimales del lugar (rango -90 a 90).',
          },
          lng: {
            type: 'number',
            description: 'Longitud real en grados decimales del lugar (rango -180 a 180).',
          },
          radiusMeters: {
            type: 'integer',
            description: 'Radio de geocerca recomendado en metros (entre 30 y 100).',
          },
          points: {
            type: 'integer',
            description: 'Puntuación de la etapa (entre 50 y 200).',
          },
          taskType: {
            type: 'string',
            enum: ['checkin', 'mcq', 'photo', 'mcq_and_photo'],
            description: 'Tipo de prueba en la parada.',
          },
          photoPrompt: {
            type: 'string',
            description: 'Instrucción clara de la fotografía a realizar (cadena vacía si taskType es checkin o mcq).',
          },
          mcqQuestion: {
            type: 'string',
            description: 'Pregunta de opción múltiple adaptada al curso (cadena vacía si no hay test).',
          },
          mcqOptions: {
            type: 'array',
            items: { type: 'string' },
            description: '4 opciones de respuesta claras y plausibles (array vacío si no hay test).',
          },
          mcqCorrectIndex: {
            type: 'integer',
            description: 'Índice (0 a 3) de la opción correcta, o -1 si no hay pregunta tipo test.',
          },
          mcqExplanation: {
            type: 'string',
            description: 'Explicación didáctica breve tras responder el test (cadena vacía si no hay test).',
          },
        },
        required: [
          'title',
          'clue',
          'hint',
          'lat',
          'lng',
          'radiusMeters',
          'points',
          'taskType',
          'photoPrompt',
          'mcqQuestion',
          'mcqOptions',
          'mcqCorrectIndex',
          'mcqExplanation',
        ],
      },
    },
  },
  required: ['title', 'description', 'cityName', 'stages'],
};

async function createInteractionWithRetry(
  ai: GoogleGenAI,
  model: 'gemini-helium' | 'gemini-3.5-flash-lite',
  systemInstruction: string,
  prompt: string
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await ai.interactions.create({
        model,
        store: false,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: {
          thinking_level: 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: HUNT_RESPONSE_SCHEMA,
        },
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && isTransientError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function sanitizeGeneratedHunt(
  raw: unknown,
  fallbackCity: string,
  expectedStages: number,
  taskPreference: TaskPreference,
  allowManualCheckIn: boolean
): GeneratedHuntResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('INVALID_MODEL_JSON');
  }
  const obj = raw as Record<string, unknown>;
  const rawStages = Array.isArray(obj.stages) ? obj.stages : [];
  if (rawStages.length === 0) {
    throw new Error('EMPTY_MODEL_STAGES');
  }

  const stages: GeneratedStage[] = rawStages.slice(0, Math.min(12, Math.max(expectedStages, 1))).map((item, idx) => {
    const s = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    let taskType: StageTaskType = isValidTaskType(s.taskType) ? s.taskType : 'mcq';
    if (taskPreference !== 'mixed') {
      taskType = taskPreference;
    }

    const hasMcq = taskType === 'mcq' || taskType === 'mcq_and_photo';
    const hasPhoto = taskType === 'photo' || taskType === 'mcq_and_photo';

    const rawOptions = Array.isArray(s.mcqOptions)
      ? s.mcqOptions
          .map((o) => clampString(o, LIMITS.MCQ_OPTION_MAX))
          .filter(Boolean)
          .slice(0, LIMITS.MCQ_OPTIONS_MAX)
      : [];

    let mcqOptions: string[] = [];
    let mcqCorrectIndex = -1;
    let mcqQuestion = '';
    let mcqExplanation = '';

    if (hasMcq) {
      mcqQuestion = clampString(s.mcqQuestion, LIMITS.MCQ_QUESTION_MAX, '¿Qué destaca en este lugar?');
      if (rawOptions.length >= 2) {
        mcqOptions = rawOptions;
        mcqCorrectIndex = Math.round(clampNumber(s.mcqCorrectIndex, 0, mcqOptions.length - 1, 0));
      } else {
        // If model failed to supply valid options on a photo+mcq combo, fall back to photo/checkin safely.
        taskType = hasPhoto ? 'photo' : 'checkin';
        mcqQuestion = '';
      }
      if (mcqOptions.length >= 2) {
        mcqExplanation = clampString(s.mcqExplanation, LIMITS.MCQ_EXPLANATION_MAX);
      }
    }

    const photoPrompt =
      taskType === 'photo' || taskType === 'mcq_and_photo'
        ? clampString(
            s.photoPrompt,
            LIMITS.PHOTO_PROMPT_MAX,
            'Haz una fotografía clara que muestre el elemento principal de esta parada.'
          )
        : '';

    const lat = clampNumber(s.lat, -90, 90, 41.6523);
    const lng = clampNumber(s.lng, -180, 180, -4.7245);

    return {
      title: clampString(s.title, LIMITS.STAGE_TITLE_MAX, `Parada ${idx + 1}`),
      clue: clampString(s.clue, LIMITS.STAGE_CLUE_MAX, `Dirígete a la parada ${idx + 1}.`),
      hint: clampString(s.hint, LIMITS.STAGE_HINT_MAX),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      radiusMeters: Math.round(clampNumber(s.radiusMeters, 20, 300, 45)),
      points: Math.round(clampNumber(s.points, 10, 500, 100)),
      taskType,
      photoPrompt,
      mcqQuestion,
      mcqOptions,
      mcqCorrectIndex,
      mcqExplanation,
    };
  });

  const centerLat = Number(
    (stages.reduce((acc, st) => acc + st.lat, 0) / stages.length).toFixed(6)
  );
  const centerLng = Number(
    (stages.reduce((acc, st) => acc + st.lng, 0) / stages.length).toFixed(6)
  );

  return {
    title: clampString(obj.title, LIMITS.HUNT_TITLE_MAX, `Ruta por ${fallbackCity}`),
    description: clampString(
      obj.description,
      LIMITS.HUNT_DESC_MAX,
      `Caza del tesoro educativa por ${fallbackCity}.`
    ),
    cityName: clampString(obj.cityName, LIMITS.CITY_NAME_MAX, fallbackCity),
    centerLat,
    centerLng,
    allowManualCheckIn,
    stages,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  async function verifyTeacher(
    req: express.Request,
    res: express.Response
  ): Promise<VerifiedTeacher | null> {
    if (!adminApp) {
      res.status(503).json({
        error: 'No se pudo verificar la autenticación del servidor. Revisa la configuración de Firebase.',
      });
      return null;
    }

    const authHeader = req.headers.authorization ?? '';
    const tokenMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (!tokenMatch) {
      res.status(401).json({
        error: 'Inicia sesión con tu cuenta docente para usar la generación con inteligencia artificial.',
      });
      return null;
    }

    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(tokenMatch[1].trim());
      if (decoded.email_verified !== true) {
        res.status(403).json({
          error: 'Tu cuenta docente necesita tener el correo verificado.',
        });
        return null;
      }
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      return {
        uid: decoded.uid,
        isAdmin: email === ADMIN_EMAIL,
      };
    } catch {
      res.status(401).json({
        error: 'La sesión docente ha caducado o no es válida. Vuelve a iniciar sesión e inténtalo de nuevo.',
      });
      return null;
    }
  }

  app.get('/api/ai/quota', async (req, res) => {
    const teacher = await verifyTeacher(req, res);
    if (!teacher) return;
    res.json({ quota: getDailyQuota(teacher) });
  });

  app.post('/api/ai/generate-hunt', async (req, res) => {
    // 1. Verify authenticated teacher ID token (needs no IAM)
    const teacher = await verifyTeacher(req, res);
    if (!teacher) return;

    // 2. Enforce 2 uses per calendar day in Spain (Europe/Madrid) for non-admin teachers
    const currentQuota = getDailyQuota(teacher);
    if (!teacher.isAdmin && (currentQuota.remaining ?? 0) <= 0) {
      res.status(429).json({
        code: 'DAILY_LIMIT_REACHED',
        error:
          'Has agotado tus 2 generaciones con IA de hoy (día natural en España). El contador se reinicia a las 00:00 h. Mientras tanto, puedes copiar el JSON o el prompt para generarla con tu propia cuenta de IA.',
        quota: currentQuota,
      });
      return;
    }

    // 2. Validate & sanitize request inputs
    const body = (req.body ?? {}) as GenerateHuntRequest;
    const city = clampString(body.city, 80);
    if (city.length < 2) {
      res.status(400).json({ error: 'Indica la ciudad o localidad donde se realizará la caza.' });
      return;
    }

    const stageCount = Math.round(clampNumber(body.stageCount, 2, 12, 5));
    const area = clampString(body.area, 120);
    const gradeLevel = clampString(body.gradeLevel, 80, 'Educación Secundaria (ESO)');
    const subject = clampString(body.subject, 100, 'Historia y patrimonio');
    const theme = clampString(body.theme, 160);
    const duration = clampString(body.duration, 60, '60 minutos');
    const taskPreference: TaskPreference = isValidTaskPreference(body.taskPreference)
      ? body.taskPreference
      : 'mixed';
    const tone = clampString(body.tone, 80, 'Didáctico y motivador');
    const allowManualCheckIn = typeof body.allowManualCheckIn === 'boolean' ? body.allowManualCheckIn : true;
    const instructions = clampString(body.instructions, 1500);

    const taskRuleMap: Record<TaskPreference, string> = {
      mixed: 'Combina de forma equilibrada etapas "mcq", "photo", "mcq_and_photo" y como máximo una etapa "checkin".',
      checkin: 'Todas las etapas deben tener taskType "checkin".',
      mcq: 'Todas las etapas deben tener taskType "mcq" con 4 opciones plausibles.',
      photo: 'Todas las etapas deben tener taskType "photo" con una consigna fotográfica observable en el lugar.',
      mcq_and_photo: 'Todas las etapas deben tener taskType "mcq_and_photo" con pregunta tipo test de 4 opciones y reto fotográfico.',
    };

    const systemInstruction = [
      'Eres un especialista en diseño de cazas del tesoro educativas geolocalizadas en español de España (castellano).',
      'Diseña siempre rutas reales, coherentes, seguras y caminables en exteriores usando únicamente lugares públicos, plazas, monumentos o edificios emblemáticos reales de la ciudad solicitada.',
      'Proporciona coordenadas decimales (lat, lng) lo más precisas posibles para cada lugar real.',
      'Redacta pistas atractivas, rigurosas y adaptadas exactamente al nivel educativo y materia del alumnado, sin desvelar directamente la respuesta de la pregunta en la pista.',
      'Asegúrate de que las preguntas tipo test tengan 4 opciones verosímiles y un índice correcto exacto (0..3), y que los retos fotográficos puedan realizarse en grupo desde la vía pública sin poner en riesgo a nadie.',
      'Respeta estrictamente las instrucciones adicionales del docente y responde solo con el JSON válido pedido en el esquema.',
    ].join(' ');

    const promptLines = [
      `Diseña una caza del tesoro geolocalizada en español con los siguientes parámetros:`,
      `- Ciudad / localidad: ${city}`,
      area ? `- Zona o barrio preferente: ${area}` : null,
      `- Número exacto de etapas: ${stageCount}`,
      `- Curso / nivel educativo: ${gradeLevel}`,
      `- Materia o enfoque curricular: ${subject}`,
      theme ? `- Temática o título orientativo: ${theme}` : null,
      `- Duración aproximada de la actividad: ${duration}`,
      `- Tono narrativo: ${tone}`,
      `- Tipo de pruebas: ${taskRuleMap[taskPreference]}`,
      instructions ? `\nInstrucciones adicionales del profesor:\n${instructions}` : null,
      `\nOrdena las ${stageCount} paradas formando un recorrido lógico a pie (sin saltos innecesarios). Para los campos "title" de cada etapa usa únicamente el nombre del lugar sin número delante.`,
    ].filter(Boolean);

    try {
      const ai = getGeminiClient();
      const selectedModel = teacher.isAdmin ? 'gemini-helium' : 'gemini-3.5-flash-lite';
      const interaction = await createInteractionWithRetry(
        ai,
        selectedModel,
        systemInstruction,
        promptLines.join('\n')
      );
      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({
          error: 'El servicio de IA devolvió una respuesta vacía. Inténtalo de nuevo.',
        });
        return;
      }

      const parsed = JSON.parse(jsonText) as unknown;
      const hunt = sanitizeGeneratedHunt(parsed, city, stageCount, taskPreference, allowManualCheckIn);
      const updatedQuota = consumeDailyQuota(teacher);
      res.json({ hunt, quota: updatedQuota });
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[AI Generate Hunt Error]', status ?? '', msg);

      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error: 'Falta la clave de API de Gemini en el servidor (Settings > Secrets).',
        });
        return;
      }
      if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
        res.status(403).json({
          error: 'No se pudo validar la clave de Gemini API. Compruébala en el panel Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
        res.status(429).json({
          error: 'Se ha alcanzado temporalmente el límite de uso de la IA. Espera unos instantes o revisa tu plan en Settings > Secrets.',
        });
        return;
      }
      if (msg === 'INVALID_MODEL_JSON' || msg === 'EMPTY_MODEL_STAGES' || err instanceof SyntaxError) {
        res.status(502).json({
          error: 'La IA no generó un formato válido esta vez. Prueba de nuevo.',
        });
        return;
      }

      res.status(502).json({
        error: 'No se pudo generar la caza con IA en este momento. Inténtalo de nuevo en unos segundos.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  // Serve Android Digital Asset Links explicitly as JSON in both dev and production
  // (express.static ignores dotfiles like .well-known by default).
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const prodPath = path.resolve(__dirname, 'dist', '.well-known', 'assetlinks.json');
    const devPath = path.resolve(__dirname, 'public', '.well-known', 'assetlinks.json');
    const targetPath = isProd && fs.existsSync(prodPath) ? prodPath : devPath;
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'assetlinks.json no encontrado.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(targetPath);
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // HMR WebSockets are disabled behind the preview proxy. Provide a lightweight
    // /@vite/client shim that preserves CSS injection and module helpers without
    // opening failing WebSocket connections.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const [pathPart, hashPart] = url.split('#');
  const sep = pathPart.includes('?') ? '&' : '?';
  return pathPart + sep + queryToInject + (hashPart ? '#' + hashPart : '');
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
