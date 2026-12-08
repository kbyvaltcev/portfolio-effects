# Lanyard Badge

A conference-style pass on a lanyard for the top of a portfolio. It drops in from above on load, swings with real rope physics when you drag it, flips over when you tap it, and hides an easter egg on the back: a halftone of your photo, a punchline and a list of "known side effects".

Open `index.html` (over http, see below) to try it.

## Files

- `lanyard-badge.js`: the component. No build step.
- `index.html`: demo hero section.
- `demo-portrait.js`: a placeholder cut-out portrait as a data URI. Replace it with your own photo.

## Use it

```html
<div id="badge" style="height:100vh"></div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="lanyard-badge.js"></script>
<script>
  LanyardBadge.mount(document.getElementById('badge'), {
    photo: 'me-cutout.png',
    firstName: 'Alex',
    lastName: 'RIVERA',
    role: ['Product', 'Designer']
  });
</script>
```

The lanyard hangs from the top edge of the box, and the card fills about two thirds of the box height, so give the box a real height (a full-screen hero column works well).

## Options

All options are optional. Defaults are at the top of `lanyard-badge.js`.

| Option | What it does |
| --- | --- |
| `photo` | Transparent cut-out of you (PNG or WebP). Shown on the front, and as a dot halftone on the back. |
| `firstName`, `lastName`, `number` | Big name, small top-left label, small top-right label. A long first name shrinks to fit. |
| `nickname` | Green sticker on the photo, `{ prefix: 'a.k.a. ', name: 'Al' }`. `null` hides it. |
| `role`, `tagline` | One or two lines of title, plus a line under it. |
| `coords`, `city` | Footer of the front. |
| `backLabel`, `backHeadline`, `listTitle`, `list`, `footnote`, `smallPrint` | The back of the card. `backHeadline` is two lines; the second uses the accent colour. Up to three list items. |
| `monogram` | Letter repeated along the strap. Defaults to the first letter of `firstName`. |
| `colors` | `card`, `ink`, `muted`, `photoTop`, `photoBottom`, `accent` (clip, ring, strap letters, the rim on the back), `sticker`, `back`, `backText`, `backList`, `backMuted`. `back` is the back's background; left unset it uses `ink`, lifted a little toward `backText` when `ink` is about as dark as the page so the flipped card doesn't vanish. |
| `font` | Font stack for the card. Default is Mona Sans (load it from Google Fonts, as the demo does). |
| `anchorX` | Where the lanyard hangs, from 0 (left edge of the box) to 1 (right edge). Default 0.5. |
| `scale` | Card size. `'auto'` is 1.4, or 1.15 when the box is under 560px wide. |
| `bleed` | How far the card may swing past the box's sides, as a share of its width. Default 1. It never draws past the page edge. |
| `dropIn` | Drop in from above on load. Default `true`. |
| `ropeLength`, `damping` | Rope feel. Higher damping (closer to 1) swings longer. |
| `ariaLabel` | Screen reader label for the card. |

`mount()` returns `{ flip(), update(options), destroy() }`.

## Interaction and accessibility

- Drag the card to swing it. A tap or click flips it. Keyboard users reach it as a button, and Enter or Space flips it.
- On touch screens a vertical swipe still scrolls the page; sideways drags swing the card.
- With reduced motion turned on, the card hangs still from the start, and the flip happens instantly with no twist.
- Without WebGL (or if three.js fails to load), a flat image of the front of the card is shown instead. The box gets the class `lanyard-badge--still`, so you can hide a "drag the badge" hint with CSS.
- Rendering pauses while the badge is off screen.

## Dependencies

- three.js r128: `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`
- Optional: Mona Sans from Google Fonts (the demo links it).

## Gotcha: local files

The back of the card reads your photo's pixels to draw the halftone. Browsers block that for pages opened straight from disk (`file://`). Serve the folder (for example `npx serve` or `python3 -m http.server`) or pass the photo as a data URI, like the demo does. If the pixels can't be read, the back still renders, just without the halftone.

## Changes from the original on kostyabuilds.com

- All personal text, the photo, colours, font and strap letter moved into options. The demo uses placeholder details and new placeholder jokes on the back.
- It mounts into any box on the page, instead of a full-screen fixed canvas tied to the site's section scrolling. The site's phone-only logic that pushed the hero text below the card was left out; lay the box out with CSS instead.
- Added: a `back` colour and a thin accent rim on the back so it shows on dark and brand-coloured pages, and the tap area is kept inside the page so phones never scroll sideways during the drop-in.
- Added: fallback card without WebGL, the hanging-still start for reduced motion, pausing off screen, shrinking long names, waiting for all font weights before painting, and the `flip`, `update` and `destroy` methods.
- The physics, card artwork layout, lighting, materials, flip and twist springs are the original code.
