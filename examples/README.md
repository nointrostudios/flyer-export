# Examples

These use the free [No Intro Studios Flyer Kit](https://github.com/nointrostudios/flyer-template-kit), eight HTML flyer templates that work with flyer-export out of the box.

```sh
git clone https://github.com/nointrostudios/flyer-template-kit
```

## One flyer, every social size

```sh
flyer-export flyer-template-kit/templates/club-night/index.html -s social --fit blur
```

Writes `club-night-story.png`, `club-night-post.png` and `club-night-square.png` to `./exports`. The Story version puts the 4:5 flyer on a blurred copy of itself.

## Print-ready PDF with bleed

```sh
flyer-export flyer-template-kit/templates/print-flyer/index.html -s print-4x6 -f pdf
```

A 4.25 x 6.25 in page: a 4 x 6 in handbill plus 0.125 in bleed on every side, ready for a print shop.

## Motion flyer to MP4

```sh
flyer-export flyer-template-kit/templates/motion-loop/index.html -s story,post -f mp4 --fit blur
```

Records exactly one 10 second loop, frame by frame, at 30 fps. No screen recording, no dropped frames.

## The whole kit at once

```sh
flyer-export flyer-template-kit/templates -s social
```

Or run the script in this folder, which also makes MP4s of the two motion templates and a print PDF:

```sh
node examples/export-flyer-kit.js ./flyer-template-kit
```

## From your own code

```js
import { exportFlyer } from 'flyer-export';

const files = await exportFlyer('summer-jam.html', {
  sizes: ['story', 'post'],
  formats: ['png', 'mp4'],
  fit: 'blur',
  outDir: 'exports',
});
console.log(files.map((f) => f.file));
```
