---
name: Về Quảng Trị
description: "Sơn mài": Quảng Trị polished out of a dark lacquer ground, one chapter at a time (homepage world).
colors:
  ink: "#0d1a22"
  ink-2: "#122530"
  green: "#1e3a2f"
  green-2: "#173026"
  ivory: "#ede4d1"
  ivory-2: "#c9c1b0"
  sand: "#c29a5b"
  seam: "rgb(194 154 91 / 0.38)"
  cinnabar: "#8a4527"
  ivory-text: "#2f3639"
  ivory-muted: "#4a4f52"
  ivory-caption: "#3b4246"
typography:
  display:
    fontFamily: "VQT Serif Display, Noto Serif, Georgia, serif"
    fontSize: "clamp(4.75rem, 21vw, 15rem)"
    fontWeight: 300
    lineHeight: 0.98
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "VQT Serif Display, Noto Serif, Georgia, serif"
    fontSize: "clamp(2.5rem, 6vw, 5.5rem)"
    fontWeight: 400
    lineHeight: 1.08
  title:
    fontFamily: "VQT Serif Display, Noto Serif, Georgia, serif"
    fontSize: "clamp(1.75rem, 2.6vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.08
  lead:
    fontFamily: "VQT Serif Display, Noto Serif, Georgia, serif"
    fontSize: "clamp(1.25rem, 2.2vw, 1.75rem)"
    fontWeight: 400
    lineHeight: 1.42
  numeral:
    fontFamily: "VQT Serif Display, Noto Serif, Georgia, serif"
    fontSize: "3rem"
    fontWeight: 300
    lineHeight: 1
    fontFeature: "\"lnum\" 1"
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, Noto Sans, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "Be Vietnam Pro, Segoe UI, Noto Sans, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
  caption:
    fontFamily: "Be Vietnam Pro, Segoe UI, Noto Sans, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: "0px"
spacing:
  gutter: "clamp(1.25rem, 4vw, 4rem)"
  grid-gap: "24px"
  chapter: "clamp(6rem, 12vw, 10rem)"
  head-to-body: "4rem"
  head-to-body-md: "6rem"
  panel: "24px"
components:
  button-primary:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.ivory}"
    textColor: "{colors.ink}"
  button-search:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ivory}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "48px"
  button-search-hover:
    backgroundColor: "{colors.green}"
  chip-filter:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "44px"
  chip-filter-selected:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.ink}"
  search-panel:
    backgroundColor: "{colors.ivory}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.panel}"
  language-toggle-active:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "36px"
  screen-panel:
    backgroundColor: "{colors.green}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.none}"
    padding: "24px"
---
> **Superseded on 2026-12-23.** The homepage no longer uses the "Sơn mài" world below. It is now "Một ngày ở
> Quảng Trị": one day from dawn to night (06:00 where to go, 11:30 what to eat, 17:30 plan, 21:00 close), a scroll-driven
> sky (GSAP ScrollTrigger), real places and places to eat. Code: `frontend/src/components/home/day/` (tokens in
> `day.css`). This file is kept as a record until the new system is documented.



# Design System: Về Quảng Trị

<!-- Scope: this world ("Sơn mài") governs the homepage only, frontend/src/app/[locale]/page.tsx and
     frontend/src/components/home/editorial/, scoped under the .lacquer class (tokens in lacquer.css).
     Every other app page still uses the older app shell tokens in frontend/src/app/globals.css and
     frontend/tailwind.config.ts. Those pages are out of scope until the owner asks for them. Do not apply these
     tokens to them, and do not let the app shell tokens leak into the homepage. -->

## Overview

**Creative North Star: "Sơn mài, the lacquer folding screen"**

The homepage is a panel of Vietnamese lacquer. The ground is a deep ocean-black and forest-green lacquer, and
photographs and words come up out of it as if sanded back, one chapter at a time, the way sơn mài is polished
until the inlay shows. Gold leaf turns into sand. It draws the hairline seams, the chapter numerals and the
markers. Eggshell inlay turns into ivory, which is the colour of the type and of exactly two calm panels. The
page reads as a journey in order (opening frame, 01 to 06, closing frame), and its numbers are the sequence, not
ornament.

