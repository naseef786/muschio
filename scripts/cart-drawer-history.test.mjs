import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../apps/storefront/src/lib/cart-drawer-history.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { createCartDrawerHistory } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

function setup() {
  const page = "/ar/shop?brandType=NICHE";
  const routerState = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: ["shop"] };
  const entries = [{ url: "/ar/about", state: {} }, { url: page, state: routerState }];
  let index = 1;
  let open = false;
  const history = {
    get state() { return entries[index].state; },
    get url() { return entries[index].url; },
    backCalls: 0,
    back() { this.backCalls += 1; },
    pushState(state, _title, url = this.url) {
      entries.splice(index + 1, entries.length, { url, state });
      index += 1;
    },
  };
  const drawer = createCartDrawerHistory(() => history, (value) => { open = value; });
  return {
    drawer, history, page, routerState,
    get open() { return open; },
    traverse(delta) {
      index += delta;
      drawer.handlePopState();
    },
  };
}

test("Back dismisses a single drawer entry and Forward restores it", () => {
  const browser = setup();
  browser.drawer.setOpen(true);
  browser.drawer.setOpen(true);
  assert.equal(browser.open, true);
  assert.equal(browser.history.url, browser.page);
  assert.deepEqual(browser.history.state.__PRIVATE_NEXTJS_INTERNALS_TREE, browser.routerState.__PRIVATE_NEXTJS_INTERNALS_TREE);

  browser.traverse(-1);
  assert.equal(browser.open, false);
  assert.equal(browser.history.url, browser.page);
  assert.equal(browser.history.backCalls, 0);

  browser.traverse(1);
  assert.equal(browser.open, true);
});

test("repeated dismissals traverse Back only once", () => {
  const browser = setup();
  browser.drawer.setOpen(false);
  assert.equal(browser.history.backCalls, 0);
  browser.drawer.setOpen(true);
  browser.drawer.setOpen(false);
  browser.drawer.setOpen(false);
  assert.equal(browser.open, false);
  assert.equal(browser.history.backCalls, 1);
  browser.traverse(-1);
  assert.equal(browser.history.url, browser.page);
  assert.equal(browser.open, false);
});

test("navigation from the bag removes its entry before opening the destination", async () => {
  const browser = setup();
  browser.drawer.setOpen(true);
  const navigated = new Promise((resolve) => {
    browser.drawer.close(() => {
      browser.history.pushState({}, "", "/ar/checkout");
      resolve();
    });
  });
  assert.equal(browser.history.url, browser.page);
  assert.equal(browser.history.backCalls, 1);
  browser.traverse(-1);
  await navigated;
  assert.equal(browser.history.url, "/ar/checkout");
  browser.traverse(-1);
  assert.equal(browser.history.url, browser.page);
  assert.equal(browser.open, false);
  browser.traverse(-1);
  assert.equal(browser.history.url, "/ar/about");
});
