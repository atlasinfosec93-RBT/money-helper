import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Mic, Square } from 'lucide-react';
import type { AppLanguage, Transaction, TransactionType } from '../../types/finance';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from '../../types/finance';
import { getCurrencyUnit, parseDZDInput, toISODate } from '../../utils/formatters';
import { t, translateCategory } from '../../utils/i18n';
import {
  blobToBase64,
  compressImageFileToBase64,
  parseVoiceExpenseLocally,
  sanitizeScannedDraft,
} from '../../utils/receiptAndVoice';
import {
  inferTransactionMeta,
  QUICK_TRANSACTION_TEMPLATES,
  type QuickTransactionTemplate,
} from '../../utils/smartSuggestions';
import { Modal } from '../ui/Primitives';

export interface TransactionPreset {
  type?: TransactionType;
  title?: string;
  category?: string;
  amount?: number;
}

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  initialTransaction?: Transaction | null;
  initialPreset?: TransactionPreset | null;
  language?: AppLanguage;
  onSave: (data: {
    id?: string;
    title: string;
    amount: number;
    type: TransactionType;
    category: string;
    date: string;
    description?: string;
  }) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function TransactionModal({
  open,
  onClose,
  initialTransaction,
  initialPreset,
  language = 'en',
  onSave,
}: TransactionModalProps) {
  const isEditing = Boolean(initialTransaction);
  const currencyUnit = getCurrencyUnit(language);

  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(toISODate(new Date()));
  const [description, setDescription] = useState('');
  const [manualCategory, setManualCategory] = useState(false);
  const [autoMatchedLabel, setAutoMatchedLabel] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    title?: string;
    amount?: string;
    date?: string;
    category?: string;
  }>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speechRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);

  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [smartStatus, setSmartStatus] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      discardRecordingRef.current = true;
      speechRef.current?.stop();
      speechRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaRecorderRef.current = null;
      setIsListening(false);
      return;
    }
    discardRecordingRef.current = false;

    if (initialTransaction) {
      setType(initialTransaction.type);
      setTitle(initialTransaction.title);
      setAmountRaw(String(Math.round(initialTransaction.amount)));
      setCategory(initialTransaction.category);
      setDate(initialTransaction.date);
      setDescription(initialTransaction.description ?? '');
      setManualCategory(true);
      setAutoMatchedLabel(null);
    } else if (initialPreset) {
      const nextType = initialPreset.type ?? 'expense';
      setType(nextType);
      setTitle(initialPreset.title ?? '');
      setAmountRaw(
        initialPreset.amount ? String(Math.round(initialPreset.amount)) : ''
      );
      setCategory(
        initialPreset.category ??
          (nextType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0])
      );
      setDate(toISODate(new Date()));
      setDescription('');
      setManualCategory(false);
      setAutoMatchedLabel(null);
    } else {
      setType('expense');
      setTitle('');
      setAmountRaw('');
      setCategory(EXPENSE_CATEGORIES[0]);
      setDate(toISODate(new Date()));
      setDescription('');
      setManualCategory(false);
      setAutoMatchedLabel(null);
    }
    setErrors({});
    setSmartStatus(null);
    setIsScanningReceipt(false);
    setIsListening(false);
    setIsParsingVoice(false);
  }, [open, initialTransaction, initialPreset]);

  const categories =
    type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const applyParsedDraft = (draft: {
    title: string;
    amount: number;
    type: TransactionType;
    category: string;
    date: string;
    notes: string;
    transcript?: string;
  }) => {
    setType(draft.type);
    setTitle(draft.title);
    if (draft.amount > 0) setAmountRaw(String(draft.amount));
    setCategory(draft.category);
    setDate(draft.date);
    if (draft.notes) setDescription(draft.notes);
    setManualCategory(false);
    setAutoMatchedLabel(draft.category);
    setErrors({});
  };

  const handleReceiptSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsScanningReceipt(true);
    setSmartStatus({ tone: 'info', text: t(language, 'scanningReceipt') });
    const todayIso = toISODate(new Date());

    try {
      const { base64, mimeType } = await compressImageFileToBase64(file);
      const res = await fetch('/api/ai/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          language,
        }),
      });
      const data = (await res.json()) as {
        receipt?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.receipt) {
        throw new Error(data.error || 'Could not scan receipt.');
      }

      const clean = sanitizeScannedDraft(data.receipt, todayIso);
      applyParsedDraft(clean);
      setSmartStatus({
        tone: 'success',
        text: t(language, 'receiptScannedSuccess'),
      });
    } catch (err) {
      setSmartStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to scan receipt.',
      });
    } finally {
      setIsScanningReceipt(false);
    }
  };

  const processVoiceTranscript = async (transcript: string) => {
    const todayIso = toISODate(new Date());
    setIsParsingVoice(true);
    setSmartStatus({
      tone: 'info',
      text: `${t(language, 'voiceTranscriptLabel')} "${transcript}"`,
    });

    try {
      const res = await fetch('/api/ai/parse-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, language }),
      });
      const data = (await res.json()) as {
        voice?: Record<string, unknown>;
        error?: string;
      };
      if (res.ok && data.voice) {
        const clean = sanitizeScannedDraft(data.voice, todayIso);
        applyParsedDraft(clean);
        setSmartStatus({
          tone: 'success',
          text: `${t(language, 'voiceTranscriptLabel')} "${clean.transcript || transcript}"`,
        });
        return;
      }
      throw new Error(data.error || 'Fallback');
    } catch {
      const localParsed = parseVoiceExpenseLocally(transcript, todayIso);
      applyParsedDraft(localParsed);
      setSmartStatus({
        tone: 'success',
        text: `${t(language, 'voiceTranscriptLabel')} "${transcript}"`,
      });
    } finally {
      setIsParsingVoice(false);
    }
  };

  const processRecordedAudio = async (audioBlob: Blob, mimeType: string) => {
    const todayIso = toISODate(new Date());
    setIsParsingVoice(true);
    setSmartStatus({ tone: 'info', text: t(language, 'voiceParsing') });

    try {
      const audioBase64 = await blobToBase64(audioBlob);
      const res = await fetch('/api/ai/parse-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType, language }),
      });
      const data = (await res.json()) as {
        voice?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.voice) {
        throw new Error(data.error || 'Could not understand voice recording.');
      }
      const clean = sanitizeScannedDraft(data.voice, todayIso);
      applyParsedDraft(clean);
      setSmartStatus({
        tone: 'success',
        text: clean.transcript
          ? `${t(language, 'voiceTranscriptLabel')} "${clean.transcript}"`
          : t(language, 'receiptScannedSuccess'),
      });
    } catch (err) {
      setSmartStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to parse voice note.',
      });
    } finally {
      setIsParsingVoice(false);
    }
  };

  const handleToggleVoice = async () => {
    if (isListening) {
      speechRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    setSmartStatus(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang =
          language === 'ar' ? 'ar-DZ' : language === 'fr' ? 'fr-FR' : 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        speechRef.current = rec;
        setIsListening(true);

        rec.onresult = (event) => {
          if (discardRecordingRef.current) return;
          const text = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
          setIsListening(false);
          if (text) {
            void processVoiceTranscript(text);
          }
        };
        rec.onerror = (event) => {
          if (discardRecordingRef.current) return;
          setIsListening(false);
          setSmartStatus({
            tone: 'error',
            text:
              event.error === 'not-allowed'
                ? 'Microphone permission denied.'
                : t(language, 'voiceHint'),
          });
        };
        rec.onend = () => {
          if (!discardRecordingRef.current) {
            setIsListening(false);
          }
        };
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (discardRecordingRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          if (discardRecordingRef.current) {
            audioChunksRef.current = [];
            return;
          }
          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(audioChunksRef.current, { type: mime });
          if (blob.size > 100) {
            void processRecordedAudio(blob, mime);
          }
        };
        recorder.start();
        setIsListening(true);
      } catch {
        setSmartStatus({
          tone: 'error',
          text: t(language, 'voiceHint'),
        });
      }
    } else {
      setSmartStatus({
        tone: 'error',
        text: t(language, 'voiceHint'),
      });
    }
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setAutoMatchedLabel(null);
    const list: readonly string[] =
      nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!list.includes(category)) {
      setCategory(list[0]);
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (errors.title) setErrors({ ...errors, title: undefined });
    if (!isEditing && !manualCategory) {
      const inferred = inferTransactionMeta(val);
      if (inferred) {
        if (inferred.type) setType(inferred.type);
        setCategory(inferred.category);
        setAutoMatchedLabel(inferred.category);
      } else {
        setAutoMatchedLabel(null);
      }
    }
  };

  const applyTemplate = (tpl: QuickTransactionTemplate) => {
    setType(tpl.type);
    setTitle(tpl.title);
    setAmountRaw(String(tpl.amount));
    setCategory(tpl.category);
    setManualCategory(false);
    setAutoMatchedLabel(tpl.category);
    setErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextErrors.title = t(language, 'txFormErrTitle');
    } else if (trimmedTitle.length > 80) {
      nextErrors.title = t(language, 'txFormErrTitleLen');
    }

    const parsedAmount = parseDZDInput(amountRaw);
    if (parsedAmount === null) {
      nextErrors.amount = t(language, 'txFormErrAmount');
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      nextErrors.date = t(language, 'txFormErrDate');
    }

    if (!category) {
      nextErrors.category = t(language, 'txFormErrCategory');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      id: initialTransaction?.id,
      title: trimmedTitle,
      amount: parsedAmount!,
      type,
      category,
      date,
      description: description.trim() || undefined,
    });
    onClose();
  };

  const templateLabels: Record<string, string> = {
    'tpl-groceries': t(language, 'tplGroceries'),
    'tpl-gas-elec': t(language, 'tplGasElec'),
    'tpl-debt': t(language, 'tplDebt'),
    'tpl-taxi': t(language, 'tplTaxi'),
    'tpl-telecom': t(language, 'tplTelecom'),
    'tpl-salary': t(language, 'tplSalary'),
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? t(language, 'modalEditTitle') : t(language, 'modalAddTitle')}
      subtitle={t(language, 'modalSubtitle')}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Smart Receipt Scanner & Voice Entry */}
        {!isEditing && (
          <div className="pb-4 border-b border-[var(--border)] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleReceiptSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanningReceipt || isParsingVoice}
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary py-2 text-xs"
              >
                {isScanningReceipt ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[var(--accent)]" />
                )}
                <span>
                  {isScanningReceipt
                    ? t(language, 'scanningReceipt')
                    : t(language, 'scanReceiptBtn')}
                </span>
              </button>

              <button
                type="button"
                disabled={isScanningReceipt || isParsingVoice}
                onClick={handleToggleVoice}
                className={`btn-secondary py-2 text-xs ${
                  isListening
                    ? 'border-[var(--danger)] text-[var(--danger)] bg-[var(--danger)]/8'
                    : ''
                }`}
              >
                {isParsingVoice ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                ) : isListening ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-[var(--accent)]" />
                )}
                <span>
                  {isParsingVoice
                    ? t(language, 'voiceParsing')
                    : isListening
                      ? t(language, 'voiceListening')
                      : t(language, 'voiceEntryBtn')}
                </span>
              </button>
            </div>

            {smartStatus ? (
              <p
                className={`text-[11px] flex items-center gap-1.5 ${
                  smartStatus.tone === 'error'
                    ? 'text-[var(--danger)]'
                    : smartStatus.tone === 'success'
                      ? 'text-[var(--positive)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {smartStatus.tone === 'success' && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{smartStatus.text}</span>
              </p>
            ) : (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t(language, 'receiptScanHint')} · {t(language, 'voiceTapToSpeak')}
              </p>
            )}
          </div>
        )}

        {/* Quick Templates */}
        {!isEditing && (
          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(language, 'quickTemplates')}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {QUICK_TRANSACTION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-2 text-[11px] font-medium text-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors truncate"
                >
                  {templateLabels[tpl.id] ?? tpl.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Direction Segmented Control */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            {t(language, 'moneyDirection')}
          </span>
          <div className="segmented-track w-full grid grid-cols-2">
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`segmented-btn py-2 ${
                type === 'expense' ? 'segmented-btn-active text-[var(--danger)]' : ''
              }`}
            >
              {t(language, 'moneySpent')}
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`segmented-btn py-2 ${
                type === 'income' ? 'segmented-btn-active text-[var(--positive)]' : ''
              }`}
            >
              {t(language, 'moneyReceived')}
            </button>
          </div>
        </div>

        {/* Title */}
        <div>
          <label
            htmlFor="tx-title"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            {t(language, 'whatWasFor')}
          </label>
          <input
            id="tx-title"
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder={
              type === 'income'
                ? t(language, 'txTitlePlaceholderIncome')
                : t(language, 'txTitlePlaceholderExpense')
            }
            className="input-field"
          />
          {errors.title && <p className="mt-1 text-xs text-[var(--danger)]">{errors.title}</p>}
        </div>

        {/* Amount & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="tx-amount"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(language, 'amountDzd')}
            </label>
            <div className="relative" dir="ltr">
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                value={amountRaw}
                onChange={(e) => {
                  setAmountRaw(e.target.value);
                  if (errors.amount) setErrors({ ...errors, amount: undefined });
                }}
                placeholder="15000"
                className="input-field pr-14 pl-3.5 font-mono-num"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)] pointer-events-none">
                {currencyUnit}
              </span>
            </div>
            {errors.amount && <p className="mt-1 text-xs text-[var(--danger)]">{errors.amount}</p>}
          </div>

          <div>
            <label
              htmlFor="tx-date"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(language, 'dateLabel')}
            </label>
            <input
              id="tx-date"
              type="date"
              dir="ltr"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (errors.date) setErrors({ ...errors, date: undefined });
              }}
              className="input-field font-mono-num"
            />
            {errors.date && <p className="mt-1 text-xs text-[var(--danger)]">{errors.date}</p>}
          </div>
        </div>

        {/* Category */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="tx-category"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t(language, 'categoryLabel')}
            </label>
            {autoMatchedLabel && (
              <span className="text-[11px] font-medium text-[var(--accent)]">
                {t(language, 'autoPicked')} {translateCategory(autoMatchedLabel, language)}
              </span>
            )}
          </div>
          <select
            id="tx-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setManualCategory(true);
              setAutoMatchedLabel(null);
            }}
            className="input-field"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {translateCategory(cat, language)}
              </option>
            ))}
          </select>
        </div>

        {/* Optional Notes */}
        <div>
          <label
            htmlFor="tx-description"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            {t(language, 'notesOptional')}
          </label>
          <textarea
            id="tx-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(language, 'notesPlaceholder')}
            className="input-field resize-none"
          />
        </div>

        <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t(language, 'cancel')}
          </button>
          <button type="submit" className="btn-primary">
            {isEditing ? t(language, 'saveChanges') : t(language, 'addTransaction')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
