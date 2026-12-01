"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { muschioApi } from "../lib/api";

export interface WishlistItem {
  slug: string;
  nameEn: string;
  nameAr?: string;
  brand: string;
  brandType?: "NICHE" | "DESIGNER";
  concentration?: string;
  price: number;
  compareAtPrice?: number | null;
  image: string;
  variantId?: string;
}

interface WishlistContextType {
  items: WishlistItem[];
  itemCount: number;
  isLoaded: boolean;
  isInWishlist: (slug: string) => boolean;
  toggleWishlist: (item: WishlistItem) => boolean;
  addItem: (item: WishlistItem) => void;
  removeItem: (slug: string) => void;
  clearWishlist: () => void;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

const STORAGE_KEY = "muschio_wishlist";

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const skipNextSyncRef = useRef(false);

  // Load from localStorage on client mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      // Ignore localStorage errors
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Listen for profile sync on login / signup
  useEffect(() => {
    const handleProfileSync = (e: Event) => {
      const detail = (e as CustomEvent<{ wishlistItems?: WishlistItem[] }>).detail;
      if (Array.isArray(detail?.wishlistItems)) {
        skipNextSyncRef.current = true;
        setItems(detail.wishlistItems);
      }
    };
    window.addEventListener("muschio:profile-synced", handleProfileSync);
    return () => window.removeEventListener("muschio:profile-synced", handleProfileSync);
  }, []);

  // Save to localStorage and sync to authenticated customer profile
  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore localStorage errors
    }

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    const token = typeof window !== "undefined" ? localStorage.getItem("muschio_session_token") : null;
    if (!token) return;

    const timer = setTimeout(() => {
      muschioApi
        .syncCustomerState({
          wishlistSlugs: items.map((i) => i.slug),
          replaceWishlist: true,
        })
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [items, isLoaded]);

  const isInWishlist = useCallback(
    (slug: string) => {
      return items.some((item) => item.slug === slug);
    },
    [items]
  );

  const addItem = useCallback((item: WishlistItem) => {
    setItems((prev) => {
      if (prev.some((i) => i.slug === item.slug)) return prev;
      return [item, ...prev];
    });
  }, []);

  const removeItem = useCallback((slug: string) => {
    setItems((prev) => prev.filter((item) => item.slug !== slug));
  }, []);

  const toggleWishlist = useCallback(
    (item: WishlistItem): boolean => {
      let isAdded = false;
      setItems((prev) => {
        const exists = prev.some((i) => i.slug === item.slug);
        if (exists) {
          isAdded = false;
          return prev.filter((i) => i.slug !== item.slug);
        } else {
          isAdded = true;
          return [item, ...prev];
        }
      });
      return isAdded;
    },
    []
  );

  const clearWishlist = useCallback(() => {
    setItems([]);
  }, []);

  return (
    <WishlistContext.Provider
      value={{
        items,
        itemCount: items.length,
        isLoaded,
        isInWishlist,
        toggleWishlist,
        addItem,
        removeItem,
        clearWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
