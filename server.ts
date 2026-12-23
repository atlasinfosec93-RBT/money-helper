import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if ((arg === '--port' || arg === '-p') && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  return Number.isInteger(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolvePort();
const MODEL = 'gemini-3.5-flash-lite';

const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Family & Gifts',
  'Other Income',
] as const;

const EXPENSE_CATEGORIES = [
  'Food & Groceries',
  'Gas & Electricity',
  'Debt & Installments',
  'Utilities & Telecom',
  'Transport & Fuel',
  'Dining & Café',
  'Healthcare',
  'Shopping',
  'Education',
  'Entertainment',
  'Housing & Rent',
  'Other Expense',
] as const;

type AppLanguage = 'en' | 'fr' | 'ar';

interface CompactTransactionInput {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
}

interface CompactBudgetInput {
  category: string;
  limit: number;
  spent: number;
  month: string;
}

interface CompactGoalInput {
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
}

interface LedgerContextPayload {
  currentMonth: string;
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  recentTransactions: CompactTransactionInput[];
  budgets: CompactBudgetInput[];
  goals: CompactGoalInput[];
}

interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseLanguage(raw: unknown): AppLanguage {
  if (raw === 'fr' || raw === 'ar' || raw === 'en') {
    return raw;
  }
  return 'en';
}

function languageName(lang: AppLanguage): string {
  if (lang === 'fr') return 'French';
  if (lang === 'ar') return 'Arabic (Modern Standard Arabic / clear Algerian finance terms)';
  return 'English';
}

function sanitizeLedgerContext(raw: unknown): LedgerContextPayload {
  const today = new Date();
  const defaultMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  if (!raw || typeof raw !== 'object') {
    return {
      currentMonth: defaultMonth,
      totalBalance: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      recentTransactions: [],
      budgets: [],
      goals: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  const currentMonth =
    typeof obj.currentMonth === 'string' && /^\d{4}-\d{2}$/.test(obj.currentMonth)
      ? obj.currentMonth
      : defaultMonth;

  const toFiniteInt = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n) : 0;
  };

  const recentTransactions: CompactTransactionInput[] = Array.isArray(obj.recentTransactions)
    ? obj.recentTransactions
        .slice(0, 40)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          id: typeof item.id === 'string' ? item.id.slice(0, 80) : '',
          title: typeof item.title === 'string' ? item.title.slice(0, 120) : '',
          amount: Math.max(0, toFiniteInt(item.amount)),
          type: (item.type === 'income' ? 'income' : 'expense') as 'income' | 'expense',
          category: typeof item.category === 'string' ? item.category.slice(0, 60) : 'Other Expense',
          date: typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : `${currentMonth}-01`,
        }))
        .filter((t) => t.title.length > 0 && t.amount > 0)
    : [];

  const budgets: CompactBudgetInput[] = Array.isArray(obj.budgets)
    ? obj.budgets
        .slice(0, 20)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          category: typeof item.category === 'string' ? item.category.slice(0, 60) : '',
          limit: Math.max(0, toFiniteInt(item.limit)),
          spent: Math.max(0, toFiniteInt(item.spent)),
          month: typeof item.month === 'string' && /^\d{4}-\d{2}$/.test(item.month) ? item.month : currentMonth,
        }))
        .filter((b) => b.category.length > 0)
    : [];

  const goals: CompactGoalInput[] = Array.isArray(obj.goals)
    ? obj.goals
        .slice(0, 12)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          name: typeof item.name === 'string' ? item.name.slice(0, 100) : '',
          targetAmount: Math.max(0, toFiniteInt(item.targetAmount)),
          currentAmount: Math.max(0, toFiniteInt(item.currentAmount)),
          targetDate: typeof item.targetDate === 'string' ? item.targetDate.slice(0, 20) : '',
        }))
        .filter((g) => g.name.length > 0)
    : [];

  return {
    currentMonth,
    totalBalance: toFiniteInt(obj.totalBalance),
    monthlyIncome: Math.max(0, toFiniteInt(obj.monthlyIncome)),
    monthlyExpenses: Math.max(0, toFiniteInt(obj.monthlyExpenses)),
    recentTransactions,
    budgets,
    goals,
  };
}

