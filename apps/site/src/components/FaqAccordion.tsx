import { faqs } from '@/content/services';

export function FaqAccordion({
  items = faqs,
}: {
  items?: Array<{ question: string; answer: string }>;
}) {
  return (
    <div className="border-t border-ink/10">
      {items.map((item) => (
        <details key={item.question} className="group border-b border-ink/10">
          <summary className="flex cursor-pointer items-center justify-between gap-5 py-5 font-display text-lg font-semibold leading-snug tracking-[-0.02em] text-ink transition-colors duration-200 hover:text-brand-700 sm:py-6 sm:text-2xl">
            {item.question}
            <span
              aria-hidden="true"
              className="faq-sign relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/15 transition-transform duration-300 motion-reduce:transition-none"
            >
              <span className="absolute h-[2px] w-3.5 bg-current" />
              <span className="absolute h-3.5 w-[2px] bg-current" />
            </span>
          </summary>
          <p className="max-w-2xl pb-6 pr-8 text-[15px] leading-relaxed text-ink-600">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
