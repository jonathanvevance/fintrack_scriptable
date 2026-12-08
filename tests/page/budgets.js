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
  const click = (act, value) => {
    const el = [...app.querySelectorAll(`[data-act="${act}"]`)].find((b) => value === undefined || b.dataset.value === value);
    if (!el) throw new Error(`no ${act} ${value || ""}`);
    el.click();
  };
  const closeDialog = () => { const c = q('.alert [data-act="close"]'); if (c) c.click(); };
  const rupees = (text) => Number(String(text).replace(/[^0-9.]/g, ""));
  const lastCategories = () => sent[sent.length - 1].categories;
  const home = () => { while (q('.nav [data-act="back"]')) q('.nav [data-act="back"]').click(); };
  const openCategory = (name) => {
    home();
    click("tab", "rules");
    click("open-categories");
    click("open-category", name);
  };
  const row = (filter) => q(`[data-act="open-list"][data-filter="${filter}"]`);
  const budgetRow = (name) => [...app.querySelectorAll('[data-act="open-category"]')].find((b) => b.dataset.value === name);
  try {
    ok("spending: Budgets link beside Categories", !!q('.sh.with-link [data-act="open-budgets"]'));
    ok("spending: no budget bars before any budget", !q(".budget-bar"));
    click("open-budgets");
    ok("budgets page: empty before any budget", /No budgets yet/.test(app.innerText) && /January to December 2026 · so far/.test(app.innerText), app.innerText.slice(0, 200));
    click("back");

    // A monthly budget set in Oct covers Oct-Dec.
    openCategory("Food");
    ok("category: Set Budget when there is none", /Set Budget/.test(q('[data-act="edit-budget"]').innerText));
    click("edit-budget");
    ok("editor: starts per month", q('[data-act="budget-per"][data-value="month"]').classList.contains("on"));
    const amountBox = q('[data-field="amountInput"]');
    type("amountInput", "5,000");
    const preview = () => q("#budget-preview").innerText;
    ok("editor: monthly in Oct is 3 months", /₹15,000/.test(preview()) && /3 months \(Oct–Dec\)/.test(preview()) && /from Oct counts/.test(preview()) && /From 2027: ₹60,000 a year/.test(preview()), preview());
    ok("editor: typing keeps the amount box", q('[data-field="amountInput"]') === amountBox);
    click("budget-per", "year");
    ok("editor: per year covers the whole year", /₹5,000/.test(preview()) && /For Jan–Dec/.test(preview()) && /all of 2026's Food spending counts/.test(preview()), preview());
    click("budget-per", "month");
    ok("editor: no Remove for a new budget", !q('[data-act="remove-budget"]'));
    click("save-budget");
    await wait(300);
    const food = lastCategories().Food;
    ok("save: monthly entry from Oct, with a look for the unsaved category",
      JSON.stringify(food.budgets) === JSON.stringify({ 2026: { per: "month", paise: 500000, from: 10 } }) && /^#[0-9a-f]{6}$/.test(food.colour) && food.emoji === "🍜",
      JSON.stringify(food));
    ok("save: confirms the yearly amount with Undo", /Budget saved/.test(app.innerText) && /Food: ₹15,000 for 2026/.test(app.innerText) && /Undo/.test(app.innerText), app.innerText.slice(0, 300));
    closeDialog();
    ok("category: shows the entry and the yearly amount", /₹5,000 a month from Oct/.test(app.innerText) && /₹15,000 for 2026/.test(app.innerText), app.innerText.slice(0, 600));
    ok("category: status counts since Oct", /Spent since Oct/.test(app.innerText) && !!q(".budget-status .budget-bar"), app.innerText.slice(0, 600));

    // A yearly budget counts all of the year, so Groceries is over.
    click("back");
    click("open-category", "Groceries");
    click("edit-budget");
    click("budget-per", "year");
    type("amountInput", "8000");
    click("save-budget");
    await wait(300);
    ok("save: yearly entry from Jan", JSON.stringify(lastCategories().Groceries.budgets) === JSON.stringify({ 2026: { per: "year", paise: 800000, from: 1 } }),
      JSON.stringify(lastCategories().Groceries));
    closeDialog();
    ok("category: over budget reads red", !!q(".budget-left.over") && /over/.test(q(".budget-left.over").innerText), app.innerText.slice(0, 600));

    // Spending tab: budgeted rows lead with the year; others are unchanged.
    home();
    click("tab", "spending");
    const foodRow = row("Food");
    ok("spending: Food row has a bar and what's left", !!foodRow.querySelector(".budget-bar") && /left|over/.test(foodRow.querySelector(".budget-left").innerText), foodRow.innerText);
    ok("spending: the month's spend is secondary text", /in Oct/.test(foodRow.querySelector(".budget-top .t2").innerText), foodRow.innerText);
    ok("spending: unbudgeted rows unchanged", !row("Bills").querySelector(".budget-bar") && !!row("Bills").querySelector(".amt"), row("Bills").innerText);
    const octFood = rupees(foodRow.querySelector(".budget-top .t2").innerText.split(" in ")[0]);
    q('[data-act="month"][data-ym="2026-09"]').click();
    const sepFood = row("Food");
    ok("spending: the same year status on another month", sepFood && sepFood.querySelector(".budget-left").innerText === foodRow.querySelector(".budget-left").innerText,
      sepFood && sepFood.innerText);
    q('[data-act="month"][data-ym="2026-10"]').click();

    // Budgets page: most used up first; spending counted from the entry's first month.
    click("open-budgets");
    const names = [...app.querySelectorAll('[data-act="open-category"]')].map((b) => b.dataset.value);
    ok("budgets page: most used up first", names.join() === "Groceries,Food", names.join());
    const foodSpent = rupees(budgetRow("Food").querySelector(".t2").innerText.split(" of ")[0]);
    ok("budgets page: Food counts only Oct", foodSpent === octFood, `${foodSpent} vs ${octFood}`);
    ok("budgets page: no monthly wording", !/a month/.test(app.innerText), app.innerText.slice(0, 400));
    ok("budgets page: amber/red explained", /Amber from 80% used, red when over/.test(app.innerText));
    ok("budgets page: one year has no year pills", !q('[data-act="budget-year"]'));

    // Editing keeps the months already covered.
    budgetRow("Food").click();
    click("edit-budget");
    ok("editor: opens with the saved entry", q('[data-field="amountInput"]').value === "5000" && !!q('[data-act="remove-budget"]'));
    type("amountInput", "8000");
    ok("editor: a change keeps Oct–Dec", /₹24,000/.test(preview()) && /Oct–Dec/.test(preview()), preview());
    click("back");

    // Removing.
    click("edit-budget");
    click("remove-budget");
    ok("remove: asks first", /Remove Food's Budget\?/.test(app.innerText) && sent[sent.length - 1].categories.Food.budgets);
    click("remove-budget-confirm");
    await wait(300);
    ok("remove: Food keeps its look, no budget", !("budgets" in lastCategories().Food) && !!lastCategories().Food.colour, JSON.stringify(lastCategories().Food));
    closeDialog();
    ok("remove: category shows Set Budget again", /Set Budget/.test(q('[data-act="edit-budget"]').innerText));

    // Count as Spending off removes the budget after a confirmation.
    openCategory("Groceries");
    ok("count off: note says it removes the budget", /Turning this off removes its budget/.test(app.innerText));
    click("toggle-count-spending");
    const before = sent.length;
    click("save-category");
    ok("count off: asks before removing", /Remove Groceries's Budget\?/.test(app.innerText) && sent.length === before, app.innerText.slice(0, 300));
    click("count-off-confirm");
    await wait(300);
    const groceries = lastCategories().Groceries;
    ok("count off: saved without the budget", groceries.countAsSpending === false && !("budgets" in groceries), JSON.stringify(groceries));
    closeDialog();

    // Merging: the category merged into keeps only its own budget.
    openCategory("Food");
    click("edit-budget");
    type("amountInput", "4000");
    click("save-budget");
    await wait(300);
    closeDialog();
    type("nameInput", "Dining");
    click("save-category");
    await wait(300);
    const renamed = lastCategories();
    ok("rename: the budget moves with the category", !renamed.Food && JSON.stringify(renamed.Dining.budgets) === JSON.stringify({ 2026: { per: "month", paise: 400000, from: 10 } }),
      JSON.stringify(renamed.Dining));
    closeDialog();
    openCategory("Dining");
    click("merge-category");
    click("merge-into", "Shopping");
    click("merge-confirm");
    await wait(300);
    const merged = lastCategories();
    ok("merge: target has no budget from the merged category", !merged.Dining && merged.Shopping && !("budgets" in merged.Shopping), JSON.stringify(merged.Shopping));
    closeDialog();
    ok("no JS errors", errors.length === 0, errors.join("; "));
  } catch (e) {
    ok("no exception", false, e.stack || String(e));
  }
  document.body.setAttribute("data-result", out.join(" | "));
})();
