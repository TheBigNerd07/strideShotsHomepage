/*
  Stride Shots content source of truth.
  Update this file when you rotate photos or change portfolio metadata.

  To swap a photo, replace the file name in `trackPhoto(...)` or `xcPhoto(...)`.
  Photos load from the external asset server so the repo does not need to carry
  full-size race-day image binaries.
*/

const PHOTO_ASSET_BASE_URL = "https://assets.strideshots.com";

const assetServerPhoto = (fileName, position = "50% 50%", sizes) => ({
  type: "local",
  src: `${PHOTO_ASSET_BASE_URL}/${fileName}`,
  full: `${PHOTO_ASSET_BASE_URL}/${fileName}`,
  position,
  ...(sizes ? { sizes } : {}),
});

const trackPhoto = (fileName, position = "50% 50%", sizes) =>
  assetServerPhoto(fileName, position, sizes);

const xcPhoto = (fileName, position = "50% 50%", sizes) =>
  assetServerPhoto(fileName, position, sizes);

const graphicAsset = (fileName, sizes) => ({
  type: "local",
  src: `assets/graphics/${fileName}`,
  full: `assets/graphics/${fileName}`,
  thumb: `assets/graphics-thumbs/${fileName.replace(/\.[^.]+$/, ".jpg")}`,
  position: "50% 50%",
  fit: "contain",
  ...(sizes ? { sizes } : {}),
});

const trackFiles = [
  "DSCF0039-Enhanced-NR.jpg",
  "DSCF0055-Enhanced-NR.jpg",
  "DSCF0109.jpg",
  "DSCF0206.jpg",
  "DSCF0237.jpg",
  "DSCF0382.jpg",
  "DSCF0430.jpg",
  "DSCF0700.jpg",
  "DSCF0740.jpg",
  "DSCF0747.jpg",
  "DSCF0809-Enhanced-NR.jpg",
  "DSCF0810.jpg",
  "DSCF1000.jpg",
  "DSCF1085.jpg",
  "DSCF1185.jpg",
  "DSCF1284.jpg",
  "DSCF1477.jpg",
  "DSCF1583.jpg",
  "DSCF1750.jpg",
  "DSCF1824.jpg",
  "DSCF1989.jpg",
  "DSCF2035.jpg",
  "DSCF2257.jpg",
  "DSCF2375.jpg",
  "DSCF2403.jpg",
  "DSCF2494.jpg",
  "DSCF2563.jpg",
  "DSCF2807.jpg",
  "DSCF2846.jpg",
  "DSCF2876.jpg",
  "DSCF2934.jpg",
  "DSCF3029.jpg",
  "DSCF3045.jpg",
  "DSCF3404.jpg",
  "DSCF3457.jpg",
  "DSCF3510.jpg",
  "DSCF3542.jpg",
  "DSCF3559.jpg",
  "DSCF3628.jpg",
  "DSCF3688.jpg",
  "DSCF3839.jpg",
  "DSCF3945.jpg",
  "DSCF3946.jpg",
  "DSCF4050.jpg",
  "DSCF4115.jpg",
  "DSCF4159.jpg",
  "DSCF4234.jpg",
  "DSCF4588.jpg",
  "DSCF4674.jpg",
  "DSCF4795.jpg",
  "DSCF4828.jpg",
  "DSCF4891.jpg",
  "DSCF4973.jpg",
  "DSCF5050.jpg",
  "DSCF5110.jpg",
  "DSCF5498-Enhanced-NR.jpg",
  "DSCF5572.jpg",
  "DSCF5687-Enhanced-NR.jpg",
  "DSCF5788.jpg",
  "DSCF5847.jpg",
  "DSCF5867.jpg",
  "DSCF5891.jpg",
  "DSCF5933.jpg",
  "DSCF6157.jpg",
  "DSCF6421.jpg",
  "DSCF6426.jpg",
  "DSCF6483.jpg",
  "DSCF6489.jpg",
  "DSCF6493.jpg",
  "DSCF6588.jpg",
  "DSCF6800.jpg",
  "DSCF6829.jpg",
  "DSCF7115.jpg",
  "DSCF7183.jpg",
  "DSCF7233.jpg",
  "DSCF7240.jpg",
  "DSCF7416.jpg",
  "DSCF7469.jpg",
  "DSCF7579.jpg",
  "DSCF7802.jpg",
  "DSCF8067.jpg",
  "DSCF8128.jpg",
  "DSCF8410.jpg",
  "DSCF8596.jpg",
  "DSCF8927.jpg",
  "DSCF8957.jpg",
  "DSCF9081.jpg",
  "DSCF9107.jpg",
  "DSCF9418.jpg",
  "DSCF9914-Enhanced-NR.jpg",
  "DSCF9999.jpg",
];

