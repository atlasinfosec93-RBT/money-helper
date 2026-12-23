import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RecurringBill, SlefRecord } from '../types/finance';
import {
  advanceDueDate,
  applySlefPayment,
  calculateMonthlyBillCommitment,
  calculateSlefSummary,
  getBillCountdown,
  markBillAsPaid,
} from './billsAndSlef.ts';

describe('billsAndSlef utilities', () => {
  it('advances due dates accurately and clamps end-of-month days', () => {
    assert.equal(advanceDueDate('2026-01-31', 'monthly'), '2026-02-28');
    assert.equal(advanceDueDate('2026-03-15', 'bimonthly'), '2026-05-15');
    assert.equal(advanceDueDate('2026-01-10', 'quarterly'), '2026-04-10');
    assert.equal(advanceDueDate('2026-06-01', 'once'), '2026-06-01');
  });

  it('calculates overdue, due_soon, upcoming, and completed bill states', () => {
    const ref = new Date(2026, 4, 10); // 2026-05-10
    const base: RecurringBill = {
      id: 'b1',
      name: 'Sonelgaz',
      amount: 4500,
      category: 'Gas & Electricity',
      dueDate: '2026-05-10',
      cadence: 'monthly',
      totalInstallments: 0,
      remainingInstallments: 0,
      status: 'active',
    };

    assert.deepEqual(getBillCountdown({ ...base, dueDate: '2026-05-07' }, ref), {
      daysDelta: -3,
      urgency: 'overdue',
    });
    assert.deepEqual(getBillCountdown({ ...base, dueDate: '2026-05-13' }, ref), {
      daysDelta: 3,
      urgency: 'due_soon',
    });
    assert.deepEqual(getBillCountdown({ ...base, dueDate: '2026-05-25' }, ref), {
      daysDelta: 15,
      urgency: 'upcoming',
    });
    assert.deepEqual(getBillCountdown({ ...base, status: 'completed' }, ref), {
      daysDelta: 0,
      urgency: 'completed',
    });
  });

  it('decrements installment countdown and creates transaction on 1-tap Mark as Paid', () => {
    const installmentBill: RecurringBill = {
      id: 'b-fridge',
      name: 'Fridge Facilité',
      amount: 12000,
      category: 'Debt & Installments',
      dueDate: '2026-05-05',
      cadence: 'monthly',
      totalInstallments: 12,
      remainingInstallments: 1,
      status: 'active',
    };

    const result = markBillAsPaid(installmentBill, '2026-05-05');
    assert.equal(result.updatedBill.remainingInstallments, 0);
    assert.equal(result.updatedBill.status, 'completed');
    assert.equal(result.updatedBill.lastPaidDate, '2026-05-05');
    assert.equal(result.createdTransaction.amount, 12000);
    assert.equal(result.createdTransaction.category, 'Debt & Installments');
    assert.equal(result.createdTransaction.title, 'Fridge Facilité (12/12)');
  });

  it('computes Slef lent, borrowed, and real available DZD accurately', () => {
    const records: SlefRecord[] = [
      {
        id: 's1',
        person: 'Karim',
        direction: 'lent',
        amount: 10000,
        paidAmount: 4000,
        date: '2026-05-01',
        status: 'open',
      },
      {
        id: 's2',
        person: 'Amine',
        direction: 'borrowed',
        amount: 15000,
        paidAmount: 5000,
        date: '2026-05-02',
        status: 'open',
      },
      {
        id: 's3',
        person: 'Nadia',
        direction: 'borrowed',
        amount: 3000,
        paidAmount: 3000,
        date: '2026-04-20',
        status: 'settled',
      },
    ];

    const summary = calculateSlefSummary(records, 80000);
    assert.equal(summary.totalLentOpen, 6000);
    assert.equal(summary.totalBorrowedOpen, 10000);
    assert.equal(summary.netSlef, -4000);
    assert.equal(summary.realAvailableBalance, 70000);
  });

  it('applies partial repayments and marks Slef settled when full balance repaid', () => {
    const open: SlefRecord = {
      id: 's1',
      person: 'Amine',
      direction: 'borrowed',
      amount: 10000,
      paidAmount: 2000,
      date: '2026-05-01',
      status: 'open',
    };

    const partial = applySlefPayment(open, 3000, '2026-05-05');
    assert.equal(partial.paidAmount, 5000);
    assert.equal(partial.status, 'open');

    const settled = applySlefPayment(partial, 9000, '2026-05-10');
    assert.equal(settled.paidAmount, 10000);
    assert.equal(settled.status, 'settled');
    assert.equal(settled.settledDate, '2026-05-10');
  });

  it('normalizes monthly commitment across monthly/bimonthly/quarterly active bills', () => {
    const bills: RecurringBill[] = [
      {
        id: '1',
        name: 'Idoom',
        amount: 2000,
        category: 'Utilities & Telecom',
        dueDate: '2026-05-10',
        cadence: 'monthly',
        totalInstallments: 0,
        remainingInstallments: 0,
        status: 'active',
      },
      {
        id: '2',
        name: 'Sonelgaz',
        amount: 6000,
        category: 'Gas & Electricity',
        dueDate: '2026-06-10',
        cadence: 'quarterly',
        totalInstallments: 0,
        remainingInstallments: 0,
        status: 'active',
      },
    ];
    assert.equal(calculateMonthlyBillCommitment(bills), 4000);
  });
});
