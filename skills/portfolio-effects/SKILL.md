---
name: portfolio-effects
description: Adds memorable, interactive signature elements to a personal portfolio or personal website, personalised with the owner's photo, name and colours. Current elements are a Lanyard Badge (a conference pass that drops in, swings on a rope when dragged and flips to an easter egg) for the hero, and a Dot Portrait (a cloud of dots that gathers into the owner's portrait on scroll) for the closing or contact section. Use when someone asks to make their portfolio, personal site or about page more interactive, memorable, playful or "wow", asks for a 3D badge, ID card, lanyard, dot or particle portrait, or names either element.
---

# Portfolio Effects

A small library of signature elements for personal sites. Each element is a standalone,
no-build JavaScript component in its own folder, with a README that is the full reference
for its options. Your job is to pick the right element, personalise it so it is clearly
*this person's*, fit it into their site's stack and style, and prove it works.

## Catalog

| Element | Folder | Best place | What it needs |
| --- | --- | --- | --- |
| Lanyard Badge | `lanyard-badge/` | Hero, first screen | Cut-out photo, first and last name, role, a few lines of personality for the back |
| Dot Portrait | `dot-portrait/` | Last section (contact, footer) | Cut-out photo |

Both use three.js r128 from a CDN and mount into a box you give them. They share the same
photo, so a site can use both: the badge says hello at the top, the portrait says goodbye
at the bottom.

When the request is vague ("make my portfolio memorable"), propose both in one line, with
where each goes, and build them unless the person said to ask first. When they name one,
build only that one.

## Workflow

### 1. Read the site first

Find out what you are adding to before writing anything:

- **Stack.** `package.json` deps: `next` (App Router if there is an `app/` dir), `vite` +
  `react`, `astro`, `vue`/`nuxt`, `svelte`/`@sveltejs/kit`, `gatsby`. No `package.json` and
  `.html` files: plain HTML. A hosted builder (Framer, Webflow, Squarespace, Wix, Carrd)
  with no code access: give an embed snippet for a custom-code block, with assets hosted
  where they can reach them.
- **Where it goes.** The hero section for the badge, the last section for the portrait.
  Find the existing photo there, if any; the element usually replaces it.
- **Style.** Background, text and accent colours (CSS variables, Tailwind config, theme
  file) and the heading font. Dark or light.
- **Constraints.** Fixed or sticky headers, `overflow: hidden` on parents, a strict
  Content-Security-Policy, an existing three.js version on the page.

### 2. Get a usable photo

Both elements expect a **transparent cut-out** (PNG or WebP, background removed), head and
shoulders, about 4:5 or taller, at least 600px tall.

- Look for a photo already in the repo (`public/`, `assets/`, `images/`, the hero `<img>`).
  If several fit, use the one already in the hero.
- If it has a background, make a cut-out with `scripts/make-cutout.mjs`. Install its
  packages next to the scripts (`cd <skill>/scripts && npm install --no-save
  @imgly/background-removal-node@1.4.5 sharp`), not in the user's site. Never ship a photo with its background to the Dot
  Portrait: every background pixel becomes a dot and the portrait turns into a rectangle.
- Then crop the cut-out to head and shoulders with `scripts/fit-portrait.mjs`, which trims
  empty space and makes the 4:5 frame. Full-body or small-in-frame photos otherwise give
  a tiny face.
- Check the result yourself: look at the cut-out on a bright magenta background. Hair edges
  and glasses are where it fails. Under 600px tall it looks soft on retina screens; under
  400px, or if the cut-out lost the shoulders, the portrait becomes a floating head. In
  both cases ship it, and tell the person plainly and ask for a bigger head-and-shoulders
  photo.
- Save the cut-out next to the site's other images (`public/` in Vite or Next) and
  reference it by path. Keep the original photo.

### 3. Personalise

Never ship the demo's placeholder person (Alex Rivera, "a.k.a. Al", Chicago coordinates,
the demo jokes). Fill every visible field from what you know about the person: their site
copy, README, CV, LinkedIn text they gave you.

- Badge front: `firstName`, `lastName`, `role` (one or two lines, about 24 characters each
  at most; long lines do not shrink), `tagline`, `city`
  and `coords` (real coordinates of their city, or drop both by passing empty strings).
  `nickname` only if they have one; otherwise `null`.
- Badge back: `backHeadline` and up to three `list` items. Write fresh, kind, specific
  jokes from their work; under 34 characters each so they fit. If you know nothing about
  them, keep it gentle and generic rather than inventing facts.
- Also replace `footnote` and, if it doesn't suit them, `backLabel` and `smallPrint`;
  `number` and `listTitle` can stay.
- Portrait: `alt` with their name.

### 4. Match their style

- Badge `colors`: `accent` = their accent colour; `ink` = their darkest text colour;
  `card` = near-white on light sites, keep it light on dark sites too (it is a physical
  card). The card's back uses `ink` unless you set `back`; when `ink` is about as dark as the
  page, the component lifts the back a little and draws an accent rim so it still reads as
  a card. On a saturated brand page (for example `ink` = the brand blue on a blue page), set
  `back` to a darker shade of the page colour yourself. `photoTop`/`photoBottom` = two soft tints of their background. `sticker` should
  contrast with white text.
