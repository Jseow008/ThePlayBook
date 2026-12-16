import { pageTitle } from "@/lib/brand";

export const metadata = { title: pageTitle("Settings") };

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
    return children;
}
