"use client";

import { useReaderSettings } from "@/hooks/useReaderSettings";
import { ReaderAppearanceMenu } from "./ReaderAppearanceMenu";

export function ReaderSettingsMenu({ surface = "reader" }: { surface?: "reader" | "preview" }) {
    const settings = useReaderSettings();
    return <ReaderAppearanceMenu surface={surface} settings={settings} />;
}
