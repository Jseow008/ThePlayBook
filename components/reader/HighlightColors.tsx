import { Check } from "lucide-react";
import { HIGHLIGHT_COLOR_CLASSES, type HighlightColor } from "@/lib/highlight-utils";
import { cn } from "@/lib/utils";

export function HighlightColors({ value, disabled, onChange }: {
    value: HighlightColor;
    disabled: boolean;
    onChange: (color: HighlightColor) => void;
}) {
    return (
        <div role="group" aria-label="Highlight colour" className="flex justify-evenly py-1">
            {(["yellow", "blue", "green", "red", "purple"] as const).map(color => (
                <button key={color} type="button" className="app-focus grid size-11 place-items-center rounded-full"
                    aria-label={`Set color to ${color}`} aria-pressed={value === color}
                    disabled={disabled} onClick={() => onChange(color)}>
                    <span className={cn("grid size-7 place-items-center rounded-full", HIGHLIGHT_COLOR_CLASSES[color].swatch,
                        value === color && "ring-2 ring-foreground ring-offset-2 ring-offset-card")}>
                        {value === color && <Check size={17} className="text-black" />}
                    </span>
                </button>
            ))}
        </div>
    );
}
