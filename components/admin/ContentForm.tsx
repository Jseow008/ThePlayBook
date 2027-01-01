"use client";

/**
 * Content Form Component
 * 
 * Reusable form for creating and editing content items.
 */

import { summaryReadingSeconds } from "@/lib/summary-reading-time";
import { useState, useMemo, useRef, useSyncExternalStore } from "react";
import { RevisionConflict } from "./content-form/RevisionConflict";
import { ContentVersionActions } from "@/components/admin/ContentVersionActions";
import { useRouter } from "next/navigation";
import {
    Loader2,
    Plus,
    Trash2,
    AlertCircle,
    BookOpen,
    Headphones,
    FileText,
    Video,
    UploadCloud,
    Image as ImageIcon,
    Monitor,
    Music,
} from "lucide-react";
import { ArtifactEditor } from "./ArtifactEditor";
import { GenerateNarrationButton } from "./GenerateNarrationButton";

// DnD Kit Imports
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { AdminSeriesOption } from "@/lib/server/admin-series";
import type { NarrationCostEstimate } from "@/lib/narration-cost";
import { normalizeAdminReturnTo, withNarrationWarning } from "@/lib/admin-return-to";
import {
    ADMIN_MANUAL_UPLOAD_LIMIT_LABEL,
    ADMIN_MANUAL_UPLOAD_MAX_BYTES,
    ADMIN_MANUAL_UPLOAD_TOO_LARGE,
} from "@/lib/admin-manual-upload";
import { CANONICAL_CONTENT_CATEGORIES } from "@/lib/content-categories";
import { QuickModeSection } from "@/components/admin/content-form/QuickModeSection";
import { SortableSegmentItem } from "@/components/admin/content-form/SortableSegmentItem";
import type { ContentFormData, QuickModeJson, Segment, UploadZone } from "@/components/admin/content-form/types";

interface ContentFormProps {
    initialData?: Omit<ContentFormData, "segments" | "artifacts"> & {
        segments: Omit<Segment, "client_id">[];
        artifacts?: Array<{ id?: string; type: "checklist"; payload_schema: { title: string; items: Array<{ id: string; label: string; mandatory: boolean }> } }>;
    };
    isEditing?: boolean;
    seriesOptions?: AdminSeriesOption[];
    aiReadiness?: {
        status: "not_applicable" | "stale" | "ready";
        stale_reasons: string[];
        next_actions: string[];
        segment_embeddings: {
            missing_segments: number;
            total_segments: number;
        };
    } | null;
    narrationEstimate?: NarrationCostEstimate | null;
    returnTo?: string;
    isVersionDraft?: boolean;
}

const defaultQuickMode: QuickModeJson = {
    hook: "",
    big_idea: "",
    key_takeaways: ["", "", ""],
};

const generateId = () => Math.random().toString(36).substr(2, 9);

const defaultFormData: ContentFormData = {
    title: "",
    author: "",
    type: "podcast",
    category: "",
    series_id: "",
    series_order: null,
    source_url: "",
    cover_image_url: "",
    hero_image_url: "",
    audio_url: "",
    narration_status: "idle",
    narration_error: null,
    narration_requested_at: null,
    narration_started_at: null,
    narration_completed_at: null,
    status: "draft",
    is_featured: false,
    quick_mode_json: defaultQuickMode,
    segments: [],
    artifacts: [],
};

function getManualNarrationStateForAudioUrl(audioUrl: string) {
    if (audioUrl.trim()) {
        return {
            narration_status: "ready" as const,
            narration_error: null,
        };
    }

    return {
        narration_status: "idle" as const,
        narration_error: null,
    };
}

