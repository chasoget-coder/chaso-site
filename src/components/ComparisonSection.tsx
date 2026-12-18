import {ArrowUpDown, Check, ChevronDown, ChevronUp, ExternalLink, Info, Minus} from 'lucide-react';
import {Fragment, useMemo, useState} from 'react';
import {
  calculateCostPer100Mg,
  calculateTotalCaffeineMg,
  formatGbp,
  PouchEntry,
} from '../data/pouches';
import {ReviewArticle} from '../data/reviews';
import {trackClickThrough} from '../lib/analytics';
import {formatUkDate, sanitizeExternalUrl} from '../utils/safeUrl';
import {PouchThumbnailSlot} from './VisualSlots';

type FilterMode = 'all' | 'low-mod' | 'high' | 'extras' | 'reviewed';
type SortMode = 'cost-asc' | 'mg-asc' | 'mg-desc' | 'price-asc';

interface ComparisonSectionProps {
  pouches: PouchEntry[];
  reviews: ReviewArticle[];
  onOpenReview: (slug: string) => void;
  onOpenDisclosure: () => void;
}

const FILTER_OPTIONS: {id: FilterMode; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'low-mod', label: '50mg or less'},
  {id: 'high', label: '70mg+'},
  {id: 'extras', label: 'With added ingredients'},
  {id: 'reviewed', label: 'Reviewed'},
];

function hasAddedIngredients(entry: PouchEntry): boolean {
  const coreWords = ['caffeine', 'plant fibre', 'filler', 'sweetener', 'flavouring', 'flavoring'];
  return entry.ingredients.some((ing) => {
    const lower = ing.toLowerCase();
    return !coreWords.some((core) => lower.includes(core));
  });
}

