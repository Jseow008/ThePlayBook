import { createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContentForm } from "@/components/admin/ContentForm";

const routerPushMock = vi.fn();
const routerRefreshMock = vi.fn();

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        push: routerPushMock,
        refresh: routerRefreshMock,
    }),
}));

vi.mock("@/components/admin/ArtifactEditor", () => ({
    ArtifactEditor: () => <div data-testid="artifact-editor" />,
}));

vi.mock("@/components/admin/GenerateNarrationButton", () => ({
    GenerateNarrationButton: () => <div data-testid="generate-narration-button" />,
}));

vi.mock("@dnd-kit/core", () => ({
    DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
    closestCenter: vi.fn(),
    KeyboardSensor: class {},
    PointerSensor: class {},
    useSensor: () => ({}),
    useSensors: (...sensors: unknown[]) => sensors,
}));

vi.mock("@dnd-kit/sortable", () => ({
    arrayMove: <T,>(items: T[]) => items,
    SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
    sortableKeyboardCoordinates: vi.fn(),
    verticalListSortingStrategy: vi.fn(),
    useSortable: () => ({
        attributes: {},
        listeners: {},
        setNodeRef: vi.fn(),
        transform: null,
        transition: null,
    }),
}));

vi.mock("@dnd-kit/utilities", () => ({
    CSS: {
        Transform: {
            toString: () => "",
        },
    },
}));

const seriesOptions = [
    {
        id: "11111111-1111-1111-1111-111111111111",
        slug: "test-series",
        title: "Test Series",
    },
];

function createInitialData() {
    return {
        id: "22222222-2222-2222-2222-222222222222",
        source_updated_at: "2026-12-27T01:00:00.000001+00:00",
        title: "Existing Content",
        author: "Test Author",
        type: "podcast" as const,
        category: "Business",
        series_id: "",
        series_order: null,
        source_url: "",
        cover_image_url: "",
        hero_image_url: "",
        audio_url: "",
        narration_status: "idle" as const,
        narration_error: null,
        narration_requested_at: null,
        narration_started_at: null,
        narration_completed_at: null,
        status: "draft" as const,
        is_featured: false,
        quick_mode_json: {
            hook: "",
            big_idea: "",
            key_takeaways: ["", "", ""],
        },
        segments: [],
        artifacts: [],
    };
}

const savedAt = "2026-12-27T01:00:00.000002+00:00";
const saveReview = () => fireEvent.click(screen.getByRole("button", { name: "Save and review updated version" }));
const publishVersion = () => screen.queryByRole("button", { name: "Publish updated version" });
function reviewOf(id: string, stamp = savedAt) {
    return Response.json({
        source: { id: "original", title: "Old", updated_at: "2026-12-26T10:00:00Z" },
        replacement: { id, title: "Updated", updated_at: stamp },
        preserved: { libraryRecords: 1, highlights: 1, reflections: 1 },
    });
}