Density is low and the pacing is editorial: one idea per viewport, with asymmetric plates on a 12-column grid and a
lot of lacquer around them. The world is built to refuse the tourism portal: a photo hero, rows of equal rounded
cards and a light ground. Panels meet at seams instead of floating as boxes. Nothing has rounded corners. Depth comes
from the lacquer and the photographs, not from shadows.

The motion is one grammar: lacquer is sanded away. Each image is revealed once with a clip and a settle, headings
rise line by line, the eight regions open sideways as a pinned folding screen, and history is a still documentary
frame that changes with the chapter being read.

**Key Characteristics:**
- Dark lacquer ground (ink, with green chapters for the folding screen and the atlas), ivory type, sand hairlines.
- Ivory appears as a ground in exactly two places: the hero search panel and the People chapter.
- Square corners everywhere, with hairline sand seams like the joints of a folding screen.
- A condensed light serif for display set against Be Vietnam Pro for text, with Vietnamese diacritics treated as first-class.
- Chapters numbered 01 to 06 in sand serif numerals, which double as the navigation index.
- Every photograph carries its credit in a small caption.
- One-shot reveals (clip and settle) on transform, opacity and clip-path only, with a reduced-motion branch everywhere.

## Colors

A low-key lacquer palette: two near-black blue and green grounds, one warm ivory, one sand metal and a rare
cinnabar.

### Primary
- **Sand Leaf** (sand): gold leaf translated to sand. Used for the chapter numerals, the reading-progress rail, the
  focus outline, the selected states (the theme chip, the language toggle, map markers on hover), the one solid
  call to action, the section links on dark grounds and the text-selection background. It is a metal, so it always
  appears as a line, a numeral or one small solid. It is never used as a section ground.
- **Seam** (seam, sand at 38%): every hairline, including panel joints, the borders of the screen track, the
  dividers between Journey columns, the chip and toggle outlines, the shutter joints and the link underlines at rest.

### Secondary
- **Forest Lacquer** (green): the ground of chapter 02 (the folding screen) and chapter 05 (the atlas), and the
  hover state of the ink search button.
- **Deep Forest** (green-2): the fill of the province outline in the atlas, one step darker than its green ground.

### Tertiary
- **Cinnabar Brown** (cinnabar): used rarely. On ivory it marks the People chapter numeral, the blockquote rule and
  the place name of each dish. On lacquer it is the fill of the active map marker. It never appears as a ground or
  in body text.

### Neutral
- **Ocean-Black Lacquer** (ink): the page ground and the default. It is also the type and rules colour on the ivory
  panels, and the base of the pooled gradient over photographs.
- **Lacquer Depth** (ink-2): the backing behind images that are still loading (the documentary frame and the
  closing frame).
- **Eggshell Ivory** (ivory): primary type on lacquer, and the ground of the two ivory passages.
- **Aged Ivory** (ivory-2): secondary type on lacquer, such as intros, body copy, captions and inactive map labels.
- **Ivory Ink** (ivory-text): body copy on the ivory ground (the People intro, the food intro and the dish lines).
- **Ivory Quiet** (ivory-muted): small metadata on ivory (the label for the hero area list and the area and rating
  of each place).
- **Ivory Caption** (ivory-caption): photo captions set on ivory.

### Named Rules
**The Two Inlays Rule.** Ivory is a ground in exactly two places: the hero search panel, which is the one calm panel
in the opening frame, and the People chapter, which is the quiet passage between the dark history and the green
atlas. A third ivory ground breaks the pacing, so any new section takes ink or green.

**The Leaf Is a Line Rule.** Sand draws. It is used for rules, numerals, markers, focus and one solid call to action
per chapter. If sand fills more than a button, it has become a ground, and that is wrong.

**The Rare Cinnabar Rule.** Cinnabar marks at most a handful of small things per chapter. It is never used for
body text on lacquer.

