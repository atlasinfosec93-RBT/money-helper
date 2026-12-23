import type { AppLanguage } from '../types/finance';

export type HousingMode = 'living_family' | 'rent_studio' | 'rent_family';
export type HouseholdSize = 'single' | 'couple' | 'family';
export type TransportMode = 'public' | 'car';
export type CityTier = 'algiers_oran' | 'regional';
export type DebtMode = 'none' | 'standard' | 'heavy';

export interface AllocatorProfile {
  monthlyPay: number; // Integer DZD >= 0
  housing: HousingMode;
  household: HouseholdSize;
  transport: TransportMode;
  city: CityTier;
  debtMode?: DebtMode;
}

export const ALLOCATOR_STORAGE_KEY = 'dzd_finance_v3_allocator_profile';

export const DEFAULT_ALLOCATOR_PROFILE: AllocatorProfile = {
  monthlyPay: 0,
  housing: 'living_family',
  household: 'single',
  transport: 'public',
  city: 'algiers_oran',
  debtMode: 'standard',
};

export function loadAllocatorProfile(): AllocatorProfile {
  try {
    const raw = window.localStorage.getItem(ALLOCATOR_STORAGE_KEY);
    if (!raw) return DEFAULT_ALLOCATOR_PROFILE;
    const parsed = JSON.parse(raw) as Partial<AllocatorProfile>;
    return {
      ...DEFAULT_ALLOCATOR_PROFILE,
      ...parsed,
      monthlyPay:
        typeof parsed.monthlyPay === 'number' && parsed.monthlyPay >= 0
          ? Math.round(parsed.monthlyPay)
          : DEFAULT_ALLOCATOR_PROFILE.monthlyPay,
    };
  } catch {
    return DEFAULT_ALLOCATOR_PROFILE;
  }
}

