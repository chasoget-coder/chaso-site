import {Image as ImageIcon} from 'lucide-react';
import {useState} from 'react';
import {PouchEntry} from '../data/pouches';
import {sanitizeImageSrc} from '../utils/safeUrl';

export function ChasoSvgMark({className = 'w-8 h-8'}: {className?: string}) {
  return (
    <svg viewBox="0 0 80 80" className={className} role="img" aria-label="Chaso mark">
      <rect x="0" y="0" width="80" height="80" rx="22" fill="#3B2A20" />
      <g transform="translate(5 6) scale(.7)">
        <path transform="rotate(0 50 50)" d="M50 44 C 36 32 36 16 50 4 C 64 16 64 32 50 44Z" fill="#EFEAE0" />
        <path transform="rotate(120 50 50)" d="M50 44 C 36 32 36 16 50 4 C 64 16 64 32 50 44Z" fill="#EFEAE0" />
        <path transform="rotate(240 50 50)" d="M50 44 C 36 32 36 16 50 4 C 64 16 64 32 50 44Z" fill="#D4A862" />
      </g>
    </svg>
  );
}

export function ChasoLogoSlot({logoSrc}: {logoSrc: string}) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeImageSrc(logoSrc);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt="Chaso logo"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-8 w-8 rounded-lg object-contain shrink-0"
      />
    );
  }

  return <ChasoSvgMark className="h-8 w-8 shrink-0" />;
}

const FALLBACK_SWATCHES = ['#7A5237', '#5E564D', '#B98A45', '#3B2A20', '#8C7A65'];

function pickTinAccent(brand: string): string {
  let hash = 0;
  for (let i = 0; i < brand.length; i += 1) {
    hash = (hash * 31 + brand.charCodeAt(i)) % FALLBACK_SWATCHES.length;
  }
  return FALLBACK_SWATCHES[hash] ?? '#7A5237';
}

