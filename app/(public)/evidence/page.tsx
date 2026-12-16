import { pageTitle } from "@/lib/brand";
import { EvidencePage } from "./client-page";
export const metadata = {
    title: pageTitle("Verified passage"), robots: { index: false, follow: false }, referrer: "no-referrer" as const,
};
export default function Page() { return <EvidencePage />; }
