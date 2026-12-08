// Display helpers. Pure JavaScript, tested in plain JavaScriptCore.

const SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };

// Indian digit grouping: 12345678 -> "1,23,45,678".
function groupIndian(n) {
  const s = String(n);
  if (s.length <= 3) return s;
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return head + "," + s.slice(-3);
}

function money(paise, currency = "INR") {
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  const symbol = SYMBOLS[currency] || currency + " ";
  const digits = currency === "INR" ? groupIndian(whole) : String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (paise < 0 ? "-" : "") + symbol + digits + (fraction ? "." + String(fraction).padStart(2, "0") : "");
}

function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[m - 1]} ${y}`;
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

// Signed INR paise for aggregation. Foreign transactions get `inrPaise` at dashboard load;
// null means there was no cached/fetched rate, so they remain separate from INR totals.
function inrValue(transaction) {
  if (transaction.currency === "INR") return transaction.amountPaise;
  return Number.isFinite(transaction.inrPaise) ? transaction.inrPaise : null;
}

// Category allocations for money out, in positive INR paise. A split keeps one bank
// transaction but divides its category total between the user's share and money lent.
function categoryAllocations(transaction) {
  const amount = inrValue(transaction);
  if (amount == null || amount >= 0) return [];
  const split = transaction.manual && transaction.manual.split;
  const original = Math.abs(transaction.amountPaise);
  if (!split || !Number.isInteger(split.ownPaise) || split.ownPaise <= 0 || split.ownPaise >= original) {
    return [{ category: transaction.category || null, paise: -amount }];
  }
  const own = Math.round((-amount * split.ownPaise) / original);
  const allocations = [
    { category: split.ownCategory || transaction.category || null, paise: own },
    { category: split.lentCategory || "Lent", paise: -amount - own },
  ];
  if (allocations[0].category === allocations[1].category) {
    return [{ category: allocations[0].category, paise: -amount }];
  }
  return allocations;
}

// Totals per original currency, plus converted foreign transactions in the INR bucket.
function totals(transactions) {
  const out = {};
  const add = (currency, amount) => {
    const c = (out[currency] = out[currency] || { out: 0, in: 0, count: 0 });
    if (amount < 0) c.out += -amount;
    else c.in += amount;
    c.count += 1;
  };
  for (const t of transactions) {
    add(t.currency, t.amountPaise);
    const converted = inrValue(t);
    if (t.currency !== "INR" && converted != null) add("INR", converted);
  }
  return out;
}

// INR and converted foreign money out per category, largest first.
function categoryTotals(tagged) {
  const byCategory = new Map();
  for (const t of tagged) {
    for (const allocation of categoryAllocations(t)) {
      byCategory.set(allocation.category, (byCategory.get(allocation.category) || 0) + allocation.paise);
    }
  }
  return [...byCategory].map(([category, paise]) => ({ category, paise })).sort((a, b) => b.paise - a.paise);
}

// INR and converted foreign money out per merchant: [{ merchant, category, paise, count }].
// `includeCategory` can omit allocations whose category does not count as spending.
function merchantTotals(tagged, includeCategory = () => true) {
  const byName = new Map();
  for (const t of tagged) {
    const allocations = categoryAllocations(t).filter((allocation) => includeCategory(allocation.category));
    const amount = allocations.reduce((sum, allocation) => sum + allocation.paise, 0);
    if (!amount) continue;
    const name = t.merchant || t.bank || "Unknown";
    const m = byName.get(name) || { merchant: name, paise: 0, count: 0, categories: new Map() };
    m.paise += amount;
    m.count += 1;
    const category = allocations.some((allocation) => allocation.category === t.category)
      ? t.category
      : allocations[0].category;
    m.categories.set(category, (m.categories.get(category) || 0) + 1);
    byName.set(name, m);
  }
  return [...byName.values()]
    .map(({ categories, ...m }) => ({ ...m, category: [...categories].sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.paise - a.paise);
}

const median = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];

// Monthly repeats among INR money out, by day of month:
//   [{ merchant, category, paise, day, months, lastDate, paidThisMonth, varies }].
// A merchant counts when it was paid in 2+ months, about once a month, with the amount within 30%
// and the day within 5 days of its usual, and was last paid this month or last month.
// `today` is "YYYY-MM-DD"; `paise` is the latest payment.
function recurringPayments(tagged, today, includeCategory = () => true) {
  const byMerchant = new Map();
  for (const t of tagged) {
    const allocations = categoryAllocations(t).filter((allocation) => includeCategory(allocation.category));
    const amount = allocations.reduce((sum, allocation) => sum + allocation.paise, 0);
    if (!amount || !t.merchant) continue;
    const category = allocations.some((allocation) => allocation.category === t.category)
      ? t.category
      : allocations[0].category;
    const key = t.merchant.toLowerCase();
    if (!byMerchant.has(key)) byMerchant.set(key, []);
    byMerchant.get(key).push({ ...t, category, amountPaise: -amount, currency: "INR" });
  }
  const thisMonth = today.slice(0, 7);
  const found = [];
  for (const list of byMerchant.values()) {
    const months = new Map();
    for (const t of list) {
      const ym = t.date.slice(0, 7);
      if (!months.has(ym)) months.set(ym, []);
      months.get(ym).push(t);
    }
    if (months.size < 2 || list.length > months.size * 1.5) continue;
    const usual = median(list.map((t) => -t.amountPaise));
    const picked = [...months.values()]
      .map((ts) => ts.reduce((best, t) => (Math.abs(-t.amountPaise - usual) < Math.abs(-best.amountPaise - usual) ? t : best)))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const amounts = picked.map((t) => -t.amountPaise);
    if (Math.max(...amounts) > 1.3 * Math.min(...amounts)) continue;
    const days = picked.map((t) => Number(t.date.slice(8, 10)));
    const day = median(days);
    if (days.some((d) => Math.abs(d - day) > 5)) continue;
    const last = picked[picked.length - 1];
    if (last.date.slice(0, 7) < shiftMonth(thisMonth, -1)) continue;
    found.push({
      merchant: last.merchant,
      category: last.category || null,
      paise: -last.amountPaise,
      day,
      months: months.size,
      lastDate: last.date,
      paidThisMonth: last.date.slice(0, 7) === thisMonth,
      varies: Math.max(...amounts) > 1.05 * Math.min(...amounts),
    });
  }
  return found.sort((a, b) => a.day - b.day);
}

// ---- Category budgets ----
// A category's `budgets` is { "YYYY": entry | null }, written for each year the budget was set,
// changed or removed. entry = { per: "month" | "year", paise, from }: the amount as typed, and the
// first month (1-12) whose spending counts. A year with no key continues the latest earlier entry
// from January; null means no budget that year (and stops the continuing).

function budgetEntry(budgets, year) {
  if (!budgets) return null;
  const y = String(year);
  if (y in budgets) return budgets[y];
  const earlier = Object.keys(budgets).filter((k) => k < y).sort().pop();
  const entry = earlier && budgets[earlier];
  return entry ? { per: entry.per, paise: entry.paise, from: 1 } : null;
}

// The yearly amount: a monthly amount counts for each month from `from` to December.
function budgetPaise(entry) {
  return entry.per === "month" ? entry.paise * (13 - entry.from) : entry.paise;
}

// Sets the amount for `year`. A budget already covering the year keeps its months; a new monthly
// budget starts in `month` (the current month), a new yearly one in January.
function setBudget(budgets, year, per, paise, month) {
  const current = budgetEntry(budgets, year);
  const from = current ? current.from : per === "month" ? month : 1;
  return { ...(budgets || {}), [String(year)]: { per, paise, from } };
}

// Removes the budget from `year` on; earlier years keep theirs. Undefined once nothing is left.
function removeBudget(budgets, year) {
  const next = { ...(budgets || {}) };
  delete next[String(year)];
  if (budgetEntry(next, year)) next[String(year)] = null;
  return Object.values(next).some(Boolean) ? next : undefined;
}

module.exports = {
  money, monthLabel, shiftMonth, totals, categoryTotals, merchantTotals, recurringPayments, groupIndian, inrValue, categoryAllocations,
  budgetEntry, budgetPaise, setBudget, removeBudget,
};
