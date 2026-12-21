// Use DOM text offsets so a phrase can span inline emphasis or a saved highlight.
export function findSearchPassageRange(body: HTMLElement, phrase: string, anchorStart?: number): Range | null {
    if (!phrase) return null;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let text = "";
    while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        nodes.push(node);
        text += node.data;
    }
    // When a sentence repeats, a saved offset identifies the intended occurrence.
    // If the text moved, fall back only when there is exactly one possible match.
    const anchored = anchorStart !== undefined && text.startsWith(phrase, anchorStart);
    const start = anchored ? anchorStart : text.indexOf(phrase);
    if (!anchored && anchorStart !== undefined && start !== text.lastIndexOf(phrase)) return null;
    if (start < 0) return null;
    const end = start + phrase.length;
    const range = document.createRange();
    let offset = 0;
    for (const node of nodes) {
        const next = offset + node.length;
        if (offset <= start && start < next) range.setStart(node, start - offset);
        if (offset < end && end <= next) {
            range.setEnd(node, end - offset);
            return range;
        }
        offset = next;
    }
    return null;
}
