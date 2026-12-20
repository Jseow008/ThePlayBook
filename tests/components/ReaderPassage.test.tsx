import { render } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { sentenceAt, getTrimmedSelection, tappedSentence } from "@/components/reader/selection-utils";

describe("Passage selection", () => {
    it("resolves the exact instance of a repeated sentence across inline formatting", () => {
        const { container } = render(<div data-segment-id="test"><p>Try again.</p><p>Pause. Try <strong>again.</strong> Then rest.</p></div>);
        const node = container.querySelector("strong")!.firstChild!;
        const range = sentenceAt(container.querySelectorAll("p")[1], node, 2)!;
        expect(getTrimmedSelection(range, container.firstElementChild as HTMLElement)).toEqual({
            text: "Try again.", anchorStart: 17, anchorEnd: 27,
        });
    });
    it("keeps decimal values inside a sentence", () => {
        const { container } = render(<p>Wait 1.5 hours. Try again.</p>);
        const p = container.querySelector("p")!;
        expect(sentenceAt(p, p.firstChild!, 7)?.toString()).toBe("Wait 1.5 hours.");
    });
    it("excludes existing highlights, code and links from tap selection", () => {
        const { container } = render(<div data-segment-id="test"><p><mark>Saved</mark><a href="#sample">Home</a><code>Code</code></p></div>);
        for (const target of container.querySelectorAll("mark, a, code")) {
            const event = new MouseEvent("click");
            target.dispatchEvent(event);
            expect(tappedSentence(event)).toBeUndefined();
        }
    });
    it("selects the final sentence when the caret lands after its last letter", () => {
        const { container } = render(<p>First. Last.</p>);
        const p = container.querySelector("p")!;
        expect(sentenceAt(p, p.firstChild!, 12)?.toString()).toBe("Last.");
    });
});
