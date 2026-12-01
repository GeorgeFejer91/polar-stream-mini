# Website formatting

Apply these rules when creating or revising public Pages content in `docs/`,
including the guide and `#metrics`. Use the existing Polar Stream Mini brand,
sections, fragment IDs, and scientific terminology. The Pulsraum patterns below
apply wherever the guide has a corresponding component.

## One-page site

- Keep all site content and interactive features in the scrolling document at
  `docs/index.html`, including the metric catalog, desktop preview, ACC
  breathing playground, and references. Place new content in a section of
  that page. Component files may supply embedded content. Site navigation
  must never send visitors to a standalone component page or another internal
  route.
- Use native fragment links for section navigation in the desktop sidebar and
  phone dock. Scroll smoothly within the page when motion is allowed, and
  jump directly to the section when the visitor prefers reduced motion.
  External resource and download links are allowed.

## Layout and typography

- Use a compact, anchor-linked document with native HTML, CSS, and locally
  served assets and JavaScript. Keep each box to one subject with a heading.
  Put supporting text, visuals, references, and actions beside their subject.
  When branding the main heading, place the menu's logo to the left of the
  wordmark.
- Use [accordion stretch geometry][accordion]. Center groups on both axes in
  cards, rows, cells, and nested boxes. Give peer groups equal visible gaps at
  both outer edges and between items, and repeat the spacing after wrapping.
  Keep paragraphs aligned to a common reading edge within their centered
  group. Reserve space for explicit corner anchors before centering content.
- Let related text and visuals sit side by side where they fit and stack in
  reading order at narrow widths. Let document cards and open details grow
  with their content. Use page scrolling on short or narrow screens. Keep the
  full text available without inner scrolling in bounded disclosure panels.
- Use [actual Pretext measurement][pretext] for bounded labels, card summaries,
  and disclosure copy. Use the local bundle and measure the real inner width
  after fonts load, with the rendered typography, spacing, and locale. Use
  those measurements to grow or reflow the region. Honor enlarged user text
  and user text spacing. Verify the resulting browser geometry and keep a
  readable CSS fallback when measurement is unavailable.

## Navigation and links

- Keep desktop navigation visible as a left sidebar. Anchor the brand and
  navigation labels at the top and leading edge. If the sidebar has an
  affiliation, anchor it at the foot and group distinct resource links just
  above it. Let the resource list scroll on short desktop screens.
- On narrow screens and phones, align the header brand to the leading edge and
  dock navigation at the bottom. Center labels in the narrow grid and use a
  row where space permits. Reserve the dock's measured height so sections,
  focused controls, and footer links stay reachable, including in landscape.
- Center theme and language switches together under the menu links at each
  width when both are present. Keep the sun and moon actions and the DE and EN
  choices visibly labeled or accessibly named, with a clear selected state.
- Give each external anchor a visible border around its entire clickable area.
  Use one resource box per destination directly beneath the related copy.
  Combine a local logo or source icon, a descriptive destination-specific
  label, and a destination icon. Allow sibling links to wrap. Use equal 24 px
  marks at both ends of stand-alone resource boxes, an 8 px gap, 13 px inline
  insets, and a centered label. At narrow widths put the marks together above
  the label so enlarged text can use the full width.
- Keep DOI and URN strings with their citations and keep author–date links to
  references in the current tab. Same-page links stay in the current tab.
  External links open in a new tab or window.

## Theme, language, and accessibility

- Use warm light surfaces and deep-green text for the Pulsraum visual
  treatment, with subdued green-black surfaces in dark mode. Follow the system
  theme until the visitor chooses a mode and remember the choice when storage
  is available. Preserve contrast for text, icons, plots, and focus in both
  themes. Use blue for respiration and red for ECG, with text labels in both
  themes. When the two traces appear together, put respiration above ECG and
  label the source and simulated rate where applicable.
- Keep public copy concise and based on confirmed details. For bilingual
  pages, keep German and English copy, controls, and accessible names in sync.
  German is the default and no-JavaScript version of the bilingual treatment.
  Switch the whole page and remember the selection when storage is available.
  Avoid em dashes in project copy.
- Use native controls, visible keyboard focus, descriptive names, sensible
  focus order, and usable touch targets. Preserve a usable no-JavaScript
  path to text, links, and complete static diagrams.

## Motion and component patterns

