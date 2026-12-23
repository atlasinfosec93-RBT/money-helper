import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type TransactionType,
} from '../types/finance';
import { inferTransactionMeta } from './smartSuggestions';

export interface ParsedReceiptOrVoice {
  transcript?: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  notes: string;
  confidence?: 'high' | 'medium' | 'low';
}

function normalizeArabicDigits(input: string): string {
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  return input.replace(/[٠-٩]/g, (ch) => String(eastern.indexOf(ch)));
}

export function parseVoiceExpenseLocally(
  rawTranscript: string,
  todayIso: string
): ParsedReceiptOrVoice {
  const cleaned = normalizeArabicDigits(rawTranscript).trim();
  const amountMatches = cleaned.match(/\d[\d\s,.]{0,12}/g) ?? [];
  let amount = 0;

  for (const rawNum of amountMatches) {
    const digitsOnly = rawNum.replace(/[^\d]/g, '');
    if (!digitsOnly) continue;
    const candidate = Number.parseInt(digitsOnly, 10);
    if (Number.isSafeInteger(candidate) && candidate > 0 && candidate <= 200_000_000) {
      amount = candidate;
      break;
    }
  }

  let title = cleaned
    .replace(/\d[\d\s,.]{0,12}/g, ' ')
    .replace(/\b(dzd|da|dinars?|dinar|دج|دينار|دنانير)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) {
    title = cleaned.slice(0, 60) || 'Expense';
  }

  const inferred = inferTransactionMeta(`${title} ${cleaned}`);
  const type: TransactionType = inferred?.type ?? 'expense';
  const category =
    inferred?.category ?? (type === 'income' ? 'Other Income' : 'Other Expense');

  return {
    transcript: rawTranscript.trim(),
    title: title.slice(0, 80),
    amount,
    type,
    category,
    date: todayIso,
    notes: '',
    confidence: amount > 0 ? 'medium' : 'low',
  };
}

export function sanitizeScannedDraft(
  raw: Record<string, unknown>,
  todayIso: string
): ParsedReceiptOrVoice {
  const type: TransactionType = raw.type === 'income' ? 'income' : 'expense';
  const validCats: readonly string[] =
    type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const rawCat = typeof raw.category === 'string' ? raw.category.trim() : '';
  const category = validCats.includes(rawCat)
    ? rawCat
    : type === 'income'
      ? 'Other Income'
      : 'Other Expense';

  const rawAmt = Number(raw.amount);
  const amount = Number.isFinite(rawAmt) && rawAmt > 0 ? Math.round(rawAmt) : 0;
  const dateStr =
    typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? raw.date
      : todayIso;

  return {
    transcript: typeof raw.transcript === 'string' ? raw.transcript.trim() : undefined,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 80)
        : 'Receipt',
    amount,
    type,
    category,
    date: dateStr,
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 180) : '',
    confidence:
      raw.confidence === 'high' || raw.confidence === 'low' ? raw.confidence : 'medium',
  };
}

export async function compressImageFileToBase64(
  file: File,
  maxDimension = 1280
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Invalid image file.'));
    element.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      base64: dataUrl.split('base64,')[1] ?? dataUrl,
      mimeType: file.type || 'image/jpeg',
      previewUrl: dataUrl,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {
    base64: compressedDataUrl.split('base64,')[1] ?? '',
    mimeType: 'image/jpeg',
    previewUrl: compressedDataUrl,
  };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
  return dataUrl.split('base64,')[1] ?? '';
}
