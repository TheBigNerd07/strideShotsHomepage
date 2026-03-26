# Photo Library

Drop your photos in this folder and reference them from `content/site-content.js`.

Recommended structure:

```text
assets/photos/
├── Track/
├── XC/
└── OtherSports/
```

Current setup in this project uses local JPGs directly, for example:

```js
image: {
  type: "local",
  src: "assets/photos/Track/DSCF8067.jpg",
  full: "assets/photos/Track/DSCF8067.jpg",
  position: "50% 40%"
}
```

Fast swap workflow:

1. Add new photos into `assets/photos/Track` or `assets/photos/XC`.
2. Open `content/site-content.js`.
3. Replace the file name in each `trackPhoto("...")` or `xcPhoto("...")` call.
4. Save and refresh.

Optional performance upgrade (when you have time):

- Export each photo as `1400px` + `2200px` webp.
- Add `srcSet` for responsive loading.
- Keep `full` pointed to the larger file for the lightbox.
