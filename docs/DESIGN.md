# Netflux web design

Use this guide when changing the website. [Brand guidelines](./BRAND_GUIDELINES.md) cover identity and artwork. [Positioning](./POSITIONING.md) owns the public wording and the limits of product claims.

## 1. Design System Baseline

| Surface | What to preserve | Implementation |
| --- | --- | --- |
| Guest landing page (`/`) | Warm charcoal, cream, restrained gold, editorial headings and a self-contained visitor journey | [LandingPage](../components/ui/LandingPage.tsx) and [landing styles](../components/ui/landing/LandingPage.module.css) |
| Public app and signed-in shell | Dark surfaces, neutral controls, dense cover shelves and existing navigation | [PublicLayoutShell](../components/ui/PublicLayoutShell.tsx) and [global tokens](../app/globals.css) |
| Preview and reader | Scoped appearance settings for reading, with familiar controls and readable metadata | [Reader themes](#42-reader-themes) |
| Admin | Light workspace and its own responsive layouts | [Admin patterns](./ADMIN_RESPONSIVE_PATTERNS.md) |

Keep landing colours and layout rules inside the landing module. Use the app's semantic `--background`, `--foreground`, `--card`, `--border`, `--primary` and `--muted` variables elsewhere. Check the nearest theme override before changing a global token.

### Dark app controls

Use the [app palette](./BRAND_GUIDELINES.md#app-reader-and-admin) on the public shell. Keep the sidebar marker and the mobile filled icon. Use `app-choice` for selected filters and `app-choice-inset` for tabs without a border. Retain `aria-current` or `aria-pressed` as appropriate. Use `app-field` for input edges and `app-divider` for decorative separators.

Use `app-focus` for a 2px outline with a 2px gap. Use `app-focus-inset` where a scrolling container would clip the outline. Use `app-composer` for the focus boundary around a composite text field. In the dark reader, only the expanded, unfinished section number gets the selection treatment. Completion and narration indicators take precedence. Keep portaled note fields inside the active reader theme.

Keep the shared control rules inside `app-shell` or on a portaled `app-popover`. Buttons and fields use 150 ms transitions and popovers use 200 ms. With reduced motion, preserve layout transforms and remove animation and transition time. Use `app-skeleton` for placeholders and `app-message` for wrapping empty or error messages.

Use the [menu keyboard helpers](../components/ui/menu-keyboard.ts) for arrow keys, Home and End. Escape should return focus to the opener. The yearly reading grid has one Tab stop. Up and Down move by a day, Left and Right by a week.

## 2. Typography

| Role | Typeface and mapping | Examples |
| --- | --- | --- |
| Interface and supporting copy | Inter via `--font-sans` | Navigation, buttons, metadata, section controls and hero description |
| Brand text | Outfit via `--font-brand` | The name in “New on Netflux”. Use artwork for the standalone logo. |
| Editorial titles | Playfair Display via `--font-serif` and `--font-playfair` | Channel names and episode titles |
| Landing display | Instrument Serif via `--font-landing-hero` and the local `--display` | Hero, section headings, directory introductions and author names |
| Reading text | The reader's serif stack starts with Georgia. Sans uses `--font-sans`. | Respect the reader's font choice. The landing preview uses fixed 16px Georgia takeaways. |

[Root layout](../app/layout.tsx) loads the shared fonts. LandingPage loads Instrument Serif locally. Keep the warm italic emphasis on selected phrases, with regular text for the rest of the heading. Maintain the distinction between reading preferences and interface typography.

## 3. Surface-Level Layouts

### 3.1 Landing Page

[The root route](../app/page.tsx) renders cacheable public data. [The proxy](../proxy.ts) sends signed-in visitors to `/browse`. Keep the guest page independent of account data and the app's ambient background. Use [the copy guide](./POSITIONING.md#landing-page-copy) when reviewing wording.

#### Journey and fallbacks

| Order | Surface | Interaction and fallback |
| --- | --- | --- |
| 1 | [Header and hero](../components/ui/landing/LandingHeroSections.tsx) | Sticky wordmark, Browse and Sign In. The main action opens `/browse`. The secondary action and scroll cue lead to `#featured-reads`, falling back to `#how-it-works` when the shelf is empty. |
| 2 | [Catalogue](../components/ui/landing/LandingDiscovery.tsx) | Browse, preview and read in one region. Keep the catalogue heading and recent count in place. Omit this region when no titles are available. |
| 3 | [Feature demo](../components/ui/landing/LandingProductDemo.tsx) | Highlights, Notes and Ask AI use a separate sample. Keep the demo usable even when the public shelf is empty. |
| 4 | [Channels](../components/ui/landing/LandingPodcasts.tsx) and [authors](../components/ui/landing/LandingAuthors.tsx) | Each available directory opens a list of titles in a dialog. A title opens its full preview. Hide empty directories independently. |
| 5 | [Reader quotes](../components/ui/landing/LandingTestimonials.tsx), [closing invitation and footer](../components/ui/landing/LandingFooter.tsx) | Use a manual carousel only when quotes are available. Sample quotes are development fixtures. With no approved quotes, production proceeds directly to the closing invitation. The button opens `/login`. |

The [introduction](../components/ui/landing/LandingIntroVideo.tsx) uses a 16:9 poster. [HeroSection](../components/ui/landing/LandingHeroSections.tsx) currently pairs the 59-second v6 film and its v6 caption track with the v4 poster. Mount the video only after a visitor opens the dialog. Keep native controls, inline playback, optional English captions without the `default` attribute, and an accessible close button. The browser may honour a visitor's caption preferences. On completion, focus **Try it yourself**, retain **Explore the library** and offer **Replay video**. On playback failure, keep a route to the interactive demo. Closing releases the player.

#### Catalogue interaction

- **Browse.** Start with available [opening titles](../lib/landing-selection.ts), then vary formats, authors and topics. Five is the wide-screen capacity. More titles remain reachable by scrolling or using the arrows. Keep the shared guest cards free of account actions and NEW badges. Preserve server order for filtered results. If a topic request fails or returns no titles, announce the fallback and restore all topics.
- **Preview.** Selecting a card loads its [public summary](../app/api/landing/summary/[id]/route.ts) on demand. [Title details](../components/ui/landing/LandingContentCard.tsx) show the credited author, catalogue type and available category. Put reading time, section count and audio availability below, omitting unavailable data. [Preview](../components/ui/landing/LandingTitle.tsx) starts with up to two takeaways, offers expansion for more and uses section titles when takeaways are absent. If loading fails, offer the full preview and a way back.
- **Read.** **Read Summary** opens the [inline reader](../components/ui/landing/LandingReader.tsx). Keep section numbers on one line beside wrapping titles. Offer Aa here and audio when available. Use the lower fade only while more text remains below. The section, text scroll position and playback time belong to each title. Theme, font, size and spacing apply across titles while this catalogue is mounted. Reloading resets this state.
- **Return.** Keep the underlying shelf mounted and inert during Preview and Read. **Back to preview** returns to the selected summary. **All titles** restores the shelf and keyboard focus to the originating card. Preserve the filter and scroll position.

#### Feature demo

The [Atomic Habits excerpt](../components/ui/landing/landingDemoContent.ts) is independent of the selected catalogue title. Highlights and Notes have separate in-memory selections. Share appearance across those tabs and only the theme with chat. Keep delete distinct from close. Use red for its interactive states and offer undo. Retain the saved-note message until the final note is removed. Reflections remain available in the full reader.

[Sample chat](../components/ui/landing/LandingSampleChat.tsx) starts in Ask My Library. Preserve question and reply pairs, inspectable sample sources and separate histories for each mode. The sample library does not acquire edits made in the Highlights or Notes tabs. Keep guest input out of analytics and account storage. Use the existing landing interaction events.

#### Responsive behaviour

| Condition | Expected layout |
| --- | --- |
| 1200px and wider | Five visible cards. The hero places copy and film side by side. |
| 951 to 1199px | Four visible cards. Topic buttons remain available. |
| 741 to 950px | Three visible cards. A topic select replaces the button row. |
| 740px and narrower | Stack the hero and feature demo. Use a topic select, a scrollable shelf with a glimpse of the next card where space permits, and a single-column preview by default. Use a section select in Read. |
| Portrait from 741 to 1100px | Stack the hero and film, give the reader more height and replace its section list with a select. The shelf follows the width rules above. |
| Landscape up to 500px high | Use a compact, two-column preview with scrollable title details and takeaways. |
| 365px and narrower | Tighten gaps and panel padding. Preserve the text labels, navigation and reading space. |

Treat these as local CSS conditions. On a layout change, check long titles, missing audio, keyboard access, visible focus, reduced motion, and the last line of scrollable content. Useful sizes include 320 × 568, 390 × 844, 768 × 1024, 844 × 390 and 1440 × 900.

### 3.2 App Shell

Use the shared [Logo component](../components/ui/Logo.tsx) for the Netflux symbol and wordmark. Follow the [logo placement and sizing guide](./BRAND_GUIDELINES.md#4-logo-usage) across the app and landing page.

The [route policy](../lib/route-chrome-policy.ts) determines which controls appear. Standard pages use a desktop sidebar or a mobile header and bottom navigation. On landscape screens below 64rem wide and up to 520px high, move the same five mobile links into a left column. Reserve its width for both the header and page content, respect device safe areas and keep touch targets at least 44px tall. Full Preview and Read retain the mobile header without bottom navigation. Preserve the dedicated layouts for immersive routes.

### 3.3 Browse Feed

[Browse](../components/ui/HomeFeed.tsx) combines featured content, reading activity, new titles and configurable horizontal shelves. Keep the Featured label as text. The landing preview is a separate interaction from the full Browse flow.

On desktop the hero targets 56vh with a 466px floor and a 680px cap on that target. Allow longer copy to expand the layout so both actions stay reachable. Show available reading time beside Featured from 768px and beside the actions on phones. Keep portrait artwork toward the upper right on phones. Use muted gold for the active carousel indicator and reading progress. Keep Continue reading available on tablets.

On portrait tablets from 768px to 1023px, target 45svh with a 464px floor. Use a solid title over a shaded image. For multiple titles, show previous and next controls and the position below 1024px, with direct slide selectors on desktop. Offer pause and resume when automatic rotation is enabled. Respect reduced motion and pause for keyboard focus.

Keep See all beside the shelf heading when a complete listing exists. On overflowing shelves from 768px, put the two scroll buttons in that same row and disable the unavailable direction. Phones retain native swipe. On Browse only, allow four title lines, up to three desktop credit lines, muted gold durations and two lines of excerpt on hover or keyboard focus. Give quick actions a 44px target.

Continue reading keeps the completed-section rule. Show the completed count beside the percentage when the total is known. On phones and tablets, place the action above the title and make the card a single link. Keep retry independently operable. On desktop retain the separate action on the right.

### 3.4 Responsive Content Cards

Content cards use a consistent 2:3 cover/card ratio across public discovery, reader context, and focus surfaces. Keep sizing changes local to the relevant family instead of copying one surface's dimensions into another.

| Family | Surfaces | Sizing Standard | Notes |
|--------|----------|-----------------|-------|
| Compact shelf card | Browse lanes, horizontal app shelves | `176px` mobile, `240px` from `md` | Match loading skeletons to the card they replace. |
| Catalogue grid card | Shared `ContentCard` in search, library, browse lanes | 2:3 full-width card within the parent grid/shelf track | Text stays clamped inside the overlay. Actions remain discoverable without hover-only opacity requirements. |
| Landing featured card | Guest catalogue | Shared 2:3 card with an overlay in a horizontal snap row | See [landing behaviour](#31-landing-page) for visible card counts and in-place previews. |
| Focus card cover | Focus feed | Desktop cover widths are `132px`, `116px`, `104px`, and `92px` by compact level. Mobile uses `96px/112px` compact and `112px/124px` default | Preserve `getDesktopCoverWidth()` as the behavior API because it factors viewport height and compact level. |
| Preview cover | Preview hero and Preview loading placeholder | `96px` below `sm`, then `192px` at `sm`, `224px` at `md` | Compact Preview sizing stays independent from reader covers. |
| Reader cover | Compact reader hero and reader loading placeholder | `64px` below `sm`, then `112px` | Cover sits beside title and author. Narrow metadata and controls flow immediately below the author in the title column, sharing one compact row where space allows and wrapping safely on smaller screens. Typography and Preview sizing remain independent. |

See [shared card dimensions](../components/ui/content-card-standards.ts) and [Focus cover sizing](../components/focus/focus-feed-layout.ts).

Browse shelves, expanded shelves and Search results share the `discovery-cards` treatment. Align credits to the upper left, below any NEW badge. Keep the bookmark visible on a circular background. Preserve category casing and separate the type on the left from the clock and duration on the right. Keep these white outside the Browse feed. Library management controls keep their own layout.

All shared `ContentCard` cover cards (including Browse, Search, Library views,
Library search, recommendations and recent activity) use width-aware title caps
by default. Below the existing `md` screen breakpoint, cards narrower than
`200px` retain three lines and cards at least that wide allow up to five. From `md`, cards
narrower than `240px` retain three lines and cards at least that wide allow up to four. CSS
container queries measure each card, with no resize listeners. These cutoffs
were checked with short/long titles, long author credits, hooks and Completed
controls. On narrow screens, author credits allow two lines when there is room
above the title, falling back to one line on crowded cards. Resizing and font
readiness update that fit without changing title limits. A hidden full-credit
sizing copy preserves the original backdrop footprint. The visible accessible
credit retains its full text. Desktop author rendering remains untruncated outside the Browse feed.
Keep fonts, card sizing, backdrop footprints and actions unchanged. Other card
families retain their own title treatment. Explicit `showMoreTitleLines={false}`
keeps the legacy three-line rendering.

### 3.5 Search Filters

Below 640px, keep all five type choices together and allow wrapping when text is enlarged.
Place the 44px Topics and Sort by selects side by side with accessible labels.
Topics includes all canonical options. Give Topics the full row when text search
uses relevance ordering. Wider screens show topic shortcuts, More topics and
sort links. Short landscape screens use the compact topic picker. Changing
sort preserves the selected type, topic and search scope and resets pagination.

### 3.6 Completed Library Header

Completed keeps its result count beside the heading, including on narrow screens.
Filtering or unavailable records use “shown of total” wording so the completed
history total is not confused with displayed cards. Pending data uses a small
placeholder. A failed empty request does not claim zero results. On narrow screens the
compact toolbar wraps Type buttons and Sort together, retaining all choices
and their visible dimensions with 44px vertical slots for touch targets. Desktop
keeps the grouped Type buttons and Sort. Other Library toolbar layouts, global
Library search, card styling and card actions remain independent and unchanged.

## 4. Reader Experience

### 4.1 Current Reader Layout

The full reader uses a single-column accordion on desktop and mobile. The landing page has a separate inline reader.

[ReaderView](../components/reader/ReaderView.tsx) keeps the title and author above sequential expandable sections. Readers can highlight, annotate, open the notes drawer, give feedback and mark sections complete.

Tap prose to select one sentence. Drag or long-press for a narrower selection.
A temporary selection offers Highlight, Add note, Copy and Ask AI. Keep those
actions on one row. Links and saved marks keep their original actions. Highlight
uses yellow initially and remembers the last chosen colour per account in this
browser. Offer five colours and Undo only for newly created highlights.
Ask AI uses the shared speech bubble and star icon. Show the selected quotation
and allow editing suggested questions before Send. Scope answers to the
server-verified passage and keep that chat separate from author discussion.
Let the opening panel fit the quote and suggested questions, up to 34rem or the
visible viewport. Keep the composer accessible as the keyboard opens. Expand
the conversation after the reader sends a question.

Keep the quoted passage above the note field. Closing the composer keeps
unfinished edits in the current tab. Only Save writes a note to the account.
Separate each quotation from its personal note in the drawer. Keep Open passage
and Edit note visible, with deletion under More options. Spotlight the matching
passage and offer Back to notes for eight seconds after a successful jump.

Below the desktop sidebar breakpoint, the Notes button floats on the right by default.
Tap to open the drawer or drag to either edge. The vertical position scales with
the available space between the header and the audio player or bottom safe area.
The drawer's Notes button selector offers six positions and an in-header option
without dragging. This browser stores the placement locally. The desktop button
stays in its usual location. Below 800px, keep the 22px Notes icon in a 34px
circle within the reading margin, with the full 48px drag and tap target.

Below `sm`, expanded section prose uses the wider body area with balanced side
padding. Section headings retain their existing inset. Completion actions centre
under the wider prose. Desktop prose width and all typography remain unchanged.

Below `sm`, section-completion labels wrap when needed, preserving icon size and
the minimum 44px target. At every width, completed sections place Continue above
Mark incomplete with a 4px gap, keeping each button's padding and typography.
Desktop action groups remain centered in their existing paragraph column.
Mark incomplete uses a faint theme-accent background on hover and keyboard
focus, with a stronger pressed fill. Its existing focus ring, dimensions and
text styling remain.

New reading or audio completion can play one brief green-and-gold side burst
when its heading becomes visible. The same 24-particle, 800ms effect scales its
travel uniformly with available width. It adds no sound, layout space, focus or
scroll changes. Reduced motion suppresses it. Restored progress and rerenders
do not replay it, and Undo/account changes cancel a pending effect.

Finish Reading reveals and focuses the completion area after section collapse,
scrolling only if needed. Undo cancels both pending navigation and celebration.
Account or content changes cancel pending navigation. Restored progress does not
request another completion scroll.

The completion area uses a compact acknowledgement with the finished title,
then reflection and author-persona chat actions. The actions share a row when
space permits and stack on narrow screens, retaining at least 46px height.
A saved reflection remains available through Edit reflection. One next-read
recommendation follows, with distinct loading and Browse fallback states.
Hydrated guests see a quiet sign-in link below. Existing feedback remains.

### 4.2 Reader Themes

Keep `reader-dark`, `reader-light` and `reader-sepia` scoped to reading surfaces. Changing the paper colour leaves the surrounding app shell intact.

The full Preview route reuses the reader’s Aa Appearance control for theme, font, size and
spacing. Its description and takeaways use the shared reading preferences. Title,
metadata and actions keep their UI typography. The bottom description makes the
shared Preview/reader setting explicit. Fullscreen remains exclusive to Read.

Reader hero controls keep a 12px gap below the author at all widths. Their
1px borders use the reader theme border at 60% opacity. Metadata pills keep
their existing borders and padding. Button targets remain 44px below `sm` and
40px above it. Preview styling stays independent.

### 4.3 Reader Controls

[Aa](../components/reader/ReaderAppearanceMenu.tsx) controls theme, font family, text size and line spacing. The full Preview and Read routes share settings. The landing catalogue and the feature demo each maintain their own temporary settings.

## 5. Notes and Knowledge Workflows

[Notes](../app/(public)/notes/client-page.tsx) supports search across notes, highlights, sources and sections, with removable filters for title, type and colour, plus sort controls. Reflections have their own compatible filters. Preserve the distinction between a source passage and the reader's own writing.

Allow two lines for the source title. Keep **Your note** visually distinct from the highlight. **Open passage** returns to the exact highlight via `/read/[id]?highlightId=…`. Keep edit, add, copy and delete actions accessible.

[Ask These Notes](../components/notes/NotesAskPanel.tsx) displays the active scope and offers to update it when filters change. [Ask My Library](../app/(public)/ask/client-page.tsx) can use both saved personal material and source passages. Keep citations associated with the appropriate source. Distinguish an empty result from a request that could not complete. See [AI capabilities](./POSITIONING.md#ai-and-saved-material) for the wording of these distinctions.

### 5.1 AI insights

A Reader chat and its draft stay in the current tab, scoped to the account, sign-in session, source revision and passage. Closing a chat or refreshing the page never submits a question. **New chat** confirms before discarding an unfinished question. Choosing a different passage suggestion also requires confirmation when the question contains text. An interrupted reply requires an explicit retry.

Signed-in readers can choose **Save to Notes** below one completed answer in a passage chat, an author discussion, Ask My Library or Ask These Notes. A private AI insight contains the question, answer, available citations and source. Keep its optional **Your note** separate. Saving creates no highlight or reflection. Show **Undo** for newly created saves only and refuse stale edits or deletes after another version has been saved.

Keep unfinished personal notes on saved AI replies in this tab only, scoped to the account and saved reply. Restore only after an authorised read. Retain the original version until the reader chooses how to resolve a conflict. Cancel, confirmed save, sign-out and account replacement clear the corresponding drafts. A temporary list failure displays a retry action without claiming the library is empty.

Show insights in Notes under **All** and **AI insights**, and include source-specific replies in the Reader drawer. **Open passage** locates the original sentence temporarily. **Continue discussion** previews one exchange. The reader chooses whether to use it in a fresh Reader chat or add an editable excerpt to a Library or Notes question. No answer or attached annotation enters automatic evidence retrieval.

## 6. Motion and Interaction

- Keep keyboard focus visible and every action reachable without hover. Preserve native touch scrolling and 44px targets for primary touch controls. Test the sticky header, dialogs and focus return with the keyboard.
- The first card on the initial catalogue shelf can lift 4px and reveal a gold outline and **Preview →**. The cue runs on a five-second cycle up to three times while at least half the card is visible. Pause it during pointer interaction, keyboard focus or page hiding. Stop it after catalogue interaction, shelf scrolling or a motion preference change. Never advance the shelf automatically.
- Author rows may move in opposite directions when they overflow. Keep pause and resume available, pause during interaction and allow manual navigation. Testimonials use manual navigation.
- With reduced motion, keep navigation and content available without automatic cues, moving author rows or section reveals. [Section reveals](../components/ui/landing/LandingSections.tsx) enhance only content below the initial viewport.
- In the app, preserve the existing hover, focus, sticky navigation and `sonner` toast patterns. Keep transient feedback separate from persistent states such as a saved note.

## 7. Source-of-Truth Rules

Check the active route, component, scoped styles and global tokens together. If they differ from this guide, verify the intended interaction before changing code. Update the relevant guide with any approved interaction or styling change.

[AGENTS.md](../AGENTS.md) covers workflow and UI-change constraints. [UI_UX_PRO_MAX.md](./UI_UX_PRO_MAX.md) describes optional local tools. Generated design concepts are reference material.