function mapGeminiErrorStatus(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; message?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Unable to reach AI service.';
  const status = typeof errObj?.status === 'number' ? errObj.status : 502;

  if (status === 401 || status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please check Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a few seconds and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: rawMessage,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms = 25000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error('AI request timed out. Please try again.') as Error & {
            status?: number;
          };
          err.status = 504;
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function safeParseModelJson(raw: string, fallbackMessage: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid object shape');
    }
    return parsed as Record<string, unknown>;
  } catch {
    const err = new Error(fallbackMessage) as Error & { status?: number };
    err.status = 502;
    throw err;
  }
}

const ORGANIZE_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'Concise 1-2 sentence plain-language summary of what was organized.',
    },
    transactionsToAdd: {
      type: 'array',
      description: 'New income or expense transactions extracted from user notes.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          amount: { type: 'integer' },
          type: { type: 'string', enum: ['income', 'expense'] },
          category: { type: 'string' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          description: { type: 'string' },
        },
        required: ['title', 'amount', 'type', 'category', 'date'],
      },
    },
    recategorizations: {
      type: 'array',
      description: 'Existing transactions from recentTransactions that have a cleaner title or better category.',
      items: {
        type: 'object',
        properties: {
          transactionId: { type: 'string' },
          newCategory: { type: 'string' },
          cleanTitle: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['transactionId', 'newCategory', 'reason'],
      },
    },
    budgetsToSet: {
      type: 'array',
      description: 'Recommended monthly DZD budget limits for expense categories.',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string' },
          limit: { type: 'integer' },
          month: { type: 'string', description: 'YYYY-MM' },
          reason: { type: 'string' },
        },
        required: ['category', 'limit', 'month', 'reason'],
      },
    },
    goalsToAdd: {
      type: 'array',
      description: 'New savings goals requested or clearly implied by the user.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          targetAmount: { type: 'integer' },
          currentAmount: { type: 'integer' },
          targetDate: { type: 'string', description: 'YYYY-MM-DD' },
          reason: { type: 'string' },
        },
        required: ['name', 'targetAmount', 'currentAmount', 'targetDate', 'reason'],
      },
    },
  },
  required: ['summary', 'transactionsToAdd', 'recategorizations', 'budgetsToSet', 'goalsToAdd'],
};

const RECEIPT_SCAN_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short merchant or bill name (e.g., Sonelgaz Gas & Electricity, ADE Water, Idoom Fibre, Supermarket).',
    },
    amount: {
      type: 'integer',
      description: 'Total paid amount in whole integer Algerian Dinars (DZD). Use 0 if unreadable.',
    },
    type: {
      type: 'string',
      enum: ['income', 'expense'],
    },
    category: {
      type: 'string',
      description: 'Exact category key from the allowed list.',
    },
    date: {
      type: 'string',
      description: 'YYYY-MM-DD date from the receipt or today if missing.',
    },
    notes: {
      type: 'string',
      description: 'Optional brief note (e.g., bill period or key items).',
    },
    confidence: {
      type: 'string',
      enum: ['high', 'medium', 'low'],
    },
  },
  required: ['title', 'amount', 'type', 'category', 'date', 'confidence'],
};

const VOICE_PARSE_SCHEMA = {
  type: 'object',
  properties: {
    transcript: {
      type: 'string',
      description: 'Clean transcription or normalized phrase.',
    },
    title: {
      type: 'string',
      description: 'Short clean transaction title.',
    },
    amount: {
      type: 'integer',
      description: 'Positive whole integer amount in DZD.',
    },
    type: {
      type: 'string',
      enum: ['income', 'expense'],
    },
    category: {
      type: 'string',
      description: 'Exact category key from the allowed list.',
    },
    date: {
      type: 'string',
      description: 'YYYY-MM-DD date.',
    },
    notes: {
      type: 'string',
    },
  },
  required: ['transcript', 'title', 'amount', 'type', 'category', 'date'],
};

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
]);

