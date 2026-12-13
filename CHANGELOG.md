# Changelog

All notable changes to flyer-export are listed here. This project follows [semantic versioning](https://semver.org).

## Unreleased

## 0.1.0 (2026-12-13)

First release.

- `flyer-export` command for HTML flyers, folders of flyers and web addresses.
- PNG, JPG, PDF and MP4 output.
- Size presets for Stories, feed posts, wide screens and print (4 x 6 in, 5 x 7 in, Letter, A4, 11 x 17 in, 18 x 24 in), plus custom sizes in px, in and mm.
- Print sizes at 300 dpi with 0.125 in bleed, adjustable with `--bleed`.
- `--fit contain`, `blur`, `cover` and `stretch`, with an automatic background color.
- Frame-exact MP4 export of CSS animations, and a `window.flyerExport` hook for script-driven animation.
- Vector or 300 dpi raster PDFs.
- Transparent PNGs, retina scale, padding for safe areas.
- Node API: `exportFlyer()` and `launchBrowser()`.
