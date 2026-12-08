export const CONTRIBUTOR_ROLES = [
    "author", "host", "guest", "interviewer", "interviewee", "moderator", "contributor",
] as const;

export type ContributorRole = typeof CONTRIBUTOR_ROLES[number];

export type ContentContributor = {
    id: string;
    name: string;
    role: ContributorRole;
    is_default_speaker: boolean;
};

export function isContributorRole(value: string): value is ContributorRole {
    return (CONTRIBUTOR_ROLES as readonly string[]).includes(value);
}

export type SpeakerCredit = {
    name: string;
    role: string;
    position: number;
    is_default_speaker: boolean;
};

type SpeakerSource = {
    author: string | null;
    type: string;
    content_contributor?: readonly SpeakerCredit[];
};

const INTERVIEW_BYLINE = /\s+(?:with|featuring)\s+/i;
const CREDIT_SEPARATOR = /,\s*(?:and\s+)?|\s+(?:and|&)\s+/i;
const NAME = /^\p{Lu}[\p{L}\p{M}.'’‐-]*(?: (?:(?:de|di|van|von)?\p{Lu}[\p{L}\p{M}.'’‐-]*|da|de|del|der|di|du|la|le|van|von)){0,6}$/u;

function isMedia(type: string) {
    return type === "podcast" || type === "video";
}

function isGuest(credit: SpeakerCredit) {
    return credit.role === "guest" || credit.role === "interviewee";
}

function creditedNames(byline: string) {
    const names = byline.split(CREDIT_SEPARATOR).map((name) => name.trim());
    return names.every((name) => NAME.test(name) && !/^(?:jr|sr|ii|iii|iv|phd)\.?$/i.test(name)) ? names : [];
}

/** Infer roles only from a byline with a clear host/guest boundary or a single credit. */
export function getContentSpeakerCredits(source: SpeakerSource): SpeakerCredit[] {
    if (source.content_contributor?.length) {
        return [...source.content_contributor].sort((first, second) => first.position - second.position);
    }

    const byline = source.author?.trim();
    if (!byline) return [];
    if (!isMedia(source.type)) {
        return /[,;]|\s(?:with|and|&|featuring|feat\.?)\s/i.test(byline) ? []
            : [{ name: byline, role: "author", position: 0, is_default_speaker: false }];
    }
    const interview = byline.split(INTERVIEW_BYLINE);
    if (interview.length === 2) {
        const hosts = creditedNames(interview[0]);
        const guests = creditedNames(interview[1]);
        if (!hosts.length || !guests.length) return [];
        return [
            ...hosts.map((name) => ({ name, role: "host" })),
            ...guests.map((name) => ({ name, role: "guest" })),
        ].map((credit, position) => ({ ...credit, position, is_default_speaker: false }));
    }

    const names = creditedNames(byline);
    if (interview.length > 1 || names.length !== 1) return [];
    return [{ name: names[0], role: "host", position: 0, is_default_speaker: false }];
}

export function getContentChatSpeaker(source: SpeakerSource): string | null {
    const credits = getContentSpeakerCredits(source);
    const designated = credits.find((person) => person.is_default_speaker);
    if (designated) return designated.name;
    if (isMedia(source.type)) {
        const guest = credits.find(isGuest);
        if (guest) return guest.name;
        const speakers = credits.filter((person) => isContributorRole(person.role) && person.role !== "contributor");
        return speakers.length === 1 ? speakers[0].name : null;
    }

    const authors = credits.filter((credit) => credit.role === "author");
    if (authors.length) return authors.length === 1 ? authors[0].name : null;
    return getContentSpeakerCredits({ ...source, content_contributor: [] })[0]?.name ?? null;
}

function normalizeName(text: string) {
    return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(" ") ?? "";
}

function participantAliases(credits: SpeakerCredit[]) {
    const aliases = new Map<string, SpeakerCredit[]>();
    for (const credit of credits) {
        const fullName = normalizeName(credit.name);
        const names = fullName.split(" ");
        const shortNames = names.length > 1 ? [names[0], names.at(-1) ?? ""] : [];
        for (const alias of new Set([fullName, ...shortNames.filter((name) => name.length > 2 && !/^(?:mrs|prof|sir|rev|sen)$/.test(name))])) {
            if (alias) aliases.set(alias, [...aliases.get(alias) ?? [], credit]);
        }
    }
    return aliases;
}

