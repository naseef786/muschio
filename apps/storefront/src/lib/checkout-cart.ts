type CheckoutItem = { variantId: string; quantity: number };
type ServerCart = {
  id: string;
  items: Array<{ id: string; variantId: string; quantity: number }>;
};

type CheckoutCartApi = {
  getCart(): Promise<ServerCart | null>;
  addToCart(input: CheckoutItem): Promise<unknown>;
  updateCartItem(itemId: string, quantity: number): Promise<unknown>;
};

export async function prepareCheckoutCart(
  items: CheckoutItem[],
  api: CheckoutCartApi,
  syncFailureMessage: string,
): Promise<string> {
  const serverCart = await api.getCart();
  if (!serverCart?.id) throw new Error(syncFailureMessage);
  const desiredItems = new Map(items.map((item) => [item.variantId, item.quantity]));
  const serverItems = serverCart.items;

  for (const item of serverItems) {
    const desiredQuantity = desiredItems.get(item.variantId);
    if (desiredQuantity === undefined) {
      await api.updateCartItem(item.id, 0);
    } else if (item.quantity !== desiredQuantity) {
      await api.updateCartItem(item.id, desiredQuantity);
    }
  }

  for (const item of items) {
    if (!serverItems.some((serverItem) => serverItem.variantId === item.variantId)) {
      await api.addToCart({ variantId: item.variantId, quantity: item.quantity });
    }
  }

  const verifiedCart = await api.getCart();
  if (
    !verifiedCart?.id ||
    verifiedCart.items.length !== items.length ||
    !items.every((item) =>
      verifiedCart.items.some(
        (serverItem) =>
          serverItem.variantId === item.variantId && serverItem.quantity === item.quantity,
      ),
    )
  ) {
    throw new Error(syncFailureMessage);
  }
  return verifiedCart.id;
}
