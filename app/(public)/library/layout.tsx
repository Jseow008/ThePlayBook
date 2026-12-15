import { pageTitle } from "@/lib/brand";
import { LibrarySearchShell } from "@/components/ui/LibrarySearchShell";

export const metadata = { title: pageTitle("Library") };

export default function LibraryLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <LibrarySearchShell>{children}</LibrarySearchShell>;
}
