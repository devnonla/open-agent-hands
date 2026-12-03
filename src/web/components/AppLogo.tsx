import { useId } from "react";
import { cn } from "src/common/lib/cn";

export function AppMark({ size = 28, className }: { size?: number; className?: string }) {
  const gradientId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={gradientId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFA640" />
          <stop offset="1" stopColor="#E5600F" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradientId})`} />
      <g fill="#FFFFFF">
        <path fillRule="evenodd" d="M18.5 19H45.5A6.5 6.5 0 0 1 52 25.5V25.5A6.5 6.5 0 0 1 45.5 32H18.5A6.5 6.5 0 0 1 12 25.5V25.5A6.5 6.5 0 0 1 18.5 19ZM22 22.7H24A1.8 1.8 0 0 1 25.8 24.5V26.5A1.8 1.8 0 0 1 24 28.3H22A1.8 1.8 0 0 1 20.2 26.5V24.5A1.8 1.8 0 0 1 22 22.7ZM41 21.6Q41.78 24.72 44.9 25.5Q41.78 26.28 41 29.4Q40.22 26.28 37.1 25.5Q40.22 24.72 41 21.6Z" />
        <path d="M10 63.14V58A12 12 0 0 1 22 46H42A12 12 0 0 1 54 58V63.14A15 15 0 0 1 49 64H15A15 15 0 0 1 10 63.14Z" />
      </g>
    </svg>
  );
}

export const IS_DEV_BUILD = import.meta.env.DEV;

export function DevBadge({ className }: { className?: string }) {
  if (!IS_DEV_BUILD) return null;
  return (
    <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-2xs font-bold leading-none tracking-wider text-link bg-link-bg", className)} title="Development build: bun run dev, data in ~/.open-agent-hands-dev">
      DEV
    </span>
  );
}

export function AppLogo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-3 text-foreground", className)} role="img" aria-label={IS_DEV_BUILD ? "Open Agent Hands (development)" : "Open Agent Hands"}>
      <AppMark size={size} />
      <span className="truncate text-base font-semibold tracking-tight">Open Agent Hands</span>
      <DevBadge className="-ml-1" />
    </span>
  );
}
