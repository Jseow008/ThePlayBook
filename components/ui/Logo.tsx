import Image from "next/image";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/brand";

interface LogoProps {
  className?: string;
  variant?: "wordmark" | "symbol";
  height?: number;
  priority?: boolean;
}

// The 640 × 192 wordmark has a clear gap between the book (ends at x=190)
// and the E (starts at x=222). Reveal the same artwork in both sidebar states.
const artworkHeight = 192;
const artworkWidth = 640;
const symbolWidth = 212;

export function Logo({
  className,
  variant = "wordmark",
  height = 40,
  priority = false,
}: LogoProps) {
  const width = variant === "symbol" ? symbolWidth : artworkWidth;

  return (
    <span
      className={cn("inline-flex shrink-0 overflow-hidden align-middle mix-blend-lighten", className)}
      style={{ width: Math.round(height * width / artworkHeight), height }}
    >
      <Image
        src="/images/netflux-logo-small.webp"
        unoptimized
        alt={APP_NAME}
        width={artworkWidth}
        height={artworkHeight}
        priority={priority}
        className="h-full w-auto max-w-none shrink-0 contrast-[1.18]"
      />
    </span>
  );
}
