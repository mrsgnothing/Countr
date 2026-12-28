import { cloudTest } from "./cloud.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const files = {
  "/": "text/html",
  "/index.html": "text/html",
  "/cloud.js": "text/javascript",
  "/vendor/supabase.js": "text/javascript",
  "/app.js": "text/javascript",
  "/styles.css": "text/css",
  "/sw.js": "text/javascript",
  "/fonts/InterVariable-subset.woff2": "font/woff2",
};
const server = createServer((req, res) => {
  req.url = req.url.split("?")[0];
  if (!Object.hasOwn(files, req.url)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader("Content-Type", files[req.url]);
  res.end(readFileSync("." + (req.url === "/" ? "/index.html" : req.url)));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHANNEL || "chrome" });
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const p = await browser.newPage({
    viewport: { width: 375, height: 812 },
    locale: "en-US",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(4500);
  await p.goto(url);
  await p.fill(".item-unit", "10.01");
  await p.fill("#vat", "10");
  await p.fill("#service", "5");
  await p.fill("#tip", "10");
  await p.selectOption("#currency", "NPR");
  await p.locator(".paid").first().fill("12.51");
  assert.equal(await p.textContent("#total"), "NPR 12.51");
  assert.match(await p.textContent(".detail"), /Gets back NPR 6.25/);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await p.reload();
  assert.equal(await p.textContent("#total"), "NPR 12.51");
  p.once("dialog", (d) => d.dismiss());
  await p.click("#shareSplit");
  assert.equal(await p.inputValue("#shareLink"), "");
  p.once("dialog", (d) => d.accept());
  await p.click("#shareSplit");
  const link = await p.inputValue("#shareLink");
  assert(link.startsWith(url + "#split="));
  await p.fill(".item-unit", "20");
  await p.goto(link);
  await p.waitForSelector("#warning");
  assert.equal(await p.textContent("#total"), "NPR 12.51");
  assert(await p.isDisabled(".item-unit"));
  const legacy = {
    v: 1,
    people: ["Alice", "Bob"],
    items: [{ name: "Tea", price: "5.01", shares: [true, false] }],
    tip: "0",
  };
  const open = async (d) =>
    p.goto(url + "#split=" + encodeURIComponent(JSON.stringify(d)));
  await open(legacy);
  await p.waitForFunction(
    () => document.getElementById("total").textContent === "5.01",
  );
  assert.equal(await p.textContent("#results strong"), "5.01");
  await open({ ...legacy, people: ["A".repeat(81), "Bob"] });
  await p.waitForSelector(".calculator", { state: "hidden" });
  await p.goto(url + "#");
  await p.waitForSelector("#warning", { state: "hidden" });
  assert.equal(await p.textContent("#total"), "NPR 25.00");
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.context().setOffline(true);
  await p.reload();
  assert.equal(await p.textContent("#total"), "NPR 25.00");
  await p.context().setOffline(false);
  p.once("dialog", (d) => d.accept());
  await p.click("#resetBill");
  await p.reload();
  assert.equal(await p.inputValue(".item-unit"), "");

  for (const bad of [
    { ...legacy, people: Array(31).fill("A"), items: [] },
    { ...legacy, items: Array(101).fill(legacy.items[0]) },
    { ...legacy, people: ["x".repeat(33000)] },
  ]) {
    await open(bad);
    await p.waitForSelector(".calculator", { state: "hidden" });
    await p.goto(url + "#");
    await p.waitForSelector(".calculator");
  }
  await open({ ...legacy, items: Array(100).fill(legacy.items[0]) });
  await p.waitForFunction(
    () => document.getElementById("total").textContent === "501.00",
  );
  await open({
    ...legacy,
    people: Array(30).fill("A"),
    items: [{ ...legacy.items[0], shares: Array(30).fill(true) }],
  });
  await p.waitForFunction(
    () => document.querySelectorAll("#results strong").length === 30,
  );
  assert.equal(
    (await p.locator("#results strong").allTextContents()).reduce(
      (a, b) => a + Math.round(Number(b) * 100),
      0,
    ),
    501,
  );
  await cloudTest(p, url);
  assert.deepEqual(errors, []);
  console.log(
    "PASS totals, balances, mobile width, drafts, consent, shared navigation, legacy links, limits, offline reload, reset",
  );
} finally {
  await browser?.close();
  server.close();
}
