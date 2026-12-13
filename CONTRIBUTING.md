# Contributing to flyer-export

Thanks for helping. Designers and developers are both welcome here: a clear bug report with a flyer that doesn't export right is as useful as a pull request.

## Reporting a problem

Open an [issue](https://github.com/nointrostudios/flyer-export/issues/new/choose) and include:

- the command you ran
- what you expected and what you got (a screenshot helps)
- your operating system and `node --version`
- if you can, a small HTML file that shows the problem

## Setting up

```sh
git clone https://github.com/nointrostudios/flyer-export
cd flyer-export
npm install
npm test
```

`npm install` downloads Chrome and ffmpeg. `npm test` runs the unit tests and the render tests, which export the flyers in `test/fixtures/` and check the pixels. Run `npm run test:unit` to skip the browser.

Try your change on real flyers too:

```sh
node bin/flyer-export.js test/fixtures/static.html -s social -f png,pdf
```

## How the code is laid out

| File | What it does |
|---|---|
| `bin/flyer-export.js` | the command |
| `src/cli.js` | options and help text |
| `src/sizes.js` | size presets and custom sizes |
| `src/layout.js` | where the flyer goes in each output (contain, cover, blur) |
| `src/export.js` | the export pipeline |
| `src/page-scripts.js` | code that runs inside the page: finding the flyer, placing it, stepping through animations |
| `src/ffmpeg.js` | MP4 encoding |

## Pull requests

- Keep each pull request to one change, and add or update a test for it.
- Run `npm test` before you push.
- Update `README.md` if you change an option, and add a line under "Unreleased" in `CHANGELOG.md`.
- New size presets are welcome. Add them to `PRESETS` in `src/sizes.js` with a short label, and link to where the size comes from in the pull request.

## Releases

Maintainers tag releases as `vX.Y.Z`, following [semantic versioning](https://semver.org), with notes in `CHANGELOG.md`.

## Code of conduct

Be kind and assume good intent. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
