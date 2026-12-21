import "server-only";

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkBreaks)
    .use(remarkRehype, { allowDangerousHtml: true }).use(rehypeRaw).use(rehypeSanitize);

// Match SegmentAccordion's rendered text offsets, including block separators.
// Ignore URLs, markup and other attributes that are absent from a DOM Range.
export function verifiedPassage(markdown: string, passage: { anchorStart: number; anchorEnd: number; text: string }) {
    const { anchorStart, anchorEnd, text } = passage;
    if (anchorEnd - anchorStart !== text.length || !text.trim()) return null;
    const tree = processor.runSync(processor.parse(markdown));
    type TextTree = { type: string; value?: string; children?: readonly TextTree[] };
    function read(node: TextTree): string {
        return node.type === "text" ? node.value ?? "" : node.children?.map(read).join("") ?? "";
    }
    const excerpt = read(tree).slice(anchorStart, anchorEnd);
    return excerpt === text ? excerpt : null;
}
