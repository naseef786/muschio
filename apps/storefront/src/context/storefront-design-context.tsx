"use client";

import React, { createContext, useContext } from "react";
import {
  CollectionTemplateConfig,
  DEFAULT_STOREFRONT_DESIGN_CONFIG,
  StorefrontDesignConfig,
  resolveCollectionTemplate,
} from "@muschio/types";

const StorefrontDesignContext = createContext<StorefrontDesignConfig>(
  DEFAULT_STOREFRONT_DESIGN_CONFIG,
);

export function StorefrontDesignProvider({
  initialConfig,
  children,
}: {
  initialConfig?: StorefrontDesignConfig | null;
  children: React.ReactNode;
}) {
  return (
    <StorefrontDesignContext.Provider
      value={initialConfig || DEFAULT_STOREFRONT_DESIGN_CONFIG}
    >
      {children}
    </StorefrontDesignContext.Provider>
  );
}

export function useStorefrontDesign() {
  return useContext(StorefrontDesignContext);
}

export function useCollectionTemplate(collectionId?: string | null): CollectionTemplateConfig {
  const design = useStorefrontDesign();
  return resolveCollectionTemplate(design.collectionTemplate, collectionId ? design.collectionOverrides[collectionId] : undefined);
}