## Typography

**Display Font:** VQT Serif Display (Noto Serif Display, self-hosted as two static instances: Condensed Light,
width 70 and weight 300, and SemiCondensed Regular, width 87.5 and weight 400. Vietnamese and Latin subsets only.
Fallback: Noto Serif, then Georgia.)
**Body Font:** Be Vietnam Pro (next/font, weights 400, 600 and 700. Fallback: Segoe UI, Noto Sans, Arial.)

**Character:** The condensed serif is the lacquer inlay, tall and light, carved into the ground. Be Vietnam Pro is
the plain, warm reading voice, and it carries Vietnamese stacked marks cleanly at small sizes.

### Hierarchy
- **Display** (300 at width 70%, hero clamp(4.75rem, 21vw, 15rem) rising to clamp(8rem, 15.5vw, 16rem) at lg and
  above, line-height 0.98, tracking -0.01em): only for the hero name "Quảng Trị", which bleeds the left margin and
  never wraps, and the closing slogan at clamp(3.5rem, 10vw, 10rem).
- **Headline** (400 at width 87.5%, clamp(2.5rem, 6vw, 5.5rem), line-height 1.08, max 18ch): the chapter titles,
  which rise line by line.
- **Title** (400 at width 87.5%, from clamp(1.75rem, 2.3vw, 2.375rem) to clamp(2rem, 3.6vw, 3.25rem), line-height
  1.08): panel names, Journey columns, chronicle dates, dish names, blockquotes and the search label. The hero
  prefix "Về" also uses it in sand, as part of the h1.
- **Lead** (400 at width 87.5%, clamp(1.25rem, 2.2vw, 1.75rem), line-height 1.42): the slogan under the hero, the
  opening statements of chapters and the closing note on respect.
- **Numeral** (300 at width 70%, lining figures, sand): the chapter numbers (3rem in chapter heads, 1rem to 1.125rem
  in the index), the panel numbers and the chronicle years (up to clamp(5rem, 9vw, 9rem)).
- **Body** (Be Vietnam Pro 400, 1rem, line-height 1.75 to 2, and 1.125rem for chapter intros): reading text, kept to
  between 36ch and 60ch.
- **Label** (Be Vietnam Pro 600, 0.875rem): buttons, calls to action and the small sub-heads ("Getting there",
  "Your trip"). Labels use sentence case, never uppercase.
- **Caption** (Be Vietnam Pro 400, 0.75rem, line-height 1.5, aged ivory, or ivory caption on ivory): photo captions,
  credits and the demo-data note. Captions are not tracked.

### Named Rules
**The Static Instances Rule.** The display face ships as two static widths, 70% at weight 300 and 87.5% at weight
400. Use only those two pairings. Any other weight or width falls back to a synthesized face.

**The Diacritic Room Rule.** Display line-height never goes below 0.98, and masked headline lines get bottom padding
(0.08em) so Vietnamese stacked marks are never clipped.

**The Numbers Are the Sequence Rule.** Chapter numerals mark real order in the journey and match the index.
Don't add labels above headings, and don't use numerals as decoration.

## Layout

The layout is one 12-column master grid with a 24px gap (gap-x-6). The page gutter is fluid at
clamp(1.25rem, 4vw, 4rem). Chapters carry vertical padding of clamp(6rem, 12vw, 10rem), and there is 4rem from a
chapter head to its content (6rem at md and above). A chapter head puts the numeral in 2 columns and the title in 10
(12 and 12, stacked, below md). Plates sit asymmetrically, for example a 5-column lead at column 3 beside a 5-column
plate at column 8, with the second plate overlapping upward (-mt-40). Pages are never laid out as equal rows.

Responsive behaviour: phones from 360px stack everything into 12 columns. The hero area list becomes 2 columns at
400px. The chapter index moves inline into the nav at xl (1280px), and below that it is a square disclosure menu.
At lg (1024px) and above with motion allowed, the folding screen is pinned, and the documentary frame in the
chronicle turns sticky (7 columns of frame against 4 columns of text). Below lg each chronicle chapter carries its
own photograph. The hero fills 100svh, and its content sits at the bottom with the search panel bottom-right
(4 columns at lg).

