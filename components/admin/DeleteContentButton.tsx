"use client";

/**
 * Delete Content Button
 * 
 * Client component for handling content deletion with confirmation.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2, X } from "lucide-react";
import { toast } from "sonner";

interface DeleteContentButtonProps {
    contentId: string;
    contentTitle: string;
}

export function DeleteContentButton({ contentId, contentTitle }: DeleteContentButtonProps) {
    const router = useRouter();
    const [showConfirm, setShowConfirm] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const handleDelete = async () => {
        setIsDeleting(true);

        try {
            const response = await fetch(`/api/admin/content/${contentId}`, {
                method: "DELETE",
            });

            if (response.ok) {
                toast.success(`Deleted "${contentTitle}"`);
                router.refresh();
            } else {
                toast.error(`Failed to delete "${contentTitle}"`);
            }
        } catch (error) {
            console.error("Delete error:", error);
            toast.error(`Failed to delete "${contentTitle}"`);
        } finally {
            setIsDeleting(false);
            setShowConfirm(false);
        }
    };

    if (showConfirm) {
        return (
            <div className="flex items-center gap-1">
                <button
                    onClick={handleDelete}
                    disabled={isDeleting}
                    aria-label={`Confirm delete ${contentTitle}`}
                    className="focus-ring px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors disabled:opacity-50"
                >
                    {isDeleting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                        "Delete"
                    )}
                </button>
                <button
                    onClick={() => setShowConfirm(false)}
                    aria-label="Cancel deletion"
                    className="focus-ring inline-grid place-items-center p-1 text-zinc-500 hover:text-zinc-700 rounded transition-colors"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        );
    }

    return (
        <button
            onClick={() => setShowConfirm(true)}
            className="focus-ring inline-grid place-items-center p-2 text-zinc-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title={`Delete ${contentTitle}`}
        >
            <Trash2 className="w-4 h-4" />
        </button>
    );
}
