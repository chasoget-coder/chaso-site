import {LegalDocKey} from './LegalModal';
import {ChasoLogoSlot} from './VisualSlots';

interface GuidanceAndFooterProps {
  logoSrc: string;
  showFaq?: boolean;
  onOpenLegal: (doc: LegalDocKey) => void;
  onNavigate: (path: string, sectionId?: string) => void;
}

const FAQ_ITEMS = [
  {
    question: 'What are the UK caffeine guidance limits?',
    answer:
      'In the UK, 400mg/day from all sources is referenced as a general upper guide for healthy non-pregnant adults, and 200mg/day max for pregnant or breastfeeding women. These are upper guides rather than targets or guarantees, and individual sensitivity to caffeine varies. Contains caffeine. Not recommended for children or pregnant women.',
  },
  {
    question: 'Who is Chaso intended for?',
    answer:
      'Chaso is strictly for adults aged 18 and over in the UK. Always check packaging labels for exact caffeine per pouch, count pouches alongside coffee, tea, soft drinks, and chocolate, and speak with a healthcare professional if you are unsure about your caffeine intake.',
  },
  {
    question: 'Does Chaso sell nicotine or provide medical advice?',
    answer:
      'No. Chaso does not sell nicotine or caffeine products directly, and nothing published on this website constitutes medical advice. All reviews describe ingredients, flavour, texture, pouch size, price, and format only.',
  },
];

export function GuidanceAndFooter({
  logoSrc,
  showFaq = true,
  onOpenLegal,
  onNavigate,
}: GuidanceAndFooterProps) {
  return (
    <>
      {showFaq && (
        <section
          id="faq"
          className="mx-auto max-w-6xl border-t border-[#3B2A20]/10 px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#3B2A20] text-balance sm:text-3xl">
                Responsible use &amp; caffeine safety
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5E564D]">
                Standard label warning: Contains caffeine. Not recommended for children or pregnant women.
              </p>
            </div>

            <div className="divide-y divide-[#3B2A20]/10 rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] lg:col-span-8">
              {FAQ_ITEMS.map((item) => (
                <div key={item.question} className="p-6">
                  <h3 className="text-base font-semibold text-[#3B2A20]">{item.question}</h3>
                  <p className="mt-2 text-sm leading-[1.65] text-[#5E564D]">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-[#3B2A20]/10 bg-[#E5DFD3]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            {/* Brand & contact */}
            <div className="md:col-span-4">
              <div className="flex items-center gap-3">
                <ChasoLogoSlot logoSrc={logoSrc} />
                <span className="text-xl font-semibold tracking-[-0.04em] text-[#3B2A20]">
                  chaso
                </span>
              </div>
              <p className="mt-3 text-sm text-[#5E564D]">
                Independent UK comparisons of zero-nicotine, sugar-free caffeine pouches. Adults 18+ only.
              </p>
              <p className="mt-3 text-sm text-[#3B2A20]">
                Contact:{' '}
                <a
                  href="mailto:chasoget@gmail.com"
                  className="font-medium underline decoration-[#3B2A20]/30 underline-offset-4 transition-colors duration-150 hover:decoration-[#3B2A20]"
                >
                  chasoget@gmail.com
                </a>
              </p>
            </div>

            {/* Affiliate disclosure & caffeine safety */}
            <div className="space-y-4 text-xs leading-relaxed text-[#5E564D] md:col-span-8">
              <div>
                <p className="font-medium text-[#3B2A20]">Affiliate disclosure</p>
                <p className="mt-1">
                  Links marked <span className="font-mono font-medium text-[#7A5237]">Ad</span> may earn Chaso (chaso.site) a commission on qualifying clicks or purchases at no extra cost to you. Entries marked &ldquo;Independent review · No commission&rdquo; carry no affiliate payment.
                </p>
              </div>
              <div>
                <p className="font-medium text-[#3B2A20]">18+ &amp; caffeine notice</p>
                <p className="mt-1">
                  Contains caffeine. Not recommended for children or pregnant women. Strictly for adults aged 18+ in the UK. General upper guides: 400mg/day from all sources for healthy non-pregnant adults; 200mg/day max for pregnant or breastfeeding women (individual sensitivity varies). Chaso does not sell nicotine or provide medical advice.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-4 border-t border-[#3B2A20]/10 pt-6 text-xs text-[#5E564D] lg:flex-row lg:items-center lg:justify-between">
            <p>© {new Date().getFullYear()} Chaso (chaso.site) · UK 18+ comparison</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <button
                type="button"
                onClick={() => onOpenLegal('about')}
                className="transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
              >
                About Chaso
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('disclosure')}
                className="transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
              >
                Affiliate Disclosure
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
              >
                Privacy &amp; Cookie Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('methodology')}
                className="transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
              >
                Editorial Methodology
              </button>
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/admin');
                }}
                className="font-medium text-[#7A5237] underline underline-offset-4 transition-colors duration-150 hover:text-[#3B2A20]"
              >
                Admin
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
