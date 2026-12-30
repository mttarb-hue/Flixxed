"use client";

import RegionSettingsPanel from "@/components/RegionSettingsPanel";

interface Props {
  userId: string;
  initialRegion?: string | null;
  onSaved: (region: string) => void;
}

export default function RegionOnboardingModal({ userId, onSaved }: Props) {
  return (
    <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4">
      <div className="cinema-card p-6 sm:p-8 w-full max-w-md" role="dialog" aria-labelledby="region-modal-title">
        <h2 id="region-modal-title" className="text-xl font-semibold mb-2">
          Which region are you in?
        </h2>
        <RegionSettingsPanel userId={userId} variant="modal" onSaved={onSaved} />
      </div>
    </div>
  );
}