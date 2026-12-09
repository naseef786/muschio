import React from "react";
import { Figtree } from "next/font/google";
import "../globals.css";

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata = {
  title: "Muschio Admin Console — Catalog, Orders, SEO & Logistics",
  description: "Muschio Haute Parfumerie Administration Portal",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} font-sans`}>
      <body className={`${figtree.className} ${figtree.variable} font-sans bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 antialiased min-h-screen`}>
        {children}
      </body>
    </html>
  );
}
