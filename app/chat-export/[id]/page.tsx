import { pageTitle } from "@/lib/brand";
import type { Metadata } from "next";
import { ChatExportClientPage } from "./client-page";

interface PageProps {
    params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
    title: pageTitle("Chat Export"),
    robots: {
        index: false,
        follow: false,
    },
};

export default async function ChatExportPage({ params }: PageProps) {
    const { id } = await params;

    return <ChatExportClientPage exportId={id} />;
}
