"use strict";
const personHTML =
  '<input class="person-name" aria-label="Person name"><input class="paid" aria-label="Already paid" type="number" min="0" step="0.01" placeholder="Paid"><button type="button" class="remove" aria-label="Remove person">×</button>';
const itemHTML =
  '<div class="item-head"><input class="item-name" placeholder="Item name" aria-label="Item name"><label class="item-qty-label">Qty<input class="item-qty" type="number" min="1" max="10000" step="1" value="1" aria-label="Quantity"></label><label class="item-price-label">Unit price<input class="item-unit" type="number" min="0" step="0.01" placeholder="Price" aria-label="Unit price"><input class="item-price" type="hidden"></label><button type="button" class="remove" aria-label="Remove item">×</button></div><p class="hint line-total">Line total: —</p><p class="hint">Shared by</p><div class="checks"></div>';
const $ = (id) => document.getElementById(id);
const people = () => [...document.querySelectorAll(".person-row")];
const items = () => [...document.querySelectorAll(".item")];
function sync() {
  items().forEach((card) => {
    const box = card.querySelector(".checks");
    const old = new Map(
      [...box.querySelectorAll("input")].map((c) => [c.dataset.id, c.checked]),
    );
    box.replaceChildren();
    people().forEach((row) => {
      const id = row.dataset.id;
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.dataset.id = id;
      check.checked = old.has(id) ? old.get(id) : true;
      const name = document.createElement("span");
      name.textContent =
        row.querySelector("input").value.trim() || "Person " + id;
      label.append(check, name);
      box.append(label);
    });
  });
}
const panel = document.querySelector(".form-panel");
const rates = ["vat", "service", "tip"];
const key = "countr-draft-v1";
const MAX_LINK = 32768;
let nextId = 0,
  shared = false;
const nameOK = (s) =>
  typeof s === "string" && s.length <= 80 && !/[\r\n]/.test(s);
const numeric = (s) =>
  typeof s === "string" &&
  s.length <= 20 &&
  (s === "" || /^(?:\d+|\d*\.\d+)$/.test(s));
