# Netflux brand guidelines

Use this guide for the Netflux name, logo, colour and typography. [Web design](./DESIGN.md) explains how each surface works. [Positioning](./POSITIONING.md) covers the audience, current copy and product claims.

## 1. Identity and voice

Netflux helps readers discover an idea and find it again when it matters. Give the idea, its source and the reader's next action a clear order.

- **Write for a reader.** Use plain language, short sentences and British spelling in new landing copy. Preserve published titles, names and established interface labels.
- **Name the action.** “Read Summary” opens the reader. “Explore the library” takes visitors to Browse. Use the same label for the same destination throughout a journey.
- **Show the source.** Keep the title, contributor and format together. Visually separate a quoted passage from a reader's note or a generated response.
- **Use emphasis sparingly.** On the landing page, a short italic phrase can complete the thought in a heading. Let the surrounding text stay quiet. Reserve upper case for short labels and metadata.

## 2. Colour by surface

### Guest landing page

The [landing stylesheet](../components/ui/landing/LandingPage.module.css) defines a warm, editorial palette scoped to the guest page.

| Role | CSS value | Use |
| --- | --- | --- |
| Ink | `--ink` · `#111210` | Page background and text on the cream primary button |
| Cream | `--cream` · `#F6F1E6` | Primary copy, heading openings and solid primary buttons |
| Gold | `--gold` · `#E3BC7A` | Italic emphasis, the recent count, active filters, focus rings and selected hover states |
| Directory emphasis | `#C9AD80` | Second line of the channel and author introductions |
| Supporting text | `--muted` · `#B7B6AF` | Secondary labels, author names and supporting copy |
| Hero description | `#C9C8C1` | Lead paragraph under the main headline |
| Hairline | `--hairline` · `#FFFFFF25` | Fine dividers and borders over dark surfaces |

Keep the primary action cream at rest with dark text and a gold hover state. Give the secondary action a light outline. The directory introductions use a quieter gold so the main headings retain their prominence. Product panels embedded in this page can use their own reader theme.

### App, reader and admin

Use [semantic web tokens](../app/globals.css) for the app shell, controls and cards. Preserve the dark public shell, the reader's dark, light and sepia options, and the light admin workspace. In the feature demo, selection colours identify highlights. The delete icon starts neutral and turns red on hover, focus or press. Keep its accessible label, separator and undo feedback so colour is never the only cue.

In the dark app, muted gold marks the current location, selected filters and keyboard focus. Keep the background at `#09090B` and primary actions near white. Keep headings, the wordmark and article text neutral. Pair colour with a marker, shape or outline and expose the current state to assistive technology.

| Dark app role | Token | Colour |
| --- | --- | --- |
| Selected label, icon or marker | `--selection-ink` | `#E3BC7A` |
| Selected surface | `--selection-surface` | `#29231C` |
| Selected outline | `--selection-border` | `#988058` |
| Keyboard focus | `--focus-outline` | Matches selection ink |
| Supporting text and placeholders | `--muted-foreground` at full opacity | `#A1A1AA` |
| Field edge | `--control-edge` | `#71717A` |
| Decorative divider | `--divider` | `#303035` |

### Native and exported artwork

These colours guide native concepts, social graphics and presentations. For an image that reproduces a web screen, preserve that screen's own palette.

| Role | Colour name | Hex Code | HSL Approx | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Brand Background** | Pure Void | `#09090B` | 240 10% 4% | Default dark canvas for native concepts and social assets. |
| **Primary Text** | Paper White | `#FAFAFA` | 0 0% 98% | High-contrast body text and headings. |
| **Muted Text / Icons** | Zinc Subtitle | `#A1A1AA` | 240 5% 65% | Auxiliary text, timestamps, subtitles, and secondary icons. |
| **Surface/Card** | Elevated Dark | `#111113` | 240 10% 6% | Backgrounds for floating cards, modals, or overlapping sheets. |
| **Borders** | Subtle Outline | `#27272A` | 240 4% 16% | Dividers, subtle borders between list items. |

### Solar Gold for native concepts and exports

Choose a single accent for emphasis. Keep large backgrounds neutral. This scale is independent of the landing page CSS.

| Shade Name | Hex Code | Primary Usage |
| :--- | :--- | :--- |
| **Solar Gold 50** | `#FFFBEB` | Lightest subtle highlight for text on dark |
| **Solar Gold 100** | `#FEF3C7` | - |
| **Solar Gold 200** | `#FDE68A` | - |
| **Solar Gold 300** | `#FCD34D` | - |
| **Solar Gold 400** | `#FBBF24` | Bright borders or outline emphasis |
| **Solar Gold 500** | `#F59E0B` | Main accent when an accent treatment is appropriate |
| **Solar Gold 600** | `#D97706` | Hover states for primary buttons |
| **Solar Gold 700** | `#B45309` | Active (pressed) states |
| **Solar Gold 800** | `#92400E` | - |
| **Solar Gold 900** | `#78350F` | Subtle "tinted" background behind gold text |

## 3. Typography