export function ComparisonSection({
  pouches,
  reviews,
  onOpenReview,
  onOpenDisclosure,
}: ComparisonSectionProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sortBy, setSortBy] = useState<SortMode>('cost-asc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [placeholderNotice, setPlaceholderNotice] = useState<PouchEntry | null>(null);

  const reviewBySlug = useMemo(() => {
    const map = new Map<string, ReviewArticle>();
    for (const r of reviews) map.set(r.slug, r);
    return map;
  }, [reviews]);

  const reviewByPouchId = useMemo(() => {
    const map = new Map<string, ReviewArticle>();
    for (const r of reviews) {
      if (r.linkedPouchId && !map.has(r.linkedPouchId)) map.set(r.linkedPouchId, r);
    }
    return map;
  }, [reviews]);

  const enriched = useMemo(() => {
    return pouches.map((item) => {
      const linkedReview =
        (item.linkedReviewSlug ? reviewBySlug.get(item.linkedReviewSlug) : undefined) ??
        reviewByPouchId.get(item.id);
      return {
        ...item,
        totalCaffeineMg: calculateTotalCaffeineMg(item),
        costPer100Mg: calculateCostPer100Mg(item),
        hasExtras: hasAddedIngredients(item),
        linkedReview,
      };
    });
  }, [pouches, reviewBySlug, reviewByPouchId]);

  const filteredAndSorted = useMemo(() => {
    const filtered = enriched.filter((item) => {
      if (filter === 'low-mod') return item.caffeineMg !== null && item.caffeineMg <= 50;
      if (filter === 'high') return item.caffeineMg !== null && item.caffeineMg >= 70;
      if (filter === 'extras') return item.hasExtras;
      if (filter === 'reviewed') return item.firstHandTested || Boolean(item.linkedReview);
      return true;
    });

    const sortNullable = (a: number | null, b: number | null, dir: 'asc' | 'desc') => {
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return dir === 'asc' ? a - b : b - a;
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === 'cost-asc') return sortNullable(a.costPer100Mg, b.costPer100Mg, 'asc');
      if (sortBy === 'mg-asc') return sortNullable(a.caffeineMg, b.caffeineMg, 'asc');
      if (sortBy === 'mg-desc') return sortNullable(a.caffeineMg, b.caffeineMg, 'desc');
      return sortNullable(a.tinPrice, b.tinPrice, 'asc');
    });
  }, [enriched, filter, sortBy]);

  const lowestCostPer100Mg = useMemo(() => {
    const valid = filteredAndSorted
      .map((item) => item.costPer100Mg)
      .filter((val): val is number => val !== null && val > 0);
    if (valid.length === 0) return null;
    return Math.min(...valid);
  }, [filteredAndSorted]);

  const handleOutboundClick = (
    entry: PouchEntry,
    rawUrl: string | undefined,
    event: React.MouseEvent<HTMLAnchorElement>,
  ) => {
    const safeUrl = sanitizeExternalUrl(rawUrl);
    if (!safeUrl || safeUrl.includes('#partner-placeholder')) {
      event.preventDefault();
      setPlaceholderNotice(entry);
      return;
    }
    trackClickThrough(
      entry.isAffiliate ? 'click_ad' : 'click_source',
      `${entry.brand} ${entry.name}`,
    );
  };

  return (
    <section
      id="compare"
      className="mx-auto max-w-6xl border-t border-[#3B2A20]/10 px-4 py-16 sm:px-6 sm:py-20"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#3B2A20] text-balance sm:text-3xl">
            Side-by-side pouch comparison
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5E564D]">
            Factual specifications for zero-nicotine, sugar-free caffeine pouches sold in the UK: strength, ingredients, tin price, pouch count, and calculated cost per 100mg.
          </p>
        </div>
        <p className="font-mono text-xs tabular-nums text-[#5E564D] whitespace-nowrap shrink-0">
          Showing {filteredAndSorted.length} of {pouches.length} entries
        </p>
      </div>

      {/* Upfront Affiliate Disclosure Bar (above comparison table) */}
      <div className="mt-6 flex flex-col gap-2 rounded-xl border border-[#3B2A20]/12 bg-[#E5DFD3] px-4 py-3 text-xs leading-relaxed text-[#3B2A20] sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold">Affiliate disclosure:</span> Links marked{' '}
          <span className="inline-block rounded border border-[#7A5237]/40 bg-[#F6F3EC] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
            Ad
          </span>{' '}
          may earn Chaso a commission at no extra cost to you. Rows marked{' '}
          <span className="font-medium">Independent · No commission</span> are listed without affiliate payment. A checkmark under <span className="font-medium">Chaso reviewed</span> means we tested a tin first-hand.
        </p>
        <button
          type="button"
          onClick={onOpenDisclosure}
          className="self-start font-medium text-[#7A5237] underline underline-offset-4 transition-colors duration-150 hover:text-[#3B2A20] whitespace-nowrap shrink-0 sm:self-auto"
        >
          Full disclosure
        </button>
      </div>

      {/* Filter & Sort Controls */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter pouches by strength, ingredients, or review status"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3] p-1"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 sm:text-sm ${
                  active
                    ? 'bg-[#3B2A20] text-[#EFEAE0]'
                    : 'text-[#5E564D] hover:bg-[#EFEAE0]/70 hover:text-[#3B2A20]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          <ArrowUpDown className="h-4 w-4 text-[#5E564D] shrink-0" strokeWidth={1.5} />
          <label htmlFor="sort-select" className="text-xs font-medium text-[#5E564D] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="min-h-[40px] rounded-lg border border-[#3B2A20]/15 bg-[#F6F3EC] px-3 py-2 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:border-[#3B2A20]/30"
          >
            <option value="cost-asc">Cost per 100mg (lowest first)</option>
            <option value="mg-asc">Caffeine mg (low to high)</option>
            <option value="mg-desc">Caffeine mg (high to low)</option>
            <option value="price-asc">Tin price (lowest first)</option>
          </select>
        </div>
      </div>

      {/* Notice when clicking an unconfigured partner placeholder link */}
      {placeholderNotice && (
        <div
          role="status"
          className="mt-5 flex flex-col gap-3 rounded-xl border border-[#B98A45]/45 bg-[#E5DFD3] px-4 py-3 text-sm text-[#3B2A20] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7A5237]" strokeWidth={1.5} />
            <p>
              <span className="font-medium">
                {placeholderNotice.brand} {placeholderNotice.name}
              </span>{' '}
              does not have a live external URL assigned yet. Add a verified retailer or partner link in the Admin dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlaceholderNotice(null)}
            className="self-start rounded-lg border border-[#3B2A20]/15 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#D9D2C7] whitespace-nowrap shrink-0 sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Desktop Table */}
      {filteredAndSorted.length > 0 ? (
        <>
          <div className="mt-6 hidden overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#3B2A20]/10 bg-[#E5DFD3]/70 text-xs font-medium text-[#5E564D]">
                  <th scope="col" className="px-6 py-4">
                    Brand &amp; product
                  </th>
                  <th scope="col" className="px-4 py-4 text-right">
                    Strength
                  </th>
                  <th scope="col" className="px-4 py-4">
                    Ingredients
                  </th>
                  <th scope="col" className="px-4 py-4 text-right">
                    Tin price &amp; count
                  </th>
                  <th scope="col" className="px-4 py-4 text-right">
                    Cost / 100mg
                  </th>
                  <th scope="col" className="px-4 py-4 text-center whitespace-nowrap">
                    Chaso reviewed
                  </th>
                  <th scope="col" className="px-6 py-4 text-right">
                    Status &amp; link
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3B2A20]/10 text-sm">
                {filteredAndSorted.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  const isLowestCost =
                    lowestCostPer100Mg !== null &&
                    entry.costPer100Mg !== null &&
                    Math.abs(entry.costPer100Mg - lowestCostPer100Mg) < 0.005;
                  const targetUrl = entry.isAffiliate ? entry.affiliateUrl : entry.priceSourceUrl;
                  const safeTargetUrl = sanitizeExternalUrl(targetUrl);

                  return (
                    <Fragment key={entry.id}>
                      <tr className="transition-colors duration-150 hover:bg-[#EFEAE0]/70">
                        <td className="px-6 py-4">
                          <div className="flex items-start gap-3.5">
                            <PouchThumbnailSlot entry={entry} />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="font-semibold text-[#3B2A20]">
                                  {entry.brand}
                                </span>
                                <span className="text-[#5E564D]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-medium text-[#3B2A20]">
                                  {entry.name}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#5E564D]">
                                {entry.manufacturer ? (
                                  <>
                                    <span>{entry.manufacturer}</span>
                                    <span aria-hidden="true"> · </span>
                                  </>
                                ) : null}
                                {entry.flavour}
                                <span aria-hidden="true"> · </span>
                                {entry.sugarFree ? 'Sugar-free' : 'Contains sugar'}
                                <span aria-hidden="true"> · </span>
                                Verified {formatUkDate(entry.verifiedAt)}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                                <button
                                  type="button"
                                  onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                                  aria-expanded={isExpanded}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7A5237] transition-colors duration-150 hover:text-[#3B2A20]"
                                >
                                  <span>{isExpanded ? 'Hide label & tasting notes' : 'Label & tasting notes'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  )}
                                </button>
                                {entry.linkedReview && (
                                  <a
                                    href={`/reviews/${encodeURIComponent(entry.linkedReview.slug)}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      trackClickThrough(
                                        'click_review',
                                        `${entry.brand} ${entry.name} → ${entry.linkedReview!.slug}`,
                                      );
                                      onOpenReview(entry.linkedReview!.slug);
                                    }}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#3B2A20] underline decoration-[#3B2A20]/25 underline-offset-4 transition-colors duration-150 hover:text-[#7A5237] hover:decoration-[#7A5237]"
                                  >
                                    <span>Read review →</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 text-right font-mono tabular-nums text-[#3B2A20] whitespace-nowrap">
                          <span className="font-medium">
                            {entry.caffeineMg !== null ? `${entry.caffeineMg} mg` : 'TBC'}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-xs leading-relaxed text-[#5E564D] max-w-[220px]">
                          {entry.ingredients.length > 0
                            ? entry.ingredients.join(', ')
                            : 'Not specified'}
                        </td>

                        <td className="px-4 py-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-medium text-[#3B2A20]">
                            {formatGbp(entry.tinPrice)}
                          </span>
                          <span className="mt-0.5 block text-xs text-[#5E564D]">
                            {entry.pouchCount !== null ? `${entry.pouchCount} pouches` : 'Count TBC'}
                            {entry.totalCaffeineMg !== null
                              ? ` · ${entry.totalCaffeineMg.toLocaleString('en-GB')} mg`
                              : ''}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              isLowestCost ? 'text-[#7A5237]' : 'text-[#3B2A20]'
                            }`}
                          >
                            {formatGbp(entry.costPer100Mg)}
                          </span>
                          {isLowestCost && (
                            <span className="mt-0.5 block font-sans text-xs font-medium text-[#7A5237]">
                              Lowest price
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 text-center">
                          {entry.firstHandTested ? (
                            <span
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B2A20] whitespace-nowrap"
                              title="Tin purchased and tested first-hand by Chaso"
                            >
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#3B2A20]/25 bg-[#E5DFD3] text-[#3B2A20]">
                                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                              </span>
                              <span>Yes</span>
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1.5 text-xs text-[#5E564D] whitespace-nowrap"
                              title="Not yet reviewed first-hand — specs from label or manufacturer"
                            >
                              <Minus className="h-3.5 w-3.5 text-[#5E564D]/70" strokeWidth={1.75} />
                              <span>Not yet</span>
                            </span>
                          )}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className="flex flex-col items-end gap-2">
                            {entry.isAffiliate ? (
                              <div className="inline-flex items-center gap-2">
                                <span className="rounded border border-[#7A5237]/45 bg-[#EFEAE0] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                                  Ad
                                </span>
                                <a
                                  href={safeTargetUrl ?? '#'}
                                  onClick={(e) => handleOutboundClick(entry, targetUrl, e)}
                                  target={
                                    safeTargetUrl && !safeTargetUrl.includes('#partner-placeholder')
                                      ? '_blank'
                                      : undefined
                                  }
                                  rel={
                                    safeTargetUrl && !safeTargetUrl.includes('#partner-placeholder')
                                      ? 'sponsored noopener noreferrer'
                                      : undefined
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/20 bg-[#3B2A20] px-3.5 py-1.5 text-xs font-medium text-[#EFEAE0] transition-colors duration-150 hover:bg-[#4F392C] whitespace-nowrap shrink-0"
                                >
                                  <span>View option</span>
                                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                                </a>
                              </div>
                            ) : (
                              <>
                                <span className="text-xs font-medium text-[#5E564D] whitespace-nowrap">
                                  Independent · No commission
                                </span>
                                {safeTargetUrl && (
                                  <a
                                    href={safeTargetUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() =>
                                      trackClickThrough(
                                        'click_source',
                                        `${entry.brand} ${entry.name}`,
                                      )
                                    }
                                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#3B2A20] hover:text-[#EFEAE0] whitespace-nowrap shrink-0"
                                  >
                                    <span>Price source</span>
                                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  </a>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded factual notes & warnings row */}
                      {isExpanded && (
                        <tr className="bg-[#EFEAE0]/60">
                          <td colSpan={7} className="px-6 py-5">
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                              <div className="md:col-span-7">
                                <p className="text-xs font-semibold text-[#3B2A20]">
                                  {entry.firstHandTested
                                    ? 'First-hand factual notes (flavour, texture, pouch size, value)'
                                    : 'Listing notes'}
                                </p>
                                {entry.tastingNotes.length > 0 ? (
                                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#5E564D]">
                                    {entry.tastingNotes.map((note, idx) => (
                                      <li key={idx}>{note}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="mt-2 text-xs text-[#5E564D]">No tasting notes added yet.</p>
                                )}
                              </div>
                              <div className="space-y-3 md:col-span-5">
                                <div>
                                  <p className="text-xs font-semibold text-[#3B2A20]">
                                    Manufacturer label warnings
                                  </p>
                                  <p className="mt-1 text-xs leading-relaxed text-[#5E564D]">
                                    {entry.manufacturerWarnings}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E564D]">
                                  <span>Last verified: {formatUkDate(entry.verifiedAt)}</span>
                                  {sanitizeExternalUrl(entry.priceSourceUrl) && (
                                    <a
                                      href={sanitizeExternalUrl(entry.priceSourceUrl)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-[#7A5237] underline underline-offset-4 hover:text-[#3B2A20]"
                                    >
                                      Price source
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden">
            {filteredAndSorted.map((entry) => {
              const isExpanded = expandedId === entry.id;
              const isLowestCost =
                lowestCostPer100Mg !== null &&
                entry.costPer100Mg !== null &&
                Math.abs(entry.costPer100Mg - lowestCostPer100Mg) < 0.005;
              const targetUrl = entry.isAffiliate ? entry.affiliateUrl : entry.priceSourceUrl;
              const safeTargetUrl = sanitizeExternalUrl(targetUrl);

              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5"
                >
                  <div>
                    <div className="flex items-start gap-3.5">
                      <PouchThumbnailSlot entry={entry} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#5E564D]">
                          {entry.brand}
                          {entry.manufacturer ? ` · ${entry.manufacturer}` : ''}
                          {' · '}
                          {entry.flavour}
                        </p>
                        <h3 className="mt-0.5 text-base font-semibold text-[#3B2A20]">
                          {entry.name}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#5E564D]">
                          {entry.isAffiliate ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="rounded border border-[#7A5237]/45 bg-[#EFEAE0] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                                Ad
                              </span>
                              <span>Affiliate link</span>
                            </span>
                          ) : (
                            <span>Independent · No commission</span>
                          )}
                          {entry.firstHandTested ? (
                            <span className="inline-flex items-center gap-1 text-[#3B2A20]">
                              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#3B2A20]/25 bg-[#E5DFD3]">
                                <Check className="h-2.5 w-2.5" strokeWidth={2.25} />
                              </span>
                              <span>Chaso reviewed</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-normal text-[#5E564D]">
                              <Minus className="h-3 w-3" strokeWidth={1.75} />
                              <span>Specs only</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-[#3B2A20]/10 py-4">
                      <div>
                        <dt className="text-xs text-[#5E564D]">Strength</dt>
                        <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-[#3B2A20]">
                          {entry.caffeineMg !== null ? `${entry.caffeineMg} mg` : 'TBC'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#5E564D]">Cost / 100mg</dt>
                        <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#7A5237]">
                          {formatGbp(entry.costPer100Mg)}
                          {isLowestCost ? ' · lowest' : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#5E564D]">Tin price &amp; count</dt>
                        <dd className="mt-1 font-mono text-sm tabular-nums text-[#3B2A20]">
                          {formatGbp(entry.tinPrice)} · {entry.pouchCount ?? 'TBC'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#5E564D]">Total caffeine</dt>
                        <dd className="mt-1 font-mono text-sm tabular-nums text-[#5E564D]">
                          {entry.totalCaffeineMg !== null
                            ? `${entry.totalCaffeineMg.toLocaleString('en-GB')} mg`
                            : 'TBC'}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 space-y-2 text-xs text-[#5E564D]">
                      <p>
                        <span className="font-medium text-[#3B2A20]">Ingredients: </span>
                        {entry.ingredients.length > 0
                          ? entry.ingredients.join(', ')
                          : 'Not specified'}
                      </p>
                      <p>Verified {formatUkDate(entry.verifiedAt)}</p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 font-medium text-[#7A5237]"
                        >
                          <span>{isExpanded ? 'Hide label & tasting notes' : 'Show label & tasting notes'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                          )}
                        </button>
                        {entry.linkedReview && (
                          <a
                            href={`/reviews/${encodeURIComponent(entry.linkedReview.slug)}`}
                            onClick={(e) => {
                              e.preventDefault();
                              trackClickThrough(
                                'click_review',
                                `${entry.brand} ${entry.name} → ${entry.linkedReview!.slug}`,
                              );
                              onOpenReview(entry.linkedReview!.slug);
                            }}
                            className="font-medium text-[#3B2A20] underline decoration-[#3B2A20]/25 underline-offset-4 hover:text-[#7A5237]"
                          >
                            Read review →
                          </a>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="space-y-2 rounded-xl border border-[#3B2A20]/10 bg-[#EFEAE0] p-3">
                          {entry.tastingNotes.length > 0 && (
                            <ul className="list-disc space-y-1 pl-4 leading-relaxed">
                              {entry.tastingNotes.map((note, idx) => (
                                <li key={idx}>{note}</li>
                              ))}
                            </ul>
                          )}
                          <p className="border-t border-[#3B2A20]/10 pt-2">
                            <span className="font-medium text-[#3B2A20]">Label warning: </span>
                            {entry.manufacturerWarnings}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {entry.isAffiliate ? (
                    <a
                      href={safeTargetUrl ?? '#'}
                      onClick={(e) => handleOutboundClick(entry, targetUrl, e)}
                      target={
                        safeTargetUrl && !safeTargetUrl.includes('#partner-placeholder')
                          ? '_blank'
                          : undefined
                      }
                      rel={
                        safeTargetUrl && !safeTargetUrl.includes('#partner-placeholder')
                          ? 'sponsored noopener noreferrer'
                          : undefined
                      }
                      className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#3B2A20] px-4 py-2.5 text-sm font-medium text-[#EFEAE0] transition-colors duration-150 hover:bg-[#4F392C]"
                    >
                      <span className="rounded bg-[#EFEAE0]/20 px-1.5 py-0.5 font-mono text-[11px]">
                        Ad
                      </span>
                      <span>View option</span>
                      <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
                    </a>
                  ) : safeTargetUrl ? (
                    <a
                      href={safeTargetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackClickThrough('click_source', `${entry.brand} ${entry.name}`)
                      }
                      className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-4 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#3B2A20] hover:text-[#EFEAE0]"
                    >
                      <span>Price source</span>
                      <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-4 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3]"
                    >
                      {isExpanded ? 'Hide notes' : 'Read tasting notes'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <div className="mt-6 rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-8 text-center">
          <p className="text-sm font-medium text-[#3B2A20]">
            No pouches match the current filter.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-[#3B2A20] px-4 py-2 text-xs font-medium text-[#EFEAE0] transition-colors duration-150 hover:bg-[#4F392C]"
          >
            Show all entries
          </button>
        </div>
      )}
    </section>
  );
}
