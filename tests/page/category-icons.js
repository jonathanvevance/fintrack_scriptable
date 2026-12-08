(async () => {
  const out = [];
  const ok = (name, cond, extra = "") => out.push(`${cond ? "PASS" : "FAIL"} ${name}${cond ? "" : " :: " + extra}`);
  const errors = [];
  window.addEventListener("error", (e) => errors.push(e.message));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const app = document.getElementById("app");
  const q = (s) => app.querySelector(s);
  const sent = [];
  const send = fintrack.send;
  fintrack.send = (m) => { sent.push(m); send(m); };
  const type = (field, value) => {
    const box = q(`[data-field="${field}"]`);
    box.value = value;
    box.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const labels = () => [...app.querySelectorAll(".emoji-label")].map((l) => l.textContent);
  const rowOf = (i) => [...app.querySelectorAll(".emojis")][i] ? [...[...app.querySelectorAll(".emojis")][i].querySelectorAll("button")].map((b) => b.dataset.value) : [];
  const selected = () => [...app.querySelectorAll('[data-act="pick-emoji"]')].filter((b) => b.getAttribute("style")).map((b) => b.dataset.value);
  try {
    q('[data-act="tab"][data-value="rules"]').click();
    q('[data-act="open-categories"]').click();
    q('[data-act="new-category"]').click();
    ok("new: no name row yet", labels().join() === "Used by your categories,Picked" || labels()[0] === "Used by your categories", labels().join());
    ok("new: used icons include Food", rowOf(0).includes("🍜"), rowOf(0).join(" "));
    ok("new: any emoji button", !!q('[data-act="any-emoji"]'));
    ok("new: no old 36 grid", app.querySelectorAll('[data-act="pick-emoji"]').length < 30, app.querySelectorAll('[data-act="pick-emoji"]').length);

    const nameBox = q('[data-field="nameInput"]');
    type("nameInput", "Pets");
    ok("typing keeps the name box", q('[data-field="nameInput"]') === nameBox);
    ok("for Pets row", labels()[0] === "For “Pets”" && rowOf(0).join("") === "🐾🐶🐱🦴🐟", labels().join() + " / " + rowOf(0).join(""));
    ok("head icon follows name", q(".ic.xl").textContent === "🐾", q(".ic.xl").textContent);
    ok("suggested is selected", selected().join() === "🐾", selected().join());
    ok("used row has no duplicates of for-row", !rowOf(1).some((e) => rowOf(0).includes(e)), rowOf(1).join(""));

    q('[data-act="pick-emoji"][data-value="🐶"]').click();
    ok("pick dog", q(".ic.xl").textContent === "🐶" && selected().join() === "🐶", q(".ic.xl").textContent + " " + selected().join());

    q('[data-act="any-emoji"]').click();
    ok("any emoji opens box", !!q('[data-field="emojiInput"]') && document.activeElement === q('[data-field="emojiInput"]'));
    type("emojiInput", "ab");
    ok("letters ignored", !!q('[data-field="emojiInput"]') && q(".ic.xl").textContent === "🐶");
    type("emojiInput", "ab🦜 x");
    ok("keyboard emoji picked", q(".ic.xl").textContent === "🦜" && !q('[data-field="emojiInput"]'), q(".ic.xl").textContent);
    ok("picked emoji shown first and selected", rowOf(0)[0] === "🦜" && selected().join() === "🦜", rowOf(0).join(""));

    q('[data-act="any-emoji"]').click();
    type("emojiInput", "🇮🇳");
    ok("flag is one emoji", q(".ic.xl").textContent === "🇮🇳", q(".ic.xl").textContent);
    q('[data-act="any-emoji"]').click();
    type("emojiInput", "👍🏽");
    ok("skin tone kept", q(".ic.xl").textContent === "👍🏽", q(".ic.xl").textContent);

    q('[data-act="save-category"]').click();
    await wait(400);
    const save = sent[sent.length - 1];
    ok("saved", save && save.categories && save.categories.Pets && save.categories.Pets.emoji === "👍🏽", JSON.stringify(save && save.categories && save.categories.Pets));
    const close = q('[data-act="close"]'); if (close) close.click();

    // Existing category: Food, with rules (this page broke when ruleCard changed).
    const food = [...app.querySelectorAll('[data-act="open-category"]')].find((b) => b.dataset.value === "Food");
    food.click();
    ok("food page draws with its rules", /Rules that set Food/i.test(app.innerText) && app.querySelectorAll('[data-act="edit-rule"]').length > 0, app.innerText.slice(0, 300).replace(/\n/g, " "));
    q('[data-act="toggle-look"]').click();
    ok("food: for Food row", labels()[0] === "For “Food”" && rowOf(0)[0] === "🍜", labels().join() + " / " + rowOf(0).join(""));
    const foodBefore = q(".colour-dot").style.background;
    ok("color is a single row with Shuffle, no swatches",
      !!q('[data-act="shuffle-colour"]') && !q('[data-act="pick-colour"]') && /Current color/.test(app.innerText),
      app.innerText.slice(0, 400));
    q('[data-act="shuffle-colour"]').click();
    const shuffled = q(".colour-dot").style.background;
    ok("shuffle picks a new color for the preview", shuffled !== foodBefore && q(".ic.xl").style.background === shuffled &&
      /Picked for you/.test(app.innerText) && /Kept far from your \d+ other colors/.test(app.innerText), `${foodBefore} -> ${shuffled}`);
    q('[data-act="shuffle-colour"]').click();
    ok("shuffle again offers another color", q(".colour-dot").style.background !== shuffled, q(".colour-dot").style.background);
    q('[data-act="toggle-count-spending"]').click();
    ok("category can be excluded from spending", /excluded from spending totals, dashboard categories and Insights/.test(app.innerText), app.innerText);
    ok("excluded category has no trend link", !q('[data-act="see-trend"]'));
    q('[data-act="save-category"]').click();
    await wait(300);
    const excluded = sent[sent.length - 1];
    const others = Object.entries(excluded.categories).filter(([n]) => n !== "Food").map(([, l]) => l.colour);
    ok("category color and exclusion are saved",
      /^#[0-9a-f]{6}$/.test(excluded.categories.Food.colour) && !others.includes(excluded.categories.Food.colour) &&
      excluded.categories.Food.countAsSpending === false,
      JSON.stringify(excluded.categories.Food));
    ok("new category got a color no other category uses",
      !Object.entries(save.categories).some(([n, l]) => n !== "Pets" && l.colour === save.categories.Pets.colour),
      save.categories.Pets.colour);

    // A category that was never saved: changing only Count as Spending must save (it used to throw).
    const close2 = q('[data-act="close"]'); if (close2) close2.click();
    ok("Groceries starts unsaved", !excluded.categories.Groceries, JSON.stringify(excluded.categories.Groceries));
    [...app.querySelectorAll('[data-act="open-category"]')].find((b) => b.dataset.value === "Groceries").click();
    q('[data-act="toggle-count-spending"]').click();
    const sentBeforeToggle = sent.length;
    q('[data-act="save-category"]').click();
    await wait(300);
    const toggled = sent.length > sentBeforeToggle && sent[sent.length - 1].categories && sent[sent.length - 1].categories.Groceries;
    ok("unsaved category saves Count as Spending with its current look",
      toggled && toggled.countAsSpending === false && /^#[0-9a-f]{6}$/.test(toggled.colour) && toggled.emoji === "🥦",
      JSON.stringify(toggled));
    ok("no JS errors after unsaved toggle", errors.length === 0, errors.join("; "));

    // Reassign All Colors: preview old -> new, nothing saved until Apply, then every category saved and distinct.
    const back1 = q('[data-act="close"]'); if (back1) back1.click();
    if (!q('[data-act="reassign-colours"]')) { q('[data-act="tab"][data-value="rules"]').click(); q('[data-act="open-categories"]').click(); }
    const listed = app.querySelectorAll('[data-act="open-category"]').length;
    const sentBefore = sent.length;
    q('[data-act="reassign-colours"]').click();
    ok("reassign shows a sheet with every category", !!q(".sheet") && q(".sheet").querySelectorAll(".reassign-pair").length === listed &&
      document.body.classList.contains("scroll-locked"), q(".sheet") && q(".sheet").innerText);
    ok("reassign saves nothing before Apply", sent.length === sentBefore);
    q('.sheet [data-act="close-sheet"]').click();
    ok("cancel closes the sheet", !q(".sheet") && sent.length === sentBefore);
    q('[data-act="reassign-colours"]').click();
    q('[data-act="apply-colours"]').click();
    await wait(300);
    const applied = sent[sent.length - 1].categories;
    const appliedColours = Object.values(applied).map((l) => l.colour);
    ok("apply saves a distinct color for every category", Object.keys(applied).length >= listed &&
      new Set(appliedColours).size === appliedColours.length && appliedColours.every((c) => /^#[0-9a-f]{6}$/.test(c)),
      JSON.stringify(applied));
    ok("apply keeps icons and spending settings", applied.Food.countAsSpending === false && applied.Groceries.countAsSpending === false &&
      applied.Pets.emoji === "👍🏽", JSON.stringify(applied.Food));
    ok("apply confirms with undo and closes the sheet", /Colors reassigned/.test(app.innerText) && /Undo/.test(app.innerText) && !q(".sheet"), app.innerText.slice(0, 300));
    ok("no JS errors", errors.length === 0, errors.join("; "));
  } catch (e) {
    out.push("FAIL exception " + e.message + " " + (e.stack || "").split("\n")[1]);
  }
  document.body.setAttribute("data-result", out.join(" | "));
})();