| Typeface | Role | Application |
| --- | --- | --- |
| Instrument Serif | Landing display | Regular weight 400 with selective italic emphasis. Use for headlines, directory introductions and author names. Keep the treatment scoped to the landing page. |
| Inter | Interface and supporting copy | Use for navigation, descriptions, controls and metadata. In native concepts, start with 400 for body text and 600 for primary actions. |
| Playfair Display | Editorial titles | Use for channel and episode titles on the web. For new editorial artwork, use regular or italic for titles and attributed pull quotes. |
| Outfit | Brand text | Use for selected mentions within headings. For new brand assets, start at 500 to 600 with slightly tight tracking (`-0.025em`). Use the logo artwork for standalone branding. |

The [web type guide](./DESIGN.md#2-typography) also covers Georgia in reading text and preview takeaways. Prioritise reader preferences over brand typography inside the reader.

## 4. Logo Usage

### Web

Use [Logo](../components/ui/Logo.tsx) on dark backgrounds. It renders both variants from the same [web artwork](../public/images/netflux-logo-small.webp). The symbol shows the book-shaped N at the left of the wordmark. Keep the symbol stationary when the sidebar expands. If the artwork changes, check the crop at both sizes before publishing.

| Placement | Variant | Height |
| --- | --- | --- |
| Landing header and footer | Wordmark | 34px and 30px |
| Desktop sidebar | Symbol when collapsed, wordmark when expanded | 32px |
| Mobile header | Wordmark | 28px standard, 24px compact |
| Browse footer | Wordmark | 26px |
| Login | Symbol | 56px |
| Page not found | Wordmark | 32px |

Keep the navigation link's touch target separate from the artwork size. Landing brand links go to `/`. In-app brand links go to `/browse`. Use the existing dedicated favicon and install icons for browser and operating-system surfaces. Keep feature labels such as Featured in plain text.

### Brand assets

Use high-resolution originals for exports. Leave at least half the logo height clear around the mark in standalone artwork. Choose a simple dark background or darken the area behind the mark on a photograph. Preserve the original proportions, page colours and letter spacing.

## 5. Composition and controls

- **Landing.** Align the header, catalogue, feature demo and directories to the same content edges. The wide layout uses an 88% wrapper capped at 1256px. Keep the closing invitation centred with one primary action. The responsive exceptions live in [web design](./DESIGN.md#31-landing-page).
- **Hierarchy.** Keep primary headings larger than directory introductions. Break each directory introduction into two lines, with the second line in muted gold italics. Preserve the accessible headings even when visitors see only the introduction.
- **Controls.** Use a 6px radius for landing primary and secondary actions. Preserve the page's visible focus treatment and the existing spacing for touch. Let the app's controls retain their own shape and size.
- **Native concepts.** Start from an 8px spacing grid and an 8px radius on cards and text inputs. Prefer subtle borders to heavy shadows. Reserve pills for controls that benefit from that shape.

## 6. Motion and video

Use motion to reveal an action or help the reader keep their place. For new brand concepts, start with a 150 to 300ms fade or a small lift. For the website, follow [the component interaction rules](./DESIGN.md#6-motion-and-interaction), including reduced motion, keyboard access and pause controls.

Keep the introduction in its original 16:9 frame. A poster should preserve legible type and the key subject at phone size. When replacing the film, review the poster, duration, captions, closing frame and the transition to the interactive choices together. Retain selectable captions.

## 7. Iconography and artwork

- Match the icon family already used by each web component. For a new marketing or native set, prefer consistent outline icons with a 1.5px stroke.
- Keep portrait covers at 2:3 and channel artwork square. Preserve faces and title readability. Use a local gradient where text overlays an image, avoiding a second dark layer over artwork that already has adequate contrast.
- Use the official symbol for Netflux. Keep generic book icons for content and placeholders. Preserve the distinction between a creator's identity and a Netflux AI persona.

## 8. Social and presentation artwork

For the homepage and general website links, use the [1200 × 630 Netflux artwork](../public/images/og-image.jpg). The open book, microphone and video cards represent the library's three formats. Keep the “Key ideas in minutes.” line and wordmark legible at chat preview size.

Individual summary links use the title's own cover and credits. On the 1200 × 630 card, use gold (`#E3BC7A`) for the format and separators. Give the cover a 1px gold border at 15% opacity. Place the official wordmark alone at the bottom right and omit the domain.

For a 1080 × 1920 Story, centre the format label (such as “PODCAST SUMMARY”) in soft grey (`#B4B4B8`) above the 540 × 810 cover. Use the same 1px gold border at 15% opacity. Balance the title across lines, then show the full credits. Keep the category and separator grey. Use muted gold (`#E3BC7A`) for the summary reading time alone (for example, “3 min read”). Omit the time and separator when the estimate is unavailable. Centre the official wordmark above `netflux.blog` in the footer.

For editorial posts and presentations, lead with one idea and its attribution. Give the title or passage room to breathe, then add a small source credit and a clear next action when relevant. Keep interface screenshots faithful to the surface shown. Label sample data and AI demonstrations clearly. Use only approved reader quotes and verified claims from [the positioning guide](./POSITIONING.md#claim-status).
