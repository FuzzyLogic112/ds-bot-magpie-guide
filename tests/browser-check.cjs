const { chromium } = require("playwright");
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const root = path.resolve(".");
const errors = [];
async function run() {
  const b = await chromium.launch({
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  async function page(
    f = "index.html",
    width = 860,
    initial = {},
    tz = "Asia/Shanghai",
  ) {
    let p = await b.newPage({
      viewport: { width, height: 800 },
      timezoneId: tz,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    // Serve only repository files. Block external scripts and network calls.
    await p.route("**/*", (route) => {
      let url = new URL(route.request().url());
      let file = path.resolve(root, "." + decodeURIComponent(url.pathname));
      if (
        url.hostname !== "localhost" ||
        !file.startsWith(root + path.sep) ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        return route.abort();
      return route.fulfill({ path: file });
    });
    await p.addInitScript((values) => {
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
    }, initial);
    await p.goto("http://localhost/" + f);
    return p;
  }
  try {
    for (let w of [390, 1280]) {
      let p = await page("index.html", w);
      for (let step of ["end", "top", "intro", "end"]) {
        await p.evaluate((step) => {
          window.scrollTo({
            top:
              step === "end"
                ? document.documentElement.scrollHeight
                : step === "top"
                  ? 0
                  : document.querySelector("#intro").getBoundingClientRect()
                      .top +
                    scrollY -
                    100,
            behavior: "instant",
          });
        }, step);
        await p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
            ),
        );
        let s = await p.evaluate(() => [
          scrollY,
          document.documentElement.scrollHeight - innerHeight,
          document.querySelector("#intro").getBoundingClientRect().top,
          document.querySelector(".seg a[aria-current=true]")?.hash,
        ]);
        console.log(w, step, s);
        if (step !== "top")
          assert.equal(s[3], step === "end" ? "#links" : "#intro");
        else assert.notEqual(s[3], "#links");
      }
      await p.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
