/**
 * Pouch comparison schema and seed dataset for Chaso (chaso.site).
 *
 * Non-claim editorial dataset: describes ingredients, flavour, texture,
 * pouch size, price, and format only. Unverified specs are left as null (TBC)
 * until updated live via /admin.
 */

export interface PouchEntry {
  id: string;
  brand: string;
  name: string;
  manufacturer: string;
  flavour: string;
  caffeineMg: number | null;
  pouchCount: number | null;
  tinPrice: number | null;
  sugarFree: boolean;
  ingredients: string[];
  manufacturerWarnings: string;
  verifiedAt: string;
  priceSourceUrl: string;
  isAffiliate: boolean;
  affiliateUrl?: string;
  firstHandTested: boolean;
  tastingNotes: string[];
  imageUrl?: string;
  linkedReviewSlug?: string;
}

export function calculateTotalCaffeineMg(
  entry: Pick<PouchEntry, 'caffeineMg' | 'pouchCount'>,
): number | null {
  if (
    entry.caffeineMg === null ||
    entry.pouchCount === null ||
    entry.caffeineMg <= 0 ||
    entry.pouchCount <= 0
  ) {
    return null;
  }
  return entry.caffeineMg * entry.pouchCount;
}

export function calculateCostPer100Mg(
  entry: Pick<PouchEntry, 'tinPrice' | 'caffeineMg' | 'pouchCount'>,
): number | null {
  const totalMg = calculateTotalCaffeineMg(entry);
  if (entry.tinPrice === null || entry.tinPrice < 0 || totalMg === null || totalMg <= 0) {
    return null;
  }
  return (entry.tinPrice / totalMg) * 100;
}

export function formatGbp(value: number | null): string {
  if (value === null || Number.isNaN(value)) return 'TBC';
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export const DEFAULT_WARNINGS =
  'Contains caffeine. Not recommended for children or pregnant women. Adults 18+ only.';

export const SEED_POUCHES: PouchEntry[] = [
  {
    id: 'cafero-vanilla-latte',
    brand: 'Cafero',
    name: 'Vanilla Latte',
    manufacturer: 'Luna Corporate',
    flavour: 'Vanilla Latte',
    caffeineMg: null,
    pouchCount: null,
    tinPrice: null,
    sugarFree: true,
    ingredients: ['TBC — confirm from tin label'],
    manufacturerWarnings: `${DEFAULT_WARNINGS} Specs currently TBC pending physical label verification.`,
    verifiedAt: '2026-12-18',
    priceSourceUrl: '',
    isAffiliate: false,
    affiliateUrl: '',
    firstHandTested: true,
    tastingNotes: [
      'Specs, tin price, and exact ingredient list marked TBC — update live in /admin.',
    ],
    imageUrl: '',
    linkedReviewSlug: 'how-cost-per-100mg-works',
  },
  {
    id: 'its-cola',
    brand: "it's",
    name: 'Cola',
    manufacturer: 'Tough Code Ltd.',
    flavour: 'Cola',
    caffeineMg: null,
    pouchCount: null,
    tinPrice: null,
    sugarFree: true,
    ingredients: ['TBC — confirm from tin label'],
    manufacturerWarnings: `${DEFAULT_WARNINGS} Specs currently TBC pending physical label verification.`,
    verifiedAt: '2026-12-18',
    priceSourceUrl: '',
    isAffiliate: false,
    affiliateUrl: '',
    firstHandTested: true,
    tastingNotes: [
      'Manufactured by Tough Code Ltd. Specs, tin price, and ingredient list marked TBC — update live in /admin.',
    ],
    imageUrl: '',
    linkedReviewSlug: 'cafero-vanilla-latte-and-its-cola-notes',
  },
];
