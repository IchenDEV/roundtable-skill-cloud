import { cn } from "@/lib/utils";

/** 品牌标记：六席环抱圆桌，朱砂一席代表主持与用户执笔。 */
export function InkMark({
  className,
  "aria-hidden": ariaHidden = true,
}: {
  className?: string;
  "aria-hidden"?: boolean;
}) {
  return (
    <svg
      className={cn("shrink-0 text-ink-900", className)}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
    >
      <circle cx="32" cy="32" r="11.5" stroke="currentColor" strokeWidth="4.5" />
      <g stroke="currentColor" strokeWidth="6.5" strokeLinecap="round">
        <path d="M27 9h10" transform="rotate(60 32 32)" />
        <path d="M27 9h10" transform="rotate(120 32 32)" />
        <path d="M27 9h10" transform="rotate(180 32 32)" />
        <path d="M27 9h10" transform="rotate(240 32 32)" />
        <path d="M27 9h10" transform="rotate(300 32 32)" />
      </g>
      <path d="M27 9h10" className="text-cinnabar-600" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" />
    </svg>
  );
}
