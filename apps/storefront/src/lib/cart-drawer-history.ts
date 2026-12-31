const cartDrawerKey = "muschioCartDrawer";

export function createCartDrawerHistory(
  getHistory: () => Pick<History, "state" | "pushState" | "back">,
  onOpenChange: (open: boolean) => void,
) {
  let closing = false;
  let afterClose: (() => void) | undefined;

  const isDrawerEntry = () => getHistory().state?.[cartDrawerKey] === true;
  const sync = () => onOpenChange(isDrawerEntry());

  function close(onClosed?: () => void) {
    if (closing) return;
    onOpenChange(false);
    if (!isDrawerEntry()) {
      onClosed?.();
      return;
    }

    closing = true;
    afterClose = onClosed;
    getHistory().back();
  }

  return {
    setOpen(open: boolean) {
      if (!open) {
        close();
        return;
      }
      if (closing) return;
      if (!isDrawerEntry()) {
        const history = getHistory();
        // Preserve the router's state and use the current URL for the drawer entry.
        history.pushState({ ...history.state, [cartDrawerKey]: true }, "");
      }
      onOpenChange(true);
    },
    close,
    sync,
    handlePopState() {
      closing = false;
      sync();
      const onClosed = afterClose;
      afterClose = undefined;
      // Let the router process the traversal before starting a new navigation.
      if (onClosed) setTimeout(onClosed, 0);
    },
  };
}
