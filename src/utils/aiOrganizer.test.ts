import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompactLedgerContext,
  normalizeOrganizerPlan,
  sanitizeCategoryForType,
} from './aiOrganizer';
import type { Transaction } from '../types/finance';

const SAMPLE_TX: Transaction[] = [
  {
    id: 'tx-1',
    title: 'Sonelgaz payment',
    amount: 4200,
    type: 'expense',
    category: 'Other Expense',
    date: '2026-12-10',
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'tx-2',
    title: 'Monthly Salary',
    amount: 90000,
    type: 'income',
    category: 'Salary',
    date: '2026-12-01',
    createdAt: '2026-12-01T09:00:00.000Z',
  },
];

test('sanitizeCategoryForType strictly restricts unknown categories to safe defaults', () => {
  assert.equal(sanitizeCategoryForType('Gas & Electricity', 'expense'), 'Gas & Electricity');
  assert.equal(sanitizeCategoryForType('Debt & Installments', 'expense'), 'Debt & Installments');
  assert.equal(sanitizeCategoryForType('MadeUpCategory', 'expense'), 'Other Expense');
  assert.equal(sanitizeCategoryForType('MadeUpIncome', 'income'), 'Other Income');
  assert.equal(sanitizeCategoryForType('Salary', 'income'), 'Salary');
});

test('normalizeOrganizerPlan filters invalid amounts, sanitizes categories, and verifies transactionId ownership', () => {
  const plan = normalizeOrganizerPlan(
    {
      summary: 'Organized 2 items and recategorized Sonelgaz.',
      transactionsToAdd: [
        {
          title: 'Weekly Groceries',
          amount: 5500.4,
          type: 'expense',
          category: 'Food & Groceries',
          date: '2026-12-16',
        },
        {
          title: 'Zero or negative invalid',
          amount: -200,
          type: 'expense',
          category: 'Shopping',
          date: 'bad-date',
        },
        {
          title: 'Freelance UI fix',
          amount: 15000,
          type: 'income',
          category: 'InvalidIncome',
          date: 'invalid',
        },
      ],
      recategorizations: [
        {
          transactionId: 'tx-1',
          newCategory: 'Gas & Electricity',
          cleanTitle: 'Sonelgaz Gas & Electricity',
          reason: 'Sonelgaz belongs in Gas & Electricity.',
        },
        {
          transactionId: 'non-existent-id',
          newCategory: 'Food & Groceries',
          reason: 'Should be ignored.',
        },
      ],
      budgetsToSet: [
        {
          category: 'Debt & Installments',
          limit: 12000,
          month: '2026-12',
          reason: 'Standard monthly installment reserve.',
        },
        {
          category: 'BadBudget',
          limit: 0,
          month: '2026-12',
          reason: 'Zero limit should be filtered out.',
        },
      ],
      goalsToAdd: [
        {
          name: 'Emergency Reserve',
          targetAmount: 150000,
          currentAmount: 20000,
          targetDate: '2027-06-01',
          reason: '3-month buffer.',
        },
      ],
    },
    SAMPLE_TX,
    '2026-12-16',
    '2026-12'
  );

  assert.equal(plan.transactionsToAdd.length, 2);
  assert.equal(plan.transactionsToAdd[0].amount, 5500);
  assert.equal(plan.transactionsToAdd[1].category, 'Other Income');
  assert.equal(plan.transactionsToAdd[1].date, '2026-12-16');

  assert.equal(plan.recategorizations.length, 1);
  assert.equal(plan.recategorizations[0].transactionId, 'tx-1');
  assert.equal(plan.recategorizations[0].newCategory, 'Gas & Electricity');

  assert.equal(plan.budgetsToSet.length, 1);
  assert.equal(plan.budgetsToSet[0].category, 'Debt & Installments');

  assert.equal(plan.goalsToAdd.length, 1);
  assert.equal(plan.goalsToAdd[0].targetAmount, 150000);
});

test('buildCompactLedgerContext computes accurate totals starting at 0 or populated state', () => {
  const emptyCtx = buildCompactLedgerContext([], [], [], '2026-12');
  assert.equal(emptyCtx.totalBalance, 0);
  assert.equal(emptyCtx.monthlyIncome, 0);
  assert.equal(emptyCtx.monthlyExpenses, 0);
  assert.deepEqual(emptyCtx.recentTransactions, []);

  const filledCtx = buildCompactLedgerContext(SAMPLE_TX, [], [], '2026-12');
  assert.equal(filledCtx.monthlyIncome, 90000);
  assert.equal(filledCtx.monthlyExpenses, 4200);
  assert.equal(filledCtx.totalBalance, 85800);
  assert.equal(filledCtx.recentTransactions.length, 2);
});
