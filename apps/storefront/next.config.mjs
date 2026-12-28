import { createRequire } from "node:module";
import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import createNextIntlPlugin from "next-intl/plugin";
import { PrismaPlugin } from "@prisma/nextjs-monorepo-workaround-plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n.ts");
const storefrontRoot = fileURLToPath(new URL(".", import.meta.url));
const pdfkitDir = relative(
  storefrontRoot,
  dirname(createRequire(import.meta.url).resolve("pdfkit")),
).replaceAll("\\", "/");

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  images: {
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 128, 256, 384],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "media.muschio.luxury" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  transpilePackages: ["@muschio/ui", "@muschio/types", "@muschio/api", "@muschio/admin"],
  // PDFKit and its dependencies load package-relative files at runtime.
  serverExternalPackages: ["@prisma/client", "prisma", "pdfkit"],
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  outputFileTracingIncludes: {
    "/api/v1/\\[\\.\\.\\.route\\]": [
      "../api/assets/brand/muschio-wordmark.png",
      "../api/assets/fonts/*.ttf",
      `${pdfkitDir}/standard-fonts/**/*.mjs`,
    ],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.plugins = [...config.plugins, new PrismaPlugin()];
    }
    return config;
  },
};

export default withNextIntl(nextConfig);
