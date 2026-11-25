"use client";

import { useState } from "react";

export function CompanyLogo({
  logoUrl,
  companyName,
  logoText,
  logoColor,
  size = "md",
}: {
  logoUrl?: string | null;
  companyName?: string | null;
  logoText?: string | null;
  logoColor?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [hasError, setHasError] = useState(false);

  const sizeClasses = {
    sm: "size-10 text-xs rounded-xl",
    md: "size-11 text-sm rounded-xl",
    lg: "size-14 text-lg rounded-2xl",
  }[size];

  const paddingClass = size === "lg" ? "p-1.5" : "p-1";
  const fallbackText = (logoText || (companyName ? companyName.slice(0, 2).toUpperCase() : "CO")).slice(0, 4);
  const bgColor = logoColor || "#17212B";

  if (!logoUrl || hasError) {
    return (
      <span
        className={`grid ${sizeClasses} shrink-0 place-items-center font-extrabold text-white select-none`}
        style={{ background: bgColor }}
      >
        {fallbackText}
      </span>
    );
  }

  return (
    <span
      className={`grid ${sizeClasses} shrink-0 place-items-center overflow-hidden border border-line/60 bg-white shadow-xs`}
    >
      <img
        src={logoUrl}
        alt={companyName ?? "Company"}
        className={`size-full object-contain ${paddingClass}`}
        onError={() => setHasError(true)}
      />
    </span>
  );
}
