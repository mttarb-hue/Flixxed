import { Suspense } from "react";
import WatchlistsClient from "./WatchlistsClient";

export default function WatchlistsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">
          Loading watchlists...
        </div>
      }
    >
      <WatchlistsClient />
    </Suspense>
  );
}
