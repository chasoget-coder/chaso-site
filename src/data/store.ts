/**
 * Repository store for Chaso (chaso.site).
 *
 * Uses localStorage + JSON export/import so the site runs with zero paid backend
 * costs today. To migrate to Supabase or Firebase later, implement the
 * `ChasoDataAdapter` interface and swap `localStorageAdapter`.
 */

import {DEFAULT_WARNINGS, PouchEntry, SEED_POUCHES} from './pouches';
import {ReviewArticle, ReviewCategory, SEED_REVIEWS} from './reviews';
import {sanitizeExternalUrl, sanitizeImageSrc} from '../utils/safeUrl';

export interface ChasoDataBundle {
  version: 1;
  exportedAt: string;
  pouches: PouchEntry[];
  reviews: ReviewArticle[];
}

export interface ChasoDataAdapter {
  load(): ChasoDataBundle;
  save(bundle: ChasoDataBundle): {ok: boolean; warning?: string};
  reset(): ChasoDataBundle;
}

const STORAGE_KEY = 'chaso_content_store_v1';

const VALID_CATEGORIES: ReviewCategory[] = ['First-hand review', 'Guide', 'Comparison'];

function sanitizePouch(raw: unknown): PouchEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
  const brand = typeof obj.brand === 'string' && obj.brand.trim() ? obj.brand.trim() : null;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : null;
  if (!id || !brand || !name) return null;

  const parseNullableNumber = (val: unknown): number | null => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const ingredients = Array.isArray(obj.ingredients)
    ? obj.ingredients.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
    : [];

  const tastingNotes = Array.isArray(obj.tastingNotes)
    ? obj.tastingNotes
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim())
        .slice(0, 5)
    : [];

  const safePriceSource = sanitizeExternalUrl(typeof obj.priceSourceUrl === 'string' ? obj.priceSourceUrl : '') ?? '';
  const safeAffiliate = sanitizeExternalUrl(typeof obj.affiliateUrl === 'string' ? obj.affiliateUrl : '') ?? '';
  const safeImage = sanitizeImageSrc(typeof obj.imageUrl === 'string' ? obj.imageUrl : '');

  return {
    id,
    brand,
    name,
    manufacturer: typeof obj.manufacturer === 'string' ? obj.manufacturer.trim() : '',
    flavour: typeof obj.flavour === 'string' && obj.flavour.trim() ? obj.flavour.trim() : name,
    caffeineMg: parseNullableNumber(obj.caffeineMg),
    pouchCount: parseNullableNumber(obj.pouchCount),
    tinPrice: parseNullableNumber(obj.tinPrice),
    sugarFree: typeof obj.sugarFree === 'boolean' ? obj.sugarFree : true,
    ingredients,
    manufacturerWarnings:
      typeof obj.manufacturerWarnings === 'string' && obj.manufacturerWarnings.trim()
        ? obj.manufacturerWarnings.trim()
        : DEFAULT_WARNINGS,
    verifiedAt: typeof obj.verifiedAt === 'string' ? obj.verifiedAt.trim() : '',
    priceSourceUrl: safePriceSource,
    isAffiliate: Boolean(obj.isAffiliate),
    affiliateUrl: safeAffiliate,
    firstHandTested: Boolean(obj.firstHandTested),
    tastingNotes,
    imageUrl: safeImage,
    linkedReviewSlug:
      typeof obj.linkedReviewSlug === 'string' ? obj.linkedReviewSlug.trim() : '',
  };
}

