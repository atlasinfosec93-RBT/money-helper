import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAverageDailySpending,
  calculateBudgetStatuses,
  calculateCategoryBreakdown,
  calculateGoalStatus,
  calculateMonthlySeries,
  calculateNetBalance,
  calculateSummaryMetrics,
  filterAndSortTransactions,
  filterTransactionsByRange,
} from './calculations';
import { formatDZD, parseDZDInput, transactionsToCsv } from './formatters';
import type { Budget, SavingsGoal, Transaction } from '../types/finance';

const sampleTransactions: Transaction[] = [
  {
    id: '1',
    title: 'Salary',
    amount: 150000,
    type: 'income',
    category: 'Salary',
    date: '2026-12-01',
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: '2',
    title: 'Rent',
    amount: 45000,
    type: 'expense',
    category: 'Housing & Rent',
    date: '2026-12-03',
    createdAt: '2026-12-03T09:00:00Z',
  },
  {
    id: '3',
    title: 'Groceries',
    amount: 12000,
    type: 'expense',
    category: 'Food & Groceries',
    date: '2026-12-10',
    createdAt: '2026-12-10T10:00:00Z',
  },
  {
    id: '4',
    title: 'Prior Month Bonus',
    amount: 25000,
    type: 'income',
    category: 'Freelance',
    date: '2026-11-15',
    createdAt: '2026-11-15T12:00:00Z',
  },
];

test('formatDZD formats Algerian Dinar accurately', () => {
  assert.equal(formatDZD(1500), '1,500 DZD');
  assert.equal(formatDZD(25000), '25,000 DZD');
  assert.equal(formatDZD(150000), '150,000 DZD');
  assert.equal(formatDZD(150000, { signed: true }), '+150,000 DZD');
  assert.equal(formatDZD(-4500, { signed: true }), '-4,500 DZD');
  assert.equal(formatDZD(150000, { masked: true }), '•••••• DZD');
});

test('parseDZDInput rejects invalid, zero, negative, and decimal amounts', () => {
  assert.equal(parseDZDInput('25000'), 25000);
  assert.equal(parseDZDInput('1,500'), 1500);
  assert.equal(parseDZDInput('0'), null);
  assert.equal(parseDZDInput('-500'), null);
  assert.equal(parseDZDInput('12.5'), null);
  assert.equal(parseDZDInput('abc'), null);
});

test('calculateNetBalance and calculateSummaryMetrics separate income and expenses strictly', () => {
  assert.equal(calculateNetBalance(sampleTransactions), 118000);

  const refDate = new Date(2026, 11, 16); // Dec 16, 2026
  const decTx = filterTransactionsByRange(sampleTransactions, 'this_month', refDate);
  assert.equal(decTx.length, 3);

  const summary = calculateSummaryMetrics(sampleTransactions, decTx);
  assert.equal(summary.totalBalance, 118000);
  assert.equal(summary.periodIncome, 150000);
  assert.equal(summary.periodExpenses, 57000);
  assert.equal(summary.periodSavings, 93000);
  assert.equal(summary.savingsRate, 62);
});

test('calculateCategoryBreakdown excludes income when calculating expenses', () => {
  const breakdown = calculateCategoryBreakdown(sampleTransactions, 'expense');
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].category, 'Housing & Rent');
  assert.equal(breakdown[0].amount, 45000);
  assert.equal(breakdown[1].category, 'Food & Groceries');
  assert.equal(breakdown[1].amount, 12000);
});

test('filterAndSortTransactions filters by type, category, search, and sorts by amount', () => {
  const onlyExpenses = filterAndSortTransactions(sampleTransactions, {
    type: 'expense',
    sortBy: 'amount',
    sortDir: 'asc',
  });
  assert.equal(onlyExpenses.length, 2);
  assert.equal(onlyExpenses[0].title, 'Groceries');
  assert.equal(onlyExpenses[1].title, 'Rent');

  const searched = filterAndSortTransactions(sampleTransactions, {
    search: 'bonus',
  });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, '4');
});

test('calculateBudgetStatuses computes spent, remaining, utilization, and state accurately', () => {
  const budgets: Budget[] = [
    { id: 'b1', category: 'Housing & Rent', limit: 40000, month: '2026-12' },
    { id: 'b2', category: 'Food & Groceries', limit: 15000, month: '2026-12' },
    { id: 'b3', category: 'Transport & Fuel', limit: 10000, month: '2026-12' },
  ];

  const statuses = calculateBudgetStatuses(budgets, sampleTransactions, '2026-12');
  assert.equal(statuses.length, 3);
  assert.equal(statuses[0].budget.category, 'Housing & Rent');
  assert.equal(statuses[0].state, 'exceeded');
  assert.equal(statuses[0].remaining, -5000);

  const groceries = statuses.find((s) => s.budget.category === 'Food & Groceries')!;
  assert.equal(groceries.state, 'warning'); // 12,000 / 15,000 = 80%
  assert.equal(groceries.utilization, 80);
  assert.equal(groceries.remaining, 3000);

  const transport = statuses.find((s) => s.budget.category === 'Transport & Fuel')!;
  assert.equal(transport.state, 'on_track');
  assert.equal(transport.spent, 0);
});

test('calculateGoalStatus computes completion percentage and remaining DZD', () => {
  const goal: SavingsGoal = {
    id: 'g1',
    name: 'Emergency Fund',
    targetAmount: 200000,
    currentAmount: 50000,
    targetDate: '2027-06-01',
  };
  const status = calculateGoalStatus(goal);
  assert.equal(status.percentage, 25);
  assert.equal(status.remaining, 150000);
  assert.equal(status.isCompleted, false);
});

test('calculateMonthlySeries and calculateAverageDailySpending produce accurate totals', () => {
  const series = calculateMonthlySeries(sampleTransactions, new Date(2026, 11, 16), 2);
  assert.equal(series.length, 2);
  assert.equal(series[0].month, '2026-11');
  assert.equal(series[0].income, 25000);
  assert.equal(series[1].month, '2026-12');
  assert.equal(series[1].income, 150000);
  assert.equal(series[1].expenses, 57000);
  assert.equal(series[1].savings, 93000);

  assert.equal(calculateAverageDailySpending(sampleTransactions, 10), 5700);
});

test('transactionsToCsv formats valid CSV rows', () => {
  const csv = transactionsToCsv([sampleTransactions[0]]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('Amount (DZD)'));
  assert.ok(lines[1].includes('150000'));
});
