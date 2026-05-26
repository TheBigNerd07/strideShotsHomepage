# Photo Placeholders

This repo does not store full-size photo files. Upload photos to the asset server and reference them from `content/site-content.js`.

Recommended structure:

```text
assets/photos/
├── Track/
├── XC/
└── OtherSports/
```

Current setup in this project builds external photo URLs:

```js
trackPhoto("DSCF8067.jpg", "50% 40%");
```

Fast swap workflow:

1. Upload the new photo to `https://assets.strideshots.com`.
2. Open `content/site-content.js`.
3. Replace the file name in each `trackPhoto("...")` or `xcPhoto("...")` call.
4. Save and refresh.