const xcFiles = [
  "DSCF2319.jpg",
  "DSCF2747.jpg",
  "DSCF3198.jpg",
  "DSCF3700.jpg",
  "DSCF3954.jpg",
  "DSCF4343.jpg",
  "DSCF5004.jpg",
  "DSCF5246.jpg",
  "DSCF5441.jpg",
  "DSCF5526.jpg",
  "DSCF5643.jpg",
  "DSCF6030.jpg",
  "DSCF6233.jpg",
  "DSCF6423.jpg",
  "DSCF7098.jpg",
  "DSCF7339.jpg",
  "DSCF8154.jpg",
  "DSCF9247.jpg",
  "DSCF9899.jpg",
  "DSCF9917.jpg",
];

const fileId = (prefix, fileName) =>
  `${prefix}-${fileName.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

const frameTitle = (prefix, index) => `${prefix} Frame ${String(index + 1).padStart(3, "0")}`;

const frameLayout = (index) => {
  const mod = index % 11;
  if (mod === 0 || mod === 7) {
    return "card-wide";
  }

  if (mod === 3 || mod === 9) {
    return "card-tall";
  }

  if (mod === 5) {
    return "card-landscape";
  }

  return "card-standard";
};

const trackItems = trackFiles.map((fileName, index) => ({
  id: fileId("track", fileName),
  title: frameTitle("Track", index),
  category: "Track & Field",
  tags: ["Track & Field"],
  location: "",
  description: "Track and field race-day coverage.",
  alt: "Track and field competition photo",
  layout: frameLayout(index),
  image: trackPhoto(fileName, "50% 42%"),
}));

const xcItems = xcFiles.map((fileName, index) => ({
  id: fileId("xc", fileName),
  title: frameTitle("XC", index),
  category: "Cross Country",
  tags: ["Cross Country"],
  location: "",
  description: "Cross country race coverage.",
  alt: "Cross country race photo",
  layout: frameLayout(index + trackFiles.length),
  image: xcPhoto(fileName, "50% 38%"),
}));

const graphicsItems = [
  {
    fileName: "meetSchedule.png",
    title: "Meet Schedule Graphic",
    description: "Team meet schedule graphic designed for social and story posting.",
    alt: "Meet schedule social graphic",
  },
  {
    fileName: "meetDay15April.png",
    title: "Meet Day Graphic - April 15",
    description: "Race-day announcement graphic for April 15 meet coverage.",
    alt: "Meet day announcement graphic for April 15",
  },
  {
    fileName: "meetDay24April.png",
    title: "Meet Day Graphic - April 24",
    description: "Race-day announcement graphic for April 24 meet coverage.",
    alt: "Meet day announcement graphic for April 24",
  },
  {
    fileName: "meetDaySept6.png",
    title: "Meet Day Graphic - September 6",
    description: "Race-day announcement graphic for September 6 event coverage.",
    alt: "Meet day announcement graphic for September 6",
  },
  {
    fileName: "meetDayOct4.png",
    title: "Meet Day Graphic - October 4",
    description: "Race-day announcement graphic for October 4 event coverage.",
    alt: "Meet day announcement graphic for October 4",
  },
  {
    fileName: "schoolRecordChloe.png",
    title: "School Record Graphic",
    description: "Performance milestone graphic built for school and athlete social use.",
    alt: "School record performance graphic",
  },
].map((item, index) => ({
  id: fileId("graphic", item.fileName),
  title: item.title,
  category: "Graphics",
  tags: ["Graphics"],
  location: "",
  description: item.description,
  alt: item.alt,
  layout: index % 3 === 0 ? "card-tall" : "card-standard",
  image: graphicAsset(item.fileName),
}));

export const siteContent = {
  inquiryEmail: "logan@strideshots.com",
  instagramUrl: "https://ig.strideshots.com",
  instagramHandle: "@stride.shots",
  galleriesUrl: "https://gallery.strideshots.com",
  turnstileSiteKey: "",
  inquiryApiEndpoint: "/api/inquiries",
  portfolioApiEndpoint: "",
  analyticsEndpoint: "/api/events",
  analyticsEnabled: true,
  imageCdnBaseUrl: "",
  portfolioCategoryOrder: ["Track & Field", "Cross Country", "Graphics"],
  heroSlides: [
    {
      id: "hero-hurdles",
      label: "Hurdler driving through the lane in a championship race",
      image: trackPhoto("DSCF8067.jpg", "50% 40%"),
    },
    {
      id: "hero-xc-pack",
      label: "Cross country front pack attacking the opening stretch",
      image: xcPhoto("DSCF9899.jpg", "50% 34%"),
    },
    {
      id: "hero-discus",
      label: "Field athlete releasing discus during competition",
      image: trackPhoto("DSCF1284.jpg", "50% 42%"),
    },
  ],
  portfolioItems: [...trackItems, ...xcItems, ...graphicsItems],
  instagramItemIds: [
    "track-dscf8067",
    "track-dscf1284",
    "xc-dscf9899",
    "track-dscf9914-enhanced-nr",
  ],
};
