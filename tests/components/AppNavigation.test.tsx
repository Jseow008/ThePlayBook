import { act } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NetfluxSidebar } from "@/components/ui/NetfluxSidebar";
import { MobileBottomNav } from "@/components/ui/MobileBottomNav";
import { UserNav } from "@/components/ui/UserNav";

const { pathnameState, searchParamsState, readingProgressState, authUserState } = vi.hoisted(() => ({
    pathnameState: { value: "/browse" },
    searchParamsState: { value: "" },
    readingProgressState: {
        value: {
            totalLibraryItems: 6,
            inProgressCount: 2,
            completedCount: 3,
            myListCount: 1,
            isLoaded: true,
        },
    },
    authUserState: {
        value: {
            email: "reader@example.com",
            user_metadata: {
                full_name: "Reader",
            },
        } as any,
    },
}));

vi.mock("next/navigation", () => ({
    usePathname: () => pathnameState.value,
    useSearchParams: () => new URLSearchParams(searchParamsState.value),
}));

vi.mock("next/link", () => ({
    default: ({
        children,
        href,
        ...props
    }: {
        children: React.ReactNode;
        href: string;
    } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock("next/image", () => ({
    default: (props: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; priority?: boolean; unoptimized?: boolean }) => {
        const { alt, src, fill, priority, unoptimized, ...safeProps } = props;
        void fill;
        void priority;
        void unoptimized;
        return <img alt={alt} src={src} {...safeProps} />;
    },
}));

vi.mock("@/hooks/useReadingProgress", () => ({
    useReadingProgress: () => readingProgressState.value,
}));

vi.mock("@/hooks/useAuthUser", () => ({
    useAuthUser: () => authUserState.value,
}));

describe("app navigation", () => {
    beforeEach(() => {
        pathnameState.value = "/browse";
        searchParamsState.value = "";
        authUserState.value = {
            email: "reader@example.com",
            user_metadata: {
                full_name: "Reader",
            },
        };
        readingProgressState.value = {
            totalLibraryItems: 6,
            inProgressCount: 2,
            completedCount: 3,
            myListCount: 1,
            isLoaded: true,
        };
    });

    it.each([MobileBottomNav, NetfluxSidebar])("marks only the current route in the main navigation", (Navigation) => {
        pathnameState.value = "/search";
        render(<Navigation />);
        const current = screen.getByRole("link", { name: "Search" });
        expect(current).toHaveAttribute("aria-current", "page");
        expect(current).toHaveClass("bg-selection-surface");
        expect(screen.getByRole("link", { name: "Browse" })).not.toHaveClass("bg-selection-surface");
    });

    it.each([MobileBottomNav, NetfluxSidebar])("keeps Browse selected on a shelf", (Navigation) => {
        pathnameState.value = "/browse/shelf/new";
        render(<Navigation />);
        expect(screen.getByRole("link", { name: "Browse" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("link", { name: "Search" })).not.toHaveAttribute("aria-current");
    });

    it.each([MobileBottomNav, NetfluxSidebar])("preserves the guest Search when opening Notes", (Navigation) => {
        pathnameState.value = "/search";
        searchParamsState.value = "q=God&type=book&cursor=a%2Bb";
        authUserState.value = null;
        render(<Navigation />);
        const href = screen.getByRole("link", { name: "Notes" }).getAttribute("href")!;
        const login = new URL(href, "https://example.org");
        expect(login.pathname).toBe("/login");
        expect(login.searchParams.get("next")).toBe("/notes");
        expect(login.searchParams.get("backTo")).toBe("/search?" + searchParamsState.value);
    });

    it("sends signed-in searchers directly to Notes", () => {
        pathnameState.value = "/search";
        render(<MobileBottomNav />);
        expect(screen.getByRole("link", { name: "Notes" })).toHaveAttribute("href", "/notes");
    });

    it("reveals the wordmark on keyboard focus without replacing the sidebar symbol", () => {
        render(<NetfluxSidebar />);
        const home = screen.getByRole("link", { name: "Browse Netflux" });
        expect(home).toHaveAttribute("href", "/browse");
        const logo = screen.getByRole("img", { name: "Netflux" });
        expect(home).toContainElement(logo);
        expect(logo).toHaveAttribute("src", "/images/netflux-logo-small.webp");
        const frame = logo.parentElement!;
        const collapsed = frame.style.width;
        fireEvent.focus(home);
        expect(home).toContainElement(logo);
        expect(parseFloat(frame.style.width)).toBeGreaterThan(parseFloat(collapsed));
        fireEvent.blur(home);
        expect(frame.style.width).toBe(collapsed);
    });

    it("expands the signed-out header link touch target", () => {
        authUserState.value = null;

        render(<UserNav />);

        expect(screen.getByRole("link", { name: "Sign In" })).toHaveClass("touch-target-44");
    });

    it("removes Ask My Library from the profile menu", () => {
        render(<UserNav />);

        fireEvent.click(screen.getByRole("button", { name: /open user menu/i }));

        expect(screen.queryByText("Ask My Library")).not.toBeInTheDocument();
        expect(screen.getByText("Profile")).toBeInTheDocument();
        expect(screen.getByText("Settings")).toBeInTheDocument();
    });

    it("renders Focus in the mobile bottom nav instead of Ask", () => {
        render(<MobileBottomNav />);

        expect(screen.getByRole("link", { name: /browse/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /search/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /^focus$/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /library/i })).toHaveAttribute("href", "/library/my-list");
        expect(screen.queryByText("Categories")).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /^ask$/i })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /^focus$/i })).toHaveAttribute("href", "/focus");
    });

    it.each([
        [NetfluxSidebar, "button"],
        [MobileBottomNav, "link"],
    ] as const)("labels the Library shortcut with its shared distinct count", (Navigation, role) => {
        readingProgressState.value = {
            totalLibraryItems: 2,
            inProgressCount: 0,
            completedCount: 2,
            myListCount: 1,
            isLoaded: true,
        };

        render(<Navigation />);

        expect(screen.getByRole(role, { name: "Library, 2 items" })).toHaveTextContent("2");
    });

    it("ignores synthetic hover on a touch tablet but still expands for keyboard focus", () => {
        vi.useFakeTimers();
        vi.stubGlobal("matchMedia", (query: string) => ({
            media: query, matches: query.includes("hover: none"),
        } as MediaQueryList));
        try {
            pathnameState.value = "/read/example";
            render(<NetfluxSidebar />);
            const sidebar = screen.getByRole("complementary");
            fireEvent.mouseEnter(sidebar);
            act(() => vi.advanceTimersByTime(400));
            expect(sidebar).toHaveClass("w-16");
            const link = screen.getByRole("link", { name: "Browse Netflux" });
            fireEvent.focus(link);
            expect(sidebar).toHaveClass("w-56");
            fireEvent.blur(link);
            expect(sidebar).toHaveClass("w-16");
        } finally {
            vi.unstubAllGlobals();
            vi.useRealTimers();
        }
    });

    it("adds an Ask section to the desktop sidebar with global and notes entry points", async () => {
        pathnameState.value = "/ask";
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        expect(screen.getByRole("button", { name: /ask/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("href", "/ask");
        expect(screen.getByRole("link", { name: "Current Notes" })).toHaveAttribute("href", "/notes?ask=1");

        vi.useRealTimers();
    });

    it("opens the Library submenu from the expanded desktop sidebar", async () => {
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        const libraryButton = screen.getByRole("button", { name: /^library$/i });
        expect(libraryButton).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(libraryButton);

        expect(libraryButton).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("link", { name: /saved/i })).toHaveAttribute("href", "/library/my-list");
        expect(screen.getByRole("link", { name: /continue reading/i })).toHaveAttribute("href", "/library/reading");
        expect(screen.getByRole("link", { name: /completed/i })).toHaveAttribute("href", "/library/completed");

        vi.useRealTimers();
    });

    it("expands the desktop sidebar on keyboard focus so submenu destinations are reachable", () => {
        render(<NetfluxSidebar />);

        fireEvent.focus(screen.getByRole("link", { name: /search/i }));

        const libraryButton = screen.getByRole("button", { name: /^library$/i });
        expect(libraryButton).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /ask/i })).toBeInTheDocument();
    });

    it.each(["/browse", "/library/reading"])("keeps a collapsed Library press working on %s when focus expands the sidebar", (pathname) => {
        pathnameState.value = pathname;
        render(<NetfluxSidebar />);

        const trigger = screen.getByRole("button", { name: "Library, 6 items" });
        expect(trigger).toHaveAttribute("aria-expanded", "false");

        fireEvent.pointerDown(trigger);
        fireEvent.focus(trigger);
        expect(screen.getByRole("button", { name: "Library" })).toBe(trigger);

        fireEvent.click(trigger, { detail: 1 });
        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("link", { name: /continue reading/i })).toHaveAttribute("href", "/library/reading");

        fireEvent.pointerDown(trigger);
        fireEvent.click(trigger, { detail: 1 });
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("opens the Library submenu even before reading progress finishes loading", async () => {
        readingProgressState.value = {
            totalLibraryItems: 0,
            inProgressCount: 0,
            completedCount: 0,
            myListCount: 0,
            isLoaded: false,
        };
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        const libraryButton = screen.getByRole("button", { name: /^library$/i });
        expect(libraryButton).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(libraryButton);

        expect(libraryButton).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("link", { name: "Saved" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Continue Reading" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Completed" })).toBeInTheDocument();

        vi.useRealTimers();
    });

    it("surfaces Notes as a top-level desktop sidebar destination", async () => {
        pathnameState.value = "/notes";
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        const notesLink = screen.getByRole("link", { name: /^notes$/i });
        expect(notesLink).toHaveAttribute("href", "/notes");
        expect(notesLink).toHaveClass("border-l-4");
        expect(screen.getByRole("button", { name: /ask/i })).not.toHaveClass("border-l-4");

        vi.useRealTimers();
    });

    it("highlights Current Notes instead of Notes for the notes ask query", async () => {
        pathnameState.value = "/notes";
        searchParamsState.value = "ask=1";
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        expect(screen.getByRole("link", { name: /^notes$/i })).not.toHaveClass("border-l-4");
        expect(screen.getByRole("button", { name: /ask/i })).toHaveClass("border-l-4");
        expect(screen.getByRole("link", { name: "Current Notes" })).toHaveClass("bg-selection-surface");
        expect(screen.getByRole("link", { name: "Library" })).not.toHaveClass("bg-selection-surface");

        vi.useRealTimers();
    });

    it("highlights Current Notes on the full-screen notes ask route", async () => {
        pathnameState.value = "/ask";
        searchParamsState.value = "scope=notes";
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        expect(screen.getByRole("button", { name: /ask/i })).toHaveClass("border-l-4");
        expect(screen.getByRole("link", { name: "Current Notes" })).toHaveClass("bg-selection-surface");
        expect(screen.getByRole("link", { name: "Library" })).not.toHaveClass("bg-selection-surface");

        vi.useRealTimers();
    });

    it("keeps a collapsed Ask shortcut in the desktop sidebar", () => {
        pathnameState.value = "/ask";
        render(<NetfluxSidebar />);

        expect(screen.getByTitle("Ask")).toHaveAttribute("href", "/ask");
    });

    it("renames Surprise Me to Focus in the desktop sidebar", async () => {
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        expect(screen.getByRole("link", { name: "Focus" })).toHaveAttribute("href", "/focus");
        expect(screen.queryByRole("link", { name: "Surprise Me" })).not.toBeInTheDocument();

        vi.useRealTimers();
    });

    it("removes Browse Categories from the desktop sidebar", async () => {
        vi.useFakeTimers();

        render(<NetfluxSidebar />);

        const sidebar = screen.getByRole("complementary");
        fireEvent.mouseEnter(sidebar);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });

        expect(screen.queryByRole("link", { name: /browse categories/i })).not.toBeInTheDocument();
        expect(screen.queryByTitle("Browse Categories")).not.toBeInTheDocument();

        vi.useRealTimers();
    });
});
