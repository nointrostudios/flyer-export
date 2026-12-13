# flyer-export

**Turn any HTML flyer into Story, post and print-ready files with one command.**

<p align="center"><img src="docs/preview.jpg" alt="One flyer exported to Story, post and square sizes, plus frames from an MP4 export" width="100%"></p>

Designing flyers in HTML, SVG and CSS is fast, but getting them out of the browser is a chore. You screenshot at the wrong size, screen-record a motion flyer and drop frames, or fight the print dialog for a PDF with bleed. flyer-export does that part for you:

```sh
flyer-export flyer.html -s story,post,square -f png,mp4
```

- **Every size you post to.** Stories and Reels (1080 x 1920), feed posts (1080 x 1350 and 1080 x 1080), wide screens (1920 x 1080), and print sizes like 4 x 6 in, Letter, A4 and posters, with bleed.
- **PNG, JPG, PDF and MP4.** Vector PDFs keep text sharp for print. MP4s are rendered frame by frame from your CSS animation, so loops are exact and smooth, with no screen recording.
- **Fits flyers into other shapes.** Put a 4:5 flyer on a Story with a matching background, a blurred copy of itself, or cropped to fill.
- **Works on any HTML.** It finds the flyer on the page, hides everything else and keeps your own CSS, fonts and filters as they are.
- **Free and local.** Runs on your computer with headless Chrome, so your flyers stay on your machine.

