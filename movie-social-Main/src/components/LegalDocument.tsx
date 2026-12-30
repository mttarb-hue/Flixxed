import Link from "next/link";
import { parseLegalContent } from "@/lib/legal/parseLegalContent";

interface LegalDocumentProps {
  title: string;
  body: string;
}

const URL_PATTERN = /(https?:\/\/[^\s]+)/gi;

function TextWithLinks({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//i.test(part) ? (
          <Link
            key={i}
            href={part.replace(/[.,;]+$/, "")}
            className="text-gold underline underline-offset-2 break-all"
            target="_blank"
            rel="noopener noreferrer"
          >
            {part}
          </Link>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export default function LegalDocument({ title, body }: LegalDocumentProps) {
  const { lastUpdated, sections } = parseLegalContent(body, title);

  return (
    <div className="max-w-3xl mx-auto w-full min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="mb-6 sm:mb-8 text-left">
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight">{title}</h1>
        {lastUpdated && (
          <p className="mt-2 text-xs sm:text-sm text-[var(--text-muted)]">{lastUpdated}</p>
        )}
      </header>

      <article className="cinema-card legal-page-card p-4 sm:p-6 md:p-8 overflow-hidden min-w-0">
        <div className="legal-document space-y-8 sm:space-y-10">
          {sections.map((section) => (
            <section key={section.heading} className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-snug mb-3 sm:mb-4 border-b border-[var(--border)] pb-2">
                {section.heading}
              </h2>
              <div className="space-y-3 sm:space-y-4 min-w-0">
                {section.blocks.map((block, idx) => {
                  if (block.type === "h3") {
                    return (
                      <h3
                        key={`${section.heading}-h3-${idx}`}
                        className="text-sm sm:text-base font-medium text-[var(--text-primary)] pt-1"
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === "ul") {
                    return (
                      <ul
                        key={`${section.heading}-ul-${idx}`}
                        className="list-disc pl-5 sm:pl-6 space-y-2 text-sm sm:text-[0.9375rem] text-[var(--text-secondary)] leading-relaxed marker:text-[var(--gold)]"
                      >
                        {block.items.map((item) => (
                          <li key={item} className="pl-0.5 break-words [overflow-wrap:anywhere]">
                            <TextWithLinks text={item} />
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  return (
                    <p
                      key={`${section.heading}-p-${idx}`}
                      className="text-sm sm:text-[0.9375rem] text-[var(--text-secondary)] leading-relaxed break-words [overflow-wrap:anywhere] hyphens-auto"
                    >
                      <TextWithLinks text={block.text} />
                    </p>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}