- Badge `font`: their heading font stack, loaded the way the site already loads fonts. If
  the site names a font it never loads, use what it actually renders with.
  Wide, heavy faces look best; very thin fonts make the name hard to read.
- Portrait `dotColor` = their accent, `edgeColor` = a light tint of it. On dark sites keep
  `fromAlpha` around 0.6 so the starting cloud is visible.
- Anything you put next to the element (hint text, headings) uses their existing classes.

### 5. Install

Copy the component file(s) into the site, never link to this skill's folder.

**Plain HTML**: copy `lanyard-badge.js` / `dot-portrait.js` next to the page, add the
three.js r128 `<script>` once, then the component, then `mount()`. Exactly as each
element's `index.html` demo.

**React (Vite, CRA)**: put the component JS in `public/vendor/` and load three.js r128 and
the component with `<script>` tags in `index.html` (they set `window.THREE` and
`window.LanyardBadge` / `window.DotPortrait`). Mount from an effect and destroy on cleanup:

```jsx
import { useEffect, useRef } from 'react';
export default function Badge(props) {
  const ref = useRef(null);
  useEffect(() => {
    const api = window.LanyardBadge.mount(ref.current, props);
    return () => api.destroy();
  }, []);
  return <div ref={ref} className="badge-box" />;
}
```

Size the box with a class in CSS (not an inline `style`, which would beat your phone media
query), and if `window.LanyardBadge` could be missing (blocked script), check for it before
calling `mount()` so the rest of the app still renders.

**Next.js**: same component with `'use client'` at the top, scripts loaded with
`next/script` `strategy="beforeInteractive"` in the root layout (or `afterInteractive` and
mount once `window.LanyardBadge` exists), files in `public/vendor/`.

**Astro / Vue / Svelte**: same pattern: a client-only island/component that mounts in
`onMount` / `mounted` and calls `destroy()` on unmount.

Do not install the `three` npm package for this: the components expect the r128 global,
and newer three.js builds no longer ship one. If the page already loads another three.js
version, keep theirs only if it is r128 to r149 and sets `window.THREE`; otherwise load
r128 just for these elements.

Strict CSP: allow `https://cdnjs.cloudflare.com` in `script-src`, or vendor
`three.min.js` r128 into the site.

### 6. Lay it out

- The element fills its box, so the box needs a real height; never `height: auto`. For a
  hero, use `100svh` minus anything above the box on the first screen (a sticky or fixed
  header, section padding), for example `calc(100svh - 64px)`.
- Badge: the lanyard hangs from the top of the box, and the card sits in roughly the top 70%
  of it. Leave the box's top clear of a fixed header. On phones, pull the text up into the
  empty bottom part (for example `margin-bottom: -14svh` on the box) so the headline stays
  on the first screen. Put the box in its own
  grid column; text overlapping it is not clickable through the card.
- Portrait: the finished photo fills 86% of the box height; on phones `70svh` is right.
- On phones (under 760px) stack the element above or below the text, never side by side.
  Badge box `72svh` with `order: -1` puts it first, like the demo.
- Add the badge's hint ("Drag the badge or tap to flip it") near it. The fallback class goes
  on the box, so hide a hint that sits outside it with
  `.hero:has(.lanyard-badge--still) .hint { display: none }`.

### 7. Verify before you say it is done

Serve the site over http (`npx serve`, the framework dev server), never `file://`. Then
check, with a headless browser if you have one, or by asking the person to look. The badge
swings for several seconds after load (longer in a software renderer), so wait about 8
seconds before judging its position, or check layout with reduced motion first:

1. No console errors. A "could not read the photo pixels" warning means the photo is
   cross-origin or `file://`.
2. Desktop 1440×900: the badge hangs fully on screen with the name readable; scrolling to
   the end builds the portrait and it settles into the sharp photo.
3. Phone 390×844: nothing overflows sideways, the badge does not cover the headline.
4. Reduced motion (`prefers-reduced-motion: reduce`): the badge hangs still and the portrait
   follows the scroll without the burst.
5. Flip the badge (click it) and check the back's text fits and the back stands out from
   the page.
6. Scroll test, since the scroll is the point of the portrait. On desktop and on a phone
   viewport (touch), scroll from the top to the end and back up, and look at frames
   along the way: a soft cloud with no hard edges, the dots gathering into the face, the
   sharp photo at the end, and dots again on the way back up. If you can record video or
   measure frame times, also do it with the CPU slowed 4x (Chrome DevTools, or
   `Emulation.setCPUThrottlingRate` over CDP). If it stutters on the slowed phone, lower
   `dots` (for example 10000).

Report what you checked and anything that looked off.

## Gotchas

- `file://` pages cannot read image pixels: the portrait stays a cloud and the badge's
  back has no halftone. Serve over http or pass a data URI.
- Photos on another domain need CORS headers; host the cut-out on the same site.
- Each element runs its own WebGL context. Two on one page is fine; do not add more than
  three.
- `mount()` must run once per box. In React strict mode, the effect cleanup above handles
  the double mount.
- Long first names shrink to fit; long `role` lines and back `list` items do not.

## Adding a new element (for maintainers)

Each element lives in its own folder with `<name>.js` (exports `window.<Name>.mount(el,
options)` returning `{ destroy() }`), `index.html` demo, `README.md` with an options table,
and a reduced-motion and no-WebGL fallback. Add it to the catalog above with where it goes
and what it needs.
