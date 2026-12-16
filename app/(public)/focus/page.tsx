import { FocusFeed } from "@/components/focus/FocusFeed";
import { pageTitle } from "@/lib/brand";
import { buildWebsiteMetadata } from "@/lib/seo";

export const metadata = buildWebsiteMetadata({
    title: pageTitle("Focus Mode"),
    description: "Swipe through quick takes and open the full summary when you want to go deeper.",
    path: "/focus",
});

export default function FocusPage() {
    return <FocusFeed />;
}