function sanitizeReview(raw: unknown): ReviewArticle | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
  const slug = typeof obj.slug === 'string' && obj.slug.trim() ? obj.slug.trim() : null;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : null;
  if (!id || !slug || !title) return null;

  const category: ReviewCategory = VALID_CATEGORIES.includes(obj.category as ReviewCategory)
    ? (obj.category as ReviewCategory)
    : 'First-hand review';

  const galleryImages = Array.isArray(obj.galleryImages)
    ? obj.galleryImages
        .filter((x): x is string => typeof x === 'string')
        .map((x) => sanitizeImageSrc(x))
        .filter(Boolean)
    : [];

  return {
    id,
    slug,
    title,
    category,
    summary: typeof obj.summary === 'string' ? obj.summary.trim() : '',
    body: typeof obj.body === 'string' ? obj.body : '',
    coverImageUrl: sanitizeImageSrc(typeof obj.coverImageUrl === 'string' ? obj.coverImageUrl : ''),
    galleryImages,
    videoUrl: sanitizeExternalUrl(typeof obj.videoUrl === 'string' ? obj.videoUrl : '') ?? '',
    linkedPouchId: typeof obj.linkedPouchId === 'string' ? obj.linkedPouchId.trim() : '',
    comparablePouchIds: Array.isArray(obj.comparablePouchIds)
      ? obj.comparablePouchIds
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim())
          .slice(0, 2)
      : [],
    isPinned: Boolean(obj.isPinned),
    firstHandNotes: typeof obj.firstHandNotes === 'string' ? obj.firstHandNotes.trim() : '',
    manufacturerSpecsSummary:
      typeof obj.manufacturerSpecsSummary === 'string' ? obj.manufacturerSpecsSummary.trim() : '',
    publishedAt: typeof obj.publishedAt === 'string' ? obj.publishedAt.trim() : '',
    verifiedAt: typeof obj.verifiedAt === 'string' ? obj.verifiedAt.trim() : '',
    sourceUrl: sanitizeExternalUrl(typeof obj.sourceUrl === 'string' ? obj.sourceUrl : '') ?? '',
    containsAffiliateLinks: Boolean(obj.containsAffiliateLinks),
  };
}

export function validateAndParseDataBundle(rawJson: string): {
  bundle: ChasoDataBundle | null;
  error: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {bundle: null, error: 'File is not valid JSON.'};
  }

  if (!parsed || typeof parsed !== 'object') {
    return {bundle: null, error: 'JSON root must be an object containing pouches and reviews arrays.'};
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.pouches) || !Array.isArray(obj.reviews)) {
    return {bundle: null, error: 'JSON must include both "pouches" and "reviews" arrays.'};
  }

  const pouches = obj.pouches.map(sanitizePouch).filter((x): x is PouchEntry => x !== null);
  const reviews = obj.reviews.map(sanitizeReview).filter((x): x is ReviewArticle => x !== null);

  return {
    bundle: {
      version: 1,
      exportedAt: new Date().toISOString(),
      pouches,
      reviews,
    },
    error: null,
  };
}

export function createSeedBundle(): ChasoDataBundle {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    pouches: SEED_POUCHES,
    reviews: SEED_REVIEWS,
  };
}

export const localStorageAdapter: ChasoDataAdapter = {
  load(): ChasoDataBundle {
    if (typeof window === 'undefined') {
      return createSeedBundle();
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedBundle();
      const {bundle, error} = validateAndParseDataBundle(raw);
      if (error || !bundle) return createSeedBundle();
      return bundle;
    } catch {
      return createSeedBundle();
    }
  },

  save(bundle: ChasoDataBundle): {ok: boolean; warning?: string} {
    if (typeof window === 'undefined') return {ok: true};
    try {
      const payload: ChasoDataBundle = {
        ...bundle,
        version: 1,
        exportedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return {ok: true};
    } catch {
      return {
        ok: false,
        warning:
          'Browser storage limit reached. Export data.json to keep a full backup, or use smaller/URL images.',
      };
    }
  },

  reset(): ChasoDataBundle {
    const seed = createSeedBundle();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    return seed;
  },
};

export function downloadDataJson(bundle: ChasoDataBundle): void {
  const payload: ChasoDataBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    pouches: bundle.pouches,
    reviews: bundle.reviews,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'data.json';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
