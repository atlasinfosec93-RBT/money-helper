import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseVoiceExpenseLocally, sanitizeScannedDraft } from './receiptAndVoice.ts';

describe('receiptAndVoice utilities', () => {
  it('parses Arabic spoken expense phrases with Arabic or Latin numerals into whole DZD', () => {
    const parsed = parseVoiceExpenseLocally('فاتورة سونلغاز ٤٥٠٠ دج', '2026-05-10');
    assert.equal(parsed.amount, 4500);
    assert.equal(parsed.type, 'expense');
    assert.equal(parsed.category, 'Gas & Electricity');
    assert.equal(parsed.date, '2026-05-10');
  });

  it('parses French and English salary and grocery voice notes accurately', () => {
    const fr = parseVoiceExpenseLocally('Courses Ardis 6200 da', '2026-05-10');
    assert.equal(fr.amount, 6200);
    assert.equal(fr.category, 'Food & Groceries');

    const en = parseVoiceExpenseLocally('Monthly salary 85000 dinars', '2026-05-10');
    assert.equal(en.amount, 85000);
    assert.equal(en.type, 'income');
    assert.equal(en.category, 'Salary');
  });

  it('sanitizes AI receipt outputs to valid categories and integer DZD amounts', () => {
    const clean = sanitizeScannedDraft(
      {
        title: 'Sonelgaz Alger',
        amount: 3420.6,
        type: 'expense',
        category: 'Unknown Category',
        date: 'bad-date',
        notes: 'Q2 billing',
      },
      '2026-05-10'
    );
    assert.equal(clean.amount, 3421);
    assert.equal(clean.category, 'Other Expense');
    assert.equal(clean.date, '2026-05-10');
  });
});
