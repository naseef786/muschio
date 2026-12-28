import assert from "node:assert/strict";
import test from "node:test";
import imageLoader from "../apps/storefront/src/lib/image-loader.ts";

test("passes local, data, blob, and unknown external URLs through untouched", () => {
  assert.equal(
    imageLoader({ src: "/brand/muschio-wordmark.png", width: 256 }),
    "/brand/muschio-wordmark.png",
  );
  assert.equal(
    imageLoader({ src: "/product-placeholder.svg", width: 640 }),
    "/product-placeholder.svg",
  );
  assert.equal(
    imageLoader({ src: "data:image/png;base64,abc", width: 64 }),
    "data:image/png;base64,abc",
  );
  assert.equal(
    imageLoader({ src: "blob:https://muschio.luxury/1234", width: 64 }),
    "blob:https://muschio.luxury/1234",
  );
  assert.equal(
    imageLoader({ src: "https://media.muschio.luxury/hero.jpg", width: 1200 }),
    "https://media.muschio.luxury/hero.jpg",
  );
});

test("transforms Cloudinary URLs using Cloudinary CDN without duplicating segments", () => {
  assert.equal(
    imageLoader({
      src: "https://res.cloudinary.com/zwkad4sz/image/upload/v1793203985/muschio/products/a.jpg",
      width: 640,
    }),
    "https://res.cloudinary.com/zwkad4sz/image/upload/f_auto,q_auto,c_limit,w_640/v1793203985/muschio/products/a.jpg",
  );

  assert.equal(
    imageLoader({
      src: "https://res.cloudinary.com/zwkad4sz/image/upload/c_fill,ar_4:5,g_auto,w_800,h_1000,q_80,f_webp/v1/muschio/a.jpg",
      width: 640,
    }),
    "https://res.cloudinary.com/zwkad4sz/image/upload/c_fill,ar_4:5,g_auto,f_auto,q_auto,w_640/v1/muschio/a.jpg",
  );

  assert.equal(
    imageLoader({
      src: "https://res.cloudinary.com/zwkad4sz/image/upload/c_limit,w_1200,q_auto,f_auto/muschio/a.jpg",
      width: 384,
    }),
    "https://res.cloudinary.com/zwkad4sz/image/upload/c_limit,f_auto,q_auto,w_384/muschio/a.jpg",
  );

  assert.equal(
    imageLoader({
      src: "https://res.cloudinary.com/zwkad4sz/image/upload/v1/muschio/icon.svg",
      width: 64,
    }),
    "https://res.cloudinary.com/zwkad4sz/image/upload/v1/muschio/icon.svg",
  );
});

test("transforms Unsplash URLs directly with width, quality, and auto format", () => {
  assert.equal(
    imageLoader({
      src: "https://images.unsplash.com/photo-123?auto=format&fit=crop&w=1200&q=85",
      width: 640,
      quality: 75,
    }),
    "https://images.unsplash.com/photo-123?auto=format&fit=crop&w=640&q=75",
  );

  assert.equal(
    imageLoader({
      src: "https://images.unsplash.com/photo-123",
      width: 828,
    }),
    "https://images.unsplash.com/photo-123?auto=format&fit=max&w=828&q=75",
  );
});
