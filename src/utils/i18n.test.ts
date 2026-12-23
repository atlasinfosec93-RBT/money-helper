import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../types/finance';
import { formatDZD } from './formatters';
import { formatDaysCount, formatEntriesCount, t, translateCategory, translateRange } from './i18n';

test('translates all income and expense categories cleanly in EN, FR, and AR', () => {
  for (const cat of [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]) {
    assert.ok(translateCategory(cat, 'en').length > 0);
    assert.ok(translateCategory(cat, 'fr').length > 0);
    assert.ok(translateCategory(cat, 'ar').length > 0);
  }
  assert.equal(translateCategory('Food & Groceries', 'fr'), 'Courses & Alimentation');
  assert.equal(translateCategory('Food & Groceries', 'ar'), 'المواد الغذائية والتسوق');
});

test('translates date ranges and UI keys across all three languages', () => {
  assert.equal(translateRange('this_month', 'fr'), 'Ce mois');
  assert.equal(translateRange('this_month', 'ar'), 'هذا الشهر');
  assert.equal(t('fr', 'navBudgets'), 'Budgets');
  assert.equal(t('ar', 'navBudgets'), 'الميزانيات');
  assert.equal(t('ar', 'target20'), 'الهدف \u206620%\u2069');
});

test('formats day countdown badges, entry counts, and Arabic DZD currency cleanly', () => {
  assert.equal(formatDaysCount(31, 'en'), '31d');
  assert.equal(formatDaysCount(31, 'fr'), '31j');
  assert.equal(formatDaysCount(1, 'ar'), 'يوم واحد');
  assert.equal(formatDaysCount(2, 'ar'), 'يومين');
  assert.equal(formatDaysCount(5, 'ar'), '5 أيام');
  assert.equal(formatDaysCount(31, 'ar'), '31 يوماً');

  assert.equal(formatEntriesCount(1, 'en'), '1 entry');
  assert.equal(formatEntriesCount(3, 'en'), '3 entries');
  assert.equal(formatEntriesCount(1, 'fr'), '1 opération');
  assert.equal(formatEntriesCount(1, 'ar'), 'عملية واحدة');
  assert.equal(formatEntriesCount(2, 'ar'), 'عمليتان');
  assert.equal(formatEntriesCount(5, 'ar'), '5 عمليات');
  assert.equal(formatEntriesCount(12, 'ar'), '12 عملية');

  assert.equal(formatDZD(12000, { lang: 'ar' }), '12,000 دج');
  assert.equal(formatDZD(12000, { lang: 'ar', style: 'prefix' }), 'دج 12,000');
  assert.equal(formatDZD(-4500, { lang: 'ar', signed: true }), '\u2066-4,500\u2069 دج');
});
