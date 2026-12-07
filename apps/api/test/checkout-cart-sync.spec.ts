import { describe, expect, it, vi } from "vitest";
import { prepareCheckoutCart } from "../../storefront/src/lib/checkout-cart";

describe("storefront checkout cart sync", () => {
  it("reuses a cart only when all variants and quantities match", async () => {
    const api = {
      getCart: vi.fn().mockResolvedValue({
        id: "cart-1",
        items: [{ id: "item-1", variantId: "variant-1", quantity: 2 }],
      }),
      addToCart: vi.fn(),
      updateCartItem: vi.fn(),
    };

    await expect(
      prepareCheckoutCart([{ variantId: "variant-1", quantity: 2 }], api, "Sync failed"),
    ).resolves.toBe("cart-1");
    expect(api.addToCart).not.toHaveBeenCalled();
    expect(api.updateCartItem).not.toHaveBeenCalled();
  });

  it("updates changed quantities and adds missing variants without clearing the cart", async () => {
    const api = {
      getCart: vi.fn()
        .mockResolvedValueOnce({
          id: "cart-1",
          items: [{ id: "item-1", variantId: "variant-1", quantity: 1 }],
        })
        .mockResolvedValueOnce({
          id: "cart-1",
          items: [
            { id: "item-1", variantId: "variant-1", quantity: 2 },
            { id: "item-2", variantId: "variant-2", quantity: 1 },
          ],
        }),
      addToCart: vi.fn().mockResolvedValue(null),
      updateCartItem: vi.fn().mockResolvedValue(null),
    };

    await expect(
      prepareCheckoutCart(
        [{ variantId: "variant-1", quantity: 2 }, { variantId: "variant-2", quantity: 1 }],
        api,
        "Sync failed",
      ),
    ).resolves.toBe("cart-1");
    expect(api.updateCartItem).toHaveBeenCalledWith("item-1", 2);
    expect(api.addToCart).toHaveBeenCalledWith({ variantId: "variant-2", quantity: 1 });
  });

  it("surfaces an add failure before checkout instead of using an empty cart", async () => {
    const api = {
      getCart: vi.fn().mockResolvedValue({ id: "cart-1", items: [] }),
      addToCart: vi.fn().mockRejectedValue(new Error("Selected variant is unavailable")),
      updateCartItem: vi.fn(),
    };

    await expect(
      prepareCheckoutCart([{ variantId: "variant-1", quantity: 1 }], api, "Sync failed"),
    ).rejects.toThrow("Selected variant is unavailable");
    expect(api.getCart).toHaveBeenCalledTimes(1);
  });

  it("does not mutate the bag when its initial server read fails", async () => {
    const api = {
      getCart: vi.fn().mockResolvedValue(null),
      addToCart: vi.fn(),
      updateCartItem: vi.fn(),
    };

    await expect(
      prepareCheckoutCart([{ variantId: "variant-1", quantity: 1 }], api, "Sync failed"),
    ).rejects.toThrow("Sync failed");
    expect(api.addToCart).not.toHaveBeenCalled();
  });

  it("rejects a cart that changes during synchronization", async () => {
    const api = {
      getCart: vi.fn()
        .mockResolvedValueOnce({ id: "cart-1", items: [] })
        .mockResolvedValueOnce({ id: "cart-1", items: [] }),
      addToCart: vi.fn().mockResolvedValue(null),
      updateCartItem: vi.fn(),
    };

    await expect(
      prepareCheckoutCart([{ variantId: "variant-1", quantity: 1 }], api, "Sync failed"),
    ).rejects.toThrow("Sync failed");
  });
});
