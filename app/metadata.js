// App icon + PWA metadata (imported by app/layout.js)
export const appIcons = {
  icon: [
    { url: "/icons/chinmay-mark.svg", type: "image/svg+xml", sizes: "any" },
    { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
  ],
  apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
};
export const appManifest = "/manifest.json";
export const appViewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#142b49",
};