**The Bottom-Right Belongs to the Player Rule.** Fixed UI on the homepage keeps clear of the bottom-right corner,
which the music player uses. The hero cue and credit reserve right padding of 10rem.

## Elevation & Depth

The world is flat lacquer with no shadows. Depth comes from three material moves instead. Tonal grounds separate
the chapters (ink, green and ivory). A pooled lacquer gradient sits at the bottom of each photograph for
legibility, from transparent at 35% to ink at 0.55 at 70% to ink at 0.92 at 100%. Scroll parallax moves images
slightly against the page. Even the shared music player is re-dressed with `box-shadow: none` and
`backdrop-filter: none` on this page.

### Named Rules
**The No-Shadow Lacquer Rule.** Surfaces never cast shadows. If something needs separating, give it a seam or a
change of ground.

**The Pool Is for Reading Rule.** A gradient appears only as lacquer pooling under type set on a photograph (bottom,
top edge or left side of the hero). Gradients are never decorative washes.

## Shapes

Every corner is square (0px), including buttons, chips, panels, the language toggle, the menu and the music player,
which is forced square on this page. Edges are 1px sand hairlines (seam). Map markers are small squares rotated 45
degrees, outlined in sand, with an ivory outline and a cinnabar fill when active. The hamburger is two 1px ivory
hairlines. Photographs are full-bleed or set as tall screen panels at fixed aspect ratios (4/5, 3/2, 16/10 and 4/3).

## Components

### Buttons
Buttons are tactile, flat and square, and one solid button per chapter is enough.
- **Shape:** square (0px), at least 48px tall.
- **Primary:** a sand solid with ink label text at 0.875rem and weight 600, padded 0 24px. It is used once, for the
  first Journey action. On hover the fill turns ivory, with colour transitions only.
- **Search submit:** an ink solid with ivory label text, padded 0 20px, sitting on the ivory panel. On hover it turns
  forest green.
- **Text action:** a hairline link (see Navigation) in sand at weight 600. This is the default for secondary
  actions.
- **Focus:** a 2px sand outline at 3px offset, applied to every focusable element in .lacquer.

### Chips
- **Style:** the atlas theme filters are square, 44px tall, padded 0 16px, with a 1px seam border and ivory text at
  0.875rem.
- **State:** on hover the border turns sand. When selected (aria-pressed), the chip fills sand with ink text. The
  hero area list is not made of chips: it is a two-column list of underlined text links on the ivory panel.

### Cards / Containers
The homepage has no cards. Containers are panels joined at seams.
- **Corner Style:** square.
- **Background:** the lacquer ground of the chapter, or a full-bleed photograph with the pool gradient.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px seam hairlines, both between neighbouring panels and between Journey columns.
- **Internal Padding:** 24px for screen panels and the search panel (20px on phones).

### Inputs / Fields
- **Style:** the hero search is a bare input on ivory with a transparent background, at least 48px tall, text at
  1rem, and a 1px ink rule under the input and its submit button.
- **Focus:** the global 2px sand outline. The input itself has no outline of its own.

### Navigation
- **Top nav:** transparent over the hero. It holds the logo and name in the title face, the numbered chapter index
  at xl (a sand numeral with an ivory hairline link at 0.875rem), the Places and Plan links, and the language
  toggle.
- **Hairline link:** underlined in seam (1px thick, 0.3em offset). On hover the text turns sand and the underline
  takes the current colour, over 200ms.
- **Language toggle:** square segments inside a 1px seam frame. The active segment is sand with ink text, and the
  inactive ones are ivory text that turns sand on hover. There is no icon.
- **Mobile menu:** a 40px square disclosure with a seam border that opens a 256px ink panel with a seam border,
  listing the numbered chapters and then the two app links.
