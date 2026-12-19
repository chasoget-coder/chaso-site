import {EditorialBannerSlot} from './VisualSlots';

interface HowItWorksSectionProps {
  editorialBannerSrc: string;
  onOpenAdmin: () => void;
}

const METHODOLOGY_POINTS = [
  {
    index: '01',
    title: 'Zero nicotine, plain numbers',
    body: 'Every product listed on Chaso states its caffeine content per pouch in milligrams, full ingredient list, pouch count, and tin price. Where manufacturer warnings or testing disclosures are printed on packaging, we reproduce them plainly without exaggeration.',
  },
  {
    index: '02',
    title: 'Format, flavour, and texture',
    body: 'Dry pouches are a non-liquid, sugar-free caffeine format sold in pocket-sized tins. In first-hand notes we describe flavour profile, perceived sweetness from sweeteners, pouch size, and texture only—we make no health or performance claims.',
  },
  {
    index: '03',
    title: 'Normalised cost per 100mg',
    body: 'Headline tin prices rarely show true unit cost when counts vary from 15 to 20 pouches and strengths differ from tin to tin. Dividing tin price by total milligrams in the tin and multiplying by 100 makes every product comparable on pure price arithmetic.',
  },
];

export function HowItWorksSection({
  editorialBannerSrc,
  onOpenAdmin,
}: HowItWorksSectionProps) {
  return (
    <section
      id="how-it-works"
      className="mx-auto max-w-6xl border-t border-[#3B2A20]/10 px-4 py-16 sm:px-6 sm:py-20"
    >
      <div className="max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#3B2A20] text-balance sm:text-3xl">
          How Chaso compares pouches
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#5E564D] sm:text-base">
          Three straightforward checks behind every entry: stated label figures, factual format notes, and normalised cost per 100mg.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="divide-y divide-[#3B2A20]/10 border-y border-[#3B2A20]/10 lg:col-span-7">
          {METHODOLOGY_POINTS.map((point) => (
            <article key={point.title} className="py-6 first:pt-5 last:pb-5">
              <div className="flex items-baseline gap-4">
                <span className="font-mono text-xs font-medium tabular-nums text-[#7A5237] shrink-0">
                  {point.index}
                </span>
                <div>
                  <h3 className="text-base font-semibold tracking-[-0.01em] text-[#3B2A20] sm:text-lg">
                    {point.title}
                  </h3>
                  <p className="mt-2 text-sm leading-[1.65] text-[#5E564D]">{point.body}</p>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="lg:col-span-5">
          <EditorialBannerSlot src={editorialBannerSrc} onOpenAdmin={onOpenAdmin} />
        </div>
      </div>

      {/* Who runs Chaso */}
      <aside className="mt-10 rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6 sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
          <h3 className="text-base font-semibold tracking-[-0.01em] text-[#3B2A20]">
            Who runs Chaso
          </h3>
          <span className="font-mono text-xs text-[#7A5237]">Independent · UK</span>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-[1.7] text-[#5E564D]">
          Chaso is run independently by Taggy—a 22-year-old UK biology student and intern buying caffeine pouch tins out of pocket to log exact label specs, real prices, and straight-talking tasting notes. No sponsored scores, no copied brand blurbs, and no health claims—just a closer look at what’s actually printed on the back of the tin, what it costs per 100mg, and how it tastes under the lip.
        </p>
      </aside>
    </section>
  );
}