const COLLECTIVE_VIEW = /\b(?:compare|contrast|(?:both|all|each)(?: of)?)\b[^?\n]*\b(?:guests?|speakers?|their (?:views|positions|approaches))\b|\b(?:what do|how do) (?:the )?(?:guests|speakers|they)\b/i;
const CREDIT_INQUIRY = /^who (?:said|warned|described|recommended|advised|reported|wrote)\b/i;
const RELATIVE_COMPARISON = /\b(?:compare[ds]?|contrast(?:ed|s)?|differ(?:s|ed|ent|ences?)?|versus|vs)\b/i;
const COMPARISON_REFERENCE = /"(?:\\.|[^"\\])*"|“[^”]*”|`[^`]*`|\b(your use of|yours?)\b/gi;
const SALUTATION = /^\s*([^,!:?]+)[,!:]\s*/u;

/** A neutral comparison refers to both participants by name, including the previous persona. */
export function nameComparisonSpeaker(question: string, speaker: string): string {
    const salutation = SALUTATION.exec(question);
    const fullName = normalizeName(speaker);
    const shortNames = fullName.split(" ");
    const addressedName = salutation && normalizeName(salutation[1]);
    const request = salutation && addressedName && [fullName, shortNames[0], shortNames.at(-1)].includes(addressedName)
        ? question.slice(salutation[0].length)
        : question;
    return request.replace(COMPARISON_REFERENCE, (part, reference?: string) => {
        if (!reference) return part;
        return reference.toLowerCase() === "your use of" ? `${speaker}’s documented approach to` : `${speaker}’s`;
    });
}

function explicitShortName(question: string, alias: string) {
    const named = question.normalize("NFKC").match(/[\p{L}\p{M}]+/gu)?.some((word) =>
        word.toLowerCase() === alias && /^\p{Lu}/u.test(word));
    return named || new RegExp(`\\b(?:ask|did|does|would|(?:talk|speak|switch) (?:to|with)) ${alias}\\b`, "u").test(normalizeName(question))
        || new RegExp(`^${alias}\\s*[,!:]`, "iu").test(question.trim());
}

export function getAuthorChatVoice(source: SpeakerSource, questions: readonly string[], followUp = false): { speaker: string | null; comparison: boolean } {
    const fallback = getContentChatSpeaker(source);
    if (!isMedia(source.type)) return { speaker: fallback, comparison: false };

    const credits = getContentSpeakerCredits(source);
    const aliases = [...participantAliases(credits)].sort(([first], [second]) => second.length - first.length);
    const multipleGuests = credits.filter(isGuest).length > 1;
    let speaker = fallback;
    let comparison = false;
    for (const [index, question] of questions.entries()) {
        const salutation = SALUTATION.exec(question)?.[1];
        const addressed = salutation ? aliases.find(([alias]) => alias === normalizeName(salutation))?.[1] : undefined;
        if (addressed?.length === 1 && isGuest(addressed[0])) speaker = addressed[0].name;

        // Resolve full credit names before short aliases so shared first and last names do not imply multiple speakers.
        let remaining = ` ${normalizeName(question)} `;
        const mentioned = new Set<SpeakerCredit>();
        for (const [alias, owners] of aliases) {
            if (!remaining.includes(` ${alias} `) || (!alias.includes(" ") && !explicitShortName(question, alias))) continue;
            for (const owner of owners) mentioned.add(owner);
            remaining = remaining.replaceAll(` ${alias} `, " ");
        }

        const collective = multipleGuests && (COLLECTIVE_VIEW.test(question) || CREDIT_INQUIRY.test(question));
        const [person] = mentioned;
        const contrastsWithActiveSpeaker = Boolean(speaker && person && person.name !== speaker
            && /\byour\b/i.test(question) && RELATIVE_COMPARISON.test(question));
        if (mentioned.size || collective || (index === questions.length - 1 && !followUp)) {
            comparison = mentioned.size > 1 || collective || contrastsWithActiveSpeaker;
        }
        if (!comparison && person && isGuest(person)) speaker = person.name;
    }
    return { speaker, comparison };
}
