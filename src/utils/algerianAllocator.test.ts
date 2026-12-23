import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAlgerianPayAllocation } from './algerianAllocator';

test('allocates 120,000 DZD single Algiers studio rent with realistic food, gas & elec, utilities, and savings', () => {
  const plan = calculateAlgerianPayAllocation({
    monthlyPay: 120000,
    housing: 'rent_studio',
    household: 'single',
    transport: 'public',
    city: 'algiers_oran',
  });

  assert.equal(plan.totalBudgeted + plan.recommendedSavings, 120000);
  assert.ok(plan.recommendedSavings > 0);

  const food = plan.allocations.find((a) => a.category === 'Food & Groceries');
  const rent = plan.allocations.find((a) => a.category === 'Housing & Rent');
  const gasElec = plan.allocations.find((a) => a.category === 'Gas & Electricity');
  const utilities = plan.allocations.find((a) => a.category === 'Utilities & Telecom');

  assert.ok(food && food.amount >= 18000 && food.amount <= 30000);
  assert.ok(rent && rent.amount >= 30000 && rent.amount <= 45000);
  assert.ok(gasElec && gasElec.amount >= 3500 && gasElec.amount <= 6500);
  assert.ok(utilities && utilities.amount >= 3500 && utilities.amount <= 6500);
});

test('omits Housing & Rent and replaces it with Gas & Electricity and Debt & Installments on no-rent Algerian profile', () => {
  const plan = calculateAlgerianPayAllocation({
    monthlyPay: 85000,
    housing: 'living_family',
    household: 'single',
    transport: 'car',
    city: 'regional',
    debtMode: 'standard',
  });

  assert.equal(plan.totalBudgeted + plan.recommendedSavings, 85000);
  const rent = plan.allocations.find((a) => a.category === 'Housing & Rent');
  assert.equal(rent, undefined);

  const gasElec = plan.allocations.find((a) => a.category === 'Gas & Electricity');
  const debt = plan.allocations.find((a) => a.category === 'Debt & Installments');
  const transport = plan.allocations.find((a) => a.category === 'Transport & Fuel');

  assert.ok(gasElec && gasElec.amount >= 3500);
  assert.ok(debt && debt.amount >= 9000 && debt.amount <= 15000);
  assert.ok(transport && transport.amount >= 9000);
  assert.ok(plan.savingsPct >= 15);
});

test('never exceeds monthlyPay even on modest 45,000 DZD pay with family rent', () => {
  const plan = calculateAlgerianPayAllocation({
    monthlyPay: 45000,
    housing: 'rent_family',
    household: 'family',
    transport: 'public',
    city: 'algiers_oran',
  });

  assert.equal(plan.totalBudgeted + plan.recommendedSavings, 45000);
  assert.ok(plan.totalBudgeted <= 45000);
  assert.ok(plan.tightBudgetWarning !== null);
});

test('returns 0 DZD across all categories and savings when starting at 0 pay', () => {
  const plan = calculateAlgerianPayAllocation({
    monthlyPay: 0,
    housing: 'living_family',
    household: 'single',
    transport: 'public',
    city: 'algiers_oran',
    debtMode: 'standard',
  });

  assert.equal(plan.monthlyPay, 0);
  assert.equal(plan.totalBudgeted, 0);
  assert.equal(plan.recommendedSavings, 0);
  assert.equal(plan.savingsPct, 0);
  assert.ok(plan.allocations.every((a) => a.amount === 0));
});
