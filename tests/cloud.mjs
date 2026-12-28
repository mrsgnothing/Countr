import assert from "node:assert/strict";
export async function cloudTest(p, url) {
  const account = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "guest@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const session = {
    user: account,
    access_token: "local-fixture",
    refresh_token: "local-fixture",
    token_type: "bearer",
    expires_in: 3600,
  };
  const saved = new Map(),
    calls = [];
  await p.context().route("https://*.supabase.co/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname,
      method = req.method();
    calls.push(path);
    let body = {};
    if (path.endsWith("/signup") || path.endsWith("/user")) body = account;
    else if (path.endsWith("/token")) body = session;
    else if (path.includes("/rest/v1/")) {
      if (method === "POST")
        saved.set(path, {
          ...req.postDataJSON(),
          created_at: new Date().toISOString(),
          id: "1",
        });
      else if (method === "DELETE") {
        saved.delete(path);
        body = { id: "1" };
      } else
        body = req.headers().accept?.includes("object")
          ? saved.get(path)
          : saved.has(path)
            ? [saved.get(path)]
            : [];
    }
    await route.fulfill({
      json: body,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
    });
  });
  await p.goto(url);
  const click = (s) => p.click(s),
    wait = (s) => p.waitForSelector(s);
  await click("#account");
  await click("#signup");
  await p.fill("#authEmail", account.email);
  await p.fill("#authPass", "local-only-example");
  await click("#submitAuth");
  await wait("text=Check your inbox");
  await click("#forgot");
  await click("#submitAuth");
  await wait("text=If this address");
  await click("#signup");
  await p.fill("#authPass", "local-only-example");
  await click("#submitAuth");
  await wait("#library");
  await click("#closeDash");
  await p.fill(".person-name", "Asha");
  await p.fill(".item-unit", "12.25");
  await click("#quickSave");
  for (const kind of ["bills", "groups"]) {
    await click("[data-view=" + kind + "]");
    await p.fill("#recordTitle", "Dinner");
    await click("#saveCloud");
    await wait(".savedRow");
    assert.equal(
      await p.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth,
      ),
      true,
    );
  }
  assert.deepEqual(Object.keys(saved.get("/rest/v1/countr_groups").payload), [
    "people",
  ]);
  await click("#closeDash");
  await p.fill(".item-unit", "45");
  await click("#account");
  await click(".savedRow button");
  await wait("#cloudEditing");
  assert.equal(await p.inputValue(".item-unit"), "12.25");
  await p.fill(".item-unit", "90");
  p.once("dialog", (d) => d.accept());
  await click("#backDraft");
  assert.equal(await p.inputValue(".item-unit"), "45");
  await click("#account");
  await click("[data-view=groups]");
  await click(".savedRow button");
  await wait("#cloudEditing");
  assert.equal(await p.inputValue(".item-unit"), "");
  assert.equal(await p.inputValue(".person-name"), "Asha");
  await click("#account");
  for (const kind of ["bills", "groups"]) {
    await click("[data-view=" + kind + "]");
    p.once("dialog", (d) => d.accept());
    await click(".savedRow button:last-child");
    await wait("text=Deleted.");
  }
  assert.equal(saved.size, 0);
  await click("[data-view=profile]");
  await p.fill("#displayName", "Asha");
  await click("#nameForm button");
  await wait("text=Display name saved.");
  await click("#changePassword");
  await p.fill("#authPass", "new-local-only-example");
  await click("#submitAuth");
  await wait("text=Password updated.");
  await click("#logout");
  await wait('#account:text("Log in")');
  assert.equal(await p.inputValue(".item-unit"), "45");
  await click("#account");
  await click("#forgot");
  await p.fill("#authEmail", account.email);
  await click("#submitAuth");
  await wait("text=If this address");
  await p.goto(url + "?code=local-test-code");
  await wait('#submitAuth:text("Set new password")');
  assert.equal(p.url(), url);
  for (const action of ["signup", "recover", "token", "user", "logout"])
    assert(calls.includes("/auth/v1/" + action), action);
  console.log(
    "PASS simulated email signup, recovery request, login, cloud bills and groups, draft isolation, delete, password update and logout",
  );
}
