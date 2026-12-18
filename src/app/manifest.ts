import type { MetadataRoute } from "next";

/** Installable app (Add to Home Screen). Opens on Play: your kits and their phone controllers. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wishbrick",
    short_name: "Wishbrick",
    description: "Describe any brick model, get the kit, and play it with your phone.",
    start_url: "/play",
    scope: "/",
    display: "standalone",
    background_color: "#fff6e9",
    theme_color: "#161a30",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Play", url: "/play" }, { name: "Create", url: "/create" }],
  };
}
