import {X} from 'lucide-react';
import {useEffect} from 'react';

export type LegalDocKey = 'about' | 'disclosure' | 'privacy' | 'methodology';

interface LegalModalProps {
  docKey: LegalDocKey | null;
  onClose: () => void;
}

const LEGAL_DOCS: Record<LegalDocKey, {title: string; updated: string; sections: {heading: string; body: string}[]}> = {
  about: {
    title: 'About Chaso',
    updated: 'December 2026',
    sections: [
      {
        heading: 'What Chaso is',
        body: 'Chaso (chaso.site) is an independent UK comparison and review website covering zero-nicotine, sugar-free caffeine pouches for adults aged 18 and over. We publish side-by-side label figures—caffeine per pouch, pouch count, tin price, ingredients, and calculated cost per 100mg—alongside plain tasting notes.',
      },
      {
        heading: 'What Chaso is not',
        body: 'Chaso does not sell nicotine or caffeine products directly, does not manufacture pouches, and does not provide medical, dietary, or clinical advice. Contact us anytime at chasoget@gmail.com.',
      },
    ],
  },
  disclosure: {
    title: 'Affiliate Disclosure',
    updated: 'December 2026',
    sections: [
      {
        heading: 'How Chaso marks commercial links',
        body: 'To comply with UK ASA/CAP transparency standards, every outbound affiliate link or article containing affiliate links is marked clearly with an "Ad" badge right beside the link and in an upfront notice above the comparison table.',
      },
      {
        heading: 'Commission and independence',
        body: 'When you click an "Ad" link and make a qualifying purchase, Chaso may earn a commission at no extra cost to you. Products purchased independently without commission—such as independently reviewed tins—are labelled "Independent review · No commission". Commission arrangements do not change how we calculate cost per 100mg or require us to make favourable comments.',
      },
    ],
  },
  privacy: {
    title: 'Privacy & Cookie Policy',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Cookieless first-party analytics',
        body: 'Chaso does not run third-party advertising pixels, cross-site behavioural trackers, or marketing cookies. We record basic, privacy-friendly activity without IP addresses or personal details: page visit counts (once per browser tab session), outbound link clicks, review views, device category (desktop/mobile/tablet), referrer domain name, rough country estimated from browser timezone/locale, and runtime error messages.',
      },
      {
        heading: 'Database & admin sign-in',
        body: 'Published comparison entries, reviews, and media URLs are served from Firebase Firestore (read-only for visitors). Only the verified site administrator signs in via Google Sign-In on /admin to publish live updates.',
      },
      {
        heading: 'Outbound links & video embeds',
        body: 'Clicking an external retailer/affiliate link or loading an embedded third-party video (YouTube, Vimeo, or TikTok) connects directly to that provider under their own privacy policy. For any privacy questions, email chasoget@gmail.com.',
      },
    ],
  },
  methodology: {
    title: 'Editorial Methodology',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Factual, non-claim comparisons',
        body: 'Chaso describes measurable specifications and sensory format details only: caffeine mg per pouch, pouch count, tin price in GBP, listed ingredients, sugar-free status, flavour, sweetness, pouch texture, and tin size. We do not publish health, performance, dental, or comparative superiority claims.',
      },
      {
        heading: 'Cost per 100mg arithmetic',
        body: 'Every table entry computes total caffeine (pouch count × caffeine mg) and cost per 100mg using (tin price ÷ total caffeine mg) × 100. Where manufacturer data is missing or unconfirmed, Chaso displays TBC rather than estimating.',
      },
      {
        heading: 'Separating first-hand notes from label specs',
        body: 'Every review separates "What we tested (first-hand)" from "Manufacturer specifications" and carries a "Last verified on" date alongside a source link where available.',
      },
    ],
  },
};

export function LegalModal({docKey, onClose}: LegalModalProps) {
  useEffect(() => {
    if (!docKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docKey, onClose]);

  if (!docKey) return null;
  const doc = LEGAL_DOCS[docKey];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B2A20]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#3B2A20]/15 bg-[#EFEAE0] text-[#3B2A20]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#3B2A20]/10 px-6 py-4">
          <div>
            <h2 id="legal-modal-title" className="text-lg font-semibold text-[#3B2A20]">
              {doc.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#5E564D]">Updated {doc.updated}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${doc.title}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#3B2A20]/15 text-[#3B2A20] hover:bg-[#E5DFD3]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {doc.sections.map((section) => (
            <div key={section.heading}>
              <h3 className="text-sm font-semibold text-[#3B2A20]">{section.heading}</h3>
              <p className="mt-1.5 text-sm leading-[1.65] text-[#5E564D]">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-[#3B2A20]/10 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-[#3B2A20] px-4 py-1.5 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
