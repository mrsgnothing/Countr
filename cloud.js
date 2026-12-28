"use strict";
(() => {
  if (!window.supabase || location.protocol === "file:") return;
  const home = "https://mrsgnothing.github.io/Countr/";
  const callback = new URLSearchParams(location.search).has("code");
  const db = window.supabase.createClient(
    "https://amnuwuhbkvljprrtkxdr.supabase.co",
    "sb_publishable_QOmRnHMyUlTcUUjB7oVuKA_c9noV3fI",
    { auth: { flowType: "pkce", storageKey: "countr-auth-v1" } },
  );
  const dialog = $("dashboard");
  const titles = {
    login: "Log in",
    register: "Create account",
    forgot: "Reset password",
    change: "Set new password",
    bills: "My bills",
    groups: "My groups",
    profile: "My account",
  };
  let user = null,
    mode = "",
    revision = 0,
    rows = [],
    busy = false,
    recovery = false;
  const note = (s) => ($("feedback").textContent = s);
  function show(view) {
    mode = view;
    revision++;
    rows = [];
    $("records").replaceChildren();
    $("recordTitle").value = "";
    $("authPass").value = "";
    note("");
    const library = view === "bills" || view === "groups";
    const auth = !library && view !== "profile";
    $("dashTitle").textContent = titles[view];
    $("identity").textContent =
      user?.email || "Sign in to save bills and groups across devices.";
    $("sections").hidden = !user;
    for (const btn of $("sections").children)
      btn.setAttribute("aria-pressed", btn.dataset.view === view);
    $("library").hidden = !library;
    $("profile").hidden = view !== "profile";
    $("displayName").value =
      view === "profile" ? user?.user_metadata?.display_name || "" : "";
    if (view === "register" || view === "change")
      note("Use at least eight characters.");
    $("authForm").hidden = !auth;
    $("authLinks").hidden = !!user;
    $("emailLabel").hidden = $("authEmail").disabled = view === "change";
    $("passLabel").hidden = $("authPass").disabled = view === "forgot";
    $("authPass").autocomplete =
      view === "login" ? "current-password" : "new-password";
    $("authPass").minLength = view === "login" ? 1 : 8;
    $("signup").textContent =
      view === "login" ? "Create account" : "Back to login";
    $("forgot").hidden = view !== "login";
    $("submitAuth").textContent =
      view === "forgot" ? "Send reset email" : titles[view];
    if (!dialog.open) dialog.showModal();
    if (library) {
      const group = view === "groups";
      $("saveForm").hidden = shared;
      $("titleLabel").textContent = group ? "Group name" : "Bill name";
      $("saveCloud").textContent = group
        ? "Save current people"
        : "Save a new copy";
      $("saveHint").textContent = shared
        ? "Return to your own bill to save or open a copy."
        : group
          ? "Save just the names from this bill. Open a group to start a fresh bill."
          : "Save a snapshot of the current bill. Edits stay on this device until you save again.";
      list();
    }
  }
  function checked(result) {
    if (result.error) throw result.error;
    return result.data;
  }
  function message(e) {
    if (!navigator.onLine) return "Offline. Reconnect to use your account.";
    if (e.code === "invalid_credentials")
      return "Check your email and password.";
    if (e.code === "email_not_confirmed")
      return "Confirm your email before logging in.";
    if (e.code === "email_address_not_authorized")
      return "Email delivery is restricted until the site owner configures a mail provider.";
    if (e.status === 429)
      return "Too many requests. Please wait before trying again.";
    if (e.code === "weak_password")
      return "Use a stronger password with at least eight characters.";
    return "Could not complete this action. Check your connection and try again.";
  }
  async function action(fn) {
    if (busy) return;
    busy = true;
    const rev = revision;
    dialog.setAttribute("aria-busy", "true");
    note("Working…");
    try {
      await fn();
    } catch (e) {
      if (rev === revision) note(message(e));
    } finally {
      busy = false;
      dialog.removeAttribute("aria-busy");
    }
  }
  $("authForm").onsubmit = (e) => {
    e.preventDefault();
    const email = $("authEmail").value.trim(),
      password = $("authPass").value;
    $("authPass").value = "";
    action(async () => {
      switch (mode) {
        case "login":
          checked(await db.auth.signInWithPassword({ email, password }));
          break;
        case "register": {
          const data = checked(
            await db.auth.signUp({
              email,
              password,
              options: { emailRedirectTo: home },
            }),
          );
          if (!data.session) {
            show("login");
            note(
              "Check your inbox. Open the confirmation link in this browser, then log in.",
            );
          }
          break;
        }
        case "forgot":
          checked(
            await db.auth.resetPasswordForEmail(email, { redirectTo: home }),
          );
          note(
            "If this address is registered, open the reset link in this browser.",
          );
          break;
        case "change":
          checked(await db.auth.updateUser({ password }));
          recovery = false;
          show("profile");
          note("Password updated.");
      }
    });
  };
  $("nameForm").onsubmit = (e) => {
    e.preventDefault();
    const display_name = $("displayName").value.trim();
    action(async () => {
      checked(await db.auth.updateUser({ data: { display_name } }));
      note("Display name saved.");
    });
  };
  $("logout").onclick = () =>
    action(async () => {
      checked(await db.auth.signOut({ scope: "local" }));
      dialog.close();
    });
  $("signup").onclick = () => show(mode === "login" ? "register" : "login");
  $("forgot").onclick = () => show("forgot");
  $("changePassword").onclick = () => show("change");
  $("closeDash").onclick = $("guest").onclick = () => dialog.close();
  dialog.onclose = () => {
    revision++;
    $("authForm").reset();
    $("records").replaceChildren();
    rows = [];
  };
  for (const btn of $("sections").children)
    btn.onclick = () => show(btn.dataset.view);
  $("backDraft").onclick = () => {
    if (confirm("Leave this copy? Unsaved edits will be lost.")) loadBill();
  };
  $("account").onclick = $("quickSave").onclick = () =>
    show(user ? (recovery ? "change" : "bills") : "login");
  function navigation() {
    $("quickSave").hidden = shared;
    if (dialog.open) dialog.close();
  }
  window.addEventListener("hashchange", navigation);
  navigation();
  function table() {
    return db.from(mode === "groups" ? "countr_groups" : "countr_bills");
  }
  function display(record) {
    const row = document.createElement("div"),
      label = document.createElement("span"),
      date = document.createElement("small");
    row.className = "savedRow";
    label.textContent = record.title;
    date.textContent = new Date(record.created_at).toLocaleDateString();
    label.append(date);
    row.append(label);
    const open = document.createElement("button"),
      del = document.createElement("button");
    open.className = del.className = "add";
    open.textContent = "Open";
    open.disabled = shared;
    del.textContent = "Delete";
    open.onclick = () =>
      action(async () => {
        const rev = revision,
          group = mode === "groups";
        const { payload } = checked(
          await table()
            .select("payload")
            .eq("id", record.id)
            .eq("owner_id", user.id)
            .single(),
        );
        if (rev !== revision || shared) return;
        if (
          group &&
          (!Array.isArray(payload?.people) || payload.people.length > 30)
        )
          throw Error();
        const copy = group
          ? {
              v: 2,
              people: payload.people,
              paid: payload.people.map(() => ""),
              items: [],
              currency: "",
              tip: "0",
              vat: "0",
              service: "0",
            }
          : payload;
        if (!valid(copy) || JSON.stringify(copy).length > 100000) {
          note("This saved copy is incompatible with this version of Countr.");
          return;
        }
        if (
          cloudCopy &&
          !confirm(
            "Replace your current working copy and discard unsaved edits?",
          )
        ) {
          note("");
          return;
        }
        loadBill(false, copy);
        if (group) {
          addItem();
          sync();
          calculate();
        }
        $("workingTitle").textContent = record.title + " · Working copy";
        dialog.close();
        $("cloudEditing").scrollIntoView();
      });
    del.onclick = () => {
      if (
        !confirm("Permanently delete “" + record.title + "” from your account?")
      )
        return;
      action(async () => {
        const rev = revision;
        checked(
          await table()
            .delete()
            .eq("id", record.id)
            .eq("owner_id", user.id)
            .select("id")
            .single(),
        );
        if (rev === revision) await list(false, "Deleted.");
      });
    };
    row.append(open, del);
    $("records").append(row);
  }
  async function list(append = false, success = "") {
    const rev = ++revision;
    $("more").hidden = true;
    if (!append) {
      rows = [];
      $("records").replaceChildren();
    }
    note("Loading…");
    try {
      const data = checked(
        await table()
          .select("id,title,created_at")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false })
          .order("id")
          .range(rows.length, rows.length + 20),
      );
      if (rev !== revision) return;
      $("more").hidden = data.length <= 20;
      for (const row of data.slice(0, 20)) {
        rows.push(row);
        display(row);
      }
      note(success || (rows.length ? "" : "No saved " + mode + " yet."));
    } catch (e) {
      if (rev === revision) note(success + " " + message(e));
    }
  }
  $("refresh").onclick = () => list();
  $("more").onclick = () => list(true);
  $("saveForm").onsubmit = (e) => {
    e.preventDefault();
    if (shared || !user) return;
    const title = $("recordTitle").value.trim();
    if (!title) {
      note("Enter a name first.");
      return;
    }
    const group = mode === "groups";
    if (!group && !calculate()) {
      note("Finish the bill before saving.");
      return;
    }
    const data = snapshot();
    if (!valid(data)) {
      note("Check the names and amounts before saving.");
      return;
    }
    const payload = group ? { people: data.people } : data;
    action(async () => {
      const rev = revision;
      checked(await table().insert({ title, payload }));
      if (rev === revision) {
        $("recordTitle").value = "";
        await list(false, "Saved to your account.");
      }
    });
  };
  let initial = true;
  db.auth.onAuthStateChange((event, session) => {
    const previous = user?.id;
    user = session?.user ?? null;
    $("account").hidden = false;
    $("account").textContent = user ? "My account" : "Log in";
    if (previous && previous !== user?.id) {
      recovery = false;
      dialog.close();
      $("identity").textContent = "";
      $("displayName").value = "";
      if (cloudCopy) loadBill();
      $("workingTitle").textContent = "";
    }
    if (event === "PASSWORD_RECOVERY") recovery = true;
    if (initial && event === "INITIAL_SESSION") {
      initial = false;
      if (callback || location.hash.startsWith("#error=")) {
        history.replaceState(null, "", location.pathname);
        show(user ? (recovery ? "change" : "profile") : "login");
        note(
          user
            ? "Signed in. You can change your password here."
            : "This link could not be verified. Try again in the browser that requested it.",
        );
      }
    }
    if (event === "PASSWORD_RECOVERY") show("change");
    else if (
      event === "SIGNED_IN" &&
      user &&
      dialog.open &&
      ["login", "register"].includes(mode)
    )
      setTimeout(() => {
        if (user && dialog.open && !recovery) show("bills");
      }, 0);
  });
})();