export function PouchThumbnailSlot({
  entry,
  customSrc,
}: {
  entry: PouchEntry;
  customSrc?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = sanitizeImageSrc(customSrc || entry.imageUrl || '');

  if (src && !failed) {
    return (
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3]">
        <img
          src={src}
          alt={`${entry.brand} ${entry.name} tin`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const initials = entry.brand
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const accentHex = pickTinAccent(entry.brand);

  return (
    <div
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3]"
      aria-hidden="true"
    >
      <div
        className="flex h-8 w-8 items-center justify-center rounded-full border bg-[#F6F3EC]"
        style={{borderColor: `${accentHex}66`}}
      >
        <span className="font-mono text-xs font-medium tracking-tight text-[#3B2A20]">
          {initials}
        </span>
      </div>
    </div>
  );
}

const HERO_EXAMPLE_TINS = [
  {id: 'light', label: '15 × 40 mg', price: 4.99, count: 15, mg: 40},
  {id: 'standard', label: '20 × 50 mg', price: 5.99, count: 20, mg: 50},
  {id: 'strong', label: '20 × 75 mg', price: 6.49, count: 20, mg: 75},
] as const;

export function HeroVisualSlot({
  src,
  onOpenAdmin,
}: {
  src: string;
  onOpenAdmin: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [exampleId, setExampleId] = useState<(typeof HERO_EXAMPLE_TINS)[number]['id']>('standard');
  const safeSrc = sanitizeImageSrc(src);

  if (safeSrc && !failed) {
    return (
      <div className="group relative h-full min-h-[320px] lg:min-h-[400px] overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#E5DFD3]">
        <img
          src={safeSrc}
          alt="Zero-nicotine caffeine pouch tins arranged on a calm desk surface"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
        <button
          type="button"
          onClick={onOpenAdmin}
          className="absolute top-4 right-4 inline-flex items-center gap-2 rounded-lg border border-[#3B2A20]/15 bg-[#EFEAE0]/95 px-3 py-1.5 text-xs font-medium text-[#3B2A20] opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus:opacity-100 hover:bg-[#EFEAE0]"
        >
          <ImageIcon className="h-4 w-4" strokeWidth={1.5} />
          <span>Manage media</span>
        </button>
      </div>
    );
  }

  const active = HERO_EXAMPLE_TINS.find((t) => t.id === exampleId) ?? HERO_EXAMPLE_TINS[1];
  const totalMg = active.count * active.mg;
  const costPer100 = (active.price / totalMg) * 100;

  return (
    <div className="group relative flex h-full flex-col justify-between rounded-2xl border border-[#3B2A20]/12 bg-[#F6F3EC] p-6 sm:p-8">
      <div>
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-medium text-[#5E564D]">How Chaso prices a tin</p>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#5E564D]">Example</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden items-center gap-1.5 rounded-lg border border-[#3B2A20]/15 bg-[#EFEAE0] px-2.5 py-1 text-xs font-medium text-[#3B2A20] opacity-0 transition-opacity duration-150 sm:inline-flex group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:bg-[#E5DFD3] whitespace-nowrap shrink-0"
            >
              <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Assign image</span>
            </button>
          </div>
        </div>

        {/* Focal cost-per-100mg metric */}
        <div className="mt-5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="font-mono text-[clamp(2.25rem,4vw,3rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#3B2A20]">
            £{costPer100.toFixed(2)}
          </span>
          <span className="text-sm text-[#5E564D]">per 100 mg caffeine</span>
        </div>

        {/* Quiet preset switcher */}
        <div
          role="group"
          aria-label="Example tin sizes"
          className="mt-5 inline-flex flex-wrap gap-1 rounded-xl border border-[#3B2A20]/10 bg-[#EFEAE0] p-1"
        >
          {HERO_EXAMPLE_TINS.map((preset) => {
            const isSelected = preset.id === active.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setExampleId(preset.id)}
                className={`min-h-[32px] rounded-lg px-3 py-1 font-mono text-xs tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-[#3B2A20] text-[#EFEAE0]'
                    : 'text-[#5E564D] hover:bg-[#E5DFD3] hover:text-[#3B2A20]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Clean hairline spec ledger */}
        <dl className="mt-6 divide-y divide-[#3B2A20]/10 border-t border-[#3B2A20]/10 text-sm">
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="text-[#5E564D]">Tin price</dt>
            <dd className="font-mono font-medium tabular-nums text-[#3B2A20]">
              £{active.price.toFixed(2)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="text-[#5E564D]">Pouches per tin</dt>
            <dd className="font-mono tabular-nums text-[#3B2A20]">{active.count}</dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="text-[#5E564D]">Caffeine per pouch</dt>
            <dd className="font-mono tabular-nums text-[#3B2A20]">{active.mg} mg</dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="text-[#5E564D]">Total caffeine in tin</dt>
            <dd className="font-mono font-medium tabular-nums text-[#7A5237]">
              {totalMg.toLocaleString('en-GB')} mg
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#3B2A20]/10 pt-3.5 text-xs text-[#5E564D]">
        <span className="font-mono">(price ÷ total mg) × 100</span>
        <span className="font-mono tabular-nums">0 g sugar · 0 mg nicotine</span>
      </div>
    </div>
  );
}

const FORMAT_BENCHMARKS = [
  {
    label: 'Example caffeine pouch tin',
    costLabel: '£0.60',
    widthPercent: 25,
    isAccent: true,
    detail: '£5.99 for 20 × 50mg (1,000mg total)',
  },
  {
    label: 'Example canned energy drink',
    costLabel: '~£1.15',
    widthPercent: 48,
    isAccent: false,
    detail: 'Typical UK chilled retail price per 100mg',
  },
  {
    label: 'Example high-street iced coffee',
    costLabel: '~£2.40',
    widthPercent: 100,
    isAccent: false,
    detail: 'Typical single-shot retail price per 100mg',
  },
];

export function EditorialBannerSlot({
  src,
  onOpenAdmin,
}: {
  src: string;
  onOpenAdmin: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeImageSrc(src);

  if (safeSrc && !failed) {
    return (
      <div className="group relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#E5DFD3]">
        <img
          src={safeSrc}
          alt="Chaso editorial comparison visual"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
        <button
          type="button"
          onClick={onOpenAdmin}
          className="absolute top-4 right-4 inline-flex items-center gap-2 rounded-lg border border-[#3B2A20]/15 bg-[#EFEAE0]/95 px-3 py-1.5 text-xs font-medium text-[#3B2A20] opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus:opacity-100 hover:bg-[#EFEAE0]"
        >
          <ImageIcon className="h-4 w-4" strokeWidth={1.5} />
          <span>Manage media</span>
        </button>
      </div>
    );
  }

  return (
    <div className="group relative flex h-full flex-col justify-between rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#3B2A20]">
              Cost per 100mg illustration
            </h3>
            <p className="mt-1 text-xs text-[#5E564D]">
              Price arithmetic across formats only — not a nutritional recommendation
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B2A20]/15 bg-[#EFEAE0] px-2.5 py-1.5 text-xs font-medium text-[#3B2A20] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-4 w-4" strokeWidth={1.5} />
            <span>Assign image</span>
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {FORMAT_BENCHMARKS.map((row) => (
            <div key={row.label}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className={row.isAccent ? 'font-medium text-[#3B2A20]' : 'text-[#5E564D]'}>
                  {row.label}
                </span>
                <span
                  className={`font-mono tabular-nums shrink-0 ${
                    row.isAccent ? 'font-semibold text-[#7A5237]' : 'text-[#5E564D]'
                  }`}
                >
                  {row.costLabel}
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-sm bg-[#E5DFD3]">
                <div
                  className={`h-full rounded-sm ${
                    row.isAccent ? 'bg-[#B98A45]' : 'bg-[#C4BCB0]'
                  }`}
                  style={{width: `${row.widthPercent}%`}}
                />
              </div>
              <p className="mt-1 font-mono text-xs text-[#5E564D]">{row.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 border-t border-[#3B2A20]/10 pt-4">
        <p className="font-mono text-xs text-[#5E564D]">
          Formula: (Tin price ÷ (Pouch count × Caffeine mg)) × 100
        </p>
      </div>
    </div>
  );
}
