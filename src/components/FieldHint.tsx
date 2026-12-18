import {HelpCircle} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

interface FieldLabelProps {
  text: string;
  hint: string;
  required?: boolean;
}

/**
 * Accessible form label with an inline "?" tooltip that opens on hover,
 * keyboard focus, or tap (for mobile touch screens).
 */
export function FieldLabel({text, hint, required = false}: FieldLabelProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      <span className="text-xs font-medium text-[#3B2A20]">
        {text}
        {required ? ' *' : ''}
      </span>
      <button
        type="button"
        aria-label={`Help for ${text}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#5E564D] transition-colors hover:text-[#3B2A20] focus-visible:text-[#3B2A20]"
      >
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.6} />
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-xl border border-[#3B2A20]/15 bg-[#3B2A20] px-3 py-2 text-[11px] leading-relaxed text-[#EFEAE0] shadow-lg"
        >
          {hint}
        </div>
      )}
    </div>
  );
}