It works out of the box with the free [No Intro Studios Flyer Kit](https://github.com/nointrostudios/flyer-template-kit).

## Install

You need [Node.js](https://nodejs.org) 22 or newer. Then, in a terminal:

```sh
npm install -g github:nointrostudios/flyer-export
```

This also downloads a copy of Chrome for rendering and ffmpeg for video, so there's nothing else to set up. Check it worked with `flyer-export --version`.

## Quick start

```sh
# A PNG at the flyer's own size, saved in ./exports
flyer-export flyer.html

# Story, post and square PNGs
flyer-export flyer.html -s social

# The same, with a blurred background where the shapes don't match
flyer-export flyer.html -s social --fit blur

# A motion flyer as MP4 video for Stories and the feed
flyer-export motion.html -s story,post -f mp4

# A print-ready 4 x 6 in PDF with 0.125 in bleed
flyer-export flyer.html -s print-4x6 -f pdf

# Every flyer in a folder
flyer-export my-flyers/ -s all
```

You can also pass a web address: `flyer-export https://example.com/flyer.html`.

## Sizes

Pass one or more with `-s` (or `--size`), separated by commas. Run `flyer-export --list-sizes` to see them all.

| Size | Output | For |
|---|---|---|
| `native` | the flyer's own size | default |
| `story` | 1080 x 1920 px | Instagram and Facebook Stories, Reels, TikTok |
| `post` | 1080 x 1350 px | Instagram and Facebook feed, 4:5 |
| `square` | 1080 x 1080 px | square feed posts |
| `wide` | 1920 x 1080 px | YouTube, event pages, venue screens |
| `print-4x6` | 4 x 6 in + bleed, 300 dpi | handbills |
| `print-5x7` | 5 x 7 in + bleed, 300 dpi | flyers |
| `letter` | 8.5 x 11 in, 300 dpi | home and office printers |
| `a4` | 210 x 297 mm, 300 dpi | home and office printers |
| `poster-11x17` | 11 x 17 in + bleed, 300 dpi | tabloid posters |
| `poster-18x24` | 18 x 24 in + bleed, 300 dpi | posters |

Groups: `social` (story, post, square), `print` (print-4x6, letter) and `all` (story, post, square, wide, print-4x6).

Custom sizes work too: `1200x628` in pixels, or `4x6in` and `148x210mm` for print at 300 dpi. Print presets with bleed add 0.125 in on every side; change it with `--bleed 0.25` or turn it off with `--bleed 0`.

## Formats

Pass one or more with `-f` (or `--format`).

| Format | What you get |
|---|---|
| `png` | Lossless image. Use `--scale 2` for double resolution, and `--bg transparent` for a clear background. |
| `jpg` | Smaller image for sharing. Set `--quality` from 1 to 100 (default 92). |
| `pdf` | One-page PDF at the exact page size. `--pdf vector` (default) keeps text and shapes sharp at any zoom. `--pdf raster` places one 300 dpi image, for smaller files when a flyer uses heavy blur or grain effects. |
| `mp4` | H.264 video that plays on phones, Instagram, TikTok and in browsers. Animated flyers export one full loop; still flyers become a 6 second clip (change it with `--duration`). |

## Fitting a flyer into another shape

When the output size has a different shape from your flyer, `--fit` decides what happens:

| Fit | Result |
|---|---|
| `contain` (default) | The whole flyer, centered, with a background color around it. By default the color is picked from the edge of your flyer; set your own with `--bg "#111"`. |
| `blur` | The whole flyer on a soft, blurred copy of itself. Popular for sharing a feed post to Stories. |
| `cover` | The flyer fills the frame and the edges are cropped. |
| `stretch` | The flyer is squashed to fit. Rarely what you want. |

`--padding 120` keeps space clear around the flyer, which helps keep text out of the areas that Stories cover with buttons.

## Animated flyers

flyer-export reads your CSS animations and transitions (and anything made with the Web Animations API), works out how long one loop is, then pauses the page and renders each frame at an exact moment in time. Every frame is captured, however heavy the effects are, and the loop joins up perfectly.

- `--fps 30` sets frames per second (default 30).
- `--duration 8` overrides the length in seconds.
- `--poster-time 4` picks the moment used for PNG, JPG and PDF exports of an animated flyer (default: halfway through).

If your flyer animates with its own script, for example on a `<canvas>`, add a small hook so flyer-export can step through it:

```js
window.flyerExport = {
  duration: 10,          // seconds in one loop
  seek(seconds) {        // draw the frame at this moment; may return a promise
    drawFrame(seconds);
  },
};
```

## Getting your own flyers ready

Any HTML page works. To decide which part of the page is the flyer, flyer-export looks for, in order:

1. the element you name with `--selector`, for example `--selector ".poster"`
2. an element with a `data-flyer` attribute, an `id="flyer"` or a `class="flyer"`
3. the largest `<svg>`, `<canvas>`, `<img>` or `<video>` on the page
4. the whole page

It then needs the flyer's own size. It uses `data-w` and `data-h` attributes if they're there (on the flyer or on `<body>`), then an SVG's `width` and `height` or `viewBox`, then the size the element has on the page. If the detected size is wrong, set it with `--native 1080x1350`.

Anything with `data-export="no"` (like guides or safe-area overlays) is left out of the export. Toolbars, buttons and the rest of the page are hidden automatically.

A minimal flyer looks like this:

```html
<div data-flyer data-w="1080" data-h="1350" style="width:1080px;height:1350px;background:#111;color:#fff">
  <h1>SUMMER JAM</h1>
</div>
```

## All options

```
-s, --size <list>      sizes, comma separated (default: native)
-f, --format <list>    png, jpg, pdf, mp4 (default: png)
-o, --out <dir>        output folder (default: ./exports)
    --fit <mode>       contain, blur, cover or stretch (default: contain)
    --bg <color>       auto, transparent (PNG) or any CSS color (default: auto)
    --padding <px>     space kept clear around the flyer, in pixels
    --scale <n>        pixel density for PNG, JPG and MP4, like 2 (default: 1)
    --fps <n>          video frames per second (default: 30)
    --duration <s>     video length in seconds
    --poster-time <s>  moment of an animated flyer used for still images
    --selector <css>   which element is the flyer
    --native <WxH>     the flyer's own size, if it can't be detected
    --bleed <in>       bleed on print sizes in inches (default: 0.125)
    --name <name>      base name for output files (one input only)
    --pdf <mode>       vector or raster (default: vector)
    --quality <n>      JPG quality 1 to 100 (default: 92)
    --wait <ms>        extra wait after the page loads (default: 250)
    --list-sizes       show every size preset
-q, --quiet            only print errors
```

Output files are named after the flyer and the size, like `summer-jam-story.png`. A file called `index.html` takes its folder's name instead.

## Use it from Node

```js
import { exportFlyer } from 'flyer-export';

const files = await exportFlyer('summer-jam.html', {
  sizes: ['story', 'post', 'print-4x6'],
  formats: ['png', 'pdf'],
  fit: 'blur',
  outDir: 'exports',
});
// [{ file: 'exports/summer-jam-story.png', size: 'story', format: 'png', width: 1080, height: 1920, bytes: 1048576 }, ...]
```

To export many flyers, launch the browser once and pass it in:

```js
import { exportFlyer, launchBrowser } from 'flyer-export';

const browser = await launchBrowser();
for (const file of flyers) await exportFlyer(file, { sizes: 'social' }, { browser });
await browser.close();
```

## Troubleshooting

- **Fonts look wrong.** Load fonts in the page with `@font-face` from local files, or wait longer for web fonts with `--wait 1500`. flyer-export waits for `document.fonts.ready` before it renders.
- **The wrong part of the page is exported.** Add `data-flyer` to your flyer, or use `--selector`.
- **A vector PDF is very large.** Chrome turns SVG filters like grain and blur into high-resolution images inside the PDF. Use `--pdf raster` for a much smaller 300 dpi PDF.
- **Chrome didn't download** (for example behind a company firewall). Point to an installed Chrome with the `FLYER_EXPORT_CHROME` environment variable.
- **Use your own ffmpeg** by setting `FFMPEG_PATH`.

## Contributing

Bug reports, new size presets and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and [docs/ROADMAP.md](docs/ROADMAP.md) for ideas that are up for grabs.

## License

[MIT](LICENSE), by [No Intro Studios](https://nointrostudios.art), a design studio in NYC.
