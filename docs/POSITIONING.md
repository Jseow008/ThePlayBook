# Netflux positioning and messaging

Use this guide for public copy, launch material and product explanations. [Brand guidelines](./BRAND_GUIDELINES.md) cover visual expression. [Web design](./DESIGN.md) describes the interaction behind each message.

## Positioning

**Netflux helps people read or listen to key ideas, save the passages that matter and find them again when they have a question.**

The primary audience is people who read non-fiction or follow long-form talks and interviews. They might remember an idea about compounding without remembering which book explained it. A useful product demonstration takes them from that question to a passage they can inspect.

Lead with the time it takes to get started. Then show why a reader would come back. The personal library connects the two. Internally, describe this sequence as **distil, capture and retrieve**. In public copy, use the actions readers recognise below.

| Reader's question | What to show | What to say |
| --- | --- | --- |
| Is this worth my time? | A real cover, contributor, takeaways and estimated reading time | Preview the key ideas before starting. |
| Can I read or listen my way? | Section navigation, text settings and audio on supported titles | Read at your pace or listen when audio is available. |
| What do I want to keep? | A selected passage and a note beside it | Save the words that stood out and add your own thoughts. |
| Where did I see that idea? | A library question, a relevant result and the original context | Revisit the source and check what you wrote. |

## Landing page copy

The following is the current guest journey. Preserve the words and punctuation when quoting the interface. The components linked here own the rendered strings.

### Introduction

> Two hours of content. *Under ten minutes.*
>
> Read or listen to summaries of books, podcasts and sermons. Build a personal library of highlights, notes and ideas you can ask questions about.

The [hero](../components/ui/landing/LandingHeroSections.tsx) introduces the time benefit and the longer-term value together. The headline illustrates the format. Individual reading estimates and audio durations vary.

| Placement | Wording and intent |
| --- | --- |
| Header | **Browse** opens the catalogue. **Sign In** opens the login page. |
| Hero | **Explore the library** opens Browse. **Try it yourself** starts the first available interactive section. **Watch the introduction** opens the film. |
| [Film completion](../components/ui/landing/LandingIntroVideo.tsx) | “Ready to explore?” leads with **Try it yourself**, followed by **Explore the library** and **Replay video**. |
| [Catalogue](../components/ui/landing/LandingDiscovery.tsx) | “Hundreds of summaries. And counting.” or “From the library” follows the available count. Keep this heading through Browse, Preview and Read. |
| [Feature demo](../components/ui/landing/LandingProductDemo.tsx) | “Go beyond the summary.” introduces **Highlights**, **Notes** and **Ask AI**. |
| [Channels](../components/ui/landing/LandingPodcasts.tsx) | “When they publish, *we summarise.*” introduces the channels Netflux follows. |
| [Book authors](../components/ui/landing/LandingAuthors.tsx) | “Different authors. *Different perspectives.*” invites visitors to explore a writer's titles. |
| [Reader quotes](../components/ui/landing/LandingTestimonials.tsx) | “What our readers say.” appears only with available quotes. Production requires reader approval. |
| [Closing invitation](../components/ui/landing/LandingFooter.tsx) | “You’ve explored ours. *Now build yours.*” leads to **Create your free library**. The action opens sign-in or registration. |

## Claim status

Treat current code as evidence of an implemented interaction. Use verified release evidence for claims about production, and measured results for statements about reader outcomes. Historical decisions in [the project log](./STATUS.md) apply to the versions they describe.

### Catalogue and availability

- **Library size.** [The landing route](../app/page.tsx) counts verified, non-deleted titles. Show “Hundreds of summaries. And counting.” at 200 or more. Use “From the library” below that threshold or if the count is unknown. Omit the catalogue section when no featured titles are available.
- **Recent additions.** Show “N added in the last 7 days” only for a positive count. Use the [rolling 168-hour window](../lib/landing-publications.ts) on `published_at` at page regeneration. Never reuse an example count as a permanent claim.
- **Formats.** “Books, podcasts and sermons” gives readers familiar examples. The [catalogue types](../types/database.ts) are `book`, `podcast`, `article` and `video`. A sermon can appear as **Video · Christianity**. Preserve the actual record's type, category, title and contributor credit.
- **Time and audio.** Show the supplied reading estimate and actual section count. Offer audio where provided. Avoid promising every summary takes under ten minutes, that reading and listening times match, or that every title has narration.
- **Channels and authors.** The directory matches [tracked shows](../lib/landing-podcasts.ts) to credited hosts and groups published books by author credit. A listing indicates catalogue coverage. Avoid implying endorsement or a guaranteed publication schedule.
- **Reader quotes.** [The closing section](../components/ui/landing/LandingFooter.tsx) excludes sample quotes in production. Use only approved wording and attribution in public material. Never turn a sample answer, an invented reader, a developer fixture or a hypothetical scenario into a testimonial.

### AI and saved material