function normalizeCategory(category: unknown, type: 'income' | 'expense'): string {
  const raw = typeof category === 'string' ? category.trim() : '';
  if (type === 'income') {
    return (INCOME_CATEGORIES as readonly string[]).includes(raw) ? raw : 'Other Income';
  }
  return (EXPENSE_CATEGORIES as readonly string[]).includes(raw) ? raw : 'Other Expense';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const mediaJsonParser = express.json({ limit: '8mb' });

  app.post('/api/ai/scan-receipt', mediaJsonParser, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeTypeRaw = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const mimeType = mimeTypeRaw === 'image/jpg' ? 'image/jpeg' : mimeTypeRaw;
    const language = parseLanguage(body.language);

    const base64Data = rawImage.includes('base64,') ? rawImage.split('base64,')[1] ?? '' : rawImage;
    if (!base64Data || base64Data.length < 32) {
      res.status(400).json({ error: 'Please upload or capture a clear photo of your receipt or bill.' });
      return;
    }
    if (base64Data.length > 7_500_000) {
      res.status(400).json({ error: 'Receipt image is too large. Please upload a smaller or clearer crop.' });
      return;
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeTypeRaw)) {
      res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WEBP.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Open Settings > Secrets to set GEMINI_API_KEY.',
      });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const systemInstruction = [
      'You read Algerian receipts and utility bills (Sonelgaz gas/electricity, ADE/SEAAL water, Algérie Télécom / Idoom / Mobilis / Djezzy / Ooredoo, supermarkets, pharmacies, clinics, fuel stations, cafés).',
      `Write the short "title" and "notes" cleanly in ${languageName(language)} (or keep clear brand names like Sonelgaz / ADE / Idoom).`,
      `Expense categories MUST be exact keys from: ${EXPENSE_CATEGORIES.join(', ')}.`,
      `Income categories MUST be exact keys from: ${INCOME_CATEGORIES.join(', ')}.`,
      '- Convert Algerian Dinar values to a single positive integer DZD (for example "2 450,00 DA" -> 2450, "4500 دج" -> 4500). If amounts appear in centimes only when explicitly marked, convert to Dinars; otherwise read the Dinar total directly.',
      `- Today is ${todayIso}. Extract the receipt date as YYYY-MM-DD, or use ${todayIso} if missing.`,
    ].join('\n');

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: base64Data,
            },
            {
              type: 'text',
              text: 'Extract the merchant/bill title, total DZD integer amount, type (usually expense), exact category key, receipt date (YYYY-MM-DD), and brief notes from this photo.',
            },
          ],
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RECEIPT_SCAN_SCHEMA,
          },
          store: false,
        })
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Could not extract receipt fields from this image.' });
        return;
      }
      const parsed = safeParseModelJson(
        rawJson,
        'Could not extract receipt fields cleanly. Please try a clearer photo.'
      );
      const type: 'income' | 'expense' = parsed.type === 'income' ? 'income' : 'expense';
      const amountNum = Number(parsed.amount);
      const amount = Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum) : 0;
      const dateStr =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : todayIso;

      res.json({
        receipt: {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 100) : 'Receipt',
          amount,
          type,
          category: normalizeCategory(parsed.category, type),
          date: dateStr,
          notes: typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 220) : '',
          confidence: parsed.confidence === 'high' || parsed.confidence === 'low' ? parsed.confidence : 'medium',
        },
      });
    } catch (err) {
      const mapped = mapGeminiErrorStatus(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/parse-voice', mediaJsonParser, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const transcriptInput = typeof body.transcript === 'string' ? body.transcript.trim() : '';
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const audioMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase().split(';')[0] : 'audio/webm';
    const language = parseLanguage(body.language);

    const audioData = rawAudio.includes('base64,') ? rawAudio.split('base64,')[1] ?? '' : rawAudio;
    if (!transcriptInput && (!audioData || audioData.length < 32)) {
      res.status(400).json({ error: 'Please speak or record a short expense note first.' });
      return;
    }
    if (audioData.length > 6_500_000) {
      res.status(400).json({ error: 'Voice recording is too long. Keep clips under 30 seconds.' });
      return;
    }
    if (audioData && !ALLOWED_AUDIO_MIME_TYPES.has(audioMime)) {
      res.status(400).json({ error: 'Unsupported audio format.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Open Settings > Secrets to set GEMINI_API_KEY.',
      });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const systemInstruction = [
      'You convert spoken Algerian personal finance entries (Arabic / Darja / French / English) into a single clean DZD transaction.',
      `Write "title" and "notes" clearly in ${languageName(language)}.`,
      `Expense categories MUST match exact keys: ${EXPENSE_CATEGORIES.join(', ')}.`,
      `Income categories MUST match exact keys: ${INCOME_CATEGORIES.join(', ')}.`,
      '- Pay close attention to Algerian Dinar / Centimes phrasing: if someone says "4500 dinar / da / دج", amount is 4500. If someone clearly says "100 alf / مئة ألف" (Algerian centimes meaning 1,000 DZD) or "500 alf / خمسين ألف سنتيم" (5,000 DZD), convert accurately to whole DZD!',
      `- Today is ${todayIso}. Use ${todayIso} unless a relative day like yesterday is stated.`,
    ].join('\n');

    const inputParts: Array<
      | { type: 'audio'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];
    if (audioData) {
      inputParts.push({ type: 'audio', mime_type: audioMime, data: audioData });
    }
    inputParts.push({
      type: 'text',
      text: transcriptInput
        ? `Spoken voice note: "${transcriptInput}". Parse this into title, DZD integer amount, type, category, and date.`
        : 'Transcribe this spoken expense or income note and parse it into title, DZD integer amount, type, category, and date.',
    });

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: inputParts,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: VOICE_PARSE_SCHEMA,
          },
          store: false,
        })
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Could not understand the voice note. Please try again.' });
        return;
      }

      const parsed = safeParseModelJson(
        rawJson,
        'Could not understand the voice note cleanly. Please try again.'
      );
      const type: 'income' | 'expense' = parsed.type === 'income' ? 'income' : 'expense';
      const amountNum = Number(parsed.amount);
      const amount = Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum) : 0;
      const dateStr =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : todayIso;

      res.json({
        voice: {
          transcript: typeof parsed.transcript === 'string' ? parsed.transcript.trim().slice(0, 300) : transcriptInput,
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 100) : 'Voice Entry',
          amount,
          type,
          category: normalizeCategory(parsed.category, type),
          date: dateStr,
          notes: typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 220) : '',
        },
      });
    } catch (err) {
      const mapped = mapGeminiErrorStatus(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/ai/organize', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const mode = body.mode === 'audit' ? 'audit' : 'notes';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const language = parseLanguage(body.language);
    const context = sanitizeLedgerContext(body.context);

    if (mode === 'notes' && notes.length === 0) {
      res.status(400).json({ error: 'Please enter notes, receipts, or pay details to organize.' });
      return;
    }
    if (notes.length > 4000) {
      res.status(400).json({ error: 'Input note is too long (maximum 4,000 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Open Settings > Secrets to set GEMINI_API_KEY.',
      });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const systemInstruction = [
      'You are an expert Algerian personal finance organizer working strictly in whole-integer Algerian Dinars (DZD).',
      `Respond in ${languageName(language)} for the "summary", "reason", and "cleanTitle" fields.`,
      'IMPORTANT CATEGORY RULES:',
      `- Income transactions MUST use one of: ${INCOME_CATEGORIES.join(', ')}`,
      `- Expense transactions and budgets MUST use one of: ${EXPENSE_CATEGORIES.join(', ')}`,
      '- Never invent new category names outside those exact English category keys.',
      '- Default Algerian households have NO rent unless explicitly mentioned; account for "Gas & Electricity" (Sonelgaz) and "Debt & Installments" (facilité / loans) when allocating budgets.',
      '- All amounts must be positive whole integers in DZD (no decimals, no USD). If the user writes "4500 da", "4500 دج", or "4500", amount is 4500.',
      `- Today is ${todayIso} and current month is ${context.currentMonth}. Use ${todayIso} when date is omitted.`,
      '- For recategorizations, ONLY use transactionId values that actually exist in recentTransactions.',
    ].join('\n');

    const prompt =
      mode === 'audit'
        ? [
            'Audit and organize the user’s existing ledger and budgets:',
            JSON.stringify(context),
            '1) Suggest recategorizations ONLY for existing transactions whose category or title clearly needs cleanup.',
            '2) Suggest sensible monthly budgets (budgetsToSet) for key Algerian categories based on their income/spending (without rent unless they already have rent transactions/budgets).',
            '3) Leave transactionsToAdd empty in audit mode unless a recurring obligation is obviously missing.',
          ].join('\n\n')
        : [
            `User note to organize into clean DZD records:\n"""${notes}"""`,
            `Current user ledger context:\n${JSON.stringify(context)}`,
            'Extract all concrete transactions into transactionsToAdd. If the user asks to set budgets or build a monthly plan from a salary, also populate budgetsToSet. If the user states a savings goal, populate goalsToAdd.',
          ].join('\n\n');

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: prompt,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: ORGANIZE_SCHEMA,
          },
          store: false,
        })
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'The AI did not return a structured plan. Please try rephrasing.' });
        return;
      }

      const parsed = safeParseModelJson(
        rawJson,
        'The AI returned an unreadable plan. Please try rephrasing your note.'
      );
      res.json({
        plan: {
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
          transactionsToAdd: Array.isArray(parsed.transactionsToAdd) ? parsed.transactionsToAdd : [],
          recategorizations: Array.isArray(parsed.recategorizations) ? parsed.recategorizations : [],
          budgetsToSet: Array.isArray(parsed.budgetsToSet) ? parsed.budgetsToSet : [],
          goalsToAdd: Array.isArray(parsed.goalsToAdd) ? parsed.goalsToAdd : [],
        },
      });
    } catch (err) {
      const mapped = mapGeminiErrorStatus(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/helper', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const language = parseLanguage(body.language);
    const context = sanitizeLedgerContext(body.context);
    const history: ChatTurnInput[] = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            role: (item.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            text: typeof item.text === 'string' ? item.text.slice(0, 1500) : '',
          }))
          .filter((t) => t.text.length > 0)
      : [];

    if (!message) {
      res.status(400).json({ error: 'Please enter a question for your finance helper.' });
      return;
    }
    if (message.length > 2000) {
      res.status(400).json({ error: 'Question is too long (maximum 2,000 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Open Settings > Secrets to set GEMINI_API_KEY.',
      });
      return;
    }

    const systemInstruction = [
      'You are DZD Finance Helper, a practical, friendly, non-technical personal finance advisor for someone living in Algeria.',
      `Always reply in ${languageName(language)}.`,
      'Ground every number in the user’s actual DZD ledger snapshot below. Never invent fake transactions or fake balances.',
      'If their ledger is currently at 0 DZD, warmly guide them on entering their actual monthly pay or pasting daily expenses into the AI Organizer next to you.',
      'Use realistic Algerian context (Sonelgaz gas & electricity, SEAAL/ADE water, Idoom/Djezzy/Mobilis/Ooredoo telecom, Yassir/Naftal transport, groceries, debt installments/facilité, no rent by default unless present).',
      'Keep answers clear, concise (short paragraphs or plain numbered steps, under 180 words), with integer DZD figures. Use clean plain text without markdown asterisks (** or *).',
      `USER LEDGER SNAPSHOT:\n${JSON.stringify(context)}`,
    ].join('\n\n');

    const inputSteps = [
      ...history.map((turn) =>
        turn.role === 'assistant'
          ? {
              type: 'model_output' as const,
              content: [{ type: 'text' as const, text: turn.text }],
            }
          : {
              type: 'user_input' as const,
              content: [{ type: 'text' as const, text: turn.text }],
            }
      ),
      {
        type: 'user_input' as const,
        content: [{ type: 'text' as const, text: message }],
      },
    ];

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: inputSteps,
          system_instruction: systemInstruction,
          store: false,
        })
      );

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'No response generated. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const mapped = mapGeminiErrorStatus(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = err as { type?: string; status?: number; statusCode?: number };
    const status = errObj?.status ?? errObj?.statusCode;
    if (errObj?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    if (errObj?.type === 'entity.too.large' || status === 413) {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error('API error:', err instanceof Error ? err.message : err);
      res.status(typeof status === 'number' && status >= 400 && status < 600 ? status : 500).json({
        error: 'An unexpected server error occurred. Please try again.',
      });
      return;
    }
    next(err);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && !isDevLifecycle && fs.existsSync(distIndexPath));

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).send('Application build missing. Run npm run build first.');
        return;
      }
      res.sendFile(distIndexPath);
    });
  } else {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DZD Finance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
