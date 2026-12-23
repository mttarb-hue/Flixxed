import { posterUrl, type WatchProvidersPayload } from "@/lib/tmdb";

interface StreamingPlatformsProps {
  providers: WatchProvidersPayload | null;
}

function ProviderList({
  label,
  items,
}: {
  label: string;
  items: WatchProvidersPayload["stream"];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-[var(--text-muted)] mb-2">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((p) => {
          const logo = posterUrl(p.logo_path, "w185");
          return (
            <div
              key={p.id}
              title={p.provider_name}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-1.5 py-1"
            >
              {logo ? (
                <img src={logo} alt="" className="w-5 h-5 rounded object-cover" />
              ) : null}
              <span className="text-xs text-[var(--text-secondary)]">{p.provider_name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function StreamingPlatforms({ providers }: StreamingPlatformsProps) {
  if (!providers) return null;
  const hasAny =
    providers.stream.length > 0 || providers.rent.length > 0 || providers.buy.length > 0;
  if (!hasAny) {
    return (
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-[var(--text-secondary)] mb-2">Where to watch</h2>
        <p className="text-sm text-[var(--text-muted)]">
          No streaming options listed for {providers.region} on TMDB yet.
        </p>
      </section>
    );
  }

  return (
    <section className="mb-6">
      <h2 className="text-sm font-semibold text-[var(--text-secondary)] mb-3">
        Where to watch
        <span className="text-[var(--text-muted)] font-normal"> · {providers.region}</span>
      </h2>
      <div className="space-y-4">
        <ProviderList label="Stream" items={providers.stream} />
        <ProviderList label="Rent" items={providers.rent} />
        <ProviderList label="Buy" items={providers.buy} />
      </div>
    </section>
  );
}