- Model animated interface state changes on [PowerPoint Morph][morph]. Match
  persistent elements between rendered states and interpolate position, size,
  and styling. Fade entering and exiting content and move affected neighbors
  in the same transition. Use 620 ms and linear timing in CSS and JavaScript.
  Measure the actual destination layout. Apply that layout immediately under
  reduced motion. Signal playback, illustration loops, and hover effects can
  use timing appropriate to their purpose.
- For an illustrated topic selector, put the visual on the right and its
  details on the left at wide sizes. Put shared supplemental content in a row
  below. Measure every selection at its rendered width and text size and use
  the tallest result for each shared region. On narrow screens, stack the
  details below the visual and use a shared measured panel height. Keep the
  selector and following section steady when content changes. Provide a labeled
  control when pictograms are insufficient, keep access through native
  fragments, and return focus to the selected trigger on dismissal. If using
  the rotating overview pattern, keep icons upright, advance every 15 seconds,
  reset the countdown on manual selection, and preserve focus and scroll.
- In a milestone list, put the phase number at top left and the labeled
  completion status at top right with a 44 CSS px square minimum target at
  default text size. Center the copy and art in cells below those anchors.
  Place art to the right of the copy or below it when stacked. Give each phase
  a short objective title, goal, deliverable and prior work, with links next to
  the prior work. Share matching illustrations and resource boxes across the
  site. Keep overview illustrations self-contained and let a reused milestone
  illustration link back to its overview topic. Use one inline SVG per
  animated scene. Start loops when the scene comes into view and the visitor
  allows motion. Drive related marks and traces from the same clock, and
  keep the complete still illustration available when animation stops.
- For person cards, keep compact headers at the top with matching circular
  portraits, roles, summaries, links and affiliations. Use legible localized
  wordmarks with their original proportions or use named text links. Equalize
  visible edge and inter-logo gaps, then center each logo on its own row if
  they wrap. The Pulsraum disclosure pattern uses aligned pairs above 680 CSS
  px and a single column below. Expand only one card at a time, increasing
  portrait and text size and revealing Pretext-measured content. Keep links
  independent. Support click, touch, keyboard, and a text control without
  JavaScript. In this pattern, a mouse hover shows a wide white halo in both
  themes and opens the card after five continuous seconds. Leaving cancels it.

## Rendered review

Use the [Pages completion gate](./VERIFICATION.md#pages-completion-gate) at
each publication. Inspect every section of the live guide and the affected
interaction states in desktop and phone screenshots. Include 320 CSS px through desktop sizes, portrait and
landscape, doubled text, user text spacing, reduced motion, and JavaScript
disabled. Check both themes and every supported language. Verify Chromium and
WebKit when qualifying cross-browser layout and record the coverage actually
observed. Review navigation and controls by keyboard and touch, local asset
loading, reading order, visible focus, full-text access, and absence of
unintended clipping, overlap, and page overflow.

Measure visible artwork gaps and content bounds after fonts and images load.
Include unequal neighbors, isolated and wrapped items, and short and tall
cards. Check edge anchors and the menu clearance independently of card
centering. Compare matched transition elements at one quarter and halfway
against their rendered start and end bounds. For animated traces, verify at
50% pixel scale that each frame clears the preceding trace. Review the same
layout on the exact deployed revision when publishing a website change.

Source at Pulsraum revision `4c19f8f0ddbef11c46564307a932af14a873f537`.
The [source contract][pulsraum] and [rendered verification rules][visual]
retain the original section-specific artwork and interaction examples.

[accordion]: https://github.com/GeorgeFejer91/Pulsraum/blob/4c19f8f0ddbef11c46564307a932af14a873f537/for-ai/skills/uncodixfy-pretext/references/accordion-stretch.md
[pretext]: https://github.com/GeorgeFejer91/Pulsraum/blob/4c19f8f0ddbef11c46564307a932af14a873f537/for-ai/skills/uncodixfy-pretext/references/pretext.md
[morph]: https://support.microsoft.com/en-us/powerpoint/morph-transition-tips-and-tricks
[pulsraum]: https://github.com/GeorgeFejer91/Pulsraum/blob/4c19f8f0ddbef11c46564307a932af14a873f537/for-ai/PROJECT.md#website-layout
[visual]: https://github.com/GeorgeFejer91/Pulsraum/blob/4c19f8f0ddbef11c46564307a932af14a873f537/for-ai/VERIFICATION.md#gate-2-rendered-verification-after-every-repository-change
