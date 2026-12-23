import Link from "next/link";
import { FLIXXED_LOGO_SRC } from "@/lib/brand";

const HEIGHT: Record<"nav" | "sm" | "md" | "lg", number> = {
  nav: 34,
  sm: 52,
  md: 88,
  lg: 132,
};

interface Props {
  variant?: keyof typeof HEIGHT;
  className?: string;
  priority?: boolean;
  linkToHome?: boolean;
}

export default function FlixxedLogo({
  variant = "md",
  className = "",
  priority = false,
  linkToHome = false,
}: Props) {
  const h = HEIGHT[variant];
  const img = (
    <img
      src={FLIXXED_LOGO_SRC}
      alt="Flixxed"
      width={Math.round(h * 2.85)}
      height={h}
      fetchPriority={priority ? "high" : undefined}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`block h-auto max-w-full object-contain select-none ${className}`}
      style={{ height: h, width: "auto" }}
    />
  );

  if (linkToHome) {
    return (
      <Link href="/" className="brand-link inline-flex items-center shrink-0">
        {img}
      </Link>
    );
  }

  return img;
}