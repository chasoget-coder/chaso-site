import {Fragment, ReactNode} from 'react';
import {sanitizeExternalUrl} from '../utils/safeUrl';

/**
 * Lightweight, XSS-safe markdown/plain-text renderer for Chaso editorial posts.
 * Supports ## / ### headings, - bullet lists, **bold**, and [text](https://url)
 * links using pure React elements (no innerHTML / dangerouslySetInnerHTML).
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokenRe = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRe);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#3B2A20]">
          {part.slice(2, -2)}
        </strong>
      );
    }

    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const safeHref = sanitizeExternalUrl(linkMatch[2]);
      if (safeHref) {
        return (
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#7A5237] underline underline-offset-4 transition-colors hover:text-[#3B2A20]"
          >
            {label}
          </a>
        );
      }
      return <Fragment key={key}>{label}</Fragment>;
    }

    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function SafeArticleBody({body}: {body: string}) {
  const blocks = body
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-4 text-[15px] leading-[1.7] text-[#3B2A20]">
      {blocks.map((block, bIdx) => {
        const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) return null;

        if (lines.length === 1 && lines[0].startsWith('### ')) {
          return (
            <h4 key={bIdx} className="pt-2 text-base font-semibold text-[#3B2A20]">
              {lines[0].slice(4)}
            </h4>
          );
        }

        if (lines.length === 1 && lines[0].startsWith('## ')) {
          return (
            <h3
              key={bIdx}
              className="pt-3 text-xl font-semibold tracking-[-0.015em] text-[#3B2A20]"
            >
              {lines[0].slice(3)}
            </h3>
          );
        }

        const isList = lines.every((l) => l.startsWith('- ') || l.startsWith('* '));
        if (isList) {
          return (
            <ul key={bIdx} className="list-disc space-y-2 pl-5 text-[#5E564D]">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInline(line.slice(2), `${bIdx}-${lIdx}`)}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="text-[#5E564D]">
            {lines.map((line, lIdx) => (
              <Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInline(line, `${bIdx}-${lIdx}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
