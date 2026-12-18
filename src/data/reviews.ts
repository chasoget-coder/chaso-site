/**
 * Reviews & Guides article schema and seed posts for Chaso (chaso.site).
 *
 * Strictly factual, non-claim editorial structure separating first-hand
 * tasting notes from manufacturer label specifications.
 */

export type ReviewCategory = 'First-hand review' | 'Guide' | 'Comparison';

export interface ReviewArticle {
  id: string;
  slug: string;
  title: string;
  category: ReviewCategory;
  summary: string;
  body: string;
  coverImageUrl?: string;
  galleryImages: string[];
  videoUrl?: string;
  linkedPouchId?: string;
  comparablePouchIds?: string[];
  isPinned?: boolean;
  firstHandNotes: string;
  manufacturerSpecsSummary: string;
  publishedAt: string;
  verifiedAt: string;
  sourceUrl?: string;
  containsAffiliateLinks: boolean;
}

export const SEED_REVIEWS: ReviewArticle[] = [
  {
    id: 'cafero-vanilla-latte-and-its-cola-notes',
    slug: 'cafero-vanilla-latte-and-its-cola-notes',
    title: "Cafero Vanilla Latte & it's Cola: First-hand notes (TBC)",
    category: 'First-hand review',
    summary:
      "Independently purchased Cafero Vanilla Latte (Luna Corporate) and it's Cola (Tough Code Ltd.) tins—placeholder entry ready for full tasting notes in /admin.",
    body: `## Independent purchase note

Both tins—**Cafero Vanilla Latte** (manufactured by Luna Corporate) and **it's Cola** (manufactured by Tough Code Ltd.)—are logged without sponsorship or affiliate commission.

## Flavour, texture, and tin format

- **Cafero — Vanilla Latte:** Tasting notes and label specs currently marked TBC. Update live from /admin once checked against the tin.
- **it's — Cola (Tough Code Ltd.):** Tasting notes and label specs currently marked TBC. Update live from /admin once checked against the tin.

## What will be recorded

Flavour profile, sweetness, pouch texture, pouch size, tin fit, retail price in GBP, and exact printed warning text—with no health or performance claims.`,
    coverImageUrl: '',
    galleryImages: [],
    videoUrl: '',
    linkedPouchId: 'its-cola',
    comparablePouchIds: ['cafero-vanilla-latte'],
    isPinned: false,
    firstHandNotes:
      'Independent non-commission entries. Update this section in /admin with first-hand flavour, sweetness, and pouch texture observations.',
    manufacturerSpecsSummary:
      "All numeric specifications (mg per pouch, pouch count, tin price) and ingredient panels are marked TBC until verified directly against physical UK packaging.",
    publishedAt: '2026-12-18',
    verifiedAt: '2026-12-18',
    sourceUrl: '',
    containsAffiliateLinks: false,
  },
  {
    id: 'how-cost-per-100mg-works',
    slug: 'how-cost-per-100mg-works',
    title: 'How cost per 100mg works across UK caffeine pouches',
    category: 'Guide',
    summary:
      'A plain breakdown of why headline tin prices can mislead when pouch counts range from 15 to 20 and strengths differ across brands.',
    body: `## Why headline tin price isn't enough

Two tins can both retail at £5.99 while containing very different totals of caffeine. A 20-pouch tin at 50mg holds 1,000mg total, whereas a 15-pouch tin at 80mg holds 1,200mg total.

## The formula Chaso uses

Cost per 100mg = (Tin price ÷ (Pouch count × Caffeine mg per pouch)) × 100.

- Example: A £5.99 tin with 20 × 50mg pouches (1,000mg total) equals **£0.60 per 100mg**.
- Example: A £5.99 tin with 15 × 80mg pouches (1,200mg total) equals **£0.50 per 100mg**.

## Reading strength alongside daily intake

Lower cost per 100mg only describes price arithmetic—it is not a reason to choose a stronger pouch. Always count caffeine from pouches alongside tea, coffee, soft drinks, and other sources, keeping in mind general UK guidance of 400mg/day from all sources for healthy non-pregnant adults and 200mg/day max for pregnant or breastfeeding women.`,
    coverImageUrl: '',
    galleryImages: [],
    videoUrl: '',
    linkedPouchId: 'cafero-vanilla-latte',
    comparablePouchIds: ['its-cola'],
    isPinned: true,
    firstHandNotes:
      'Arithmetic guide prepared independently by Chaso using illustrative GBP pricing examples. No samples or brand input used.',
    manufacturerSpecsSummary:
      'Illustrative calculation only; check individual pouch entries once verified against physical packaging.',
    publishedAt: '2026-12-16',
    verifiedAt: '2026-12-18',
    sourceUrl: 'https://www.efsa.europa.eu/en/topics/topic/caffeine',
    containsAffiliateLinks: false,
  },
];