// A streamed, prefilled textarea can receive edits before React owns its value.
// Activate the editor only after hydration has attached the change handlers.
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function ContentForm({
    initialData,
    isEditing = false,
    seriesOptions = [],
    aiReadiness = null,
    narrationEstimate = null,
    returnTo,
    isVersionDraft = false,
}: ContentFormProps) {
    const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
    const router = useRouter();
    const safeReturnTo = normalizeAdminReturnTo(returnTo);

    // Initialize form data with client_ids for segments and artifacts if missing
    const [formData, applyFormData] = useState<ContentFormData>(() => {
        const data = initialData ? (initialData as unknown as ContentFormData) : defaultFormData;
        return {
            ...data,
            segments: (data.segments || []).map((s) => ({
                ...s,
                client_id: s.client_id || s.id || generateId(),
            })),
            artifacts: (data.artifacts || []).map((a) => ({
                ...a,
                client_id: a.client_id || a.id || generateId(),
            })),
        };
    });

    const [persistedReadingContent, setPersistedReadingContent] = useState(() => ({
        quickMode: JSON.stringify(formData.quick_mode_json),
        segments: JSON.stringify(formData.segments, (key, value) => key === "client_id" ? undefined : value),
    }));

    // Advance the server baseline even if the editor has kept typing. Only the
    // unchanged submitted snapshot may open the separate publication review.
    const [revision, setRevision] = useState(initialData?.source_updated_at);
    const [reviewVersion, setReviewVersion] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [reviewNotice, setReviewNotice] = useState("");
    const edits = useRef(0);
    const submitting = useRef(false);
    const setFormData: typeof applyFormData = (change) => {
        edits.current += 1;
        setReviewVersion(false);
        applyFormData(change);
    };

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [expandedSegment, setExpandedSegment] = useState<string | null>(null); // Use ID instead of index
    const [isUploading, setIsUploading] = useState(false);
    const [isUploadingHero, setIsUploadingHero] = useState(false);
    const [isUploadingAudio, setIsUploadingAudio] = useState(false);
    const [uploadErrors, setUploadErrors] = useState<Partial<Record<UploadZone, string>>>({});
    const pendingUploads = useRef(new Set<UploadZone>());
    const uploading = isUploading || isUploadingHero || isUploadingAudio;
    const uploadFailed = Object.values(uploadErrors).some(Boolean);
    const [conflictId, setConflictId] = useState<string>();
    const cannotSave = Boolean(conflictId) || isSubmitting || publishing || uploading || uploadFailed || !formData.title;
    const [activeDropZone, setActiveDropZone] = useState<UploadZone | null>(null);
    const [persistedAudioUrl, setPersistedAudioUrl] = useState(() => initialData?.audio_url?.trim() ?? "");

    const readingSeconds = useMemo(() => summaryReadingSeconds(formData.segments), [formData.segments]);

    // DnD Sensors
    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const updateField = <K extends keyof ContentFormData>(
        field: K,
        value: ContentFormData[K]
    ) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
        if (fieldErrors[String(field)]) {
            const nextFieldErrors = { ...fieldErrors };
            delete nextFieldErrors[String(field)];
            setFieldErrors(nextFieldErrors);
            if (Object.keys(nextFieldErrors).length === 0 && error.startsWith("Please fix ")) {
                setError("");
            }
        }
    };

    const clearFieldErrorsMatching = (matcher: (field: string) => boolean) => {
        const matchingFields = Object.keys(fieldErrors).filter(matcher);
        if (matchingFields.length === 0) {
            return;
        }

        const nextFieldErrors = { ...fieldErrors };
        matchingFields.forEach((field) => {
            delete nextFieldErrors[field];
        });
        setFieldErrors(nextFieldErrors);
        if (Object.keys(nextFieldErrors).length === 0 && error.startsWith("Please fix ")) {
            setError("");
        }
    };

    const clearFieldErrors = (...keys: string[]) => {
        clearFieldErrorsMatching((field) => keys.includes(field));
    };

    const updateAudioUrl = (nextAudioUrl: string) => {
        const manualNarrationState = getManualNarrationStateForAudioUrl(nextAudioUrl);

        setFormData((prev) => ({
            ...prev,
            audio_url: nextAudioUrl,
            narration_status: manualNarrationState.narration_status,
            narration_error: manualNarrationState.narration_error,
            narration_requested_at: null,
            narration_started_at: null,
            narration_completed_at: nextAudioUrl.trim() ? prev.narration_completed_at : null,
        }));

        clearFieldErrors("audio_url");
    };

    const updateQuickMode = <K extends keyof QuickModeJson>(
        field: K,
        value: QuickModeJson[K]
    ) => {
        setFormData((prev) => ({
            ...prev,
            quick_mode_json: {
                ...(prev.quick_mode_json || defaultQuickMode),
                [field]: value,
            },
        }));
        const errorPath = `quick_mode_json.${field}`;
        clearFieldErrorsMatching((candidate) => candidate === errorPath || candidate.startsWith(`${errorPath}.`));
    };

    const updateTakeaway = (index: number, value: string) => {
        const takeaways = [...(formData.quick_mode_json?.key_takeaways || [])];
        takeaways[index] = value;
        updateQuickMode("key_takeaways", takeaways);
    };

    const addTakeaway = () => {
        const takeaways = [...(formData.quick_mode_json?.key_takeaways || []), ""];
        updateQuickMode("key_takeaways", takeaways);
    };

    const removeTakeaway = (index: number) => {
        const takeaways = (formData.quick_mode_json?.key_takeaways || []).filter(
            (_, i) => i !== index
        );
        updateQuickMode("key_takeaways", takeaways);
    };

    const updateSeriesAssignment = (nextSeriesId: string) => {
        setFormData((prev) => ({
            ...prev,
            series_id: nextSeriesId,
            series_order: nextSeriesId ? prev.series_order : null,
        }));
        clearFieldErrors("series_id", "series_order");
    };

    const addSegment = () => {
        const newSegment: Segment = {
            client_id: generateId(),
            order_index: formData.segments.length + 1,
            title: "",
            markdown_body: "",
        };
        setFormData((prev) => ({
            ...prev,
            segments: [...prev.segments, newSegment],
        }));
        setExpandedSegment(newSegment.client_id);
    };

    const updateSegment = (index: number, updates: Partial<Segment>) => {
        setFormData((prev) => ({
            ...prev,
            segments: prev.segments.map((seg, i) =>
                i === index ? { ...seg, ...updates } : seg
            ),
        }));
    };

    const removeSegment = (index: number) => {
        setFormData((prev) => ({
            ...prev,
            segments: prev.segments
                .filter((_, i) => i !== index)
                .map((seg, i) => ({ ...seg, order_index: i + 1 })),
        }));
        setExpandedSegment(null);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;

        if (active.id !== over?.id) {
            setFormData((prev) => {
                const oldIndex = prev.segments.findIndex((s) => s.client_id === active.id);
                const newIndex = prev.segments.findIndex((s) => s.client_id === over?.id);

                const newSegments = arrayMove(prev.segments, oldIndex, newIndex);

                // Re-assign order indices
                return {
                    ...prev,
                    segments: newSegments.map((s, i) => ({ ...s, order_index: i + 1 })),
                };
            });
        }
    };

    const setUploadError = (zone: UploadZone, message: string) => {
        setUploadErrors((current) => current[zone] === message
            ? current
            : { ...current, [zone]: message });
    };

    const renderUploadError = (zone: UploadZone) => uploadErrors[zone] && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
            <p role="alert" className="text-red-600">{uploadErrors[zone]}</p>
            <button type="button" className="underline" onClick={() => setUploadError(zone, "")}>
                {(zone === "audio" ? formData.audio_url : zone === "hero" ? formData.hero_image_url : formData.cover_image_url)
                    ? "Keep current" : "Continue without"} {zone === "audio" ? "audio" : zone + " image"}
            </button>
        </div>
    );

    const uploadFile = async ({
        file,
        zone,
        endpoint,
        setUploading,
        onUploaded,
        failureMessage,
        logLabel,
    }: {
        file: File;
        zone: UploadZone;
        endpoint: string;
        setUploading: (value: boolean) => void;
        onUploaded: (url: string) => void;
        failureMessage: string;
        logLabel: string;
    }) => {
        if (submitting.current || publishing || pendingUploads.current.has(zone)) return;
        setReviewVersion(false);
        if (file.size > ADMIN_MANUAL_UPLOAD_MAX_BYTES) {
            setUploadError(zone, ADMIN_MANUAL_UPLOAD_TOO_LARGE);
            return;
        }
        setUploadError(zone, "");
        pendingUploads.current.add(zone);
        setUploading(true);

        try {
            const formData = new FormData();
            formData.append("file", file);

            const response = await fetch(endpoint, {
                method: "POST",
                body: formData,
            });

            const data: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                const error = data && typeof data === "object" && "error" in data ? data.error : null;
                const message = error && typeof error === "object" && "message" in error ? error.message : error;
                setUploadError(zone, typeof message === "string" && message.trim() ? message : failureMessage);
                return;
            }

            if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string" || !data.url.trim()) {
                setUploadError(zone, failureMessage);
                return;
            }
            onUploaded(data.url);
        } catch (err: unknown) {
            console.error(`${logLabel} upload failed:`, err);
            setUploadError(zone, failureMessage);
        } finally {
            pendingUploads.current.delete(zone);
            setUploading(false);
        }
    };

    const uploadCoverImage = async (file: File) => {
        await uploadFile({
            file,
            zone: "cover",
            endpoint: "/api/admin/upload",
            setUploading: setIsUploading,
            onUploaded: (url) => updateField("cover_image_url", url),
            failureMessage: "Failed to upload image. Please try again.",
            logLabel: "Cover image",
        });
    };

    const uploadHeroImage = async (file: File) => {
        await uploadFile({
            file,
            zone: "hero",
            endpoint: "/api/admin/upload",
            setUploading: setIsUploadingHero,
            onUploaded: (url) => updateField("hero_image_url", url),
            failureMessage: "Failed to upload hero image. Please try again.",
            logLabel: "Hero image",
        });
    };

    const uploadAudioFile = async (file: File) => {
        await uploadFile({
            file,
            zone: "audio",
            endpoint: "/api/admin/upload-audio",
            setUploading: setIsUploadingAudio,
            onUploaded: (url) => updateAudioUrl(url),
            failureMessage: "Failed to upload audio. Please try again.",
            logLabel: "Audio",
        });
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        await uploadCoverImage(file);
        e.target.value = "";
    };

    const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        await uploadHeroImage(file);
        e.target.value = "";
    };

    const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        await uploadAudioFile(file);
        e.target.value = "";
    };

    const acceptsDroppedFile = (file: File, zone: UploadZone) => {
        if (zone === "audio") {
            return file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name);
        }

        return file.type.startsWith("image/") || /\.(png|jpe?g|gif|svg|webp|bmp|avif)$/i.test(file.name);
    };

    const handleUploadDragEnter = (zone: UploadZone, e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveDropZone(zone);
    };

    const handleUploadDragOver = (zone: UploadZone, e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
        if (activeDropZone !== zone) {
            setActiveDropZone(zone);
        }
    };

    const handleUploadDragLeave = (zone: UploadZone, e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();

        const relatedTarget = e.relatedTarget;
        if (!(relatedTarget instanceof Node) || !e.currentTarget.contains(relatedTarget)) {
            setActiveDropZone((currentZone) => (currentZone === zone ? null : currentZone));
        }
    };

    const handleUploadDrop = async (zone: UploadZone, e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveDropZone((currentZone) => (currentZone === zone ? null : currentZone));

        if (submitting.current || publishing || pendingUploads.current.has(zone)) return;
        const file = e.dataTransfer.files?.[0];
        if (!file) {
            return;
        }

        if (!acceptsDroppedFile(file, zone)) {
            setReviewVersion(false);
            setUploadError(zone, zone === "audio" ? "Please drop an audio file here." : "Please drop an image file here.");
            return;
        }

        if (zone === "cover") {
            await uploadCoverImage(file);
            return;
        }

        if (zone === "hero") {
            await uploadHeroImage(file);
            return;
        }

        await uploadAudioFile(file);
    };

    const handleSubmit = async (status: "draft" | "verified") => {
        if (cannotSave || submitting.current || pendingUploads.current.size) return;
        const submittedAtEdit = edits.current;
        let navigating = false;
        submitting.current = true;
        setReviewNotice("");
        setError("");
        setFieldErrors({});
        setReviewVersion(false);
        setIsSubmitting(true);

        // Remove client_id before submitting
        const segmentsToSubmit = formData.segments.map((segment) => {
            const { client_id, ...rest } = segment;
            void client_id;
            return rest;
        });
        const artifactsToSubmit = formData.artifacts.map((artifact) => {
            const { client_id, ...rest } = artifact;
            void client_id;
            return rest;
        });

        const normalizedAudioUrl = formData.audio_url.trim();
        const didAudioUrlChange = !isEditing || normalizedAudioUrl !== persistedAudioUrl;
        const dataToSubmit: Record<string, unknown> = {
            ...formData,
            source_updated_at: revision,
            status: isVersionDraft ? "draft" : status,
            segments: segmentsToSubmit,
            artifacts: artifactsToSubmit,
            is_featured: formData.is_featured || false,
            source_url: formData.source_url || null,
            cover_image_url: formData.cover_image_url || null,
            hero_image_url: formData.hero_image_url || null,
            category: formData.category || null,
            series_id: formData.series_id || null,
            series_order: formData.series_id ? formData.series_order : null,
        };

        const submittedReadingContent = {
            quickMode: JSON.stringify(formData.quick_mode_json),
            segments: JSON.stringify(segmentsToSubmit),
        };
        // Metadata-only saves must leave existing reading content untouched.
        if (isEditing) {
            if (submittedReadingContent.quickMode === persistedReadingContent.quickMode) {
                delete dataToSubmit.quick_mode_json;
            }
            if (submittedReadingContent.segments === persistedReadingContent.segments) {
                delete dataToSubmit.segments;
            }
        }

        if (didAudioUrlChange) {
            dataToSubmit.audio_url = normalizedAudioUrl || null;
        } else {
            delete dataToSubmit.audio_url;
        }

        try {
            const url = isEditing
                ? `/api/admin/content/${formData.id}`
                : "/api/admin/content";
            const method = isEditing ? "PUT" : "POST";

            const response = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(dataToSubmit),
            });

            const data = await response.json();

            if (response.ok && data.success) {
                if (data.data?.version_draft) {
                    if (!data.data.id) throw new Error("Missing draft ID");
                    router.push(`/admin/content/${data.data.id}/edit`);
                    router.refresh();
                    navigating = true;
                    return;
                }
                if (isVersionDraft && (data.data?.id !== formData.id || !data.data?.updated_at
                    || typeof data.data.updated_at !== "string" || !Number.isFinite(Date.parse(data.data.updated_at)))) {
                    setError("The saved revision could not be confirmed. Keep your edits and check the draft before retrying.");
                    return;
                }
                setPersistedReadingContent(submittedReadingContent);
                setPersistedAudioUrl(normalizedAudioUrl);
                if (isEditing && data.data?.updated_at) setRevision(data.data.updated_at);
                if (isVersionDraft && submittedAtEdit !== edits.current) {
                    setReviewNotice("The earlier draft was saved. Save and review your newer edits before publishing.");
                    return;
                }
                if (isVersionDraft && status === "verified") {
                    setReviewVersion(true);
                    return;
                }
                const narrationWarning = typeof data.data?.narration_warning === "string"
                    ? data.data.narration_warning
                    : "";
                const destination = withNarrationWarning(safeReturnTo, narrationWarning);
                router.push(destination);
                router.refresh();
                navigating = true;
            } else {
                if (response.status === 409 && isEditing && formData.id &&
                    (data.error?.details?.reason === "revision_conflict" || data.error?.details?.draftId)) {
                    setConflictId(data.error.details.draftId || formData.id);
                } else if (data.error?.details && Array.isArray(data.error.details)) {
                    const errors: Record<string, string> = {};
                    data.error.details.forEach((err: { path: string[]; message: string }) => {
                        const fieldName = err.path.join('.');
                        errors[fieldName] = err.message;
                    });
                    setFieldErrors(errors);
                    setError(`Please fix ${Object.keys(errors).length} validation error(s) below.`);
                } else {
                    setError(data.error?.message || "Failed to save content");
                }
            }
        } catch {
            setError("Save could not be confirmed. Your edits are still here. Check the saved version before retrying.");
        } finally {
            if (!navigating) {
                submitting.current = false;
                setIsSubmitting(false);
            }
        }
    };

    const typeIcons = {
        podcast: Headphones,
        book: BookOpen,
        article: FileText,
        video: Video,
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8" inert={!hydrated || publishing || (isSubmitting && !isVersionDraft)}>
            {isEditing && aiReadiness && aiReadiness.status !== "not_applicable" && (
                <div className={`rounded-xl border px-4 py-3 shadow-sm ${aiReadiness.status === "ready" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                    <div className="text-sm font-semibold">
                        {aiReadiness.status === "ready" ? "AI retrieval is ready for this item." : "AI retrieval needs a sync after the latest verified changes."}
                    </div>
                    <div className="mt-1 text-xs leading-5">
                        {aiReadiness.status === "ready"
                            ? `${aiReadiness.segment_embeddings.total_segments} published segments are covered for Ask My Library.`
                            : `${aiReadiness.segment_embeddings.missing_segments} published segments still need embeddings. Next actions: ${aiReadiness.next_actions.join(", ")}.`}
                    </div>
                </div>
            )}

            {/* Error Message */}
            {error && (
                <div role="alert" className="flex flex-col gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        <span>{error}</span>
                    </div>
                    {Object.keys(fieldErrors).length > 0 && (
                        <ul className="list-disc list-inside text-sm pl-7">
                            {Object.entries(fieldErrors).map(([field, msg]) => (
                                <li key={field}>
                                    <span className="font-semibold">{field}:</span> {msg}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {/* Featured Toggle */}
            <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-zinc-200 shadow-sm transition-all hover:border-zinc-300">
                <div>
                    <h3 className="text-sm font-medium text-zinc-900">Featured Content</h3>
                    <p className="text-xs text-zinc-500">Show this item in the Homepage Hero Carousel.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                    <input
                        type="checkbox"
                        checked={formData.is_featured}
                        disabled={isUploadingHero || Boolean(uploadErrors.hero)}
                        onChange={(e) => updateField("is_featured", e.target.checked)}
                        aria-label="Featured content"
                        className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-zinc-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-zinc-900 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900"></div>
                </label>
            </div>

            {/* Basic Info */}
            <section className="bg-white rounded-xl border border-zinc-200 p-6 space-y-6 shadow-sm">
                <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-zinc-900">Basic Information</h2>
                    <p className="text-sm text-zinc-500">
                        Organize the core metadata first, then add source and media details.
                    </p>
                </div>

                <div className="space-y-5">
                    <div className="rounded-xl border border-zinc-200 p-4 space-y-4">
                        <div className="space-y-1">
                            <h3 className="text-sm font-semibold text-zinc-900">Core Details</h3>
                            <p className="text-sm text-zinc-500">
                                Public-facing identity and classification for this content item.
                            </p>
                        </div>

                        <div className="grid gap-6 md:grid-cols-2">
                            {/* Title */}
                            <div className="md:col-span-2">
                                <label htmlFor="content-title" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Title <span className="text-red-500">*</span>
                                </label>
                                <input
                                    id="content-title"
                                    type="text"
                                    value={formData.title}
                                    onChange={(e) => updateField("title", e.target.value)}
                                    placeholder="Enter content title"
                                    className={`w-full px-4 py-2 bg-white text-zinc-900 border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent ${fieldErrors.title ? 'border-red-500 bg-red-50' : 'border-zinc-300'}`}
                                />
                                {fieldErrors.title && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.title}</p>
                                )}
                            </div>

                            {/* Author */}
                            <div>
                                <label htmlFor="content-author" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Author
                                </label>
                                <input
                                    id="content-author"
                                    type="text"
                                    value={formData.author}
                                    onChange={(e) => updateField("author", e.target.value)}
                                    placeholder="Author name"
                                    className="w-full px-4 py-2 bg-white text-zinc-900 border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"
                                />
                            </div>

                            {/* Type */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-700 mb-2">
                                    Type <span className="text-red-500">*</span>
                                </label>
                                <div className={`grid grid-cols-2 gap-2 xl:grid-cols-4 ${fieldErrors.type ? 'ring-2 ring-red-500 rounded-lg' : ''}`}>
                                    {(["podcast", "book", "article", "video"] as const).map((type) => {
                                        const Icon = typeIcons[type];
                                        return (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => updateField("type", type)}
                                                className={`flex min-w-0 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${formData.type === type
                                                    ? "border-zinc-900 bg-zinc-900 text-white"
                                                    : "border-zinc-300 text-zinc-600 hover:border-zinc-400"
                                                    }`}
                                            >
                                                <Icon className="h-4 w-4 shrink-0" />
                                                <span className="capitalize leading-none">{type}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                {fieldErrors.type && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.type}</p>
                                )}
                            </div>

                            {/* Category */}
                            <div>
                                <label htmlFor="content-category" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Category
                                </label>
                                <select
                                    id="content-category"
                                    value={formData.category}
                                    onChange={(e) => updateField("category", e.target.value)}
                                    className="w-full px-4 py-2 bg-white text-zinc-900 border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"
                                >
                                    <option value="">Select a category</option>
                                    {CANONICAL_CONTENT_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Derived from the same active sections as the API. */}
                            <div>
                                <label htmlFor="content-duration" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Reading time (minutes)
                                </label>
                                <input
                                    id="content-duration"
                                    type="number"
                                    readOnly
                                    value={readingSeconds === null ? "" : readingSeconds / 60}
                                    placeholder="Automatic"
                                    className="w-full px-4 py-2 bg-white text-zinc-900 border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 p-4 space-y-4">
                        <div className="space-y-1">
                            <h3 className="text-sm font-semibold text-zinc-900">Series And Source</h3>
                            <p className="text-sm text-zinc-500">
                                Link this item to a series and keep the original source close at hand.
                            </p>
                        </div>

                        <div className="grid gap-6 md:grid-cols-2">
                            <div>
                                <label htmlFor="content-series" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Series <span className="text-zinc-400 font-normal">(Optional)</span>
                                </label>
                                <select
                                    id="content-series"
                                    disabled={isVersionDraft}
                                    value={formData.series_id}
                                    onChange={(e) => updateSeriesAssignment(e.target.value)}
                                    className={`w-full px-4 py-2 bg-white text-zinc-900 border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent ${fieldErrors.series_id ? "border-red-500 bg-red-50" : "border-zinc-300"}`}
                                >
                                    <option value="">Standalone content</option>
                                    {seriesOptions.map((series) => (
                                        <option key={series.id} value={series.id}>
                                            {series.title}
                                        </option>
                                    ))}
                                </select>
                                {seriesOptions.length === 0 && (
                                    <p className="mt-1 text-xs text-zinc-500">No series available yet. Add one through a migration or seed first.</p>
                                )}
                                {fieldErrors.series_id && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.series_id}</p>
                                )}
                            </div>

                            <div>
                                <label htmlFor="content-series-order" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Series Order
                                </label>
                                <input
                                    id="content-series-order"
                                    type="number"
                                    value={formData.series_order ?? ""}
                                    onChange={(e) =>
                                        updateField(
                                            "series_order",
                                            e.target.value ? parseInt(e.target.value, 10) : null
                                        )
                                    }
                                    placeholder={formData.series_id ? "1" : "Select a series first"}
                                    min="1"
                                    disabled={isVersionDraft || !formData.series_id}
                                    className={`w-full px-4 py-2 bg-white text-zinc-900 border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent disabled:bg-zinc-50 disabled:text-zinc-400 ${fieldErrors.series_order ? "border-red-500 bg-red-50" : "border-zinc-300"}`}
                                />
                                <p className="mt-1 text-xs text-zinc-500">Required when this item belongs to a series.</p>
                                {fieldErrors.series_order && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.series_order}</p>
                                )}
                            </div>

                            {/* Source URL */}
                            <div className="md:col-span-2">
                                <label htmlFor="content-source-url" className="block text-sm font-medium text-zinc-700 mb-2">
                                    Original Source Link <span className="text-zinc-400 font-normal">(Optional)</span>
                                </label>
                                <input
                                    id="content-source-url"
                                    type="url"
                                    value={formData.source_url}
                                    onChange={(e) => updateField("source_url", e.target.value)}
                                    placeholder="https://..."
                                    className={`w-full px-4 py-2 bg-white text-zinc-900 border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent ${fieldErrors.source_url ? 'border-red-500 bg-red-50' : 'border-zinc-300'}`}
                                />
                                {fieldErrors.source_url && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.source_url}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 p-4 space-y-4">
                        <div className="space-y-1">
                            <h3 className="text-sm font-semibold text-zinc-900">Media And Narration</h3>
                            <p className="text-sm text-zinc-500">
                                Upload the visuals and optional read-for-me audio associated with this item.
                            </p>
                        </div>

                        <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
                            {/* Cover Image (Portrait - for Content Cards) */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-700 mb-1">
                                    Card Image (2:3 Portrait)
                                </label>
                                <p className="text-xs text-zinc-500 mb-2">Portrait image for content cards. Recommended: 800×1200.</p>
                                <div className="space-y-4">
                                    {/* Upload Area */}
                                    <label
                                        data-testid="cover-upload-dropzone"
                                        onDragEnter={(e) => handleUploadDragEnter("cover", e)}
                                        onDragOver={(e) => handleUploadDragOver("cover", e)}
                                        onDragLeave={(e) => handleUploadDragLeave("cover", e)}
                                        onDrop={(e) => void handleUploadDrop("cover", e)}
                                        className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${isUploading
                                            ? "bg-zinc-50 border-zinc-300"
                                            : activeDropZone === "cover"
                                                ? "bg-zinc-50 border-zinc-900"
                                                : "border-zinc-300 hover:bg-zinc-50 hover:border-zinc-400"
                                            }`}
                                    >
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {isUploading ? (
                                                <>
                                                    <Loader2 className="w-8 h-8 mb-2 text-zinc-500 animate-spin" />
                                                    <p className="text-sm text-zinc-500">Uploading...</p>
                                                </>
                                            ) : (
                                                <>
                                                    <UploadCloud className={`w-8 h-8 mb-2 ${activeDropZone === "cover" ? "text-zinc-900" : "text-zinc-400"}`} />
                                                    <p className="text-sm text-zinc-500 font-medium">
                                                        {activeDropZone === "cover" ? "Drop cover image here" : "Click to upload cover image"}
                                                    </p>
                                                    <p className="text-xs text-zinc-500 mt-1">JPG, PNG, WebP, GIF or AVIF (max {ADMIN_MANUAL_UPLOAD_LIMIT_LABEL})</p>
                                                </>
                                            )}
                                        </div>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            disabled={isUploading || isSubmitting || publishing}
                                        />
                                    </label>
                                    {renderUploadError("cover")}

                                    {/* Manual URL Input (Optional / Fallback) */}
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                            <ImageIcon className="w-4 h-4 text-zinc-400" />
                                        </div>
                                        <input
                                            type="url"
                                            disabled={isUploading}
                                            value={formData.cover_image_url}
                                            onChange={(e) => {
                                                setUploadError("cover", "");
                                                updateField("cover_image_url", e.target.value);
                                            }}
                                            placeholder="Or paste image URL directly..."
                                            className={`w-full pl-10 pr-4 py-2 bg-white text-zinc-900 border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent ${fieldErrors.cover_image_url ? 'border-red-500 bg-red-50' : 'border-zinc-300'}`}
                                        />
                                    </div>

                                    {/* Preview */}
                                    {formData.cover_image_url && (
                                        <div className="relative w-40 aspect-[2/3] rounded-lg overflow-hidden border border-zinc-200 bg-zinc-50 shadow-sm">
                                            {/* eslint-disable-next-line @next/next/no-img-element -- Admin URL previews need raw onError fallback to swap broken remote URLs for an inline placeholder. */}
                                            <img
                                                src={formData.cover_image_url}
                                                alt="Preview"
                                                className="w-full h-full object-cover"
                                                onError={(e) => {
                                                    (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='300' viewBox='0 0 200 300'%3E%3Crect fill='%23f4f4f5' width='200' height='300'/%3E%3Ctext x='50%25' y='50%25' fill='%23a1a1aa' font-family='sans-serif' font-size='14' text-anchor='middle' dy='.3em'%3ENo Image%3C/text%3E%3C/svg%3E";
                                                }}
                                            />
                                            <button
                                                type="button"
                                                aria-label="Remove cover image"
                                                disabled={isUploading}
                                                onClick={() => updateField("cover_image_url", "")}
                                                className="absolute top-2 right-2 p-1 bg-black/50 text-white rounded-full hover:bg-red-600 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                                {fieldErrors.cover_image_url && (
                                    <p className="mt-1 text-sm text-red-600">{fieldErrors.cover_image_url}</p>
                                )}
                            </div>

                            {/* Audio File (Read For Me) */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-700 mb-2">
                                    Audio Narration <span className="text-zinc-400 font-normal">(Optional - &quot;Read For Me&quot;)</span>
                                </label>
                                <div className="space-y-4">
                                    {isEditing && formData.id && (
                                        <div className="space-y-2">
                                            <GenerateNarrationButton
                                                contentId={formData.id}
                                                audioUrl={formData.audio_url}
                                                estimate={narrationEstimate}
                                                initialStatus={formData.narration_status}
                                                initialError={formData.narration_error}
                                                initialRequestedAt={formData.narration_requested_at}
                                                initialStartedAt={formData.narration_started_at}
                                                initialCompletedAt={formData.narration_completed_at}
                                                disabled={isSubmitting || uploading || publishing || formData.status !== "verified"}
                                                onGenerated={(url) => {
                                                    updateField("audio_url", url);
                                                    updateField("narration_status", "ready");
                                                    updateField("narration_error", null);
                                                    updateField("narration_requested_at", null);
                                                    updateField("narration_started_at", null);
                                                    updateField("narration_completed_at", new Date().toISOString());
                                                    setPersistedAudioUrl(url.trim());
                                                }}
                                                onStatusChange={(nextStatus, nextError) => {
                                                    updateField("narration_status", nextStatus);
                                                    updateField("narration_error", nextError);
                                                    if (nextStatus !== "ready") {
                                                        updateField("narration_completed_at", null);
                                                    }
                                                }}
                                            />
                                            {formData.narration_status === "stale" && formData.audio_url && (
                                                <p className="text-xs text-amber-600">
                                                    The current voice is out of date. Regenerate it to match the latest deep-mode content.
                                                </p>
                                            )}
                                            {formData.status !== "verified" && (
                                                <p className="text-xs text-amber-600">
                                                    Verify this content before generating AI narration.
                                                </p>
                                            )}
                                        </div>
                                    )}

                                    {/* Upload Area */}
                                    <label
                                        data-testid="audio-upload-dropzone"
                                        onDragEnter={(e) => handleUploadDragEnter("audio", e)}
                                        onDragOver={(e) => handleUploadDragOver("audio", e)}
                                        onDragLeave={(e) => handleUploadDragLeave("audio", e)}
                                        onDrop={(e) => void handleUploadDrop("audio", e)}
                                        className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${isUploadingAudio
                                            ? "bg-zinc-50 border-zinc-300"
                                            : activeDropZone === "audio"
                                                ? "bg-zinc-50 border-zinc-900"
                                                : "border-zinc-300 hover:bg-zinc-50 hover:border-zinc-400"
                                            }`}
                                    >
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {isUploadingAudio ? (
                                                <>
                                                    <Loader2 className="w-8 h-8 mb-2 text-zinc-500 animate-spin" />
                                                    <p className="text-sm text-zinc-500">Uploading audio...</p>
                                                </>
                                            ) : (
                                                <>
                                                    <Music className={`w-8 h-8 mb-2 ${activeDropZone === "audio" ? "text-zinc-900" : "text-zinc-400"}`} />
                                                    <p className="text-sm text-zinc-500 font-medium">
                                                        {activeDropZone === "audio" ? "Drop audio file here" : "Click to upload audio file"}
                                                    </p>
                                                    <p className="text-xs text-zinc-500 mt-1">MP3, WAV, or M4A (max {ADMIN_MANUAL_UPLOAD_LIMIT_LABEL})</p>
                                                </>
                                            )}
                                        </div>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="audio/*"
                                            onChange={handleAudioUpload}
                                            disabled={isUploadingAudio || isSubmitting || publishing}
                                        />
                                    </label>
                                    {renderUploadError("audio")}

                                    {/* Manual URL Input */}
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                            <Music className="w-4 h-4 text-zinc-400" />
                                        </div>
                                        <input
                                            type="url"
                                            disabled={isUploadingAudio}
                                            value={formData.audio_url}
                                            onChange={(e) => {
                                                setUploadError("audio", "");
                                                updateAudioUrl(e.target.value);
                                            }}
                                            placeholder="Or paste audio URL directly..."
                                            className="w-full pl-10 pr-4 py-2 bg-white text-zinc-900 border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"
                                        />
                                    </div>

                                    {/* Audio Preview */}
                                    {formData.audio_url && (
                                        <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                                            <Music className="w-5 h-5 text-zinc-500 flex-shrink-0" />
                                            <audio
                                                controls
                                                className="flex-1 h-10"
                                                src={formData.audio_url}
                                            >
                                                Your browser does not support the audio element.
                                            </audio>
                                            <button
                                                type="button"
                                                aria-label="Remove audio narration"
                                                disabled={isUploadingAudio}
                                                onClick={() => updateAudioUrl("")}
                                                className="p-1 text-zinc-400 hover:text-red-600 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Optional landscape artwork for the featured carousel. */}
                        {formData.is_featured && (
                            <div className="space-y-4 border-t border-zinc-200 pt-4">
                                <div className="space-y-1">
                                    <label className="block text-sm font-medium text-zinc-700">
                                        Hero Image (16:9 Landscape, optional)
                                    </label>
                                    <p className="text-xs text-zinc-500">Optional wide artwork for the homepage carousel. Without it, Netflux uses the cover as an ambient backdrop with the full cover displayed on desktop. Recommended: 1920×1080.</p>
                                </div>
                                <div className="space-y-4">
                                    {/* Upload Area */}
                                    <label
                                        data-testid="hero-upload-dropzone"
                                        onDragEnter={(e) => handleUploadDragEnter("hero", e)}
                                        onDragOver={(e) => handleUploadDragOver("hero", e)}
                                        onDragLeave={(e) => handleUploadDragLeave("hero", e)}
                                        onDrop={(e) => void handleUploadDrop("hero", e)}
                                        className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${isUploadingHero
                                            ? "bg-zinc-50 border-zinc-300"
                                            : activeDropZone === "hero"
                                                ? "bg-zinc-50 border-zinc-900"
                                                : "border-zinc-300 hover:bg-zinc-50 hover:border-zinc-400"
                                            }`}
                                    >
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {isUploadingHero ? (
                                                <>
                                                    <Loader2 className="w-8 h-8 mb-2 text-zinc-500 animate-spin" />
                                                    <p className="text-sm text-zinc-500">Uploading...</p>
                                                </>
                                            ) : (
                                                <>
                                                    <Monitor className={`w-8 h-8 mb-2 ${activeDropZone === "hero" ? "text-zinc-900" : "text-zinc-400"}`} />
                                                    <p className="text-sm text-zinc-500 font-medium">
                                                        {activeDropZone === "hero" ? "Drop hero image here" : "Click to upload hero image"}
                                                    </p>
                                                    <p className="text-xs text-zinc-500 mt-1">JPG, PNG, WebP, GIF or AVIF (max {ADMIN_MANUAL_UPLOAD_LIMIT_LABEL})</p>
                                                </>
                                            )}
                                        </div>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="image/*"
                                            onChange={handleHeroImageUpload}
                                            disabled={isUploadingHero || isSubmitting || publishing}
                                        />
                                    </label>
                                    {renderUploadError("hero")}

                                    {/* Manual URL Input */}
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                            <Monitor className="w-4 h-4 text-zinc-400" />
                                        </div>
                                        <input
                                            type="url"
                                            disabled={isUploadingHero}
                                            value={formData.hero_image_url}
                                            onChange={(e) => {
                                                setUploadError("hero", "");
                                                updateField("hero_image_url", e.target.value);
                                            }}
                                            placeholder="Or paste hero image URL directly..."
                                            className="w-full pl-10 pr-4 py-2 bg-white text-zinc-900 border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent"
                                        />
                                    </div>

                                    {/* Preview */}
                                    {formData.hero_image_url && (
                                        <div className="relative w-full max-w-md aspect-video rounded-lg overflow-hidden border border-zinc-200 bg-zinc-50 shadow-sm">
                                            {/* eslint-disable-next-line @next/next/no-img-element -- Admin URL previews need raw onError fallback to swap broken remote URLs for an inline placeholder. */}
                                            <img
                                                src={formData.hero_image_url}
                                                alt="Hero Preview"
                                                className="w-full h-full object-cover"
                                                onError={(e) => {
                                                    (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='225' viewBox='0 0 400 225'%3E%3Crect fill='%23f4f4f5' width='400' height='225'/%3E%3Ctext x='50%25' y='50%25' fill='%23a1a1aa' font-family='sans-serif' font-size='14' text-anchor='middle' dy='.3em'%3ENo Image%3C/text%3E%3C/svg%3E";
                                                }}
                                            />
                                            <button
                                                type="button"
                                                aria-label="Remove hero image"
                                                disabled={isUploadingHero}
                                                onClick={() => updateField("hero_image_url", "")}
                                                className="absolute top-2 right-2 p-1 bg-black/50 text-white rounded-full hover:bg-red-600 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <QuickModeSection
                quickMode={formData.quick_mode_json}
                fieldErrors={fieldErrors}
                onUpdateQuickMode={updateQuickMode}
                onUpdateTakeaway={updateTakeaway}
                onRemoveTakeaway={removeTakeaway}
                onAddTakeaway={addTakeaway}
            />

            {/* Segments (Deep Mode) */}
            <section className="bg-white rounded-xl border border-zinc-200 p-6 space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-semibold text-zinc-900">
                            Segments (Deep Mode)
                        </h2>
                        <p className="text-sm text-zinc-500">
                            Full content broken into readable sections. Drag to reorder.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={addSegment}
                        className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        Add Segment
                    </button>
                </div>

                <div className="space-y-3">
                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                    >
                        <SortableContext
                            items={formData.segments.map((s) => s.client_id)}
                            strategy={verticalListSortingStrategy}
                        >
                            {formData.segments.length > 0 ? (
                                formData.segments.map((segment, index) => (
                                    <SortableSegmentItem
                                        key={segment.client_id}
                                        segment={segment}
                                        index={index}
                                        expanded={expandedSegment === segment.client_id}
                                        onToggle={() =>
                                            setExpandedSegment(
                                                expandedSegment === segment.client_id ? null : segment.client_id
                                            )
                                        }
                                        onUpdate={(updates) => updateSegment(index, updates)}
                                        onRemove={() => removeSegment(index)}
                                    />
                                ))
                            ) : (
                                <div className="text-center py-8 text-zinc-500 bg-zinc-50 rounded-lg border border-dashed border-zinc-300">
                                    <p>No segments yet.</p>
                                    <button
                                        type="button"
                                        onClick={addSegment}
                                        className="text-zinc-900 font-medium hover:underline mt-1"
                                    >
                                        Add your first segment
                                    </button>
                                </div>
                            )}
                        </SortableContext>
                    </DndContext>
                </div>
            </section>

            {/* Interactive Learning (Artifacts) */}
            <ArtifactEditor
                artifacts={formData.artifacts}
                onChange={(artifacts) => updateField("artifacts", artifacts)}
            />

            {isVersionDraft && <p className="text-sm text-zinc-600">This is an unpublished updated version. Its series position will be inherited when published; the original remains available until then.</p>}

            {reviewNotice && <p role="status" className="text-sm text-zinc-700">{reviewNotice}</p>}
            {uploading && <p role="status" className="text-sm text-zinc-700">Wait for uploads to finish before saving.</p>}
            {uploadFailed && <p className="text-sm text-red-600">Resolve the failed upload before saving.</p>}
            {conflictId && <RevisionConflict latestId={conflictId} edits={formData} />}
            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                    type="button"
                    disabled={isSubmitting || publishing}
                    onClick={() => {
                        if (!conflictId || window.confirm("Discard your unsaved edits and leave this page?")) router.push(safeReturnTo);
                    }}
                    className="px-4 py-2 text-zinc-600 hover:text-zinc-900 font-medium transition-colors"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={() => handleSubmit("draft")}
                    disabled={cannotSave}
                    className="px-4 py-2 border border-zinc-300 rounded-lg font-medium text-zinc-700 hover:bg-zinc-50 transition-colors disabled:opacity-50"
                >
                    {isSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                        "Save as Draft"
                    )}
                </button>
                <button
                    type="button"
                    onClick={() => handleSubmit("verified")}
                    disabled={cannotSave}
                    className="px-4 py-2 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 transition-colors disabled:opacity-50"
                >
                    {isSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                        isVersionDraft ? "Save and review updated version" : "Publish"
                    )}
                </button>
            </div>
            {reviewVersion && revision && formData.id && !uploading && !uploadFailed && (
                <ContentVersionActions key={revision} mode="publish" contentId={formData.id}
                    updatedAt={revision} onPublishing={setPublishing} />
            )}
        </div>
    );
}