describe("ContentForm", () => {
    it("waits for the controlled editor before accepting changes to prefilled text", () => {
        const item = createInitialData();
        item.quick_mode_json.big_idea = "Original";
        const view = <ContentForm initialData={item} isEditing isVersionDraft />;
        const container = document.createElement("div");
        container.innerHTML = renderToString(view);
        expect(container.firstElementChild).toHaveAttribute("inert");
        document.body.appendChild(container);
        render(view, { container, hydrate: true });
        expect(container.firstElementChild).not.toHaveAttribute("inert");
        expect(screen.getByLabelText("Big Idea")).toHaveValue("Original");
    });

    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn();
    });

    it("updates the read-only estimate immediately and clears it when the body is emptied", () => {
        const item = {
            ...createInitialData(),
            segments: [
                { order_index: 0, title: "Opening", markdown_body: "word ".repeat(200) },
                { order_index: 1, title: "Removed", markdown_body: "old ".repeat(400), deleted_at: "2026-11-30" },
            ],
        };
        render(<ContentForm initialData={item} isEditing />);
        const estimate = screen.getByLabelText("Reading time (minutes)");
        expect(estimate).toHaveAttribute("readonly");
        expect(estimate).toHaveValue(1);
        fireEvent.click(screen.getByText("Opening"));
        const body = screen.getByPlaceholderText("Write segment content in Markdown...");
        fireEvent.change(body, { target: { value: "word ".repeat(201) } });
        expect(estimate).toHaveValue(2);
        fireEvent.change(body, { target: { value: "" } });
        expect(estimate).toHaveValue(null);
    });

    it("saves a cover change without resubmitting unchanged reading content", async () => {
        const item = {
            ...createInitialData(),
            quick_mode_json: {
                hook: "Original hook", big_idea: "Original idea", key_takeaways: ["Original takeaway"],
                category: "Investing", notebook_id: "legacy-notebook",
            },
            segments: [{ id: "33333333-3333-4333-8333-333333333333", order_index: 0, title: "Original", markdown_body: "Original passage" }],
        };
        vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ success: true }) } as Response);
        render(<ContentForm initialData={item} isEditing />);
        fireEvent.change(screen.getByPlaceholderText("Or paste image URL directly..."), {
            target: { value: "https://example.com/new-cover.jpg" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Publish" }));
        await waitFor(() => expect(routerPushMock).toHaveBeenCalled());
        const payload = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
        expect(payload.cover_image_url).toBe("https://example.com/new-cover.jpg");
        expect(payload).not.toHaveProperty("quick_mode_json");
        expect(payload).not.toHaveProperty("segments");
        expect(payload).not.toHaveProperty("duration_seconds");
        expect(item.quick_mode_json.notebook_id).toBe("legacy-notebook");
    });

    it("submits a published text edit and displays the version-protection conflict", async () => {
        vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({
            success: false, error: { message: "Published reading text is protected." },
        }) } as Response);
        render(<ContentForm initialData={createInitialData()} isEditing />);
        fireEvent.change(screen.getByLabelText("Big Idea"), { target: { value: "Rewritten idea" } });
        fireEvent.click(screen.getByRole("button", { name: "Publish" }));
        expect(await screen.findByText("Published reading text is protected.")).toBeInTheDocument();
        const payload = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
        expect(payload.quick_mode_json.big_idea).toBe("Rewritten idea");
        expect(routerPushMock).not.toHaveBeenCalled();
    });

    it("submits a reversion after an updated-version draft was saved for review", async () => {
        const item = createInitialData();
        vi.mocked(fetch).mockImplementation(async (url) => ({
            ok: true,
            json: async () => String(url).endsWith("/version")
                ? { source: { id: "old", title: "Old", updated_at: "old-time" }, replacement: { id: item.id, title: "New", updated_at: savedAt }, preserved: { libraryRecords: 0, highlights: 0, reflections: 0 } }
                : { success: true, data: { id: item.id, updated_at: savedAt } },
        }) as Response);
        render(<ContentForm initialData={item} isEditing isVersionDraft />);
        fireEvent.change(screen.getByLabelText("Big Idea"), { target: { value: "Draft rewrite" } });
        fireEvent.click(screen.getByRole("button", { name: "Save and review updated version" }));
        await screen.findByRole("button", { name: "Publish updated version" });
        fireEvent.change(screen.getByLabelText("Big Idea"), { target: { value: item.quick_mode_json.big_idea } });
        fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
        await waitFor(() => expect(routerPushMock).toHaveBeenCalled());
        const saves = vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method === "PUT");
        expect(saves).toHaveLength(2);
        expect(JSON.parse(String(saves[1][1]?.body)).source_updated_at).toBe(savedAt);
        expect(JSON.parse(String(saves[1][1]?.body)).quick_mode_json.big_idea).toBe(item.quick_mode_json.big_idea);
    });

    it("renders multiline quick mode editors and supports takeaway add/remove", () => {
        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        const hookField = screen.getByPlaceholderText("One attention-grabbing sentence");
        const bigIdeaField = screen.getByPlaceholderText("The core thesis or main takeaway");
        const takeawayOne = screen.getByPlaceholderText("Takeaway 1");

        expect(hookField.tagName).toBe("TEXTAREA");
        expect(bigIdeaField.tagName).toBe("TEXTAREA");
        expect(takeawayOne.tagName).toBe("TEXTAREA");
        expect(takeawayOne).toHaveAttribute("rows", "2");

        fireEvent.click(screen.getByRole("button", { name: /add takeaway/i }));
        const takeawayFour = screen.getByPlaceholderText("Takeaway 4");
        expect(takeawayFour).toBeInTheDocument();
        expect(takeawayFour).toHaveAttribute("rows", "2");

        fireEvent.click(screen.getByRole("button", { name: "Remove takeaway 4" }));
        expect(screen.queryByPlaceholderText("Takeaway 4")).not.toBeInTheDocument();
    });

    it("includes the canonical taxonomy in the category options", () => {
        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        expect(screen.getByRole("option", { name: "Personal Development" })).toBeInTheDocument();
        expect(screen.getByRole("option", { name: "Money & Investments" })).toBeInTheDocument();
        expect(screen.getByRole("option", { name: "Christianity" })).toBeInTheDocument();
        expect(screen.getByRole("option", { name: "Health & Fitness" })).toBeInTheDocument();
        expect(screen.getByRole("option", { name: "Religion & Spirituality" })).toBeInTheDocument();
        expect(screen.queryByRole("option", { name: "Parenting" })).not.toBeInTheDocument();
        expect(screen.queryByRole("option", { name: "Mindset" })).not.toBeInTheDocument();
        expect(screen.queryByRole("option", { name: "Christian" })).not.toBeInTheDocument();
    });

    it("enables series order only when a series is selected and clears it when reset to standalone", () => {
        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        const comboboxes = screen.getAllByRole("combobox");
        const seriesSelect = comboboxes[1];
        const seriesOrderInput = screen.getByPlaceholderText("Select a series first") as HTMLInputElement;

        expect(seriesOrderInput).toBeDisabled();

        fireEvent.change(seriesSelect, { target: { value: seriesOptions[0].id } });
        expect(seriesOrderInput).not.toBeDisabled();

        fireEvent.change(seriesOrderInput, { target: { value: "3" } });
        expect(seriesOrderInput.value).toBe("3");

        fireEvent.change(seriesSelect, { target: { value: "" } });
        expect(seriesOrderInput).toBeDisabled();
        expect(seriesOrderInput.value).toBe("");
    });

    it("clears indexed takeaway validation errors after the takeaway is edited", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            json: async () => ({
                success: false,
                error: {
                    details: [
                        {
                            path: ["quick_mode_json", "key_takeaways", 0],
                            message: "Takeaway 1 cannot be empty",
                        },
                    ],
                },
            }),
        }) as any;

        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        fireEvent.click(screen.getByRole("button", { name: "Publish" }));

        expect(await screen.findByText("Takeaway 1 cannot be empty")).toBeInTheDocument();
        expect(screen.getByText(/please fix 1 validation error/i)).toBeInTheDocument();

        fireEvent.change(screen.getByPlaceholderText("Takeaway 1"), {
            target: { value: "Updated takeaway" },
        });

        await waitFor(() => {
            expect(screen.queryByText("Takeaway 1 cannot be empty")).not.toBeInTheDocument();
            expect(screen.queryByText(/please fix 1 validation error/i)).not.toBeInTheDocument();
        });
    });

    it("uploads a dropped cover image instead of letting the browser open it", async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                url: "https://example.com/cover-uploaded.png",
            }),
        }) as any;

        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        const dropZone = screen.getByTestId("cover-upload-dropzone");
        const file = new File(["cover"], "cover.png", { type: "image/png" });
        const dropEvent = createEvent.drop(dropZone, {
            dataTransfer: {
                files: [file],
            },
        });

        fireEvent(dropZone, dropEvent);

        expect(dropEvent.defaultPrevented).toBe(true);

        await waitFor(() => {
            expect(global.fetch).toHaveBeenCalledWith(
                "/api/admin/upload",
                expect.objectContaining({
                    method: "POST",
                    body: expect.any(FormData),
                })
            );
        });

        expect(screen.getByDisplayValue("https://example.com/cover-uploaded.png")).toBeInTheDocument();
    });

    it("rejects invalid dropped files for the cover image zone", async () => {
        render(<ContentForm initialData={createInitialData()} seriesOptions={seriesOptions} />);

        const dropZone = screen.getByTestId("cover-upload-dropzone");
        const file = new File(["audio"], "voice.mp3", { type: "audio/mpeg" });
        const dropEvent = createEvent.drop(dropZone, {
            dataTransfer: {
                files: [file],
            },
        });

        fireEvent(dropZone, dropEvent);

        expect(dropEvent.defaultPrevented).toBe(true);
        expect(global.fetch).not.toHaveBeenCalled();
        expect(await screen.findByText("Please drop an image file here.")).toBeInTheDocument();
    });

    describe.each([
        { zone: "cover", name: "cover.png", mime: "image/png", route: "/api/admin/upload", prior: "https://example.com/old-cover.png" },
        { zone: "hero", name: "hero.png", mime: "image/png", route: "/api/admin/upload", prior: "https://example.com/old-hero.png" },
        { zone: "audio", name: "voice.mp3", mime: "audio/mpeg", route: "/api/admin/upload-audio", prior: "https://example.com/old-audio.mp3" },
    ])("manual file size for $zone", ({ zone, name, mime, route, prior }) => {
        it.each(["picker", "drop"])("shows the limit, rejects the oversize %s locally, and accepts a retry at the cap", async (input) => {
            const nextUrl = `https://example.com/new-${name}`;
            const uploader = vi.mocked(fetch).mockResolvedValue(Response.json({ url: nextUrl }));
            render(<ContentForm initialData={{
                ...createInitialData(),
                is_featured: true,
                cover_image_url: "https://example.com/old-cover.png",
                hero_image_url: "https://example.com/old-hero.png",
                audio_url: "https://example.com/old-audio.mp3",
                narration_status: "ready",
            }} isEditing />);

            const dropZone = screen.getByTestId(`${zone}-upload-dropzone`);
            const picker = dropZone.querySelector('input[type="file"]');
            if (!picker) throw new Error("Upload picker missing");
            const selectFile = (size: number) => {
                const file = new File([new Uint8Array(size)], name, { type: mime });
                if (input === "picker") fireEvent.change(picker, { target: { files: [file] } });
                else fireEvent.drop(dropZone, { dataTransfer: { files: [file] } });
            };

            expect(dropZone).toHaveTextContent("max 4 MB");
            selectFile(4_000_001);
            expect(uploader).not.toHaveBeenCalled();
            const error = screen.getByRole("alert");
            expect(error).toHaveTextContent("File too large. Choose a file no larger than 4 MB.");
            expect(dropZone.parentElement).toContainElement(error);
            expect(screen.getByDisplayValue(prior)).toBeInTheDocument();

            selectFile(4_000_000);
            expect(await screen.findByDisplayValue(nextUrl)).toBeInTheDocument();
            expect(uploader).toHaveBeenCalledExactlyOnceWith(route, { method: "POST", body: expect.any(FormData) });
            expect((uploader.mock.calls[0][1]?.body as FormData).get("file")).toMatchObject({ name, size: 4_000_000 });
            expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        });
    });

    it("displays the API's nested error, preserves the prior audio and lets a pasted URL clear the warning", async () => {
        const audioUrl = "https://example.com/existing-generated.mp3";
        const manuallyPastedUrl = "https://example.com/external-narration.mp3";
        const uploader = vi.mocked(fetch).mockResolvedValue(Response.json({
            error: { message: "File too large. Choose a file no larger than 4 MB." },
        }, { status: 413 }));
        const { container } = render(<ContentForm initialData={{
            ...createInitialData(), audio_url: audioUrl, narration_status: "ready",
        }} isEditing />);

        const file = new File(["small"], "voice.mp3", { type: "audio/mpeg" });
        fireEvent.drop(screen.getByTestId("audio-upload-dropzone"), { dataTransfer: { files: [file] } });

        expect(await screen.findByRole("alert")).toHaveTextContent("File too large. Choose a file no larger than 4 MB.");
        expect(screen.getByDisplayValue(audioUrl)).toBeInTheDocument();
        expect(container.querySelector("audio")).toHaveAttribute("src", audioUrl);
        fireEvent.change(screen.getByPlaceholderText("Or paste audio URL directly..."), { target: { value: manuallyPastedUrl } });
        expect(screen.getByDisplayValue(manuallyPastedUrl)).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(uploader).toHaveBeenCalledTimes(1);
    });

    it("gives an upload failure without replacing media on a non-JSON response", async () => {
        const coverUrl = "https://example.com/existing-cover.png";
        vi.mocked(fetch).mockResolvedValue(new Response("Not JSON", { status: 502 }));
        render(<ContentForm initialData={{ ...createInitialData(), cover_image_url: coverUrl }} isEditing />);
        const file = new File(["small"], "cover.png", { type: "image/png" });
        fireEvent.drop(screen.getByTestId("cover-upload-dropzone"), { dataTransfer: { files: [file] } });

        expect(await screen.findByRole("alert")).toHaveTextContent("Failed to upload image. Please try again.");
        expect(screen.getByDisplayValue(coverUrl)).toBeInTheDocument();
    });

    it("saves an updated version privately before review and invalidates review when editing resumes", async () => {
        const item = createInitialData();
        vi.mocked(fetch).mockResolvedValueOnce({ok:true,json: async () => ({success:true,data:{id:item.id,updated_at:savedAt}})} as Response)
            .mockResolvedValueOnce({ok:true,json:async () => ({source:{id:"old",title:"Old",updated_at:"old-time"},replacement:{id:item.id,title:"New",updated_at:savedAt},preserved:{libraryRecords:1,highlights:1,reflections:0}})} as Response);
        render(<ContentForm initialData={item} isEditing isVersionDraft />);
        fireEvent.change(screen.getByLabelText("Big Idea"),{target:{value:"Unpublished rewrite"}});
        fireEvent.click(screen.getByRole("button",{name:"Save and review updated version"}));
        const publish = await screen.findByRole("button",{name:"Publish updated version"});
        await waitFor(() => expect(publish).toBeEnabled());
        expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toMatchObject({status:"draft",quick_mode_json:{big_idea:"Unpublished rewrite"}});
        expect(routerPushMock).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText("Big Idea"),{target:{value:"Newer unsaved rewrite"}});
        await waitFor(() => expect(screen.queryByRole("button",{name:"Publish updated version"})).not.toBeInTheDocument());
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("keeps a conflicted draft available beside Save and blocks stale publication", async () => {
        const item = createInitialData();
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({
            success: false, error: { code: "CONFLICT", details: { reason: "revision_conflict" }, message: "Summary changed" },
        }, { status: 409 }));
        const view = render(<ContentForm initialData={item} isEditing isVersionDraft />);
        const field = screen.getByLabelText("Big Idea");
        fireEvent.change(field, { target: { value: "My unsaved change" } });
        saveReview();
        const copy = await screen.findByRole("button", { name: "Copy edits" });
        expect(screen.getByRole("alert")).toHaveFocus();
        expect(screen.getByRole("link", { name: /Open latest/ })).toHaveAttribute("href", `/admin/content/${item.id}/edit`);
        expect(screen.getByRole("button", { name: "Save as Draft" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Save and review updated version" })).toBeDisabled();
        expect(publishVersion()).toBeNull();
        expect(field).toHaveValue("My unsaved change");
        fireEvent.change(field, { target: { value: "Even newer" } });
        const writeText = vi.fn().mockRejectedValueOnce(new Error("Denied")).mockResolvedValueOnce(undefined);
        const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
        try {
            fireEvent.click(copy);
            const fallback = await screen.findByLabelText("Unsaved edits");
            expect(fallback).toHaveValue(writeText.mock.calls[0][0]);
            expect(JSON.parse(writeText.mock.calls[0][0]).quick_mode_json.big_idea).toBe("Even newer");
            fireEvent.click(copy);
            expect(await screen.findByText("Edits copied.")).toBeVisible();
            expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
            expect(fetch).toHaveBeenCalledTimes(1);
            expect(routerPushMock).not.toHaveBeenCalled();
            view.unmount();
            expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
        } finally {
            if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
            else Reflect.deleteProperty(navigator, "clipboard");
        }
    });

    it("retains newer edits while advancing only the confirmed revision for a delayed save", async () => {
        const item = createInitialData();
        let finish!: (response: Response) => void;
        vi.mocked(fetch).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
            .mockResolvedValueOnce(Response.json({ success: false, error: { message: "Another editor saved first." } }, { status: 409 }));
        render(<ContentForm initialData={item} isEditing isVersionDraft />);
        const editor = screen.getByLabelText("Big Idea");
        fireEvent.change(editor, { target: { value: "First revision" } });
        saveReview();
        fireEvent.change(editor, { target: { value: "Later edit" } });
        finish(Response.json({ success: true, data: { id: item.id, updated_at: savedAt } }));
        expect(await screen.findByText(/newer edits/i)).toBeVisible();
        expect(publishVersion()).toBeNull();
        expect(fetch).toHaveBeenCalledTimes(1);
        saveReview();
        expect(await screen.findByText(/Another editor saved first/)).toBeVisible();
        expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))).toMatchObject({
            source_updated_at: savedAt, quick_mode_json: { big_idea: "Later edit" },
        });
        expect(editor).toHaveValue("Later edit");
        expect(routerPushMock).not.toHaveBeenCalled();
    });

    it.each(["missing", "other draft", "other revision"])("refuses a %s save or review receipt", async problem => {
        const item = createInitialData();
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true, data: {
            id: item.id, updated_at: problem === "missing" ? undefined : savedAt,
        }})).mockResolvedValueOnce(reviewOf(problem === "other draft" ? "other" : item.id,
            problem === "other revision" ? "2026-12-27T01:00:00.000003+00:00" : savedAt));
        render(<ContentForm initialData={item} isEditing isVersionDraft />);
        saveReview();
        expect(await screen.findByRole("alert")).toBeVisible();
        expect(publishVersion()?.hasAttribute("disabled") ?? true).toBe(true);
        expect(fetch).toHaveBeenCalledTimes(problem === "missing" ? 1 : 2);
        expect(routerPushMock).not.toHaveBeenCalled();
    });

    it.each(["cover", "hero", "audio"])("blocks both actions while a %s upload is unsettled", async zone => {
        const item = { ...createInitialData(), is_featured: true, audio_url: "https://example.com/old.mp3" };
        let finish!: (response: Response) => void;
        vi.mocked(fetch).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        render(<ContentForm initialData={item} isEditing />);
        const file = zone === "audio" ? new File(["new"], "new.mp3", { type: "audio/mpeg" })
            : new File(["new"], "new.png", { type: "image/png" });
        const drop = () => fireEvent.drop(screen.getByTestId(zone + "-upload-dropzone"), { dataTransfer: { files: [file] } });
        drop();
        drop();
        const publish = screen.getByRole("button", { name: "Publish" });
        expect(publish).toBeDisabled();
        expect(screen.getByRole("button", { name: "Save as Draft" })).toBeDisabled();
        fireEvent.click(publish);
        expect(fetch).toHaveBeenCalledTimes(1);
        finish(new Response("", { status: 503 }));
        await screen.findByRole("alert");
        expect(publish).toBeDisabled();
        expect(screen.getByDisplayValue(item.audio_url)).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: /Keep current|Continue without/ }));
        expect(publish).toBeEnabled();
    });

    it("invalidates pending publication on upload and requires review of the new audio", async () => {
        const item = { ...createInitialData(), audio_url: "https://example.com/old.mp3" };
        const next = "2026-12-27T01:01:00+00:00";
        const url = "https://example.com/new.mp3";
        let finish!: (response: Response) => void;
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true, data: { id: item.id, updated_at: savedAt } }))
            .mockResolvedValueOnce(reviewOf(item.id))
            .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
            .mockResolvedValueOnce(Response.json({ success: true, data: { id: item.id, updated_at: next } }))
            .mockResolvedValueOnce(reviewOf(item.id, next));
        render(<ContentForm initialData={item} isEditing isVersionDraft />);
        saveReview();
        await waitFor(() => expect(publishVersion()).toBeEnabled());
        fireEvent.drop(screen.getByTestId("audio-upload-dropzone"), { dataTransfer: {
            files: [new File(["new"], "new.mp3", { type: "audio/mpeg" })],
        } });
        expect(publishVersion()).toBeNull();
        expect(screen.getByDisplayValue(item.audio_url)).toBeDisabled();
        finish(Response.json({ url }));
        await screen.findByDisplayValue(url);
        expect(publishVersion()).toBeNull();
        saveReview();
        await waitFor(() => expect(publishVersion()).toBeEnabled());
        expect(JSON.parse(String(vi.mocked(fetch).mock.calls[3][1]?.body))).toMatchObject({
            audio_url: url, source_updated_at: savedAt, status: "draft",
        });
    });
});
