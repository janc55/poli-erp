import type { ReactNode } from 'react';

function safeHref(url: string) {
  const trimmed = url.trim();
  if (/^(https?:|mailto:|tel:)/i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return '#';
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${index}`;
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={key} className="font-bold text-ink">
          {match[1]}
        </strong>,
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const href = safeHref(match[3]);
      const external = /^https?:/i.test(href);
      nodes.push(
        <a
          key={key}
          href={href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800"
        >
          {match[2]}
        </a>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-mist px-1.5 py-0.5 font-mono text-[0.9em] text-ink"
        >
          {match[4]}
        </code>,
      );
    }
    lastIndex = pattern.lastIndex;
    index += 1;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function Markdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h3
          key={key++}
          className="mt-9 font-display text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl"
        >
          {renderInline(line.slice(4), `h3-${key}`)}
        </h3>,
      );
      index += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={key++}
          className="mt-12 font-display text-[clamp(1.7rem,2.8vw,2.4rem)] font-semibold leading-tight tracking-[-0.03em] text-ink"
        >
          {renderInline(line.slice(3), `h2-${key}`)}
        </h2>,
      );
      index += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push(
        <h2
          key={key++}
          className="mt-12 font-display text-[clamp(1.9rem,3.2vw,2.7rem)] font-semibold leading-tight tracking-[-0.03em] text-ink"
        >
          {renderInline(line.slice(2), `h1-${key}`)}
        </h2>,
      );
      index += 1;
      continue;
    }
    if (line.startsWith('> ')) {
      const quote: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        quote.push(lines[index].trim().slice(2));
        index += 1;
      }
      blocks.push(
        <blockquote
          key={key++}
          className="my-7 rounded-r-xl bg-brand-600 px-5 py-4 font-display text-xl font-semibold leading-snug tracking-[-0.02em] text-white"
        >
          {renderInline(quote.join(' '), `quote-${key}`)}
        </blockquote>,
      );
      continue;
    }
    if (/^[-*] /.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*] /.test(lines[index].trim())) {
        items.push(lines[index].trim().slice(2));
        index += 1;
      }
      blocks.push(
        <ul key={key++} className="my-6 space-y-3 text-base text-ink-700 sm:text-lg">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-2.5 h-2 w-2 shrink-0 rounded-sm bg-brand-600"
              />
              <span>{renderInline(item, `ul-${key}-${itemIndex}`)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\. /.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+\.\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ol key={key++} className="my-6 space-y-3 text-base text-ink-700 sm:text-lg">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="flex items-start gap-3">
              <span className="mt-0.5 w-6 shrink-0 text-sm font-bold tabular-nums text-brand-600">
                {String(itemIndex + 1).padStart(2, '0')}
              </span>
              <span>{renderInline(item, `ol-${key}-${itemIndex}`)}</span>
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,3} |[-*] |\d+\. |> )/.test(lines[index].trim())
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push(
      <p key={key++} className="my-5 text-base leading-[1.8] text-ink-600 sm:text-lg">
        {renderInline(paragraph.join(' '), `p-${key}`)}
      </p>,
    );
  }

  return <div>{blocks}</div>;
}
