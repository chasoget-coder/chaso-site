import {ArrowLeft, ArrowRight, ExternalLink, Pin, Play} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  calculateCostPer100Mg,
  calculateTotalCaffeineMg,
  formatGbp,
  PouchEntry,
} from '../data/pouches';
import {ReviewArticle} from '../data/reviews';
import {trackClickThrough} from '../lib/analytics';
import {
  formatUkDate,
  parseVideoEmbed,
  sanitizeExternalUrl,
  sanitizeImageSrc,
} from '../utils/safeUrl';
import {SafeArticleBody} from './SafeArticleBody';

function CoverArtwork({article}: {article: ReviewArticle}) {
  const safeCover = sanitizeImageSrc(article.coverImageUrl);
  if (safeCover) {
    return (
      <div className="aspect-[16/10] w-full overflow-hidden rounded-t-2xl border-b border-[#3B2A20]/10 bg-[#E5DFD3]">
        <img
          src={safeCover}
          alt={article.title}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="flex aspect-[16/10] w-full flex-col justify-between rounded-t-2xl border-b border-[#3B2A20]/10 bg-[#E5DFD3] p-5"
      aria-hidden="true"
    >
      <span className="font-mono text-xs text-[#5E564D]">{article.category}</span>
      <div className="flex items-end justify-between gap-4">
        <span className="text-lg font-semibold leading-snug tracking-[-0.02em] text-[#3B2A20] line-clamp-2">
          {article.title}
        </span>
        {article.videoUrl && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3B2A20] text-[#EFEAE0]">
            <Play className="h-4 w-4 ml-0.5" strokeWidth={1.5} />
          </span>
        )}
      </div>
    </div>
  );
}

interface ReviewsGridProps {
  reviews: ReviewArticle[];
  onOpenArticle: (slug: string) => void;
  onViewAll?: () => void;
  isStandalonePage?: boolean;
}

type ReviewFilterPill = 'all' | 'reviews' | 'guides';

const REVIEW_FILTER_OPTIONS: {id: ReviewFilterPill; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'reviews', label: 'Reviews'},
  {id: 'guides', label: 'Guides'},
];

export function ReviewsGrid({
  reviews,
  onOpenArticle,
  onViewAll,
  isStandalonePage = false,
}: ReviewsGridProps) {
  const [filter, setFilter] = useState<ReviewFilterPill>('all');

  const sorted = useMemo(() => {
    const filtered = reviews.filter((article) => {
      if (filter === 'reviews') return article.category === 'First-hand review' || article.category === 'Comparison';
      if (filter === 'guides') return article.category === 'Guide';
      return true;
    });
    return [...filtered].sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      return (b.publishedAt || '').localeCompare(a.publishedAt || '');
    });
  }, [reviews, filter]);

  return (
    <section
      id="reviews"
      className={`mx-auto max-w-6xl px-4 sm:px-6 ${
        isStandalonePage ? 'py-12 sm:py-16' : 'border-t border-[#3B2A20]/10 py-16 sm:py-20'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {isStandalonePage ? (
            <h1 className="text-[clamp(2rem,3.5vw,2.75rem)] font-semibold tracking-[-0.03em] text-[#3B2A20]">
              Reviews &amp; Guides
            </h1>
          ) : (
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#3B2A20] sm:text-3xl">
              Reviews &amp; Guides
            </h2>
          )}
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5E564D] sm:text-base">
            First-hand tasting notes and plain guides on UK caffeine pouch pricing, formats, and label reading. No health or performance claims.
          </p>
        </div>

        {!isStandalonePage && onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-[#7A5237] transition-colors hover:text-[#3B2A20] whitespace-nowrap shrink-0 sm:self-auto"
          >
            <span>All reviews &amp; guides</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Category filter pills */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter reviews and guides"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3] p-1"
        >
          {REVIEW_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                filter === opt.id
                  ? 'bg-[#3B2A20] text-[#EFEAE0]'
                  : 'text-[#5E564D] hover:bg-[#EFEAE0]/70 hover:text-[#3B2A20]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs tabular-nums text-[#5E564D]">
          {sorted.length} post{sorted.length === 1 ? '' : 's'}
        </span>
      </div>

      {sorted.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {sorted.map((article) => (
            <article
              key={article.id}
              className={`flex flex-col overflow-hidden rounded-2xl border bg-[#F6F3EC] transition-colors hover:border-[#3B2A20]/25 ${
                article.isPinned ? 'border-[#7A5237]/35' : 'border-[#3B2A20]/10'
              }`}
            >
              <a
                href={`/reviews/${encodeURIComponent(article.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenArticle(article.slug);
                }}
                className="block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A5237]"
              >
                <CoverArtwork article={article} />
              </a>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5E564D]">
                    {article.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded border border-[#7A5237]/35 bg-[#E5DFD3] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                        <Pin className="h-3 w-3" strokeWidth={1.75} />
                        <span>Pinned</span>
                      </span>
                    )}
                    <span className="font-medium text-[#3B2A20]">{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Verified {formatUkDate(article.verifiedAt || article.publishedAt)}</span>
                    {article.containsAffiliateLinks && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="rounded border border-[#7A5237]/45 bg-[#EFEAE0] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                          Ad
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.015em] text-[#3B2A20]">
                    <a
                      href={`/reviews/${encodeURIComponent(article.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenArticle(article.slug);
                      }}
                      className="text-left hover:underline underline-offset-4"
                    >
                      {article.title}
                    </a>
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-[#5E564D]">
                    {article.summary}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#3B2A20]/10 pt-4">
                  <span className="text-xs text-[#5E564D]">
                    {article.containsAffiliateLinks ? 'Contains affiliate links' : 'Independent · No commission'}
                  </span>
                  <a
                    href={`/reviews/${encodeURIComponent(article.slug)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenArticle(article.slug);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#3B2A20] hover:text-[#7A5237] whitespace-nowrap shrink-0"
                  >
                    <span>Read</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-8 text-center">
          <p className="text-sm text-[#5E564D]">No articles match this filter yet.</p>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-3 rounded-lg bg-[#3B2A20] px-4 py-1.5 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
            >
              Show all posts
            </button>
          )}
        </div>
      )}
    </section>
  );
}