const currencies = Array.from($("currency").options, (o) => o.value);
function valid(d) {
  return (
    d &&
    [1, 2].includes(d.v) &&
    Array.isArray(d.people) &&
    d.people.length >= 1 &&
    d.people.length <= 30 &&
    d.people.every(nameOK) &&
    Array.isArray(d.items) &&
    d.items.length <= 100 &&
    d.items.every(
      (i) =>
        i &&
        nameOK(i.name) &&
        numeric(i.price) &&
        (i.unit === undefined ? d.v === 1 : numeric(i.unit)) &&
        (i.qty === undefined ? d.v === 1 : numeric(i.qty)) &&
        Array.isArray(i.shares) &&
        i.shares.length === d.people.length &&
        i.shares.every((b) => typeof b === "boolean"),
    ) &&
    numeric(d.tip) &&
    (d.v === 1 ||
      (currencies.includes(d.currency) &&
        numeric(d.service) &&
        numeric(d.vat) &&
        Array.isArray(d.paid) &&
        d.paid.length === d.people.length &&
        d.paid.every(numeric)))
  );
}
function snapshot() {
  return {
    v: 2,
    people: people().map((r) => r.querySelector("input").value),
    paid: people().map((r) => r.querySelector(".paid").value),
    items: items().map((r) => ({
      name: r.querySelector(".item-name").value,
      unit: r.querySelector(".item-unit").value,
      qty: r.querySelector(".item-qty").value,
      price: r.querySelector(".item-price").value,
      shares: Array.from(r.querySelectorAll(".checks input"), (c) => c.checked),
    })),
    currency: $("currency").value,
    tip: $("tip").value,
    service: $("service").value,
    vat: $("vat").value,
  };
}
function addPerson(name, paid = "") {
  const row = document.createElement("div");
  row.className = "person-row";
  row.dataset.id = ++nextId;
  row.innerHTML = personHTML;
  const input = row.querySelector("input");
  input.maxLength = 80;
  input.value = name ?? "Person " + nextId;
  row.querySelector(".paid").value = paid;
  $("peopleList").append(row);
}
function addItem(i = {}) {
  const card = document.createElement("div");
  card.className = "item";
  card.innerHTML = itemHTML;
  card.querySelector(".item-name").maxLength = 80;
  card.querySelector(".item-name").value = i.name ?? "";
  card.querySelector(".item-unit").value = i.unit ?? i.price ?? "";
  card.querySelector(".item-qty").value =
    i.unit === undefined ? "1" : (i.qty ?? "1");
  $("items").append(card);
}
function allocate(amount, weights, total) {
  if (!total) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const shares = exact.map(Math.floor);
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => exact[b] - shares[b] - (exact[a] - shares[a]));
  const extra = amount - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < extra; i++) shares[order[i]]++;
  return shares;
}
function cents(input, max = 1000000) {
  return !input.validity.badInput &&
    (!input.value ||
      (/^(?:\d+|\d*\.\d{1,2})$/.test(input.value) &&
        Number(input.value) <= max))
    ? Math.round(Number(input.value) * 100)
    : null;
}
function calculate() {
  const rows = people(),
    cards = items();
  $("addPerson").disabled = shared || rows.length >= 30;
  $("addItem").disabled = shared || cards.length >= 100;
  $("addPerson").textContent =
    rows.length >= 30 ? "30 person limit" : "+ Add person";
  $("addItem").textContent =
    cards.length >= 100 ? "100 item limit" : "+ Add item";
  const currency = $("currency").value;
  const fmt = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const money = (n) => (currency ? currency + " " : "") + fmt.format(n / 100);
  const sums = rows.map(() => 0),
    parts = rows.map(() => []);
  let subtotal = 0,
    count = 0,
    error = "";
  $("results").replaceChildren();
  for (const id of ["subtotal", "total", ...rates.map((r) => r + "Amount")])
    $(id).textContent = "—";
  cards.forEach((card, index) => {
    const unit = card.querySelector(".item-unit"),
      qty = card.querySelector(".item-qty"),
      field = card.querySelector(".item-price"),
      note = card.querySelector(".line-total");
    const raw = card.querySelector(".item-name").value.trim(),
      label = raw || "Item " + (index + 1);
    const n = cents(unit),
      q = Number(qty.value);
    field.value = "";
    note.textContent = "Line total: —";
    note.classList.remove("bad");
    if (!raw && !unit.value && !unit.validity.badInput && qty.value === "1")
      return;
    const ids = Array.from(card.querySelectorAll(".checks input"), (c, i) =>
      c.checked ? i : -1,
    ).filter((i) => i >= 0);
    const problem =
      !Number.isInteger(q) || q < 1 || q > 10000
        ? "Enter a quantity from 1 to 10,000 in whole units."
        : n === null || !unit.value
          ? "Enter a nonnegative price with up to two decimals."
          : n * q > 1e8
            ? "Line total exceeds 1,000,000."
            : !ids.length
              ? "Choose who shared this item."
              : "";
    if (problem) {
      note.textContent = problem;
      note.classList.add("bad");
      error ||= label + " — " + problem;
      return;
    }
    const line = n * q;
    field.value = (line / 100).toFixed(2);
    note.textContent = "Line total: " + money(line);
    subtotal += line;
    count++;
    ids.forEach((id, j) => {
      const amount =
        Math.floor(line / ids.length) + Number(j < line % ids.length);
      sums[id] += amount;
      parts[id].push(label + " " + money(amount));
    });
  });
  const percentages = rates.map((id) => cents($(id), 100));
  const paid = rows.map((r) => cents(r.querySelector(".paid")));
  error ||= !count
    ? "Add an item and its price to get started."
    : subtotal > 1e8
      ? "Subtotal exceeds 1,000,000."
      : percentages.includes(null)
        ? "Use percentages from 0 to 100 with up to two decimals."
        : paid.includes(null)
          ? "Enter payments from 0 to 1,000,000 with up to two decimals."
          : "";
  $("shareSplit").disabled = shared || !!error;
  if (error) {
    $("status").textContent = error;
    return false;
  }
  let total = subtotal;
  const charges = percentages.map((p, i) => {
    const amount = Math.round((subtotal * p) / 10000);
    $(rates[i] + "Amount").textContent = money(amount);
    total += amount;
    return allocate(amount, sums, subtotal);
  });
  rows.forEach((person, i) => {
    const row = document.createElement("div"),
      name = document.createElement("span"),
      amount = document.createElement("strong"),
      detail = document.createElement("div");
    row.className = "row";
    detail.className = "detail";
    name.textContent =
      person.querySelector("input").value.trim() ||
      "Person " + person.dataset.id;
    let due = sums[i];
    charges.forEach((a, j) => {
      due += a[i];
      if (a[i]) parts[i].push(["VAT", "Service", "Tip"][j] + " " + money(a[i]));
    });
    amount.textContent = money(due);
    row.append(name, amount);
    if (paid.some(Boolean)) {
      const balance = due - paid[i];
      parts[i].push(
        "Paid " + money(paid[i]),
        balance === 0
          ? "Settled"
          : (balance > 0 ? "Owes " : "Gets back ") + money(Math.abs(balance)),
      );
    }
    detail.textContent = parts[i].join(" · ") || "No items";
    $("results").append(row, detail);
  });
  $("subtotal").textContent = money(subtotal);
  $("total").textContent = money(total);
  const remaining = total - paid.reduce((a, b) => a + b, 0);
  $("status").textContent = paid.some(Boolean)
    ? remaining === 0
      ? "Bill fully funded."
      : (remaining > 0 ? "Still unpaid: " : "Overpaid: ") +
        money(Math.abs(remaining))
    : "Each amount includes proportional charges.";
  return true;
}
const storageMessage = $("storage").textContent;
function clearLink() {
  $("shareLink").hidden = true;
  $("shareLink").value = "";
  $("shareNote").textContent = "";
}
let cloudCopy = false;
function loadBill(reset = false, copy = null) {
  cloudCopy = Boolean(copy);
  $("cloudEditing").hidden = !cloudCopy;
  let d = null;
  shared = location.hash.startsWith("#split=");
  $("storage").textContent = storageMessage;
  try {
    const raw = shared
      ? location.href.length <= MAX_LINK
        ? decodeURIComponent(location.hash.slice(7))
        : ""
      : copy
        ? JSON.stringify(copy)
        : reset
          ? null
          : localStorage.getItem(key);
    if (raw !== null) {
      if (raw.length > 100000) throw Error();
      d = JSON.parse(raw);
      if (!valid(d)) throw Error();
    }
  } catch {
    d = null;
    $("storage").textContent =
      "Could not load your draft. Editing may replace it.";
  }
  if (cloudCopy)
    $("storage").textContent =
      "Editing a copy. Save to cloud before leaving. Your local draft is unchanged.";
  clearLink();
  $("warning").hidden = !shared;
  $("message").textContent = d
    ? "View only. Anyone can change a copy of this link. Verify the bill and sender before paying."
    : "This link is invalid or too large. Ask for a new link.";
  document.querySelector(".calculator").hidden = shared && !d;
  for (const id of ["sharing", "resetBill", "storage", "addPerson", "addItem"])
    $(id).hidden = shared;
  $("peopleList").replaceChildren();
  $("items").replaceChildren();
  nextId = 0;
  const modern = d?.v === 2;
  $("currency").value = modern ? d.currency : "";
  for (const id of rates)
    $(id).value = modern || id === "tip" ? (d?.[id] ?? "0") : "0";
  if (d) {
    d.people.forEach((name, i) => addPerson(name, modern ? d.paid[i] : ""));
    d.items.forEach(addItem);
  } else {
    addPerson();
    addPerson();
    addItem();
  }
  sync();
  if (d)
    items().forEach((r, i) =>
      r
        .querySelectorAll(".checks input")
        .forEach((c, j) => (c.checked = d.items[i].shares[j])),
    );
  panel
    .querySelectorAll("input,button,select")
    .forEach((el) => (el.disabled = shared));
  panel.querySelectorAll(".remove").forEach((el) => (el.hidden = shared));
  calculate();
}
function edit() {
  if (shared) return;
  clearLink();
  calculate();
  if (cloudCopy) return;
  try {
    const data = snapshot();
    if (!valid(data)) throw Error();
    localStorage.setItem(key, JSON.stringify(data));
    $("storage").textContent = storageMessage;
  } catch {
    $("storage").textContent = "Changes could not be saved on this device.";
  }
}
panel.addEventListener("input", (e) => {
  if (e.target.matches(".person-name")) sync();
  edit();
});
panel.addEventListener("click", (e) => {
  if (shared) return;
  if (e.target.id === "addPerson" && people().length < 30) addPerson();
  else if (e.target.id === "addItem" && items().length < 100) addItem();
  else if (e.target.matches(".remove")) {
    const row = e.target.closest(".person-row,.item");
    if (row.matches(".person-row") && people().length === 1) return;
    row.remove();
  } else return;
  sync();
  edit();
});
$("resetBill").onclick = () => {
  if (cloudCopy) {
    if (confirm("Discard this working copy and return to your local draft?"))
      loadBill();
    return;
  }
  if (shared || !confirm("Clear this bill and its saved draft?")) return;
  loadBill(true);
  try {
    localStorage.removeItem(key);
  } catch {
    $("storage").textContent =
      "Could not erase local storage. Clear site data in your browser.";
  }
};
$("shareSplit").onclick = async () => {
  if (shared || !calculate()) return;
  const data = snapshot(),
    link = $("shareLink"),
    note = $("shareNote");
  const url = new URL(location.href);
  url.search = "";
  url.hash = "split=" + encodeURIComponent(JSON.stringify(data));
  if (!valid(data) || url.href.length > MAX_LINK) {
    note.textContent =
      "This bill is too large or has unsupported numbers. Shorten names, reduce items or use plain decimal numbers.";
    return;
  }
  if (
    !confirm(
      "Anyone with this link can read names, amounts and payments, or edit a copy. It may remain in history and cannot be revoked. Create link?",
    )
  )
    return;
  link.value = url.href;
  link.hidden = false;
  try {
    await navigator.clipboard.writeText(url.href);
    if (link.value === url.href)
      note.textContent = "Link copied. Create a new link after edits.";
  } catch {
    if (link.value !== url.href) return;
    link.select();
    note.textContent = "Copy the selected link. Create a new link after edits.";
  }
};
window.addEventListener("hashchange", () => {
  if (shared || location.hash.startsWith("#split=")) loadBill();
});
loadBill();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => console.warn("Offline mode unavailable"));
}
