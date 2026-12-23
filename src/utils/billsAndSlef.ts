import type {
  BillCadence,
  RecurringBill,
  SlefRecord,
  Transaction,
} from '../types/finance';
import { toISODate } from './formatters';

export interface BillCountdownInfo {
  daysDelta: number; // positive = days left, 0 = due today, negative = overdue days
  urgency: 'completed' | 'overdue' | 'due_soon' | 'upcoming';
}

export interface SlefSummary {
  totalLentOpen: number;
  totalBorrowedOpen: number;
  netSlef: number;
  realAvailableBalance: number;
  openLentCount: number;
  openBorrowedCount: number;
}

function parseIsoParts(isoDate: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const y = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  const d = Number.parseInt(match[3], 10);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return null;
  }
  return { y, m, d };
}

export function getBillCountdown(
  bill: RecurringBill,
  referenceDate: Date = new Date()
): BillCountdownInfo {
  if (bill.status === 'completed') {
    return { daysDelta: 0, urgency: 'completed' };
  }
  const parts = parseIsoParts(bill.dueDate);
  if (!parts) {
    return { daysDelta: 0, urgency: 'upcoming' };
  }
  const dueUtc = Date.UTC(parts.y, parts.m - 1, parts.d);
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const daysDelta = Math.round((dueUtc - refUtc) / 86_400_000);

  if (daysDelta < 0) {
    return { daysDelta, urgency: 'overdue' };
  }
  if (daysDelta <= 5) {
    return { daysDelta, urgency: 'due_soon' };
  }
  return { daysDelta, urgency: 'upcoming' };
}

export function advanceDueDate(isoDate: string, cadence: BillCadence): string {
  if (cadence === 'once') return isoDate;
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;

  const monthsToAdd = cadence === 'bimonthly' ? 2 : cadence === 'quarterly' ? 3 : 1;
  const zeroMonth = parts.m - 1 + monthsToAdd;
  const targetYear = parts.y + Math.floor(zeroMonth / 12);
  const targetMonthIndex = ((zeroMonth % 12) + 12) % 12;
  const maxDayInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  const clampedDay = Math.min(parts.d, maxDayInMonth);

  return toISODate(new Date(targetYear, targetMonthIndex, clampedDay));
}

export function markBillAsPaid(
  bill: RecurringBill,
  todayIso: string
): {
  updatedBill: RecurringBill;
  createdTransaction: Omit<Transaction, 'id' | 'createdAt'>;
} {
  const hasInstallments = bill.totalInstallments > 0;
  const nextRemaining = hasInstallments
    ? Math.max(0, bill.remainingInstallments - 1)
    : 0;
  const isNowCompleted =
    bill.cadence === 'once' || (hasInstallments && nextRemaining === 0);

  const updatedBill: RecurringBill = {
    ...bill,
    dueDate: isNowCompleted ? bill.dueDate : advanceDueDate(bill.dueDate, bill.cadence),
    remainingInstallments: nextRemaining,
    lastPaidDate: todayIso,
    status: isNowCompleted ? 'completed' : 'active',
  };

  const installmentSuffix = hasInstallments
    ? ` (${bill.totalInstallments - nextRemaining}/${bill.totalInstallments})`
    : '';

  const createdTransaction: Omit<Transaction, 'id' | 'createdAt'> = {
    title: `${bill.name}${installmentSuffix}`,
    amount: Math.round(bill.amount),
    type: 'expense',
    category: bill.category,
    date: todayIso,
    description: bill.notes || undefined,
  };

  return { updatedBill, createdTransaction };
}

export function calculateSlefSummary(
  records: SlefRecord[],
  ledgerBalance: number
): SlefSummary {
  let totalLentOpen = 0;
  let totalBorrowedOpen = 0;
  let openLentCount = 0;
  let openBorrowedCount = 0;

  for (const record of records) {
    if (record.status === 'settled') continue;
    const remaining = Math.max(0, Math.round(record.amount) - Math.round(record.paidAmount));
    if (remaining === 0) continue;
    if (record.direction === 'lent') {
      totalLentOpen += remaining;
      openLentCount += 1;
    } else {
      totalBorrowedOpen += remaining;
      openBorrowedCount += 1;
    }
  }

  return {
    totalLentOpen,
    totalBorrowedOpen,
    netSlef: totalLentOpen - totalBorrowedOpen,
    realAvailableBalance: Math.round(ledgerBalance) - totalBorrowedOpen,
    openLentCount,
    openBorrowedCount,
  };
}

export function applySlefPayment(
  record: SlefRecord,
  paymentAmount: number,
  todayIso: string
): SlefRecord {
  const safePayment = Math.max(0, Math.round(paymentAmount));
  const total = Math.max(1, Math.round(record.amount));
  const nextPaid = Math.min(total, Math.max(0, Math.round(record.paidAmount) + safePayment));
  const isSettled = nextPaid >= total;

  return {
    ...record,
    paidAmount: nextPaid,
    status: isSettled ? 'settled' : 'open',
    settledDate: isSettled ? todayIso : record.settledDate,
  };
}

export function calculateMonthlyBillCommitment(bills: RecurringBill[]): number {
  let total = 0;
  for (const bill of bills) {
    if (bill.status === 'completed') continue;
    const amt = Math.round(bill.amount);
    if (bill.cadence === 'bimonthly') {
      total += Math.round(amt / 2);
    } else if (bill.cadence === 'quarterly') {
      total += Math.round(amt / 3);
    } else if (bill.cadence === 'monthly') {
      total += amt;
    }
  }
  return total;
}
