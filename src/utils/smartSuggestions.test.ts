import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../types/finance';
import {
  inferTransactionMeta,
  QUICK_TRANSACTION_TEMPLATES,
} from './smartSuggestions';

test('infers Food & Groceries from Algerian supermarkets and groceries', () => {
  const res = inferTransactionMeta('Groceries at Ardis');
  assert.deepEqual(res, { type: 'expense', category: 'Food & Groceries' });
});

test('infers Utilities & Telecom from Algerian telecom and water providers', () => {
  const res = inferTransactionMeta('Ooredoo fiber recharge');
  assert.deepEqual(res, { type: 'expense', category: 'Utilities & Telecom' });
});

test('infers Gas & Electricity and Debt & Installments in EN, FR, and AR', () => {
  assert.deepEqual(inferTransactionMeta('Sonelgaz quarterly gas & elec'), {
    type: 'expense',
    category: 'Gas & Electricity',
  });
  assert.deepEqual(inferTransactionMeta('فاتورة الغاز والكهرباء'), {
    type: 'expense',
    category: 'Gas & Electricity',
  });
  assert.deepEqual(inferTransactionMeta('Appliance installment facilité'), {
    type: 'expense',
    category: 'Debt & Installments',
  });
  assert.deepEqual(inferTransactionMeta('سداد دين شخصي'), {
    type: 'expense',
    category: 'Debt & Installments',
  });
});

test('infers Transport & Fuel from Yassir and Naftal', () => {
  assert.deepEqual(inferTransactionMeta('Yassir to Hydra'), {
    type: 'expense',
    category: 'Transport & Fuel',
  });
  assert.deepEqual(inferTransactionMeta('Naftal fuel tank'), {
    type: 'expense',
    category: 'Transport & Fuel',
  });
});

test('infers Salary income automatically from salary keywords', () => {
  assert.deepEqual(inferTransactionMeta('Monthly Salary'), {
    type: 'income',
    category: 'Salary',
  });
});

test('all quick templates map strictly to valid domain categories', () => {
  const incomeSet = new Set<string>(INCOME_CATEGORIES);
  const expenseSet = new Set<string>(EXPENSE_CATEGORIES);
  for (const tpl of QUICK_TRANSACTION_TEMPLATES) {
    if (tpl.type === 'income') {
      assert.equal(incomeSet.has(tpl.category), true, tpl.category);
    } else {
      assert.equal(expenseSet.has(tpl.category), true, tpl.category);
    }
  }
});

test('returns null when title is empty or unrecognized', () => {
  assert.equal(inferTransactionMeta(''), null);
  assert.equal(inferTransactionMeta('Misc item xyz'), null);
});