- **Progress rail:** one fixed 2px sand rail at the top of the viewport that scales with scroll progress through the
  whole page.

### Folding Screen (signature)
Chapter 02 sets the eight regions as the panels of one lacquer screen on the forest ground. Each panel is 82vw wide
on phones, 56vw at sm, 34vw at lg and 28vw at xl, and 72svh tall on phones. Panels are full-bleed photographs with
the pool gradient, a sand numeral at the top left, the region name in the title face, a summary clamped to 3 lines,
and a seam-ruled footer with the place count and a sand hairline link. A credit sits underneath. On phones,
tablets, without JavaScript and with reduced motion, the screen is a native horizontal track with scroll snap and
no scrollbar. At lg and above with motion allowed, GSAP pins it and vertical scroll opens it sideways, while each
photograph slides from -6% to 6% inside its panel.

### Plate (signature)
A photograph inside a mask at a fixed aspect ratio, with its caption and credit underneath. It is revealed once by a
clip-path running from inset(100% 0 0 0) to 0 over 1.5s (power4.inOut) while the image settles from scale 1.18 to 1
over 2.2s (expo.out). A plate can optionally drift (yPercent from 8 to -8, scrubbed).

### Documentary Frame (signature)
Chapter 03, on desktop: a sticky 4/3 frame holds still while three dated chapters scroll past. The active frame wipes
in from the top (clip-path, 1.1s), its year is set huge in sand numerals over the pool gradient, and inactive
chapter text dims to 0.6 opacity. With reduced motion the frame changes instantly. History is told plainly, with no
other effects in this chapter.

### Opening Frame
The hero photograph paints immediately and is the LCP element. Six lacquer shutters (three on phones), each joined
by a seam, lift with CSS keyframes from the first paint, so nothing waits for JavaScript: scaleY runs from 1 to 0
over 1.5s with cubic-bezier(0.76, 0, 0.24, 1), staggered 90ms. The title lines then rise from translateY(105%) over
1.3s with cubic-bezier(0.16, 1, 0.3, 1), starting at 650ms and staggered 100ms, and the slogan fades in at 1.1s.
With reduced motion the shutters are removed. Once the visitor scrolls, GSAP takes over: the photograph sinks
(yPercent 12) and the title lifts away (yPercent -18).

### Motion grammar
GSAP with ScrollTrigger and SplitText, through @gsap/react useGSAP. It is scoped per section by a single Motion
wrapper with the presets hero, reveal, screen, chronicle and rail, and each preset uses gsap.matchMedia to branch
for desktop and reduced motion. Content is visible without JavaScript. Only transform, opacity and clip-path
animate. Every reveal fires once.

## Do's and Don'ts

### Do:
- **Do** scope new homepage work under `.lacquer` and use its custom properties (`--sm-ink`, `--sm-sand`, `--sm-seam`, `--sm-gutter`, `--font-display`).
- **Do** open every chapter with its sand numeral and a headline-face title on the 12-column grid, and keep the index in the nav and colophon in sync.
- **Do** join panels at 1px seam hairlines, and keep every corner square (0px).
- **Do** put a credit caption under every photograph, as the CC licences require.
- **Do** branch every animation with gsap.matchMedia for reduced motion and keep the content visible without JavaScript. The first paint of the opening frame stays in CSS.
- **Do** use only the two static display pairings: 300 at 70% width, and 400 at 87.5% width.

### Don't:
- **Don't** add a third ivory ground. Ivory is reserved for the hero search panel and the People chapter.
- **Don't** round corners, add box shadows or use backdrop blur anywhere in the lacquer world.
- **Don't** lay content out as rows of equal rounded cards on a light ground. That is the tourism portal this world refuses.
- **Don't** add uppercase labels or small headings above titles. The chapter numeral is the only marker above a title.
- **Don't** use gradients except the pool gradient for legibility over photographs.
- **Don't** apply these tokens to the other app pages, or the app shell tokens (globals.css, tailwind.config.ts) to the homepage, until the owner extends this world.
