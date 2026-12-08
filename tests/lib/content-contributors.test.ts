import { describe, expect, it } from "vitest";
import { getAuthorChatVoice, getContentChatSpeaker, getContentSpeakerCredits, nameComparisonSpeaker, type SpeakerCredit } from "@/lib/content-contributors";

const credit = (name: string, role: string, position: number, is_default_speaker = false): SpeakerCredit => ({
    name, role, position, is_default_speaker,
});
const interview = {
    type: "podcast", author: "Nora Quill with Kai Wells and Amina Lake",
    content_contributor: [
        credit("Amina Lake", "guest", 2),
        credit("Nora Quill", "host", 0),
        credit("Kai Wells", "guest", 1),
    ],
};

describe("automatic Author Chat speaker", () => {
    it.each([
        ["book", "bell hooks", "bell hooks"],
        ["book", "Nora Quill and Kai Wells", null],
        ["video", "John MacArthur", "John MacArthur"],
        ["podcast", "Nora Quill", "Nora Quill"],
        ["podcast", "Steven Bartlett with Dana White", "Dana White"],
        ["podcast", "Steven Bartlett with Neil deGrasse Tyson", "Neil deGrasse Tyson"],
        ["podcast", "Ben Gilbert and David Rosenthal with Jamie Dimon, Andrew Ross Sorkin, and Barry Diller", "Jamie Dimon"],
        ["podcast", "Ben Gilbert and David Rosenthal", null],
        ["podcast", "Nora Quill with Kai Wells, Jr.", null],
    ])("resolves %s credits for %s", (type, author, expected) => {
        expect(getContentChatSpeaker({ type, author })).toBe(expected);
    });

    it("uses guest credit order even if the database returns rows in another order", () => {
        expect(getContentChatSpeaker(interview)).toBe("Kai Wells");
    });

    it("uses the saved override and recognises interviewee and solo speaker roles", () => {
        const type = "podcast";
        const author = "Nora Quill with Kai Wells";
        expect(getContentChatSpeaker({ type, author, content_contributor: [
            credit("Kai Wells", "interviewee", 1), credit("Nora Quill", "host", 0, true),
        ] })).toBe("Nora Quill");
        expect(getContentChatSpeaker({ type, author, content_contributor: [credit("Kai Wells", "interviewee", 0)] })).toBe("Kai Wells");
        expect(getContentChatSpeaker({ type, author, content_contributor: [credit("Nora Quill", "host", 0)] })).toBe("Nora Quill");
        expect(getContentChatSpeaker({ type, author, content_contributor: [
            credit("Nora Quill", "host", 0), credit("Kai Wells", "contributor", 1),
        ] })).toBe("Nora Quill");
        expect(getContentChatSpeaker({ type, author, content_contributor: [credit("Nora Quill", "contributor", 0)] })).toBeNull();
    });

    it("uses the single credited book author alongside an editorial contributor", () => {
        expect(getContentChatSpeaker({ type: "book", author: "Nora Quill", content_contributor: [
            credit("Nora Quill", "author", 0), credit("Amina Lake", "contributor", 1),
        ] })).toBe("Nora Quill");
    });

    it("starts older editorial credits with separately labelled hosts and guests", () => {
        expect(getContentSpeakerCredits({ type: "podcast", author: "Chris Williamson with Dr K, Joe Hudson & Connor Beaton" }))
            .toEqual([
                credit("Chris Williamson", "host", 0), credit("Dr K", "guest", 1),
                credit("Joe Hudson", "guest", 2), credit("Connor Beaton", "guest", 3),
            ]);
    });
});

describe("Author Chat guest switches", () => {
    it("selects the named guest ahead of a saved override and retains the choice across follow-ups", () => {
        const source = { ...interview, content_contributor: [
            ...interview.content_contributor.filter(({ name }) => name !== "Kai Wells"),
            credit("Kai Wells", "guest", 1, true),
        ] };
        expect(getAuthorChatVoice(source, ["Amina Lake, what is your view of this?", "Why do you say that?"], true))
            .toEqual({ speaker: "Amina Lake", comparison: false });
        expect(getAuthorChatVoice(source, ["Amina Lake, what is your view of this?", "Kai, why did you recommend that?"]))
            .toEqual({ speaker: "Kai Wells", comparison: false });
    });

    it("treats comparisons as neutral and carries that mode through a contextual follow-up", () => {
        expect(getAuthorChatVoice(interview, ["Compare Kai Wells and Amina Lake.", "How does that apply in practice?"], true))
            .toEqual({ speaker: "Kai Wells", comparison: true });
        expect(getAuthorChatVoice(interview, ["What do the guests say about this?"]).comparison).toBe(true);
        expect(getAuthorChatVoice(interview, ["Amina, what was your advice?", "Compare both guests.", "What is the first point?"]).speaker)
            .toBe("Amina Lake");
    });

    it("uses neutral narration when a question seeks the credit for a guest's statement alongside another guest's report", () => {
        expect(getAuthorChatVoice(interview, ["Who warned about the glare, and what cost did Amina report?"]).comparison)
            .toBe(true);
    });

    it("does not promote a host or guess between guests who share a short name", () => {
        expect(getAuthorChatVoice(interview, ["What did Nora Quill ask?"]).speaker).toBe("Kai Wells");
        const source = { ...interview, content_contributor: [...interview.content_contributor, credit("Amina Kent", "guest", 3)] };
        expect(getAuthorChatVoice(source, ["What did Amina say?"]).comparison).toBe(true);
        expect(getAuthorChatVoice(source, ["Amina Kent, what is your view?"]).speaker).toBe("Amina Kent");
    });

    it("keeps the active speaker as the subject of a comparison with the other guest", () => {
        expect(getAuthorChatVoice(interview, ["How does your approach differ from Amina Lake’s?"]))
            .toEqual({ speaker: "Kai Wells", comparison: true });
        expect(getAuthorChatVoice(interview, ["Amina Lake, compare your approach with Kai Wells’s."]))
            .toEqual({ speaker: "Amina Lake", comparison: true });
        expect(getAuthorChatVoice(interview, ["Amina Lake, what do you recommend?",
            "What is the difference between your use of discussion and Kai Wells’s written method?"]))
            .toEqual({ speaker: "Amina Lake", comparison: true });
    });

    it("names the guest in a neutral comparison and preserves a requested quote", () => {
        expect(nameComparisonSpeaker('Amina Lake, compare your advice with Kai’s phrase “bring your questions”.', 'Amina Lake'))
            .toBe('compare Amina Lake’s advice with Kai’s phrase “bring your questions”.');
    });

    it("compares documented methods without assuming a recommendation was acted on", () => {
        expect(nameComparisonSpeaker("Compare your use of discussion with Kai’s written method.", "Amina Lake"))
            .toBe("Compare Amina Lake’s documented approach to discussion with Kai’s written method.");
    });

    it("ignores a common lowercase surname in an unrelated question", () => {
        const source = { ...interview, content_contributor: [...interview.content_contributor, credit("Cal Grant", "guest", 3)] };
        expect(getAuthorChatVoice(source, ["Does the grant apply to other projects?"]).speaker).toBe("Kai Wells");
    });
});
