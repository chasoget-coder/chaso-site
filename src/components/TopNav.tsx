import {Menu, X} from 'lucide-react';
import {useState} from 'react';
import {ChasoLogoSlot} from './VisualSlots';

export type AppRoute =
  | {name: 'home'}
  | {name: 'reviews'}
  | {name: 'review-detail'; slug: string}
  | {name: 'admin'};

interface TopNavProps {
  logoSrc: string;
  route: AppRoute;
  onNavigate: (path: string, sectionId?: string) => void;
}

export function TopNav({logoSrc, route, onNavigate}: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string, sectionId?: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path, sectionId);
  };

  return (
    <div id="top" className="w-full">
      {/* Non-intrusive 18+ UK adult notice */}
      <div className="border-b border-[#3B2A20]/10 bg-[#E5DFD3] px-4 py-2 text-center text-xs text-[#5E564D]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span className="font-medium text-[#3B2A20]">Adults 18+ only (UK)</span>
          <span aria-hidden="true">·</span>
          <span>Contains caffeine. Not recommended for children or pregnant women.</span>
        </div>
      </div>

      {/* Three-zone top navigation bar */}
      <header className="border-b border-[#3B2A20]/10 bg-[#EFEAE0]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Logo slot + Chaso wordmark */}
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="flex items-center gap-3 shrink-0 whitespace-nowrap focus-visible:rounded-md"
          >
            <ChasoLogoSlot logoSrc={logoSrc} />
            <span className="text-[22px] font-semibold tracking-[-0.04em] text-[#3B2A20]">
              chaso
            </span>
          </a>

          {/* Zone 2: Navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5E564D]"
          >
            <a
              href="/#compare"
              onClick={(e) => handleLink(e, '/', 'compare')}
              className={`whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4 ${
                route.name === 'home' ? 'text-[#3B2A20]' : ''
              }`}
            >
              Compare
            </a>
            <a
              href="/reviews"
              onClick={(e) => handleLink(e, '/reviews')}
              className={`whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4 ${
                route.name === 'reviews' || route.name === 'review-detail'
                  ? 'text-[#3B2A20] underline'
                  : ''
              }`}
            >
              Reviews &amp; Guides
            </a>
            <a
              href="/#how-it-works"
              onClick={(e) => handleLink(e, '/', 'how-it-works')}
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
            >
              How it works
            </a>
            <a
              href="/#faq"
              onClick={(e) => handleLink(e, '/', 'faq')}
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#3B2A20] hover:underline underline-offset-4"
            >
              Guidance &amp; FAQ
            </a>
          </nav>

          {/* Zone 3: Concise 18+ UK badge + mobile toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="rounded-md border border-[#3B2A20]/15 bg-[#E5DFD3] px-2.5 py-1 font-mono text-xs font-medium text-[#3B2A20] whitespace-nowrap shrink-0">
              18+ UK
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#3B2A20]/15 text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3] md:hidden"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#3B2A20]/10 bg-[#EFEAE0] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              <a
                href="/#compare"
                onClick={(e) => handleLink(e, '/', 'compare')}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3]"
              >
                Compare
              </a>
              <a
                href="/reviews"
                onClick={(e) => handleLink(e, '/reviews')}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3]"
              >
                Reviews &amp; Guides
              </a>
              <a
                href="/#how-it-works"
                onClick={(e) => handleLink(e, '/', 'how-it-works')}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3]"
              >
                How it works
              </a>
              <a
                href="/#faq"
                onClick={(e) => handleLink(e, '/', 'faq')}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#3B2A20] transition-colors duration-150 hover:bg-[#E5DFD3]"
              >
                Guidance &amp; FAQ
              </a>
              <a
                href="/admin"
                onClick={(e) => handleLink(e, '/admin')}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#7A5237] transition-colors duration-150 hover:bg-[#E5DFD3]"
              >
                Admin
              </a>
            </div>
          </nav>
        )}
      </header>
    </div>
  );
}
