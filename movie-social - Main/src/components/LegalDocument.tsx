interface LegalDocumentProps {
  title: string;
  body: string;
}

export default function LegalDocument({ title, body }: LegalDocumentProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold mb-8">{title}</h1>
      <div className="cinema-card p-6 sm:p-8 text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
        {body}
      </div>
    </div>
  );
}