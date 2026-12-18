import {HeroVisualSlot} from './VisualSlots';

interface HeroSectionProps {
  heroImageSrc: string;
  onOpenAdmin: () => void;
}

export function HeroSection({heroImageSrc, onOpenAdmin}: HeroSectionProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left copy block */}
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-xs font-medium text-[#5E564D]">
            UK adult guide (18+) · Zero nicotine · Sugar-free
          </p>

          <h1 className="mt-3 text-[clamp(2.25rem,4vw,3.35rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#3B2A20] text-balance">
            Caffeine pouches, compared plainly.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-[1.65] text-[#5E564D] sm:text-[17px]">
            Independent UK comparisons of zero-nicotine, sugar-free caffeine pouches. Side-by-side strength, ingredients, and cost per 100mg for adults 18+.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#compare"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#3B2A20] px-5 py-2.5 text-sm font-medium text-[#EFEAE0] transition-colors duration-150 hover:bg-[#4F392C] whitespace-nowrap shrink-0"
            >
              Compare pouches
            </a>
            <a
              href="#how-it-works"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#3B2A20]/20 bg-transparent px-5 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3] whitespace-nowrap shrink-0"
            >
              How cost per 100mg works
            </a>
          </div>
        </div>

        {/* Right visual frame */}
        <div className="lg:col-span-6">
          <HeroVisualSlot src={heroImageSrc} onOpenAdmin={onOpenAdmin} />
        </div>
      </div>
    </section>
  );
}
