import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type TransactionType,
} from '../types/finance';

export interface InferredTransactionMeta {
  type?: TransactionType;
  category: string;
}

const KEYWORD_RULES: Array<{
  keywords: string[];
  type?: TransactionType;
  category: string;
}> = [
  {
    keywords: [
      'salary',
      'paie',
      'payday',
      'wage',
      'salaire',
      'monthly pay',
      'راتب',
      'أجرة',
      'شهرية',
    ],
    type: 'income',
    category: 'Salary',
  },
  {
    keywords: [
      'freelance',
      'client',
      'mission',
      'consulting',
      'fiverr',
      'upwork',
      'عمل حر',
    ],
    type: 'income',
    category: 'Freelance',
  },
  {
    keywords: ['business', 'shop', 'store', 'sales', 'commerce', 'تجارة'],
    type: 'income',
    category: 'Business',
  },
  {
    keywords: [
      'dividend',
      'profit',
      'investment',
      'interest',
      'rental income',
      'استثمار',
    ],
    type: 'income',
    category: 'Investments',
  },
  {
    keywords: [
      'bonus',
      'prime',
      'refund',
      'gift',
      'family',
      'cashback',
      'cadeau',
      'هدية',
      'مكافأة',
    ],
    type: 'income',
    category: 'Family & Gifts',
  },
  {
    keywords: [
      'ardis',
      'uno',
      'carrefour',
      'grocery',
      'groceries',
      'supermarket',
      'superette',
      'market',
      'courses',
      'épicerie',
      'alimentation',
      'boulangerie',
      'boucherie',
      'bread',
      'khobz',
      'khodra',
      'meat',
      'chicken',
      'fruit',
      'milk',
      'water',
      'مواد غذائية',
      'تسوق',
      'خبز',
      'خضر',
      'لحم',
    ],
    type: 'expense',
    category: 'Food & Groceries',
  },
  {
    keywords: [
      'rent',
      'loyer',
      'apartment',
      'studio',
      'house',
      'mortgage',
      'kerya',
      'maintenance',
      'كراء',
      'إيجار',
      'سكن',
    ],
    type: 'expense',
    category: 'Housing & Rent',
  },
  {
    keywords: [
      'sonelgaz',
      'electricity',
      'electricite',
      'électricité',
      'gaz',
      'gas bill',
      'natural gas',
      'كهرباء',
      'غاز',
      'سونلغاز',
    ],
    type: 'expense',
    category: 'Gas & Electricity',
  },
  {
    keywords: [
      'debt',
      'dept',
      'loan',
      'installment',
      'installments',
      'facilite',
      'facilité',
      'mensualite',
      'mensualité',
      'dette',
      'credit',
      'crédit',
      'remboursement',
      'دين',
      'قرض',
      'قسط',
      'أقساط',
      'تقسيط',
      'سلف',
    ],
    type: 'expense',
    category: 'Debt & Installments',
  },
  {
    keywords: [
      'yassir',
      'heetch',
      'indrive',
      'taxi',
      'tram',
      'tramway',
      'metro',
      'bus',
      'train',
      'naftal',
      'fuel',
      'essence',
      'carburant',
      'diesel',
      'parking',
      'نقل',
      'وقود',
      'بنزين',
      'طاكسي',
      'ياسير',
    ],
    type: 'expense',
    category: 'Transport & Fuel',
  },
  {
    keywords: [
      'ade',
      'seaal',
      'water bill',
      'ooredoo',
      'djezzy',
      'mobilis',
      'idoom',
      'algerie telecom',
      'internet',
      'fiber',
      'fibre',
      'phone',
      'flexy',
      'recharge',
      'bill',
      'facture',
      'فاتورة',
      'ماء',
      'إنترنت',
      'هاتف',
      'فليكسي',
    ],
    type: 'expense',
    category: 'Utilities & Telecom',
  },
  {
    keywords: [
      'coffee',
      'cafe',
      'café',
      'espresso',
      'restaurant',
      'resto',
      'dinner',
      'lunch',
      'breakfast',
      'pizza',
      'tacos',
      'burger',
      'shawarma',
      'bakery',
      'patisserie',
      'قهوة',
      'مطعم',
      'مقهى',
      'غداء',
      'عشاء',
    ],
    type: 'expense',
    category: 'Dining & Café',
  },
  {
    keywords: [
      'pharmacy',
      'pharmacie',
      'doctor',
      'medecin',
      'médecin',
      'clinic',
      'dentist',
      'lab',
      'medicine',
      'hospital',
      'glasses',
      'santé',
      'صيدلية',
      'طبيب',
      'دواء',
    ],
    type: 'expense',
    category: 'Healthcare',
  },
  {
    keywords: [
      'clothes',
      'shoes',
      'zara',
      'shopping',
      'ouedkniss',
      'electronics',
      'laptop',
      'phone case',
      'vêtements',
      'achats',
      'ملابس',
      'مشتريات',
    ],
    type: 'expense',
    category: 'Shopping',
  },
  {
    keywords: [
      'cinema',
      'netflix',
      'spotify',
      'gym',
      'sport',
      'football',
      'gaming',
      'travel',
      'hotel',
      'beach',
      'loisirs',
      'ترفيه',
      'رياضة',
      'سفر',
    ],
    type: 'expense',
    category: 'Entertainment',
  },
  {
    keywords: [
      'course',
      'udemy',
      'book',
      'school',
      'tuition',
      'training',
      'livre',
      'école',
      'تعليم',
      'كتاب',
      'دورة',
    ],
    type: 'expense',
    category: 'Education',
  },
];

export function inferTransactionMeta(
  title: string
): InferredTransactionMeta | null {
  const normalized = title.trim().toLowerCase();
  if (normalized.length < 2) return null;

  for (const rule of KEYWORD_RULES) {
    for (const kw of rule.keywords) {
      if (normalized.includes(kw)) {
        return {
          type: rule.type,
          category: rule.category,
        };
      }
    }
  }
  return null;
}

export interface QuickTransactionTemplate {
  id: string;
  label: string;
  title: string;
  type: TransactionType;
  category: string;
  amount: number;
}

export const QUICK_TRANSACTION_TEMPLATES: QuickTransactionTemplate[] = [
  {
    id: 'tpl-groceries',
    label: 'Groceries',
    title: 'Weekly Groceries',
    type: 'expense',
    category: 'Food & Groceries',
    amount: 5500,
  },
  {
    id: 'tpl-gas-elec',
    label: 'Gas & Electricity',
    title: 'Sonelgaz Gas & Electricity',
    type: 'expense',
    category: 'Gas & Electricity',
    amount: 4500,
  },
  {
    id: 'tpl-debt',
    label: 'Debt / Installment',
    title: 'Monthly Installment',
    type: 'expense',
    category: 'Debt & Installments',
    amount: 10000,
  },
  {
    id: 'tpl-taxi',
    label: 'Yassir / Taxi',
    title: 'Yassir Ride',
    type: 'expense',
    category: 'Transport & Fuel',
    amount: 800,
  },
  {
    id: 'tpl-telecom',
    label: 'Phone / Internet',
    title: 'Phone & Internet Top-Up',
    type: 'expense',
    category: 'Utilities & Telecom',
    amount: 2000,
  },
  {
    id: 'tpl-salary',
    label: 'Monthly Pay',
    title: 'Monthly Salary',
    type: 'income',
    category: 'Salary',
    amount: 85000,
  },
];

export { EXPENSE_CATEGORIES, INCOME_CATEGORIES };