interface ReviewReaderProps {
  article: ReviewArticle;
  linkedPouch?: PouchEntry;
  comparablePouches?: PouchEntry[];
  onBackToCompare: () => void;
  onBack: () => void;
  onOpenDisclosure: () => void;
}

export function ReviewReader({
  article,
  linkedPouch,
  comparablePouches = [],
  onBackToCompare,
  onBack,
  onOpenDisclosure,
}: ReviewReaderProps) {
  const safeCover = sanitizeImageSrc(article.coverImageUrl);
  const videoEmbed = parseVideoEmbed(article.videoUrl);
  const safeSourceUrl = sanitizeExternalUrl(article.sourceUrl);
  const totalMg = linkedPouch ? calculateTotalCaffeineMg(linkedPouch) : null;
  const cost100 = linkedPouch ? calculateCostPer100Mg(linkedPouch) : null;

  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/#compare"
          onClick={(e) => {
            e.preventDefault();
            onBackToCompare();
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3B2A20] transition-colors hover:text-[#7A5237]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Back to Comparison Table</span>
        </a>
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-medium text-[#5E564D] underline underline-offset-4 transition-colors hover:text-[#3B2A20]"
        >
          All Reviews &amp; Guides
        </button>
      </nav>

      <header className="mt-6 border-b border-[#3B2A20]/10 pb-6">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5E564D]">
          {article.isPinned && (
            <span className="inline-flex items-center gap-1 rounded border border-[#7A5237]/35 bg-[#E5DFD3] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
              <Pin className="h-3 w-3" strokeWidth={1.75} />
              <span>Pinned</span>
            </span>
          )}
          <span className="font-medium text-[#3B2A20]">{article.category}</span>
          <span aria-hidden="true">·</span>
          <span>Published {formatUkDate(article.publishedAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#3B2A20]">
            Last verified: {formatUkDate(article.verifiedAt)}
          </span>
        </div>

        <h1 className="mt-3 text-[clamp(1.85rem,3.5vw,2.65rem)] font-semibold leading-[1.12] tracking-[-0.025em] text-[#3B2A20] text-balance">
          {article.title}
        </h1>

        <p className="mt-3 text-xs font-medium text-[#5E564D]">
          Tested by <span className="text-[#3B2A20]">Taggy</span> · Chaso · Bought out of pocket
        </p>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5E564D]">
          {article.summary}
        </p>

        {/* Upfront commercial status banner */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3] px-4 py-2.5 text-xs text-[#3B2A20]">
          {article.containsAffiliateLinks ? (
            <p>
              <span className="mr-2 inline-block rounded border border-[#7A5237]/45 bg-[#F6F3EC] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                Ad
              </span>
              This article contains affiliate links. Chaso may earn a commission at no extra cost to you.
            </p>
          ) : (
            <p className="font-medium">
              Independent editorial piece · No commission or brand sponsorship
            </p>
          )}
          <button
            type="button"
            onClick={onOpenDisclosure}
            className="font-medium text-[#7A5237] underline underline-offset-4 hover:text-[#3B2A20]"
          >
            Disclosure policy
          </button>
        </div>
      </header>

      {/* Cover Image */}
      {safeCover && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#E5DFD3]">
          <img
            src={safeCover}
            alt={article.title}
            referrerPolicy="no-referrer"
            className="max-h-[420px] w-full object-cover"
          />
        </div>
      )}

      {/* Embedded Video Review Player */}
      {videoEmbed && (
        <section className="mt-8">
          <p className="mb-2 text-xs font-medium text-[#5E564D]">
            Video review ({videoEmbed.provider})
          </p>
          <div className="overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#3B2A20]">
            {videoEmbed.kind === 'iframe' ? (
              <div className="aspect-video w-full">
                <iframe
                  src={videoEmbed.embedUrl}
                  title={`Video review: ${article.title}`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            ) : (
              <video
                src={videoEmbed.src}
                controls
                preload="metadata"
                className="max-h-[480px] w-full bg-[#3B2A20]"
              />
            )}
          </div>
        </section>
      )}

      {/* Structured Quick-Specs Box pulled from linked Pouch */}
      {linkedPouch && (
        <aside className="mt-8 rounded-2xl border border-[#3B2A20]/12 bg-[#F6F3EC] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3B2A20]/10 pb-3">
            <div>
              <p className="text-xs text-[#5E564D]">Linked product quick-specs</p>
              <h2 className="mt-0.5 text-lg font-semibold text-[#3B2A20]">
                {linkedPouch.brand} · {linkedPouch.name}
              </h2>
            </div>
            {linkedPouch.isAffiliate ? (
              <div className="inline-flex items-center gap-2">
                <span className="rounded border border-[#7A5237]/45 bg-[#EFEAE0] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7A5237]">
                  Ad
                </span>
                {sanitizeExternalUrl(linkedPouch.affiliateUrl) &&
                  !linkedPouch.affiliateUrl?.includes('#partner-placeholder') && (
                    <a
                      href={sanitizeExternalUrl(linkedPouch.affiliateUrl)!}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      onClick={() =>
                        trackClickThrough('click_ad', `${linkedPouch.brand} ${linkedPouch.name}`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B2A20] px-3 py-1.5 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
                    >
                      <span>View option</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </a>
                  )}
              </div>
            ) : (
              <span className="text-xs font-medium text-[#5E564D]">
                Independent review · No commission
              </span>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-[#5E564D]">Caffeine / pouch</dt>
              <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-[#3B2A20]">
                {linkedPouch.caffeineMg !== null ? `${linkedPouch.caffeineMg} mg` : 'TBC'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5E564D]">Tin price &amp; count</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-[#3B2A20]">
                {formatGbp(linkedPouch.tinPrice)} · {linkedPouch.pouchCount ?? 'TBC'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5E564D]">Total caffeine</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-[#5E564D]">
                {totalMg !== null ? `${totalMg.toLocaleString('en-GB')} mg` : 'TBC'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5E564D]">Cost per 100mg</dt>
              <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#7A5237]">
                {formatGbp(cost100)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 space-y-2 border-t border-[#3B2A20]/10 pt-3 text-xs leading-relaxed text-[#5E564D]">
            <p>
              <span className="font-medium text-[#3B2A20]">Ingredients: </span>
              {linkedPouch.ingredients.length > 0
                ? linkedPouch.ingredients.join(', ')
                : 'Not specified'}
              <span aria-hidden="true"> · </span>
              <span>Last verified: {formatUkDate(linkedPouch.verifiedAt)}</span>
            </p>
            <p>
              <span className="font-medium text-[#3B2A20]">Label warning: </span>
              {linkedPouch.manufacturerWarnings}
            </p>
          </div>
        </aside>
      )}

      {/* Main Article Body */}
      <div className="mt-8">
        <SafeArticleBody body={article.body} />
      </div>

      {/* Embedded Gallery Images */}
      {article.galleryImages.length > 0 && (
        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {article.galleryImages.map((imgUrl, idx) => {
            const safeImg = sanitizeImageSrc(imgUrl);
            if (!safeImg) return null;
            return (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3]"
              >
                <img
                  src={safeImg}
                  alt={`${article.title} image ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            );
          })}
        </section>
      )}

      {/* Separated Evidence Panels: First-hand vs Manufacturer Specs */}
      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
          <h2 className="text-sm font-semibold text-[#3B2A20]">What we tested (first-hand)</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
            {article.firstHandNotes || 'No first-hand testing notes recorded for this entry.'}
          </p>
        </section>

        <section className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
          <h2 className="text-sm font-semibold text-[#3B2A20]">Manufacturer specifications</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
            {article.manufacturerSpecsSummary ||
              'Refer to the linked product quick-specs box and the physical packaging label.'}
          </p>
        </section>
      </div>

      {/* Comparable Alternatives strip */}
      {comparablePouches.length > 0 && (
        <section className="mt-10 rounded-2xl border border-[#3B2A20]/12 bg-[#E5DFD3]/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#3B2A20]">Compare alternatives</h2>
              <p className="mt-0.5 text-xs text-[#5E564D]">
                Side-by-side specifications pulled live from the Chaso comparison table.
              </p>
            </div>
            <a
              href="/#compare"
              onClick={(e) => {
                e.preventDefault();
                onBackToCompare();
              }}
              className="text-xs font-medium text-[#7A5237] underline underline-offset-4 hover:text-[#3B2A20]"
            >
              Full table →
            </a>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {comparablePouches.map((alt) => {
              const altCost = calculateCostPer100Mg(alt);
              const altUrl = alt.isAffiliate ? sanitizeExternalUrl(alt.affiliateUrl) : sanitizeExternalUrl(alt.priceSourceUrl);
              return (
                <div
                  key={alt.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#3B2A20]">
                      {alt.brand} · {alt.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#5E564D]">
                      {alt.caffeineMg !== null ? `${alt.caffeineMg} mg` : 'mg TBC'} · {formatGbp(altCost)} / 100mg
                    </p>
                    <p className="mt-1 text-xs text-[#5E564D]">
                      {alt.isAffiliate ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="rounded border border-[#7A5237]/45 bg-[#EFEAE0] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#7A5237]">
                            Ad
                          </span>
                          <span>Affiliate link</span>
                        </span>
                      ) : (
                        'Independent · No commission'
                      )}
                    </p>
                  </div>
                  {altUrl && !altUrl.includes('#partner-placeholder') ? (
                    <a
                      href={altUrl}
                      target="_blank"
                      rel={alt.isAffiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
                      onClick={() =>
                        trackClickThrough(
                          alt.isAffiliate ? 'click_ad' : 'click_source',
                          `${alt.brand} ${alt.name}`,
                        )
                      }
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#3B2A20]/20 bg-[#EFEAE0] px-2.5 py-1 text-xs font-medium text-[#3B2A20] hover:bg-[#3B2A20] hover:text-[#EFEAE0]"
                    >
                      <span>{alt.isAffiliate ? 'View' : 'Source'}</span>
                      <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={onBackToCompare}
                      className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-[#3B2A20]/20 bg-[#EFEAE0] px-2.5 py-1 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                    >
                      Compare
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Verification & Source Stamp */}
      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#3B2A20]/10 pt-5 text-xs text-[#5E564D]">
        <p>Last verified: {formatUkDate(article.verifiedAt)}</p>
        {safeSourceUrl && (
          <a
            href={safeSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackClickThrough('click_source', article.title)}
            className="inline-flex items-center gap-1.5 font-medium text-[#7A5237] underline underline-offset-4 hover:text-[#3B2A20]"
          >
            <span>Source link</span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
          </a>
        )}
      </footer>
    </article>
  );
}
