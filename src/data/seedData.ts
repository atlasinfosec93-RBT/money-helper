import type {
  AppSettings,
  Budget,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { toISODate, toYearMonth } from '../utils/formatters';

function daysAgo(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - days);
  return toISODate(d);
}

function monthDay(base: Date, monthsBack: number, day: number): string {
  const targetMonth = new Date(base.getFullYear(), base.getMonth() - monthsBack, 1);
  const maxDay = new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth() + 1,
    0
  ).getDate();
  const clampedDay = Math.min(day, maxDay);
  const d = new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth(),
    clampedDay
  );
  return toISODate(d);
}

/**
 * Average Algerian monthly budget & cashflow dataset without rent:
 * fixed commitments reflect Sonelgaz Gas & Electricity and Debt & Installments
 * alongside everyday groceries, water/telecom, transport/Naftal, and healthcare.
 */
export function createDemoTransactions(referenceDate: Date = new Date()): Transaction[] {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const currentMonthEntries: Transaction[] = [
    {
      id: 'demo-tx-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 85000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 0, 1),
      description: 'Base monthly payroll transfer',
      isDemo: true,
      createdAt: `${monthDay(today, 0, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-2',
      title: 'Appliance Installment (Facilité)',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 0, 3),
      description: 'Monthly installment & personal debt repayment',
      isDemo: true,
      createdAt: `${monthDay(today, 0, 3)}T10:30:00.000Z`,
    },
    {
      id: 'demo-tx-3',
      title: 'Sonelgaz Gas & Electricity',
      amount: 5400,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 0, 5),
      description: 'Home electricity and natural gas bill reserve',
      isDemo: true,
      createdAt: `${monthDay(today, 0, 5)}T11:15:00.000Z`,
    },
    {
      id: 'demo-tx-4',
      title: 'Ardis & Market Weekly Groceries',
      amount: 14200,
      type: 'expense',
      category: 'Food & Groceries',
      date: daysAgo(today, 5),
      description: 'Produce, poultry, olive oil, milk, and dry staples',
      isDemo: true,
      createdAt: `${daysAgo(today, 5)}T17:45:00.000Z`,
    },
    {
      id: 'demo-tx-5',
      title: 'Weekend Freelance Side Project',
      amount: 22000,
      type: 'income',
      category: 'Freelance',
      date: daysAgo(today, 4),
      description: 'Client delivery milestone via BaridiMob',
      isDemo: true,
      createdAt: `${daysAgo(today, 4)}T14:20:00.000Z`,
    },
    {
      id: 'demo-tx-6',
      title: 'Naftal Sans Plomb & Highway',
      amount: 3200,
      type: 'expense',
      category: 'Transport & Fuel',
      date: daysAgo(today, 3),
      description: 'Fuel tank refill & daily commute',
      isDemo: true,
      createdAt: `${daysAgo(today, 3)}T08:40:00.000Z`,
    },
    {
      id: 'demo-tx-7',
      title: 'SEAAL Water, Idoom & Mobilis',
      amount: 4200,
      type: 'expense',
      category: 'Utilities & Telecom',
      date: daysAgo(today, 3),
      description: 'Home fibre internet, 4G plan & water bill',
      isDemo: true,
      createdAt: `${daysAgo(today, 3)}T12:10:00.000Z`,
    },
    {
      id: 'demo-tx-8',
      title: 'Coffee & Quick Lunch',
      amount: 1650,
      type: 'expense',
      category: 'Dining & Café',
      date: daysAgo(today, 2),
      description: 'Midday meal & espresso',
      isDemo: true,
      createdAt: `${daysAgo(today, 2)}T13:15:00.000Z`,
    },
    {
      id: 'demo-tx-9',
      title: 'Neighborhood Butcher & Bakery',
      amount: 7600,
      type: 'expense',
      category: 'Food & Groceries',
      date: daysAgo(today, 1),
      description: 'Fresh meat, bread, and seasonal fruit',
      isDemo: true,
      createdAt: `${daysAgo(today, 1)}T18:05:00.000Z`,
    },
    {
      id: 'demo-tx-10',
      title: 'Pharmacy & Vitamins',
      amount: 3400,
      type: 'expense',
      category: 'Healthcare',
      date: daysAgo(today, 1),
      description: 'Prescription & family medicine',
      isDemo: true,
      createdAt: `${daysAgo(today, 1)}T19:10:00.000Z`,
    },
    {
      id: 'demo-tx-11',
      title: 'Yassir Rides & Parking',
      amount: 1400,
      type: 'expense',
      category: 'Transport & Fuel',
      date: daysAgo(today, 0),
      description: 'Downtown errands',
      isDemo: true,
      createdAt: `${daysAgo(today, 0)}T09:30:00.000Z`,
    },
    {
      id: 'demo-tx-12',
      title: 'Family Loan Repayment',
      amount: 5000,
      type: 'expense',
      category: 'Debt & Installments',
      date: daysAgo(today, 0),
      description: 'Partial personal debt settlement',
      isDemo: true,
      createdAt: `${daysAgo(today, 0)}T11:00:00.000Z`,
    },
  ];

  const historicalMonths: Transaction[] = [
    // Month -1
    {
      id: 'demo-tx-m1-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 85000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 1, 1),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-2',
      title: 'Design Side Contract',
      amount: 18000,
      type: 'income',
      category: 'Freelance',
      date: monthDay(today, 1, 18),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 18)}T15:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-3',
      title: 'Appliance Installment (Facilité)',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 1, 3),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 3)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-4',
      title: 'Sonelgaz Gas & Electricity',
      amount: 4600,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 1, 8),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 8)}T11:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-5',
      title: 'Monthly Groceries & Produce',
      amount: 25500,
      type: 'expense',
      category: 'Food & Groceries',
      date: monthDay(today, 1, 14),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 14)}T17:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-6',
      title: 'Transport & Naftal Fuel',
      amount: 7800,
      type: 'expense',
      category: 'Transport & Fuel',
      date: monthDay(today, 1, 20),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 20)}T12:00:00.000Z`,
    },
    {
      id: 'demo-tx-m1-7',
      title: 'Winter Apparel & Home Items',
      amount: 9500,
      type: 'expense',
      category: 'Shopping',
      date: monthDay(today, 1, 24),
      isDemo: true,
      createdAt: `${monthDay(today, 1, 24)}T16:00:00.000Z`,
    },

    // Month -2
    {
      id: 'demo-tx-m2-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 85000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 2, 1),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-m2-2',
      title: 'Appliance Installment (Facilité)',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 2, 3),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 3)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m2-3',
      title: 'Sonelgaz Gas & Electricity',
      amount: 5100,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 2, 6),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 6)}T10:30:00.000Z`,
    },
    {
      id: 'demo-tx-m2-4',
      title: 'Groceries & Household Staples',
      amount: 24800,
      type: 'expense',
      category: 'Food & Groceries',
      date: monthDay(today, 2, 11),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 11)}T18:00:00.000Z`,
    },
    {
      id: 'demo-tx-m2-5',
      title: 'SEAAL Water & Idoom Fibre',
      amount: 4400,
      type: 'expense',
      category: 'Utilities & Telecom',
      date: monthDay(today, 2, 15),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 15)}T11:00:00.000Z`,
    },
    {
      id: 'demo-tx-m2-6',
      title: 'Fuel & Car Servicing',
      amount: 10500,
      type: 'expense',
      category: 'Transport & Fuel',
      date: monthDay(today, 2, 21),
      isDemo: true,
      createdAt: `${monthDay(today, 2, 21)}T14:00:00.000Z`,
    },

    // Month -3
    {
      id: 'demo-tx-m3-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 82000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 3, 1),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-m3-2',
      title: 'Freelance Web Maintenance',
      amount: 25000,
      type: 'income',
      category: 'Freelance',
      date: monthDay(today, 3, 19),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 19)}T16:00:00.000Z`,
    },
    {
      id: 'demo-tx-m3-3',
      title: 'Appliance Installment (Facilité)',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 3, 3),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 3)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m3-4',
      title: 'Sonelgaz Gas & Electricity',
      amount: 4200,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 3, 7),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 7)}T10:30:00.000Z`,
    },
    {
      id: 'demo-tx-m3-5',
      title: 'Groceries & Weekly Souk',
      amount: 23900,
      type: 'expense',
      category: 'Food & Groceries',
      date: monthDay(today, 3, 12),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 12)}T17:00:00.000Z`,
    },
    {
      id: 'demo-tx-m3-6',
      title: 'Dental Clinic Visit',
      amount: 7500,
      type: 'expense',
      category: 'Healthcare',
      date: monthDay(today, 3, 23),
      isDemo: true,
      createdAt: `${monthDay(today, 3, 23)}T11:30:00.000Z`,
    },

    // Month -4
    {
      id: 'demo-tx-m4-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 82000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 4, 1),
      isDemo: true,
      createdAt: `${monthDay(today, 4, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-m4-2',
      title: 'Personal Debt Installment',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 4, 3),
      isDemo: true,
      createdAt: `${monthDay(today, 4, 3)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m4-3',
      title: 'Sonelgaz Gas & Electricity',
      amount: 4800,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 4, 9),
      isDemo: true,
      createdAt: `${monthDay(today, 4, 9)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m4-4',
      title: 'Groceries & Dining',
      amount: 25400,
      type: 'expense',
      category: 'Food & Groceries',
      date: monthDay(today, 4, 15),
      isDemo: true,
      createdAt: `${monthDay(today, 4, 15)}T18:00:00.000Z`,
    },
    {
      id: 'demo-tx-m4-5',
      title: 'Bejaïa Weekend Trip',
      amount: 14000,
      type: 'expense',
      category: 'Entertainment',
      date: monthDay(today, 4, 22),
      isDemo: true,
      createdAt: `${monthDay(today, 4, 22)}T12:00:00.000Z`,
    },

    // Month -5
    {
      id: 'demo-tx-m5-1',
      title: 'Monthly Salary — CCP Transfer',
      amount: 82000,
      type: 'income',
      category: 'Salary',
      date: monthDay(today, 5, 1),
      isDemo: true,
      createdAt: `${monthDay(today, 5, 1)}T09:00:00.000Z`,
    },
    {
      id: 'demo-tx-m5-2',
      title: 'Personal Debt Installment',
      amount: 12000,
      type: 'expense',
      category: 'Debt & Installments',
      date: monthDay(today, 5, 3),
      isDemo: true,
      createdAt: `${monthDay(today, 5, 3)}T10:00:00.000Z`,
    },
    {
      id: 'demo-tx-m5-3',
      title: 'Sonelgaz Gas & Electricity',
      amount: 4500,
      type: 'expense',
      category: 'Gas & Electricity',
      date: monthDay(today, 5, 8),
      isDemo: true,
      createdAt: `${monthDay(today, 5, 8)}T10:30:00.000Z`,
    },
    {
      id: 'demo-tx-m5-4',
      title: 'Groceries & Household',
      amount: 22500,
      type: 'expense',
      category: 'Food & Groceries',
      date: monthDay(today, 5, 16),
      isDemo: true,
      createdAt: `${monthDay(today, 5, 16)}T17:00:00.000Z`,
    },
    {
      id: 'demo-tx-m5-5',
      title: 'Transport & Telecom',
      amount: 8800,
      type: 'expense',
      category: 'Transport & Fuel',
      date: monthDay(today, 5, 25),
      isDemo: true,
      createdAt: `${monthDay(today, 5, 25)}T13:00:00.000Z`,
    },
  ];

  const seen = new Set<string>();
  return [...currentMonthEntries, ...historicalMonths].filter((tx) => {
    if (seen.has(tx.id)) return false;
    seen.add(tx.id);
    return true;
  });
}

export function createDemoBudgets(referenceDate: Date = new Date()): Budget[] {
  const currentMonth = toYearMonth(referenceDate);
  return [
    {
      id: 'demo-b-1',
      category: 'Food & Groceries',
      limit: 26000,
      month: currentMonth,
      isDemo: true,
    },
    {
      id: 'demo-b-2',
      category: 'Debt & Installments',
      limit: 15000,
      month: currentMonth,
      isDemo: true,
    },
    {
      id: 'demo-b-3',
      category: 'Gas & Electricity',
      limit: 5000,
      month: currentMonth,
      isDemo: true,
    },
    {
      id: 'demo-b-4',
      category: 'Utilities & Telecom',
      limit: 5000,
      month: currentMonth,
      isDemo: true,
    },
    {
      id: 'demo-b-5',
      category: 'Transport & Fuel',
      limit: 8000,
      month: currentMonth,
      isDemo: true,
    },
  ];
}

export function createDemoGoals(referenceDate: Date = new Date()): SavingsGoal[] {
  const nextYear = new Date(
    referenceDate.getFullYear() + 1,
    referenceDate.getMonth(),
    1
  );
  const sixMonths = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 6,
    15
  );
  const fourMonths = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 4,
    20
  );

  return [
    {
      id: 'demo-g-1',
      name: '6-Month Emergency Reserve',
      targetAmount: 360000,
      currentAmount: 210000,
      targetDate: toISODate(nextYear),
      isDemo: true,
    },
    {
      id: 'demo-g-2',
      name: 'Early Debt Payoff Reserve',
      targetAmount: 140000,
      currentAmount: 85000,
      targetDate: toISODate(sixMonths),
      isDemo: true,
    },
    {
      id: 'demo-g-3',
      name: 'Coastal Summer Trip — Jijel',
      targetAmount: 90000,
      currentAmount: 52000,
      targetDate: toISODate(fourMonths),
      isDemo: true,
    },
  ];
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  currencyStyle: 'suffix',
  showBalances: true,
  defaultOverviewMode: 'monthly',
  showDemoBadge: false,
};
