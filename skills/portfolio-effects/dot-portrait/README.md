# Dot Portrait

A closing moment for a portfolio. As the visitor scrolls to the end of the page, a loose cloud of gold dots bursts, gathers into your portrait and takes on its colours. Then the real photo builds up from the top behind a warm glowing edge, while the last dots drift toward the viewer. At rest the photo follows the cursor. Scroll back up and it peels away pixel by pixel into dots again.

Open `index.html` (over http, see below) and scroll to the bottom.

## Files

- `dot-portrait.js`: the component. No build step.
- `index.html`: demo with a contact section at the end of the page.
- `demo-portrait.js`: a placeholder cut-out portrait as a data URI. Replace it with your own photo.

## Use it

```html
<div id="portrait" style="height:100vh"></div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="dot-portrait.js"></script>
<script>
  DotPortrait.mount(document.getElementById('portrait'), {
    photo: 'me-cutout.png',
    alt: 'Portrait of Alex Rivera'
  });
</script>
```

The finished portrait fills about 86% of the box height, so the box sets the size.

## Your photo

Use a cut-out with a transparent background (PNG or WebP), head and shoulders, roughly 4:5 or taller. The dots land where the photo is opaque, more densely on brighter areas, and take each pixel's colour. A busy background left in the photo becomes dots too.

## Options

All options are optional. Defaults are at the top of `dot-portrait.js`.

| Option | What it does |
| --- | --- |
| `photo` | Transparent cut-out of you. |
| `alt` | Screen reader description. |
| `from` | Shape the dots start as: `'dust'` (a loose cloud, the default) or `'sphere'`. |
| `dotColor` | Colour of the dots before they take the photo's colours. Default gold `#d4af5f`. |
| `fromAlpha` | Strength of the starting cloud, 0 to 1. Default 0.5. |
| `edgeColor` | The warm line where dots turn into photo. |
| `dots` | Number of dots. `'auto'` is 30,000, or 16,000 on screens under 760px. |
| `dotSize` | `'auto'` is 14 (15 on phones). |
| `fit` | Share of the box height the finished portrait fills. Default 0.86. |
| `smoothing` | How quickly it follows the scroll. Higher is snappier. Default 5. |
| `progress(rect, viewportHeight)` | Maps scroll to 0 (box starts entering) through 1 (fully arrived). Default reaches 1 when the box's middle meets the screen's middle. |

`mount()` returns `{ destroy() }`.

## Accessibility and fallbacks

- With reduced motion turned on, there is no burst, sway or shimmer, and it follows the scroll directly instead of easing. The reveal itself stays, because it only moves when the visitor scrolls.
- Without WebGL (or if three.js fails to load), the plain photo is shown.
- Rendering pauses while it is off screen.

## Dependencies

- three.js r128: `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`

## Gotcha: local files

The dots are built from your photo's pixels. Browsers block reading them for pages opened straight from disk (`file://`). Serve the folder (for example `npx serve` or `python3 -m http.server`) or pass the photo as a data URI, like the demo does. If the pixels can't be read, the console says so and the dots stay a cloud.

## Changes from the original on kostyabuilds.com

- The original needed three hand-made images: the cut-out photo, a map of dot density and silhouette, and a colour image. This version builds all of that from one cut-out when the page loads, with dot density taken from brightness. That is the one part that may look slightly different from the site, depending on how the original density map was made.
- On the site, the dots come from the previous section's particle cloud as part of one page-wide particle system. Here the component brings its own starting cloud (the same dust shape and gold colour), so it works on its own.
- It is driven by its own box's scroll position instead of the site's section index, sits centred in its box, and scales to fit it.
- The scroll morph runs on the graphics card: each dot's start, end, colour and burst direction live on the GPU and scrolling only changes a few numbers. On a 4x slowed-down phone this halved the main-thread work per frame during a scroll.
- The starting cloud is sized to its box and fades out toward the box's edges, so it never shows as a hard rectangle of static. Touch scrolling no longer tilts the portrait; only a mouse or pen does.
- Added: plain photo fallback without WebGL, pausing off screen, and a console hint when the photo's pixels can't be read.
- The peel and build timing, the dot look, the warm edge, the drift toward the viewer, the burst and the cursor tilt are the original code.
