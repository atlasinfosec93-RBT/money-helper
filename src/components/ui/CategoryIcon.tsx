import React from 'react';
import {
  Briefcase,
  Building2,
  Car,
  Coffee,
  CreditCard,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import type { TransactionType } from '../../types/finance';

interface CategoryIconProps {
  category: string;
  type: TransactionType;
  size?: 'sm' | 'md';
}

function resolveCategoryIcon(category: string): React.ComponentType<{ className?: string }> {
  switch (category) {
    case 'Salary':
      return Wallet;
    case 'Freelance':
      return Laptop;
    case 'Business':
      return Briefcase;
    case 'Investments':
      return TrendingUp;
    case 'Family & Gifts':
      return Gift;
    case 'Food & Groceries':
      return ShoppingCart;
    case 'Gas & Electricity':
      return Zap;
    case 'Debt & Installments':
      return CreditCard;
    case 'Utilities & Telecom':
      return Wifi;
    case 'Transport & Fuel':
      return Car;
    case 'Dining & Café':
      return Coffee;
    case 'Healthcare':
      return HeartPulse;
    case 'Shopping':
      return ShoppingBag;
    case 'Education':
      return GraduationCap;
    case 'Entertainment':
      return Film;
    case 'Housing & Rent':
      return Home;
    case 'Other Income':
      return Building2;
    default:
      return MoreHorizontal;
  }
}

export function CategoryIcon({
  category,
  type,
  size = 'md',
}: CategoryIconProps) {
  const Icon = resolveCategoryIcon(category);
  const isIncome = type === 'income';
  const boxClass =
    size === 'sm'
      ? 'w-8 h-8 rounded-[10px]'
      : 'w-9 h-9 rounded-xl';
  const iconClass = size === 'sm' ? 'w-[15px] h-[15px]' : 'w-[17px] h-[17px]';

  return (
    <span
      aria-hidden="true"
      className={`${boxClass} shrink-0 flex items-center justify-center border transition-colors ${
        isIncome
          ? 'bg-[var(--accent-soft)] border-[var(--border-accent)] text-[var(--accent)]'
          : 'bg-[var(--surface-elevated)] border-[var(--border)] text-[var(--text-secondary)]'
      }`}
    >
      <Icon className={iconClass} />
    </span>
  );
}