export function saveAllocatorProfile(profile: AllocatorProfile): void {
  try {
    window.localStorage.setItem(ALLOCATOR_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage failures
  }
}

export interface AllocatedCategoryItem {
  category: string;
  amount: number; // Integer DZD
  sharePct: number; // Percentage of monthlyPay (0..100)
  tier: 'essential' | 'lifestyle';
  rationale: string;
}

export interface AllocationPlan {
  monthlyPay: number;
  allocations: AllocatedCategoryItem[];
  totalBudgeted: number;
  recommendedSavings: number;
  savingsPct: number;
  essentialTotal: number;
  lifestyleTotal: number;
  tightBudgetWarning: string | null;
}

function roundToNearest500(value: number): number {
  if (value <= 0) return 0;
  return Math.max(500, Math.round(value / 500) * 500);
}

/**
 * Computes a realistic Algerian Dinar (DZD) monthly budget allocation
 * grounded in average Algerian household & individual costs:
 * - No-rent default replaces rent with Gas & Electricity (Sonelgaz) and Debt & Installments
 * - Real Algerian benchmarks for groceries, SEAAL/Idoom/Mobilis, Naftal/transit, healthcare, and savings
 *
 * Guarantee: sum(allocations.amount) + recommendedSavings === monthlyPay
 */
export function calculateAlgerianPayAllocation(
  profile: AllocatorProfile,
  lang: AppLanguage = 'en'
): AllocationPlan {
  const isZeroPay = !Number.isFinite(profile.monthlyPay) || profile.monthlyPay <= 0;
  const pay = isZeroPay ? 0 : Math.max(1000, Math.round(profile.monthlyPay));
  const debtMode: DebtMode =
    profile.debtMode ?? (profile.housing === 'living_family' ? 'standard' : 'none');

  // 1. Base Algerian price anchors (DZD/month)
  const cityRentFactor = profile.city === 'algiers_oran' ? 1.0 : 0.72;
  const cityLivingFactor = profile.city === 'algiers_oran' ? 1.0 : 0.9;

  const baseRent =
    profile.housing === 'living_family'
      ? 0
      : profile.housing === 'rent_studio'
        ? Math.round(38000 * cityRentFactor)
        : Math.round(52000 * cityRentFactor);

  // Average Algerian food & market basket without rent
  const baseGroceries =
    profile.household === 'single'
      ? Math.round(21000 * cityLivingFactor)
      : profile.household === 'couple'
        ? Math.round(32000 * cityLivingFactor)
        : Math.round(44000 * cityLivingFactor);

  // Sonelgaz Gas & Electricity monthly reserve (reflecting quarterly Sonelgaz bills averaged monthly)
  const baseGasElec =
    profile.household === 'single'
      ? 4000
      : profile.household === 'couple'
        ? 5000
        : 6500;

  // Debt & Installments (personal loan / vente par facilité / monthly credit obligations)
  const baseDebt =
    debtMode === 'none'
      ? 0
      : debtMode === 'standard'
        ? Math.max(5000, Math.min(20000, roundToNearest500(pay * 0.13)))
        : Math.max(8000, Math.min(35000, roundToNearest500(pay * 0.22)));

  // Water (SEAAL/ADE) + Home Internet (Idoom) + Mobile Flexy (Mobilis/Djezzy/Ooredoo)
  const baseUtilities =
    profile.household === 'single'
      ? 4000
      : profile.household === 'couple'
        ? 5000
        : 6000;

  // Transport & Naftal fuel
  const baseTransport =
    profile.transport === 'car'
      ? Math.round(11500 * cityLivingFactor)
      : Math.round(4500 * cityLivingFactor);

  const baseHealthcare =
    profile.household === 'single'
      ? 3000
      : profile.household === 'couple'
        ? 4500
        : 6000;

  const cityName =
    profile.city === 'algiers_oran'
      ? lang === 'fr'
        ? 'Alger/Oran'
        : lang === 'ar'
          ? 'الجزائر/وهران'
          : 'Algiers/Oran'
      : lang === 'fr'
        ? 'Autre wilaya'
        : lang === 'ar'
          ? 'ولاية أخرى'
          : 'Regional';

  const rawEssentials = [
    {
      category: 'Housing & Rent',
      base: baseRent,
      minFloor: baseRent > 0 ? Math.min(baseRent, Math.round(pay * 0.42)) : 0,
      rationale:
        profile.housing === 'rent_studio'
          ? lang === 'fr'
            ? `Loyer mensuel studio / F2 (${cityName})`
            : lang === 'ar'
              ? `كراء شهري ستوديو / F2 (${cityName})`
              : `${cityName} studio / F2 monthly lease`
          : lang === 'fr'
            ? `Loyer mensuel F3 familial (${cityName})`
            : lang === 'ar'
              ? `كراء شقة عائلية F3 (${cityName})`
              : `${cityName} family F3 apartment rent`,
    },
    {
      category: 'Food & Groceries',
      base: baseGroceries,
      minFloor: Math.round(baseGroceries * 0.68),
      rationale:
        profile.household === 'single'
          ? lang === 'fr'
            ? 'Pain, lait, légumes, viandes & courses (~5 200 DZD/sem)'
            : lang === 'ar'
              ? 'خبز، حليب، خضر، لحوم ومواد أساسية (~5,200 دج/أسبوع)'
              : 'Bread, produce, poultry/meat & pantry (~5,200 DZD/wk)'
          : profile.household === 'couple'
            ? lang === 'fr'
              ? 'Courses pour deux & marché hebdomadaire (~8 000 DZD/sem)'
              : lang === 'ar'
                ? 'مقتنيات لشخصين والسوق الأسبوعي (~8,000 دج/أسبوع)'
                : 'Two-person market staples & meat (~8,000 DZD/wk)'
            : lang === 'fr'
              ? 'Panier familial, boulangerie & marché (~11 000 DZD/sem)'
              : lang === 'ar'
                ? 'مواد غذائية للعائلة، مخبزة والسوق (~11,000 دج/أسبوع)'
                : 'Family grocery basket, bakery & weekly souk (~11,000 DZD/wk)',
    },
    {
      category: 'Gas & Electricity',
      base: baseGasElec,
      minFloor: 2500,
      rationale:
        lang === 'fr'
          ? 'Provision mensuelle facture Sonelgaz (gaz & électricité)'
          : lang === 'ar'
            ? 'تخصيص شهري لفاتورة سونلغاز (الغاز والكهرباء)'
            : 'Monthly reserve for Sonelgaz gas & electricity bills',
    },
    {
      category: 'Debt & Installments',
      base: baseDebt,
      minFloor: debtMode === 'none' ? 0 : Math.min(baseDebt, Math.round(pay * 0.1)),
      rationale:
        debtMode === 'heavy'
          ? lang === 'fr'
            ? 'Remboursement mensuel crédits, facilités & dettes'
            : lang === 'ar'
              ? 'أقساط شهرية مرتفعة وسداد الديون والالتزامات'
              : 'Higher monthly loan, facilité & personal debt repayment'
          : lang === 'fr'
            ? 'Mensualités, achats par facilité & remboursement de dettes'
            : lang === 'ar'
              ? 'سداد الديون الشخصية أو أقساط الشراء بالتقسيط'
              : 'Monthly installment (facilité) or personal debt repayment',
    },
    {
      category: 'Utilities & Telecom',
      base: baseUtilities,
      minFloor: 2500,
      rationale:
        lang === 'fr'
          ? 'Eau (SEAAL/ADE), Internet Idoom Fibre/4G & forfait mobile'
          : lang === 'ar'
            ? 'الماء (سيال/ADE)، إنترنت إيدوم وشحن الهاتف'
            : 'Water (SEAAL/ADE), Idoom internet & mobile flexy',
    },
    {
      category: 'Transport & Fuel',
      base: baseTransport,
      minFloor: profile.transport === 'car' ? 7000 : 2500,
      rationale:
        profile.transport === 'car'
          ? lang === 'fr'
            ? 'Carburant Naftal, vidange/entretien & péages'
            : lang === 'ar'
              ? 'وقود نفطال وصيانة السيارة والطريق السيار'
              : 'Naftal fuel refills, oil/maintenance & highway tolls'
          : lang === 'fr'
            ? 'Bus/tramway & trajets Yassir ou taxi occasionnels'
            : lang === 'ar'
              ? 'نقل عمومي وترامواي ورحلات ياسير/طاكسي'
              : 'Bus/tramway pass & occasional Yassir/taxi rides',
    },
    {
      category: 'Healthcare',
      base: baseHealthcare,
      minFloor: 1500,
      rationale:
        lang === 'fr'
          ? 'Pharmacie, consultations & marge CNAS'
          : lang === 'ar'
            ? 'صيدلية وفحوصات طبية واحتياط العلاج'
            : 'Pharmacy, routine checkups & CNAS co-pay buffer',
    },
  ].filter((item) => item.base > 0 || (isZeroPay && item.category === 'Debt & Installments' && debtMode !== 'none'));

  if (isZeroPay) {
    const zeroLifestyle = [
      {
        category: 'Dining & Café',
        rationale:
          lang === 'fr'
            ? 'Cafés (80–150 DZD), déjeuners rapides & sorties'
            : lang === 'ar'
              ? 'قهوة (80–150 دج) ووجبات سريعة وخرجات'
              : 'Coffee (80–150 DZD), quick lunches & weekend outings',
      },
      {
        category: 'Shopping',
        rationale:
          lang === 'fr'
            ? 'Vêtements, hygiène & articles de maison'
            : lang === 'ar'
              ? 'ملابس ومستلزمات شخصية والمنزل'
              : 'Clothing, personal care & home essentials',
      },
      {
        category: 'Education',
        rationale:
          lang === 'fr'
            ? 'Livres, formations & développement personnel'
            : lang === 'ar'
              ? 'كتب ودورات تكوينية وتطوير المهارات'
              : 'Books, training courses & skill development',
      },
      {
        category: 'Entertainment',
        rationale:
          lang === 'fr'
            ? 'Sport, sorties, abonnements & week-end'
            : lang === 'ar'
              ? 'رياضة وترفيه واشتراكات وعطلة الأسبوع'
              : 'Sports, outings, streaming & weekend leisure',
      },
    ];

    return {
      monthlyPay: 0,
      allocations: [
        ...rawEssentials.map((item) => ({
          category: item.category,
          amount: 0,
          sharePct: 0,
          tier: 'essential' as const,
          rationale: item.rationale,
        })),
        ...zeroLifestyle.map((item) => ({
          category: item.category,
          amount: 0,
          sharePct: 0,
          tier: 'lifestyle' as const,
          rationale: item.rationale,
        })),
      ],
      totalBudgeted: 0,
      recommendedSavings: 0,
      savingsPct: 0,
      essentialTotal: 0,
      lifestyleTotal: 0,
      tightBudgetWarning: null,
    };
  }

  const rawEssentialSum = rawEssentials.reduce((s, e) => s + e.base, 0);

  // Target reserving ~15-20%+ for savings + lifestyle when income allows
  const desiredEssentialBudget = Math.round(pay * 0.72);
  let essentialAmounts: number[] = [];

  if (rawEssentialSum <= desiredEssentialBudget) {
    const comfortBoost = Math.min(
      1.2,
      1 + Math.max(0, (pay - rawEssentialSum * 1.38) / (pay * 3.2))
    );
    essentialAmounts = rawEssentials.map((e) => {
      const keepFixed =
        e.category === 'Housing & Rent' || e.category === 'Debt & Installments';
      const factor = keepFixed ? 1 : comfortBoost;
      return roundToNearest500(e.base * factor);
    });
  } else if (rawEssentialSum <= pay * 0.92) {
    const ratio = (pay * 0.84) / rawEssentialSum;
    essentialAmounts = rawEssentials.map((e) =>
      Math.max(
        roundToNearest500(e.minFloor),
        roundToNearest500(e.base * ratio)
      )
    );
  } else {
    const cap = Math.round(pay * 0.9);
    const ratio = cap / rawEssentialSum;
    essentialAmounts = rawEssentials.map((e) =>
      Math.max(500, roundToNearest500(e.base * ratio))
    );
  }

  let essentialSum = essentialAmounts.reduce((a, b) => a + b, 0);
  if (essentialSum > pay) {
    const scale = (pay * 0.92) / essentialSum;
    essentialAmounts = essentialAmounts.map((v) =>
      Math.max(500, Math.floor((v * scale) / 500) * 500)
    );
    essentialSum = essentialAmounts.reduce((a, b) => a + b, 0);
    if (essentialSum > pay) {
      essentialAmounts[0] = Math.max(0, essentialAmounts[0] - (essentialSum - pay));
      essentialSum = essentialAmounts.reduce((a, b) => a + b, 0);
    }
  }

  const remainingAfterEssentials = Math.max(0, pay - essentialSum);

  // Target ~18-22% savings when income has room after essentials
  const targetSavings = Math.min(
    Math.round(remainingAfterEssentials * 0.58),
    roundToNearest500(pay * 0.22)
  );
  const discretionaryPool = Math.max(0, remainingAfterEssentials - targetSavings);

  const lifestyleTemplates = [
    {
      category: 'Dining & Café',
      weight: 0.36,
      rationale:
        lang === 'fr'
          ? 'Cafés (80–150 DZD), déjeuners rapides & sorties'
          : lang === 'ar'
            ? 'قهوة (80–150 دج) ووجبات سريعة وخرجات'
            : 'Coffee (80–150 DZD), quick lunches & weekend outings',
    },
    {
      category: 'Shopping',
      weight: 0.32,
      rationale:
        lang === 'fr'
          ? 'Vêtements, hygiène & articles de maison'
          : lang === 'ar'
            ? 'ملابس ومستلزمات شخصية والمنزل'
            : 'Clothing, personal care & home essentials',
    },
    {
      category: 'Education',
      weight: 0.16,
      rationale:
        lang === 'fr'
          ? 'Livres, formations & développement personnel'
          : lang === 'ar'
            ? 'كتب ودورات تكوينية وتطوير المهارات'
            : 'Books, training courses & skill development',
    },
    {
      category: 'Entertainment',
      weight: 0.16,
      rationale:
        lang === 'fr'
          ? 'Sport, sorties, abonnements & week-end'
          : lang === 'ar'
            ? 'رياضة وترفيه واشتراكات وعطلة الأسبوع'
            : 'Sports, outings, streaming & weekend leisure',
    },
  ];

  const lifestyleItems: AllocatedCategoryItem[] = [];
  if (discretionaryPool >= 4000) {
    let usedLifestyle = 0;
    for (let i = 0; i < lifestyleTemplates.length; i++) {
      const tpl = lifestyleTemplates[i];
      const rawVal = discretionaryPool * tpl.weight;
      const amt =
        i === lifestyleTemplates.length - 1
          ? Math.max(0, discretionaryPool - usedLifestyle)
          : Math.min(
              discretionaryPool - usedLifestyle,
              roundToNearest500(rawVal)
            );
      if (amt > 0) {
        usedLifestyle += amt;
        lifestyleItems.push({
          category: tpl.category,
          amount: amt,
          sharePct: Math.round((amt / pay) * 1000) / 10,
          tier: 'lifestyle',
          rationale: tpl.rationale,
        });
      }
    }
  } else if (discretionaryPool >= 1000) {
    lifestyleItems.push({
      category: 'Dining & Café',
      amount: discretionaryPool,
      sharePct: Math.round((discretionaryPool / pay) * 1000) / 10,
      tier: 'lifestyle',
      rationale:
        lang === 'fr'
          ? 'Cafés, collations & petites sorties'
          : lang === 'ar'
            ? 'قهوة ومشروبات وخرجات خفيفة'
            : 'Coffee, snacks & light weekend spending',
    });
  }

  const essentialItems: AllocatedCategoryItem[] = rawEssentials.map(
    (item, idx) => {
      const amt = essentialAmounts[idx];
      return {
        category: item.category,
        amount: amt,
        sharePct: Math.round((amt / pay) * 1000) / 10,
        tier: 'essential',
        rationale: item.rationale,
      };
    }
  );

  const allocations = [...essentialItems, ...lifestyleItems];
  const totalBudgeted = allocations.reduce((s, a) => s + a.amount, 0);
  const recommendedSavings = Math.max(0, pay - totalBudgeted);
  const savingsPct = Math.round((recommendedSavings / pay) * 1000) / 10;

  let tightBudgetWarning: string | null = null;
  if (rawEssentialSum > pay * 0.85) {
    tightBudgetWarning =
      profile.housing !== 'living_family'
        ? lang === 'fr'
          ? 'Le loyer et les charges fixes dépassent 85 % de ce salaire. Les montants ont été ajustés.'
          : lang === 'ar'
            ? 'تكاليف الكراء والأساسيات تتجاوز 85% من هذا الراتب، وتم تكييف الحصص تلقائياً.'
            : 'Fixed living & rent costs exceed 85% of this pay. Essential categories were scaled to fit your income.'
        : lang === 'fr'
          ? 'Les dépenses essentielles et mensualités occupent la majorité de ce salaire ; les loisirs restent minimaux.'
          : lang === 'ar'
            ? 'المصاريف الأساسية والديون تستهلك أغلب هذا الراتب، وتم تقليص الكماليات.'
            : 'Essential bills & debt take most of this pay; lifestyle categories were kept minimal.';
  }

  return {
    monthlyPay: pay,
    allocations,
    totalBudgeted,
    recommendedSavings,
    savingsPct,
    essentialTotal: essentialItems.reduce((s, a) => s + a.amount, 0),
    lifestyleTotal: lifestyleItems.reduce((s, a) => s + a.amount, 0),
    tightBudgetWarning,
  };
}
