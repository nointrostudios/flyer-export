# Roadmap

Ideas for what comes next. Each one is a good place to start contributing: comment on the matching issue, or open one, before you start, so work isn't doubled up.

## Good first issues

- **GIF and WebM output.** ffmpeg is already there; add `gif` and `webm` to the formats.
- **More size presets.** For example X/Twitter posts, LinkedIn, Facebook event covers, YouTube thumbnails and A3 posters.
- **`--loops N`** to repeat a short animation in one video, for platforms that prefer longer clips.
- **WebP output** for websites.

## Bigger pieces

- **Crop marks and slug** on print PDFs.
- **Safe-area preview:** an overlay showing where Stories and Reels put their buttons.
- **Watch mode:** re-export when the HTML file changes.
- **Config file** (`flyer-export.json`) so a project can keep its sizes and formats.
- **Data merge:** one template plus a CSV of events gives one flyer per row.
- **Audio:** add a soundtrack to MP4 exports with `--audio track.mp3`.
- **SMIL animation** support for SVG `<animate>` elements.
- **CMYK-friendly PDF** output for print shops that ask for it.
