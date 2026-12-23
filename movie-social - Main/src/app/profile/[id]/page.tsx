import { Suspense } from "react";
import ProfileClient from "./ProfileClient";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">
          Loading profile...
        </div>
      }
    >
      <ProfileClient />
    </Suspense>
  );
}
