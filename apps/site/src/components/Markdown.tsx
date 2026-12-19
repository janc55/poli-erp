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
        <strong key={key} className="font-semibold text-ink-900">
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
          className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-2 hover:text-brand-800"
        >
          {match[2]}
        </a>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[0.9em] text-ink-800"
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
        <h3 key={key++} className="mt-7 font-display text-xl font-semibold text-ink-900">
          {renderInline(line.slice(4), `h3-${key}`)}
        </h3>,
      );
      index += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h2 key={key++} className="mt-9 font-display text-2xl font-semibold text-ink-900">
          {renderInline(line.slice(3), `h2-${key}`)}
        </h2>,
      );
      index += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={key++} className="mt-9 font-display text-3xl font-semibold text-ink-900">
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
          className="my-5 border-l-4 border-brand-300 bg-brand-50/60 px-4 py-3 text-ink-700"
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
        <ul key={key++} className="my-4 space-y-2 pl-5 text-ink-700">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="list-disc marker:text-brand-500">
              {renderInline(item, `ul-${key}-${itemIndex}`)}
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
        <ol key={key++} className="my-4 space-y-2 pl-5 text-ink-700">
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="list-decimal marker:font-medium marker:text-brand-600">
              {renderInline(item, `ol-${key}-${itemIndex}`)}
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
      <p key={key++} className="my-4 leading-relaxed text-ink-600">
        {renderInline(paragraph.join(' '), `p-${key}`)}
      </p>,
    );
  }

  return <div className="text-[15px] sm:text-base">{blocks}</div>;
}
