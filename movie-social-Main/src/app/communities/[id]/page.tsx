import { Suspense } from "react";
import CommunityClient from "./CommunityClient";

export default function CommunityPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center py-20 text-[var(--text-muted)]">Loading community...</div>
      }
    >
      <CommunityClient />
    </Suspense>
  );
}
