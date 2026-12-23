import FlixxedLogo from "@/components/FlixxedLogo";

interface Props {
  label?: string;
  className?: string;
}

export default function BrandLoading({ label = "Loading...", className = "" }: Props) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 py-20 ${className}`}>
      <div className="brand-logo-pulse">
        <FlixxedLogo variant="sm" />
      </div>
      <p className="text-sm text-[var(--text-muted)]">{label}</p>
    </div>
  );
}