| Experience | What it can use | How to describe it |
| --- | --- | --- |
| [Ask My Library](../app/api/chat/route.ts) | Library information, relevant summary passages and the signed-in reader's retrievable highlights, notes and reflections | Readers can ask about their saved titles and ideas. Where sources are provided, open them to check the answer. |
| [Ask These Notes](../app/api/chat/notes/route.ts) | Personal material in the displayed scope, including applicable filters | Describe the active selection. Changing the Notes filters may require updating the conversation scope. |
| [Ask the Author](../app/api/chat/author/route.ts) | An AI persona answering about a particular work using its source material | Identify the AI persona. Never attribute generated words to the real author or imply direct contact. |
| [Landing Ask AI](../components/ui/landing/LandingSampleChat.tsx) | Preset questions, recorded replies and sample sources. The library contains four books and one podcast. | Call it a sample conversation. Keep **AI persona demo.** visible in author mode. It does not read a visitor's new demo notes or call the live chat service. |

Distinguish a summary passage, words a reader highlighted, their own note or reflection, and an AI interpretation. Retrieval depends on the question, available sources and index readiness. A relevant example demonstrates one result. Avoid promises of exhaustive recall, perfect relevance, verbatim recovery on demand or improved memory.

Changes in the landing Highlights and Notes tabs last until the visitor reloads or leaves the demo page. The full reader also supports reflections. A reflection in the [sample library](../components/ui/landing/sampleLibrary.json) illustrates saved material. It does not create a fourth feature tab or imply demo edits transfer into an account.

## Copy for other surfaces

Keep each line tied to its purpose. These existing strings can differ from the guest headline.

| Surface | Current text | Owner |
| --- | --- | --- |
| Product category and fallback line when a share card lacks an author | Summary-first knowledge system | [Brand constants](../lib/brand.ts) |
| Homepage tab, Open Graph and X title | Netflux \| Book, podcast and video summaries | [Site metadata](../lib/seo.ts) |
| Website link preview artwork | Key ideas in minutes. | [Shared artwork](../public/images/og-image.jpg) |
| Site description | Read or listen to summaries of books, podcasts and videos. Save highlights, add notes and ask questions across your library. | [SEO constants](../lib/seo.ts) |
| Browse footer | Turn what you read into a personal knowledge library. | [Browse feed](../components/ui/HomeFeed.tsx) |

### Browser tabs and shared links

The homepage leads with Netflux. Other named pages use the page name followed by `| Netflux` so the destination stays visible in a narrow tab. The homepage metadata uses “video” to describe the format. The visible hero uses “sermons” to give a specific example.

Keep individual summary previews specific to the work. Use the title, editorial description and corresponding artwork. Preserve the distinction between a Preview link and a Read link. Progress percentages belong in the reader tab. Share the public path without personal highlights, return paths or fragments.

### Examples for future copy

These are drafts for adaptation. Use the exact interface strings above when showing the product.

- **Short bio.** Read or listen to key ideas from books, podcasts and sermons. Save a passage, add a note and find it again in your library.
- **Spoken introduction.** Think of the last time you remembered an idea but forgot where you read it. Netflux lets you preview a summary, keep a passage with your own notes and ask your library about it later. You can open the source to check the context.
- **Demonstration.** Ask “Where did I read about compounding?” in the sample library. Open a cited passage and compare it with the response. When showing an account, identify the source and use only material cleared for sharing.

## Audience and distribution

Start with non-fiction readers and regular listeners who already save more than they can revisit. Related audiences include students, lifelong learners, people who organise personal notes, and readers who move between books, articles, podcasts, videos and sermons. Prioritise readers who want to examine the source or use an idea later.

The original launch plan prioritises Show HN, then three weekly posts on X, relevant Reddit communities such as r/BettermentBookClub, r/nonfictionbooks and r/PKMS, and adapted LinkedIn posts. Treat this as an internal plan. Verify the actual channel and cadence before offering a recurring publication or email.

For a launch story, start with a specific question, identify the saved source and show the passage that helped. Only use a first-person account when the speaker confirms the experience and time elapsed. Label hypothetical examples and sample data. A successful lookup demonstrates retrieval. Evidence of longer-term learning requires a separate study.

## Internal research questions

Test the same task across products before making a comparison. Record the date, product version, input material and observed result. The following are research prompts, with no comparative conclusions.

| Comparison | Question to investigate |
| --- | --- |
| Kindle highlights | Can someone find an older passage when they remember the idea but forget the title? |
| Readwise | How much original context is visible when an idea resurfaces? |
| Notion and Obsidian | What setup and ongoing organisation does this task require? |
| Handwritten notes | Can a reader find the idea and identify its source? |
| Blinkist and Shortform | Can the reader return to the relevant summary and recover their own annotation? |

Track seven-day return visits as an engagement signal. Pair that metric with an observed task such as finding the correct passage and explaining its relevance. Keep retrieval success, reading time and long-term memory separate in any public result.
