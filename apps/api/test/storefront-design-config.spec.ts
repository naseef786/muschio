import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, isDatabaseConfigured } from "../src/prisma";
import { SettingsService } from "../src/services/settings.service";
import { DEFAULT_STOREFRONT_DESIGN_CONFIG } from "@muschio/types";

describe.skipIf(!isDatabaseConfigured)(
  "Storefront Design Config Lifecycle (Single Source of Truth, Draft/Publish, Overrides, Rollback)",
  { timeout: 60000 },
  () => {
    const createdEventIds: string[] = [];
    const tag = `design-audit-${Date.now()}`;
    let initialStateSnapshot: any = null;
    let collectionId = "";

    beforeAll(async () => {
      initialStateSnapshot = await SettingsService.getPublishedDesignConfig();
      const col = await prisma.collection.create({
        data: {
          nameEn: `Design Audit Col ${tag}`,
          nameAr: "مجموعة تدقيق",
          slug: `design-audit-${tag}`,
          isFeatured: false,
        },
      });
      collectionId = col.id;
    }, 30000);

    afterAll(async () => {
      if (initialStateSnapshot) {
        await SettingsService.publishDesignConfig(initialStateSnapshot, {
          note: "Vitest restore initial design state",
        }).catch(() => null);
      }
      if (collectionId) {
        await prisma.collection.deleteMany({ where: { id: collectionId } }).catch(() => null);
      }
      if (createdEventIds.length) {
        await prisma.businessEvent.deleteMany({ where: { id: { in: createdEventIds } } }).catch(() => null);
      }
      await prisma.$disconnect();
    }, 30000);

    it("rejects invalid layout/count/URL values with 400 INVALID_DESIGN_CONFIG", async () => {
      await expect(
        SettingsService.saveDesignDraft({
          ...DEFAULT_STOREFRONT_DESIGN_CONFIG,
          collectionTemplate: {
            ...DEFAULT_STOREFRONT_DESIGN_CONFIG.collectionTemplate,
            desktopCards: 99,
          },
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_DESIGN_CONFIG" });

      await expect(
        SettingsService.setCollectionOverride(collectionId, {
          overrideEnabled: true,
          viewAllHref: "javascript:alert(1)",
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_COLLECTION_OVERRIDE" });
    });

    it("isolates saved drafts from the public published storefront until published", async () => {
      const basePublished = await SettingsService.publishDesignConfig(
        {
          ...DEFAULT_STOREFRONT_DESIGN_CONFIG,
          collectionTemplate: {
            ...DEFAULT_STOREFRONT_DESIGN_CONFIG.collectionTemplate,
            cardSize: "compact",
            desktopCards: 5,
          },
        },
        { note: `base-${tag}` },
      );

      const draftSaved = await SettingsService.saveDesignDraft(
        {
          ...basePublished,
          collectionTemplate: {
            ...basePublished.collectionTemplate,
            cardSize: "spacious",
            desktopCards: 4,
            cardBorders: true,
          },
        },
        { note: `draft-${tag}` },
      );
      createdEventIds.push(draftSaved.eventId);

      const publicNow = await SettingsService.getPublishedDesignConfig();
      expect(publicNow.collectionTemplate.cardSize).toBe("compact");
      expect(publicNow.collectionTemplate.desktopCards).toBe(5);
      expect(publicNow.collectionTemplate.cardBorders).toBe(false);

      const adminState = await SettingsService.getDesignConfigState();
      expect(adminState.hasDraftChanges).toBe(true);
      expect(adminState.draft.collectionTemplate.cardSize).toBe("spacious");
      expect(adminState.published.collectionTemplate.cardSize).toBe("compact");
    });

    it("publishes configuration, resolves global vs collection overrides, and supports version rollback", async () => {
      const v1 = await SettingsService.publishDesignConfig(
        {
          ...DEFAULT_STOREFRONT_DESIGN_CONFIG,
          brandDirectory: {
            ...DEFAULT_STOREFRONT_DESIGN_CONFIG.brandDirectory,
            layout: "grid",
            displayMode: "logo_and_name",
          },
        },
        { note: `v1-${tag}` },
      );
      expect(v1.brandDirectory.layout).toBe("grid");

      // Override one collection without disturbing global template
      const withOverride = await SettingsService.setCollectionOverride(collectionId, {
        overrideEnabled: true,
        layout: "grid",
        cardSize: "spacious",
      });
      const resolvedOverridden = SettingsService.resolveCollectionTemplateFor(withOverride, collectionId);
      const resolvedDefault = SettingsService.resolveCollectionTemplateFor(withOverride, "other-col");
      expect(resolvedOverridden.layout).toBe("grid");
      expect(resolvedOverridden.cardSize).toBe("spacious");
      expect(resolvedDefault.layout).toBe("carousel");
      expect(resolvedDefault.cardSize).toBe("compact");

      // Reset override back to global template
      const afterResetOverride = await SettingsService.setCollectionOverride(collectionId, {
        overrideEnabled: false,
      });
      expect(SettingsService.resolveCollectionTemplateFor(afterResetOverride, collectionId).layout).toBe("carousel");

      // Publish v2 then roll back to v1 snapshot
      await SettingsService.publishDesignConfig(
        {
          ...DEFAULT_STOREFRONT_DESIGN_CONFIG,
          brandDirectory: {
            ...DEFAULT_STOREFRONT_DESIGN_CONFIG.brandDirectory,
            layout: "list",
            displayMode: "name_only",
          },
        },
        { note: `v2-${tag}` },
      );

      const historyState = await SettingsService.getDesignConfigState();
      const v1Entry = historyState.history.find((h) => h.note === `v1-${tag}`);
      expect(v1Entry).toBeTruthy();

      const rolledBack = await SettingsService.rollbackDesignConfig(v1Entry!.id);
      expect(rolledBack.brandDirectory.layout).toBe("grid");
      expect(rolledBack.brandDirectory.displayMode).toBe("logo_and_name");
    });
  },
);
