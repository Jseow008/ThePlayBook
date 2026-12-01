import Link from "next/link";
import { Headphones } from "lucide-react";
import { buildReadPath } from "@/lib/content-paths";

export function AudioListenLink({ item }: { item: { id: string; title: string; audio_url?: string | null } }) {
    if (!item.audio_url?.trim()) return null;

    return (
        <Link
            prefetch={false}
            href={`${buildReadPath(item)}#audio-player`}
            aria-label={`Open audio player for ${item.title}`}
            className="focus-ring touch-target-44 absolute bottom-1.5 right-1.5 z-40 flex size-11 md:static md:mt-2 md:h-auto md:min-h-11 md:w-full items-center justify-center gap-2 rounded-full border border-border/70 bg-neutral-900 text-white md:bg-secondary/30 md:px-3 text-sm font-medium md:text-foreground transition-colors hover:border-border hover:bg-neutral-800 md:hover:bg-secondary/60"
        >
            <Headphones className="size-4" aria-hidden="true" />
            <span className="hidden md:inline">Open audio player</span>
        </Link>
    );
}
