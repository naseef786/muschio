import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Muschio Haute Parfumerie",
    short_name: "Muschio",
    description:
      "Luxury niche and designer fragrances in Dubai and across the United Arab Emirates.",
    start_url: "/en",
    display: "standalone",
    background_color: "#faf9f6",
    theme_color: "#171717",
    icons: [
      {
        src: "/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
