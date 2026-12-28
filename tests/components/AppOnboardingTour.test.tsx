import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { AppOnboardingTour } from "@/components/ui/AppOnboardingTour";
import { APP_ONBOARDING_SLIDES } from "@/lib/onboarding";
import { vi } from "vitest";

vi.mock("next/image", () => ({
    default: (props: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; priority?: boolean; unoptimized?: boolean }) => {
        const { alt, src, fill, priority, unoptimized, ...safeProps } = props;
        void fill;
        void priority;
        return <img alt={alt} src={src} data-unoptimized={unoptimized ? "true" : undefined} {...safeProps} />;
    },
}));

describe("AppOnboardingTour", () => {
    it("renders a viewport-safe body and pinned footer shell for mobile", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        expect(screen.getByTestId("app-onboarding-body")).toHaveClass("min-h-0", "overflow-hidden");
        expect(screen.getByTestId("app-onboarding-footer")).toHaveClass("flex-none");
        expect(screen.getByTestId("app-onboarding-track")).toHaveClass("min-w-0");
        const mobileCards = screen.getAllByTestId("app-onboarding-mobile-card");
        const mobileFrames = screen.getAllByTestId("app-onboarding-mobile-media-frame");
        expect(mobileCards).toHaveLength(6);
        expect(mobileFrames).toHaveLength(6);
        mobileCards.forEach((card) => {
            expect(card).toHaveClass("h-full", "min-h-fit", "flex-col", "lg:h-auto");
        });
        mobileFrames.forEach((frame) => {
            expect(frame).toHaveClass("h-[15.75rem]", "sm:h-[17rem]", "lg:hidden");
        });
        expect(screen.queryByText("Swipe or click through")).not.toBeInTheDocument();
        expect(screen.queryByText("Built for the real app")).not.toBeInTheDocument();
    });

    it("does not render per-slide decorative icons", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        expect(document.body.querySelectorAll('[data-testid^="app-onboarding-slide-"] svg')).toHaveLength(0);
    });

    it("uses the expected workflow screenshots", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const imageSources = Array.from(document.body.querySelectorAll("img")).map((image) =>
            image.getAttribute("src")
        );

        expect(imageSources).toEqual(expect.arrayContaining([
            "/images/hero-section.webp",
            "/images/reading-experience-info-view.webp",
            "/images/reading-experience-reader-view.webp",
            "/images/highlighting-and-annotation.webp",
            "/images/notes.webp",
            "/images/ai-chat.webp",
        ]));
        expect(imageSources.some((src) => src?.includes("/_next/image"))).toBe(false);
        expect(APP_ONBOARDING_SLIDES[4]?.imageSrc).toBe("/images/notes.webp");
    });

    it("bypasses Next image optimization for local onboarding screenshots", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const onboardingImages = Array.from(
            document.body.querySelectorAll(
                '[data-testid="app-onboarding-mobile-image"], [data-testid="app-onboarding-desktop-image"]'
            )
        );

        expect(onboardingImages).toHaveLength(12);
        onboardingImages.forEach((image) => {
            expect(image).toHaveAttribute("data-unoptimized", "true");
        });
    });

    it("uses screenshot-safe mobile image framing across slides", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const mobileImages = screen.getAllByTestId("app-onboarding-mobile-image");

        expect(mobileImages).toHaveLength(6);
        mobileImages.forEach((image) => {
            expect(image).toHaveClass("object-cover", "object-top");
            expect(image).not.toHaveClass("object-contain", "object-center", "bg-[#0b1220]", "p-2", "sm:p-3");
        });
    });

    it("uses the shorter desktop screenshot frame instead of the old tall min-height", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const frames = screen.getAllByTestId("app-onboarding-desktop-image-frame");

        expect(frames).toHaveLength(6);
        frames.forEach((frame) => {
            expect(frame).toHaveClass("lg:block", "h-[300px]");
        });
    });

    it("renders the ask slide desktop image with the same fill treatment as the other slides", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const browseDesktopImage = within(screen.getByTestId("app-onboarding-slide-1"))
            .getByTestId("app-onboarding-desktop-image");
        const askDesktopImage = within(screen.getByTestId("app-onboarding-slide-6"))
            .getByTestId("app-onboarding-desktop-image");

        expect(browseDesktopImage).toHaveClass("object-cover", "object-top");
        expect(browseDesktopImage).not.toHaveClass("object-contain", "bg-[#0b1220]", "p-4");

        expect(askDesktopImage).toHaveClass("object-cover", "object-top");
        expect(askDesktopImage).not.toHaveClass("object-contain", "bg-[#0b1220]", "p-4");
    });

    it("moves between slides using next, back, and dot navigation", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        expect(screen.getByText("Find your next read.")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(screen.getByText("Preview the thesis first.")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("tab", { name: "Go to slide 4" }));
        expect(screen.getByText("Save what matters.")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Back" }));
        expect(screen.getByText("Read in clean sections.")).toBeInTheDocument();
    });

    it("sends dismissed when skipped and completed on the final slide", () => {
        const onFinish = vi.fn();
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={onFinish} slides={APP_ONBOARDING_SLIDES} />);

        fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
        expect(onFinish).toHaveBeenCalledWith("dismissed");

        onFinish.mockClear();

        for (let index = 0; index < 5; index += 1) {
            fireEvent.click(screen.getByRole("button", { name: "Next" }));
        }

        fireEvent.click(screen.getByRole("button", { name: "Start exploring" }));
        expect(onFinish).toHaveBeenCalledWith("completed");
    });

    it("exposes one tab stop and moves focus and selection together", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);
        const tabs = screen.getAllByRole("tab");
        tabs[0].focus();
        for (const [key, index] of [["ArrowRight", 1], ["End", 5], ["ArrowRight", 0], ["ArrowLeft", 5], ["Home", 0]] as const) {
            fireEvent.keyDown(document, { key });
            expect(tabs[index]).toHaveFocus();
            expect(tabs.filter(tab => tab.tabIndex === 0)).toEqual([tabs[index]]);
            expect(tabs[index]).toHaveAttribute("aria-selected", "true");
            const panel = screen.getByRole("tabpanel");
            expect(panel.tabIndex).toBe(0);
            expect(panel).toHaveClass("overflow-y-auto");
            expect(tabs[index]).toHaveAttribute("aria-controls", panel.id);
        }
    });

    it("changes slides from swipe gestures", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const track = screen.getByTestId("app-onboarding-track");

        fireEvent.touchStart(track, { changedTouches: [{ clientX: 280 }] });
        fireEvent.touchEnd(track, { changedTouches: [{ clientX: 180 }] });
        expect(screen.getByText("Preview the thesis first.")).toBeInTheDocument();

        fireEvent.touchStart(track, { changedTouches: [{ clientX: 180 }] });
        fireEvent.touchEnd(track, { changedTouches: [{ clientX: 280 }] });
        expect(screen.getByText("Find your next read.")).toBeInTheDocument();
    });

    it("keeps keyboard focus inside the dialog when tabbing", () => {
        render(<AppOnboardingTour isOpen isSaving={false} onFinish={vi.fn()} slides={APP_ONBOARDING_SLIDES} />);

        const skipButton = screen.getByRole("button", { name: "Skip tour" });
        const nextButton = screen.getByRole("button", { name: "Next" });

        nextButton.focus();
        fireEvent.keyDown(document, { key: "Tab" });
        expect(skipButton).toHaveFocus();

        skipButton.focus();
        fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
        expect(nextButton).toHaveFocus();
    });

});
