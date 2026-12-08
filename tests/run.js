// Run from the repo root: jsc tests/run.js
// jsc is macOS's JavaScriptCore shell (the engine Scriptable uses):
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc

function load(path) {
  const module = { exports: {}, filename: path };
  new Function("module", "exports", readFile(path))(module, module.exports);
  return module.exports;
}

const { parseSms, parseDate } = load("lib/parse.js");
const { money, shiftMonth, totals, categoryTotals, merchantTotals, recurringPayments, categoryAllocations,
  budgetEntry, budgetPaise, setBudget, removeBudget } = load("lib/format.js");
const { compileRules, tagsFor, ruleIndexFor, tagAll, describeRule, patternWords, isPlainPattern, recipientPattern } = load("lib/tags.js");
const { checkAccounts, compileAccounts, accountLabel } = load("lib/accounts.js");
const { annotateMonths, annotateTransaction, cleanCache, neededDates, pickRate, rateFor } = load("lib/exchange.js");

let failures = 0;
let count = 0;
function eq(name, actual, expected) {
  count++;
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures++;
    print(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
  }
}

function pick(tx, keys) {
  if (!tx) return tx;
  const out = {};
  keys.forEach((k) => (out[k] = tx[k]));
  return out;
}

const RECEIVED = new Date(2026, 9, 27, 12, 0, 0);
const KEYS = ["template", "bank", "accountType", "account", "merchant", "currency", "amountPaise", "date"];

const cases = [
  {
    name: "HSBC card spend in USD",
    sms: "HSBC Credit Card xxxxxx1234 used at OPENAI *CHATGPT SUBSCR I for [USD 52.78] on 19/10/26. Avl limit INR 1,23,456.78; due 05/11/26. Call 18002673456 to report fraud.",
    expect: { template: "hsbc-cc-spend", bank: "HSBC", accountType: "credit_card", account: "1234", merchant: "OPENAI *CHATGPT SUBSCR I", currency: "USD", amountPaise: -5278, date: "2026-10-19" },
  },
  {
    name: "HSBC card spend in INR without brackets",
    sms: "HSBC Credit Card xxxxxx9876 used at SWIGGY for INR 1,249.00 on 26/10/26. Avl limit INR 50,000.00; due 05/11/26. Call 18002673456 to report fraud.",
    expect: { template: "hsbc-cc-spend", bank: "HSBC", accountType: "credit_card", account: "9876", merchant: "SWIGGY", currency: "INR", amountPaise: -124900, date: "2026-10-26" },
  },
  {
    name: "SBI UPI debit",
    sms: "Dear UPI user A/C X4321 debited by 30000.00 on date 27Oct26 trf to RAHUL KUMAR Refno 630012345678 If not u? call-1800111109 for other services-18001234-SBI",
    expect: { template: "sbi-upi-debit", bank: "SBI", accountType: "bank", account: "4321", merchant: "RAHUL KUMAR", currency: "INR", amountPaise: -3000000, date: "2026-10-27" },
  },
  {
    name: "SBI UPI debit with decimals and multi-line",
    sms: "Dear UPI user A/C X4321 debited by 45.5 on date 3Nov26 trf to Swiggy\nRefno 630099999999 If not u? call-1800111109 for other services-18001234-SBI",
    expect: { template: "sbi-upi-debit", bank: "SBI", accountType: "bank", account: "4321", merchant: "Swiggy", currency: "INR", amountPaise: -4550, date: "2026-11-03" },
  },
  {
    name: "SBI incoming account transfer",
    sms: "Dear SBI User, your A/c X4321-credited by Rs.12,500.75 on 31Oct26 transfer from PRIYA SHARMA Ref No 631234567890 -SBI",
    keys: KEYS.concat(["ref"]),
    expect: { template: "sbi-transfer-in", bank: "SBI", accountType: "bank", account: "4321", merchant: "PRIYA SHARMA", currency: "INR", amountPaise: 1250075, date: "2026-10-31", ref: "631234567890" },
  },
  {
    name: "SBI incoming IMPS transfer",
    sms: "Dear Customer, Your a/c no. XXXXXXXX4321 is credited by Rs.12,500.75 on 07-11-26 by a/c linked to mobile 9XXXXXX123-PRIYA SHARMA (IMPS Ref# 631234567890)-SBI",
    keys: KEYS.concat(["ref"]),
    expect: { template: "sbi-imps-in", bank: "SBI", accountType: "bank", account: "4321", merchant: "PRIYA SHARMA", currency: "INR", amountPaise: 1250075, date: "2026-11-07", ref: "631234567890" },
  },
  {
    name: "ICICI UPI debit",
    sms: "ICICI Bank Acct XX246 debited for Rs 1.00 on 27-Oct-26; PRIYA NAIR credited. UPI:630012345678. Call 18002662 for dispute. SMS BLOCK 246 to 9215676766",
    expect: { template: "icici-upi-debit", bank: "ICICI", accountType: "bank", account: "246", merchant: "PRIYA NAIR", currency: "INR", amountPaise: -100, date: "2026-10-27" },
  },
  {
    name: "ICICI UPI debit with thousands",
    sms: "ICICI Bank Acct XX246 debited for Rs 12,500.50 on 3-Nov-26; Zomato Ltd credited. UPI:630099998888. Call 18002662 for dispute. SMS BLOCK 246 to 9215676766",
    expect: { template: "icici-upi-debit", bank: "ICICI", accountType: "bank", account: "246", merchant: "Zomato Ltd", currency: "INR", amountPaise: -1250050, date: "2026-11-03" },
  },
  {
    name: "ICICI AutoPay account debit",
    sms: "Rs 299.00 debited from ICICI Bank Savings Account XX246 on 21-Oct-26 towards Google for GOOGLE AutoPay Retrieval Ref No.629412345678",
    expect: { template: "icici-account-debit", bank: "ICICI", accountType: "bank", account: "246", merchant: "Google", currency: "INR", amountPaise: -29900, date: "2026-10-21" },
  },
  {
    name: "ICICI account debit without 'for' clause",
    sms: "Rs 1,499.00 debited from ICICI Bank Savings Account XX246 on 2-Nov-26 towards Netflix Retrieval Ref No.629400001111",
    expect: { template: "icici-account-debit", bank: "ICICI", accountType: "bank", account: "246", merchant: "Netflix", currency: "INR", amountPaise: -149900, date: "2026-11-02" },
  },
  {
    name: "HSBC NEFT to own SBI account is money out",
    sms: "HSBC: Dear HSBC Customer, your NEFT transaction with reference number HSBCN26290123456 for INR 25,000.00 has been credited to the SBIN A/c XXXXXXX4321 of ARJUN MEHTA on 17-10-2026 at 16:08:02 .",
    expect: { template: "hsbc-neft-out", bank: "HSBC", accountType: "bank", account: null, merchant: "ARJUN MEHTA (SBIN ··4321)", currency: "INR", amountPaise: -2500000, date: "2026-10-17" },
  },
  {
    name: "HSBC NEFT to someone else is money out",
    sms: "HSBC: Dear HSBC Customer, your NEFT transaction with reference number HSBCN26290999999 for INR 8000 has been credited to the HDFC A/c XXXX1111 of ANITA SHARMA on 20-10-2026 at 09:00:00 .",
    expect: { template: "hsbc-neft-out", bank: "HSBC", accountType: "bank", account: null, merchant: "ANITA SHARMA (HDFC ··1111)", currency: "INR", amountPaise: -800000, date: "2026-10-20" },
  },
  {
    name: "HSBC NEFT received, date without a year",
    sms: "HSBC: A/c 041234***-001 is credited with INR 1,50,000.00 + on 14OCT at 12.35.54 with UTR CITIN26287123456 as NEFT from CITI A/c ***7788 of ACME TECH PVT LTD*** . Your Avl Bal is INR 2,00,000.00.",
    keys: KEYS.concat(["ref"]),
    expect: { template: "hsbc-neft-in", bank: "HSBC", accountType: "bank", account: "001", merchant: "ACME TECH PVT LTD (CITI ··7788)", currency: "INR", amountPaise: 15000000, date: "2026-10-14", ref: "CITIN26287123456" },
  },
  {
    name: "HSBC account pays an HSBC card",
    sms: "HSBC: Dear Customer, your HSBC A/c 041234***-001 has been debited with INR 15,430.00- on 26OCT as payment towards card ending with 9012 . Your avl Bal is 84,570.00.",
    keys: KEYS.concat(["card"]),
    expect: { template: "hsbc-card-payment", bank: "HSBC", accountType: "bank", account: "001", merchant: "HSBC Card ··9012", currency: "INR", amountPaise: -1543000, date: "2026-10-26", card: "9012" },
  },
  {
    name: "SBI card payment received via BBPS",
    sms: "We have received payment of Rs.15,430.00 via BBPS & the same has been credited to your SBI Credit Card. Your available limit is Rs 1,20,000.00",
    expect: { template: "sbi-cc-payment", bank: "SBI", accountType: "credit_card", account: null, merchant: "Bill payment via BBPS", currency: "INR", amountPaise: 1543000, date: "2026-10-27" },
  },
  {
    name: "HDFC card payment received",
    sms: "HDFC Bank Cardmember, Online Payment of Rs.12,345.00 vide Ref# 000000000001 was credited to your card ending 1111 On 28/OCT/2026_value Date 28/OCT/2026",
    keys: KEYS.concat(["card", "ref"]),
    expect: { template: "hdfc-cc-payment", bank: "HDFC", accountType: "credit_card", account: "1111", merchant: "Card bill payment", currency: "INR", amountPaise: 1234500, date: "2026-10-28", card: "1111", ref: "000000000001" },
  },
  {
    name: "SBI card payment received, older wording with card and date",
    sms: "We have received payment of Rs.2,000.00 via NEFT and same has been credited to your SBI Card no XXXX5678 on 20-Oct-26.",
    expect: { template: "sbi-cc-payment", bank: "SBI", accountType: "credit_card", account: "5678", merchant: "Bill payment via NEFT", currency: "INR", amountPaise: 200000, date: "2026-10-20" },
  },
  {
    name: "SBI card spend at Amazon",
    sms: "Rs.1,234.00 spent on your SBI Credit Card ending 5678 at AMAZONPAYINDIAPRIVA on 21/10/26. Trxn. not done by you? Report at https://sbicard.com/Dispute",
    keys: KEYS.concat(["merchantRaw"]),
    expect: { template: "sbi-cc-spend", bank: "SBI", accountType: "credit_card", account: "5678", merchant: "Amazon", currency: "INR", amountPaise: -123400, date: "2026-10-21", merchantRaw: "AMAZONPAYINDIAPRIVA" },
  },
  {
    name: "SBI card spend elsewhere keeps the bank's merchant name",
    sms: "Rs.89.00 spent on your SBI Credit Card ending 5678 at UBER INDIA SYSTEMS on 22/10/26. Trxn. not done by you? Report at https://sbicard.com/Dispute",
    expect: { template: "sbi-cc-spend", bank: "SBI", accountType: "credit_card", account: "5678", merchant: "UBER INDIA SYSTEMS", currency: "INR", amountPaise: -8900, date: "2026-10-22" },
  },
  {
    name: "HDFC card spend extracts merchant from timestamp wording",
    sms: "Spent Rs.1,234.50 On HDFC Bank Card 1111 At RSP*SWIGGY PVT LTD FOO On 2026-11-01:14:16:16.Not You? To Block+Reissue Call 18000000000/SMS BLOCK CC 1111 to 7000000000",
    expect: { template: "hdfc-cc-spend", bank: "HDFC", accountType: "credit_card", account: "1111", merchant: "RSP*SWIGGY PVT LTD FOO", currency: "INR", amountPaise: -123450, date: "2026-11-01" },
  },
  {
    name: "SBI card spend in adjacent USD",
    sms: "USD21.98 spent on your SBI Credit Card ending 5678 at SOME NAME on 07/10/26. Trxn. not done by you? Report at https://sbicard.com/Dispute",
    expect: { template: "sbi-cc-spend", bank: "SBI", accountType: "credit_card", account: "5678", merchant: "SOME NAME", currency: "USD", amountPaise: -2198, date: "2026-10-07" },
  },
  {
    name: "SBI card spend in lowercase EUR with a space",
    sms: "eur 10.50 spent on your SBI Credit Card ending 5678 at SOME NAME on 08/10/26. Trxn. not done by you? Report at https://sbicard.com/Dispute",
    expect: { template: "sbi-cc-spend", bank: "SBI", accountType: "credit_card", account: "5678", merchant: "SOME NAME", currency: "EUR", amountPaise: -1050, date: "2026-10-08" },
  },
  {
    name: "HSBC account payment to a person",
    sms: "INR 1.00 is paid from HSBC account 041-123456-001 to RAHUL KUMAR on 28-Oct-26 with ref 529912345678. If this is not done by you, call 18002673456 to report.",
    expect: { template: "hsbc-account-paid", bank: "HSBC", accountType: "bank", account: "6001", merchant: "RAHUL KUMAR", currency: "INR", amountPaise: -100, date: "2026-10-28" },
  },
  {
    name: "HSBC account payment to a UPI ID",
    sms: "INR 1,250.50 is paid from HSBC account XXXXXX6001 to swiggy@icici on 3-Nov-26 with ref 529912345679. If this is not done by you, call 18002673456 to report.",
    expect: { template: "hsbc-account-paid", bank: "HSBC", accountType: "bank", account: "6001", merchant: "swiggy@icici", currency: "INR", amountPaise: -125050, date: "2026-11-03" },
  },
  {
    name: "HSBC money received by UPI",
    sms: "Your HSBC Acc 041-123456-001 is credited for INR 5,000.00 on 28-Oct-26 from someone.name@sbi. UPI Ref No 630012345678",
    expect: { template: "hsbc-upi-credit", bank: "HSBC", accountType: "bank", account: "6001", merchant: "someone.name@sbi", currency: "INR", amountPaise: 500000, date: "2026-10-28" },
  },
  {
    name: "HSBC money received by UPI, whole rupees",
    sms: "Your HSBC Acc XXXXXX6001 is credited for INR 1 on 3-Nov-26 from 9876543210@ybl. UPI Ref No 630012345679",
    expect: { template: "hsbc-upi-credit", bank: "HSBC", accountType: "bank", account: "6001", merchant: "9876543210@ybl", currency: "INR", amountPaise: 100, date: "2026-11-03" },
  },
  {
    name: "SBI Card monthly cashback",
    sms: "It's Cashback Time! Happy to share that Rs 599 has been credited to your CASHBACK SBI Card account for the month of Oct'26 - SBI Card",
    expect: { template: "sbi-cc-cashback", bank: "SBI", accountType: "credit_card", account: null, merchant: "SBI Card Cashback", currency: "INR", amountPaise: 59900, date: "2026-10-27" },
  },
  {
    name: "SBI Card cashback with paise",
    sms: "It's Cashback Time! Happy to share that Rs.1,212.50 has been credited to your CASHBACK SBI Card account for the month of Nov'26 - SBI Card",
    expect: { template: "sbi-cc-cashback", bank: "SBI", accountType: "credit_card", account: null, merchant: "SBI Card Cashback", currency: "INR", amountPaise: 121250, date: "2026-10-27" },
  },
  {
    name: "SBI AutoPay reminder is not a transaction",
    sms: "Dear UPI User, UPI AutoPay for Indian Clearing Corporation Ltd debit of Rs.5000.00 is scheduled on .16/10/26, abc123@yespay. Please ensure sufficient balance in your account. -SBI",
    expect: null,
  },
  {
    name: "generic credit falls back with low confidence",
    sms: "Dear SBI UPI User, ur A/cX4321 credited by Rs500 on 27Oct26 by (Ref no 630011112222)",
    expect: { template: "generic", bank: "SBI", accountType: "bank", account: "4321", merchant: null, currency: "INR", amountPaise: 50000, date: "2026-10-27" },
  },
  {
    name: "generic debit with Rs. and dashes in date",
    sms: "Rs.250.00 debited from A/c XX5678 on 27-10-26 to VPA swiggy@ybl. Not you? Call 18002586161 - HDFC Bank",
    expect: { template: "generic", bank: "HDFC", accountType: "bank", account: "5678", merchant: null, currency: "INR", amountPaise: -25000, date: "2026-10-27" },
  },
  {
    name: "generic without a date uses the received date",
    sms: "INR 1,000 spent on ICICI Bank Card XX1111 at AMAZON. Avl Lmt: INR 99,000",
    expect: { template: "generic", bank: "ICICI", accountType: "bank", account: "1111", merchant: null, currency: "INR", amountPaise: -100000, date: "2026-10-27" },
  },
  {
    name: "generic foreign currency after keyword",
    sms: "Your card was charged AED25.50 at a merchant on 27-10-26. -Axis Bank",
    expect: { template: "generic", bank: "Axis", accountType: "bank", account: null, merchant: null, currency: "AED", amountPaise: -2550, date: "2026-10-27" },
  },
];

const genericCases = [
  {
    name: "comma right after 'debited' still finds the amount",
    sms: "Rs 500.00 debited, A/c XX1234 on 27-10-26. Not you? Call 18002586161 -HDFC Bank",
    amountPaise: -50000,
  },
  {
    name: "comma right after 'credited' still finds the amount",
    sms: "Your A/c XX1234 is credited, INR 2,000.00 on 27-10-26 by NEFT. -Axis Bank",
    amountPaise: 200000,
  },
  {
    name: "debited before credited is money out",
    sms: "Rs 1,000 debited from A/c XX1234 and credited to abc@ybl on 27-10-26 -HDFC",
    amountPaise: -100000,
  },
  {
    name: "credited before debited is money in",
    sms: "Rs 500.00 credited to A/c XX1234 from rahul@okaxis on 27-10-26. Debited from sender's bank. -HDFC",
    amountPaise: 50000,
  },
  {
    name: "IMPS credited to beneficiary is money out",
    sms: "IMPS of Rs 5,000.00 from A/c XX1234 credited to beneficiary A/c XX9999 on 27-10-26. -Kotak Bank",
    amountPaise: -500000,
  },
  {
    name: "reworded HSBC NEFT credited to SBIN A/c is money out",
    sms: "HSBC: Your NEFT txn with ref no HSBCN1 for INR 25,000.00 has been credited to the SBIN A/c XXXX4321 of ARJUN MEHTA on 17-10-2026.",
    amountPaise: -2500000,
  },
  {
    name: "credited to your A/c is money in",
    sms: "INR 2,000.00 credited to your A/c XX1234 on 27-10-26 by UPI. -ICICI Bank",
    amountPaise: 200000,
  },
  {
    name: "reversal is money in",
    sms: "Rs.500 debited from A/c XX5678 on 20-10-26 has been reversed and credited back to your account. -HDFC Bank",
    amountPaise: 50000,
  },
  {
    name: "real debit with an OTP safety footer is kept",
    sms: "Rs.250.00 debited from A/c XX5678 on 27-10-26 to VPA swiggy@ybl. Never share your OTP with anyone. -HDFC Bank",
    amountPaise: -25000,
  },
];
for (const c of genericCases) eq(c.name, pick(parseSms(c.sms, RECEIVED), ["template", "amountPaise"]), { template: "generic", amountPaise: c.amountPaise });

const notTransactions = [
  ["OTP", "123456 is your OTP for txn of INR 500.00 at AMAZON. Do not share. -HDFC Bank"],
  ["future debit", "Rs 299.00 will be debited from your ICICI Bank Savings Account XX246 on 21-Oct-26 towards Google for GOOGLE AutoPay"],
  ["future auto-debit", "Your SIP of Rs 1,500 will be auto-debited from A/c XX1234 on 05-11-26. -Axis Bank"],
  ["future charge", "Your HSBC Credit Card XX1234 will be charged INR 649.00 for the annual fee on 05/11/26."],
  ["conditional debit", "Rs 649 will not be debited if balance is low on 05-11-26. -SBI"],
  ["scheduled debit", "Standing instruction: Rs 2,500 scheduled to be debited from A/c XX1234 on 01-11-26. -HDFC Bank"],
  ["cashback promise", "Cashback of Rs 500 will be credited to your A/c XX1234 within 7 days. -ICICI Bank"],
  ["declined", "Txn of Rs 500.00 on HDFC Bank Card XX1234 at AMAZON declined due to insufficient balance."],
  ["collect request", "RAHUL has requested money of Rs.200 from you; amount will be debited on approval. -SBI"],
  ["bill reminder", "Total due Rs 12,345 is due on 05/11/26. Paid already? Ignore. -HSBC"],
  ["minimum due", "Your card statement: minimum due Rs 620; spent Rs 12,345 this cycle. -SBI Card"],
];
for (const [name, sms] of notTransactions) eq(`${name} is not a transaction`, parseSms(sms, RECEIVED), null);

for (const c of cases) eq(c.name, pick(parseSms(c.sms, RECEIVED), c.keys || KEYS), c.expect);

eq("OTP is ignored", parseSms("123456 is your OTP for txn of INR 500.00 at AMAZON. Do not share. -HDFC Bank", RECEIVED), null);
eq("collect request is ignored", parseSms("RAHUL has requested money of Rs.200 from you on Google Pay. Approve with UPI PIN. -SBI", RECEIVED), null);
eq("bill reminder is ignored", parseSms("Your HSBC Credit Card statement: total INR 12,345.00, minimum due INR 620.00, payment due 05/11/26.", RECEIVED), null);
eq("chat message is ignored", parseSms("See you at 7 for dinner?", RECEIVED), null);
eq("empty is ignored", parseSms("   ", RECEIVED), null);
eq("malformed three-decimal amount is ignored", parseSms("USD21.989 spent on your SBI Credit Card ending 5678 at SOME NAME on 07/10/26.", RECEIVED), null);

eq("parseDate dd/mm/yyyy", parseDate("05/11/2026"), "2026-11-05");
eq("parseDate dd-Mon-yy", parseDate("27-Oct-26"), "2026-10-27");
eq("parseDate dd Mon yyyy", parseDate("1 Jan 2027"), "2027-01-01");
eq("parseDate rejects month 13", parseDate("01/13/26"), null);

eq("money INR grouping", money(-1234567890), "-₹1,23,45,678.90");
eq("money INR whole", money(50000), "₹500");
eq("money USD", money(-5278, "USD"), "-$52.78");
eq("money other currency", money(1000, "AED"), "AED 10");
eq("shiftMonth back over year", shiftMonth("2026-01", -1), "2025-12");
eq("shiftMonth forward", shiftMonth("2026-12", 1), "2027-01");
eq(
  "totals per currency",
  totals([
    { currency: "INR", amountPaise: -100 },
    { currency: "INR", amountPaise: 300 },
    { currency: "USD", amountPaise: -50 },
  ]),
  { INR: { out: 100, in: 300, count: 2 }, USD: { out: 50, in: 0, count: 1 } }
);
eq(
  "converted foreign spend joins INR total and keeps original currency",
  totals([
    { currency: "INR", amountPaise: -10000 },
    { currency: "USD", amountPaise: -2000, inrPaise: -189860 },
  ]),
  { INR: { out: 199860, in: 0, count: 2 }, USD: { out: 2000, in: 0, count: 1 } }
);
eq(
  "converted foreign spend joins category total",
  categoryTotals([{ category: "Subscriptions", currency: "USD", amountPaise: -2000, inrPaise: -189860 }]),
  [{ category: "Subscriptions", paise: 189860 }]
);
eq(
  "split spend divides category totals without changing total",
  categoryAllocations({
    category: "Shopping",
    currency: "INR",
    amountPaise: -10000000,
    manual: { split: { mode: "even", people: 5, ownPaise: 2000000, ownCategory: "Shopping", lentCategory: "Lent" } },
  }),
  [{ category: "Shopping", paise: 2000000 }, { category: "Lent", paise: 8000000 }]
);
eq(
  "split category totals combine with normal spending",
  categoryTotals([
    { category: "Shopping", currency: "INR", amountPaise: -10000000, manual: { split: { mode: "uneven", ownPaise: 2750000, ownCategory: "Shopping", lentCategory: "Lent" } } },
    { category: "Shopping", currency: "INR", amountPaise: -50000 },
  ]),
  [{ category: "Lent", paise: 7250000 }, { category: "Shopping", paise: 2800000 }]
);
eq(
  "converted foreign spend joins merchant total",
  merchantTotals([{ merchant: "STREAMBOX", category: "Subscriptions", currency: "USD", amountPaise: -2000, inrPaise: -189860 }]),
  [{ merchant: "STREAMBOX", paise: 189860, count: 1, category: "Subscriptions" }]
);
eq(
  "merchant total can exclude one split allocation category",
  merchantTotals([{
    merchant: "Furniture Store",
    category: "Shopping",
    currency: "INR",
    amountPaise: -10000000,
    manual: { split: { ownPaise: 2000000, ownCategory: "Shopping", lentCategory: "Lent" } },
  }], (category) => category !== "Lent"),
  [{ merchant: "Furniture Store", paise: 2000000, count: 1, category: "Shopping" }]
);

const RATE_CACHE = { version: 1, provider: "frankfurter", quote: "INR", rates: { USD: { "2026-10-16": 94.96, "2026-10-19": 94.93 } } };
eq("exchange: exact date", rateFor(RATE_CACHE, "USD", "2026-10-19"), { rate: 94.93, date: "2026-10-19" });
eq("exchange: offline uses nearest earlier rate", rateFor(RATE_CACHE, "USD", "2026-10-18"), { rate: 94.96, date: "2026-10-16" });
eq("exchange: never uses a future rate", rateFor(RATE_CACHE, "USD", "2026-10-15"), null);
eq("exchange: weekend API result uses Friday", pickRate({ "2026-10-16": { INR: 94.96 }, "2026-10-19": { INR: 94.93 } }, "2026-10-18"), 94.96);
eq("exchange: bad cache becomes empty", cleanCache({ rates: { USD: {} } }), { version: 1, provider: "frankfurter", quote: "INR", rates: {} });
eq(
  "exchange: annotates without changing original amount",
  annotateTransaction({ id: "usd", date: "2026-10-19", currency: "USD", amountPaise: -2000 }, RATE_CACHE),
  { id: "usd", date: "2026-10-19", currency: "USD", amountPaise: -2000, inrPaise: -189860, exchangeRate: 94.93, exchangeRateDate: "2026-10-19" }
);
eq(
  "exchange: annotates month map",
  annotateMonths({ "2026-10": [{ date: "2026-10-19", currency: "USD", amountPaise: -100 }] }, RATE_CACHE),
  { "2026-10": [{ date: "2026-10-19", currency: "USD", amountPaise: -100, inrPaise: -9493, exchangeRate: 94.93, exchangeRateDate: "2026-10-19" }] }
);
eq(
  "exchange: only missing foreign dates need fetching",
  Object.fromEntries(Object.entries(neededDates({ x: [
    { date: "2026-10-19", currency: "USD" },
    { date: "2026-10-20", currency: "USD" },
    { date: "2026-10-20", currency: "INR" },
  ] }, RATE_CACHE)).map(([currency, dates]) => [currency, [...dates]])),
  { USD: ["2026-10-20"] }
);

const rules = compileRules(JSON.parse(readFile("rules.example.json")));
const tx = (fields) => ({ merchant: null, raw: "", bank: "SBI", template: "generic", account: null, currency: "INR", amountPaise: -100, ...fields });
const tagged = (fields) => tagsFor(rules, tx(fields));
eq("rule matches merchant pattern", tagged({ merchant: "SWIGGY" }), { category: "Food" });
eq(
  "HDFC card spend reaches the Swiggy rule",
  tagsFor(rules, parseSms("Spent Rs.123.45 On HDFC Bank Card 1111 At RSP*SWIGGY PVT LTD FOO On 2026-11-01:14:16:16.Not You? To Block+Reissue Call 18000000000", RECEIVED)).category,
  "Food"
);
eq("direction condition excludes money in", tagged({ merchant: "Swiggy", amountPaise: 100 }).category, null);
eq("cashback from text and direction", tagged({ raw: "Rs. 599 credited to your CASHBACK SBI Card", amountPaise: 59900 }).category, "Cashback");
eq("minAmount is in rupees", tagsFor(compileRules([{ when: { minAmount: 10000 }, set: { category: "Big" } }]), tx({ amountPaise: -999900 })).category, null);
eq("old owner/tags-only rules are skipped", tagsFor(compileRules([
  { when: { account: "1234" }, set: { owner: "Partner", tags: ["x"] } },
  { when: { account: "1234" }, set: { category: "Travel" } },
]), tx({ account: "1234" })), { category: "Travel" });
eq("first matching rule wins", tagsFor(compileRules([
  { when: { merchant: "^Amazon$" }, set: { category: "Shopping" } },
  { when: { merchant: "amazon" }, set: { category: "Other" } },
]), tx({ merchant: "Amazon" })).category, "Shopping");
eq("manual value beats rules", tagged({ merchant: "Swiggy", manual: { category: "Party" } }).category, "Party");
eq("empty rules tag nothing", tagsFor(compileRules([]), tx({})), { category: null });
eq("matching rule index is exposed", ruleIndexFor(rules, tx({ merchant: "SWIGGY" })), 1);
eq("manual category has no applied rule", ruleIndexFor(rules, tx({ merchant: "SWIGGY", manual: { category: "Party" } })), null);
eq("unmatched transaction has no applied rule", ruleIndexFor(rules, tx({ merchant: "UNKNOWN" })), null);
eq("tagAll leaves stored list unchanged", (() => {
  const list = [tx({ merchant: "Zomato" })];
  return [tagAll(rules, list)[0].category, list[0].category];
})(), ["Food", undefined]);
const compileError = (r) => { try { compileRules(r); return null; } catch (e) { return e.message; } };
eq("unknown condition is rejected", compileError([{ when: { merchnat: "x" } }]), 'rules.json rule 1: unknown condition "merchnat"');
eq("bad direction is rejected", compileError([{}, { when: { direction: "both" } }]), 'rules.json rule 2: direction must be "in" or "out", got both');

const rupees = (n) => money(n * 100);
eq("describe merchant pattern", describeRule({ when: { direction: "out", merchant: "swiggy|zomato" }, set: { category: "Food" } }, rupees), 'When I pay "swiggy" or "zomato", it\'s Food');
eq("describe exact merchant from Always tag", describeRule({ when: { merchant: "^AMAZON\\.IN$" }, set: { category: "Shopping" } }, rupees), 'When I pay or get money from exactly "AMAZON.IN", it\'s Shopping');
eq("describe text and account", describeRule({ when: { text: "cashback", account: "1234" }, set: { category: "Cashback" } }, rupees), 'When I pay or get money on account ··1234 and the SMS says "cashback", it\'s Cashback');
eq("describe amount range", describeRule({ when: { minAmount: 100, maxAmount: 10000 }, set: { category: "Mid" } }, rupees), "When I pay or get money between ₹100 and ₹10,000, it's Mid");
eq("describe minimum only", describeRule({ when: { direction: "out", minAmount: 10000 }, set: { category: "Large" } }, rupees), "When I pay at least ₹10,000, it's Large");
eq("describe old owner/tags rule", describeRule({ when: { account: "1234" }, set: { owner: "Wife" } }, rupees), "When I pay or get money on account ··1234, it's nothing");

eq("plain: exact names", isPlainPattern("^Jio Prepaid Rech$|^AIRTEL$"), true);
eq("plain: partial names", isPlainPattern("swiggy|zomato"), true);
eq("plain: escaped dot is still a name", isPlainPattern("^AMAZON\\.IN$"), true);
eq("not plain: wildcard", isPlainPattern("^AMZN.*"), false);
eq("not plain: mixed exact and partial", isPlainPattern("^Amazon$|flipkart"), false);
eq("not plain: empty alternative", isPlainPattern("swiggy|"), false);
eq("recipientPattern exact escapes", recipientPattern(["AMAZON.IN", "Jio (Prepaid)"], true), "^AMAZON\\.IN$|^Jio \\(Prepaid\\)$");
eq("recipientPattern partial", recipientPattern(["swiggy", "zomato"], false), "swiggy|zomato");
eq("recipientPattern round trip", patternWords(recipientPattern(["A.B", "C+D"], true)), { exact: true, words: ["A.B", "C+D"] });
eq("recipientPattern matches literally", new RegExp(recipientPattern(["A.B"], true), "i").test("AXB"), false);
eq("describe money in from a name", describeRule({ when: { direction: "in", merchant: "^SBI Card Cashback$" }, set: { category: "Cashback" } }, rupees), 'When I receive money from exactly "SBI Card Cashback", it\'s Cashback');
eq("describe empty rule", describeRule({}), "When I pay or get money, it's nothing");
eq("describe three names and an amount cap", describeRule({ when: { direction: "out", merchant: "airtel|bescom|rent", maxAmount: 500 }, set: { category: "Bills" } }, rupees), 'When I pay "airtel", "bescom" or "rent" up to ₹500, it\'s Bills');

eq(
  "categoryTotals sums INR money out, largest first, untagged as null",
  categoryTotals([
    { currency: "INR", amountPaise: -500, category: "Food" },
    { currency: "INR", amountPaise: -300, category: "Food" },
    { currency: "INR", amountPaise: -1000, category: null },
    { currency: "INR", amountPaise: 9999, category: "Cashback" },
    { currency: "USD", amountPaise: -5000, category: "Food" },
    { currency: "INR", amountPaise: -200 },
  ]),
  [{ category: null, paise: 1200 }, { category: "Food", paise: 800 }]
);

eq(
  "merchantTotals sums INR money out per merchant, most common category, largest first",
  merchantTotals([
    { currency: "INR", amountPaise: -500, merchant: "Swiggy", category: "Food" },
    { currency: "INR", amountPaise: -300, merchant: "Swiggy", category: null },
    { currency: "INR", amountPaise: -200, merchant: "Swiggy", category: "Food" },
    { currency: "INR", amountPaise: -1500, bank: "SBI" },
    { currency: "INR", amountPaise: 900, merchant: "Swiggy" },
    { currency: "USD", amountPaise: -999, merchant: "OpenAI" },
  ]),
  [
    { merchant: "SBI", paise: 1500, count: 1, category: null },
    { merchant: "Swiggy", paise: 1000, count: 3, category: "Food" },
  ]
);

const pay = (merchant, date, rupeesOut, category = null) => ({ currency: "INR", amountPaise: -rupeesOut * 100, merchant, date, category });
const recurring = (list, today = "2026-10-28") => recurringPayments(list, today).map((r) => r.merchant);
eq(
  "recurring: monthly, same day and amount, paid this month",
  recurringPayments([pay("Netflix", "2026-08-03", 649), pay("Netflix", "2026-09-03", 649), pay("Netflix", "2026-10-04", 649, "Subscriptions")], "2026-10-28"),
  [{ merchant: "Netflix", category: "Subscriptions", paise: 64900, day: 3, months: 3, lastDate: "2026-10-04", paidThisMonth: true, varies: false }]
);
eq("recurring: last paid last month is still upcoming", recurringPayments([pay("Airtel", "2026-08-12", 999), pay("Airtel", "2026-09-12", 999)], "2026-10-05")[0].paidThisMonth, false);
eq("recurring: one month is not enough", recurring([pay("Netflix", "2026-10-03", 649)]), []);
eq("recurring: excluded category is ignored", recurringPayments([
  pay("Loan", "2026-09-03", 649, "Lent"),
  pay("Loan", "2026-10-03", 649, "Lent"),
], "2026-10-28", (category) => category !== "Lent"), []);
eq("recurring: frequent merchant is not a bill", recurring([pay("Swiggy", "2026-09-02", 300), pay("Swiggy", "2026-09-09", 320), pay("Swiggy", "2026-10-02", 310), pay("Swiggy", "2026-10-15", 290)]), []);
eq("recurring: amount changes too much", recurring([pay("Amazon", "2026-09-05", 500), pay("Amazon", "2026-10-05", 1500)]), []);
eq("recurring: day moves too much", recurring([pay("Uber", "2026-09-02", 200), pay("Uber", "2026-10-20", 200)]), []);
eq("recurring: stopped two months ago", recurring([pay("Hotstar", "2026-06-10", 299), pay("Hotstar", "2026-07-10", 299), pay("Hotstar", "2026-08-10", 299)]), []);
eq("recurring: bill that varies a little", recurringPayments([pay("BESCOM", "2026-09-18", 1700), pay("BESCOM", "2026-10-17", 1900)], "2026-10-28")[0].varies, true);
eq("recurring: sorted by day", recurring([pay("B", "2026-09-20", 10), pay("B", "2026-10-20", 10), pay("A", "2026-09-02", 10), pay("A", "2026-10-02", 10)]), ["A", "B"]);

// Made-up accounts; real ones live only in fintrack/data/accounts.json.
const MINE = [
  { bank: "SBI", account: { last4: "4321", name: "Savings", upi: ["you.name@sbi"] }, cards: [{ last4: "5678", name: "Cashback", bills: ["SBI CARDS"] }] },
  { bank: "HSBC", account: { last4: "6001", name: "", upi: [], names: ["A KUMAR"] }, cards: [{ last4: "9012", name: "", bills: ["HSBC CARD"] }] },
];
const sms = (text) => parseSms(text, RECEIVED);
const accountsError = (list) => { try { checkAccounts(list); return null; } catch (e) { return e.message; } };
const isSelf = compileAccounts(MINE);
eq("self: received from your UPI ID (any case)", isSelf(tx({ merchant: "You.Name@SBI", amountPaise: 2000000 })), { kind: "upi", match: "you.name@sbi", label: "SBI Savings ··4321" });
eq("self: paid to your UPI ID", isSelf(tx({ merchant: "you.name@sbi", amountPaise: -100 })).kind, "upi");
eq("self: UPI ID must be the whole name", isSelf(tx({ merchant: "notyou.name@sbi" })), null);
eq("self: card bill name contained in payee", isSelf(tx({ merchant: "SBI Cards and Payment Services" })), { kind: "bill", match: "SBI CARDS", label: "SBI Cashback ··5678" });
eq("self: card without a name", isSelf(tx({ merchant: "HSBC CARD PAYMENT" })).label, "HSBC ··9012");
eq("self: money in from a bill name is not a bill payment", isSelf(tx({ merchant: "SBI CARDS", amountPaise: 500 })), null);
eq("self: someone else", isSelf(tx({ merchant: "RAHUL KUMAR" })), null);
eq("self: no name", isSelf(tx({ merchant: null })), null);
eq("self: nothing listed", compileAccounts([])(tx({ merchant: "you.name@sbi" })), null);
eq("self: name your account shows when paid (any case, spaces)", isSelf(tx({ merchant: "a  kumar" })), { kind: "name", match: "A KUMAR", label: "HSBC ··6001" });
eq("self: that name must be the whole name", isSelf(tx({ merchant: "A KUMAR SINGH" })), null);
eq("self: SBI pays your HSBC by UPI",
  isSelf(sms("Dear UPI user A/C X4321 debited by 20000.00 on date 28Oct26 trf to A KUMAR Refno 630012345678 If not u? call-1800111109 for other services-18001234-SBI")).kind, "name");
eq("self: NEFT to your SBI account", isSelf(tx({ merchant: "ARJUN MEHTA (SBIN ··4321)" })), { kind: "neft", match: "SBIN ··4321", label: "SBI Savings ··4321" });
eq("self: NEFT to someone else's SBI account", isSelf(tx({ merchant: "ARJUN MEHTA (SBIN ··9999)" })), null);
eq("self: NEFT to a bank you haven't listed", isSelf(tx({ merchant: "ANITA SHARMA (HDFC ··4321)" })), null);
eq("self: NEFT matches 3 shown digits", isSelf(tx({ merchant: "X (HSBC ··001)", amountPaise: 100 })).label, "HSBC ··6001");
eq("self: salary by NEFT is money received",
  isSelf(sms("HSBC: A/c 041234***-001 is credited with INR 1,50,000.00 + on 14OCT at 12.35.54 with UTR CITIN26287123456 as NEFT from CITI A/c ***7788 of ACME TECH PVT LTD*** . Your Avl Bal is INR 2,00,000.00.")), null);
eq("self: HSBC card bill paid from HSBC account",
  isSelf(sms("HSBC: Dear Customer, your HSBC A/c 041234***-001 has been debited with INR 15,430.00- on 26OCT as payment towards card ending with 9012 . Your avl Bal is 84,570.00.")),
  { kind: "card", match: "HSBC Card ··9012", label: "HSBC ··9012" });
eq("self: card bill paid, card not listed", compileAccounts([])(sms("HSBC: Dear Customer, your HSBC A/c 041234***-001 has been debited with INR 1.00- on 26OCT as payment towards card ending with 4444 . Your avl Bal is 1.00.")).label, "");
eq("self: SBI card payment received",
  isSelf(sms("We have received payment of Rs.15,430.00 via BBPS & the same has been credited to your SBI Credit Card. Your available limit is Rs 1,20,000.00")).label, "SBI Cashback ··5678");
eq("self: HDFC card payment received, card listed",
  compileAccounts([{ bank: "HDFC", account: null, cards: [{ last4: "1111", name: "Millennia", bills: [] }] }])(sms("HDFC Bank Cardmember, Online Payment of Rs.100.00 vide Ref# 000000000002 was credited to your card ending 1111 On 28/OCT/2026_value Date 28/OCT/2026")),
  { kind: "card", match: "Card bill payment", label: "HDFC Millennia ··1111" });
eq("self: HDFC card payment received, card not listed", isSelf(sms("HDFC Bank Cardmember, Online Payment of Rs.100.00 vide Ref# 000000000002 was credited to your card ending 1111 On 28/OCT/2026_value Date 28/OCT/2026")).label, "");
eq("date: day/MON/year", parseDate("28/OCT/2026"), "2026-10-28");
eq("date: December SMS read in January is last year",
  parseSms("HSBC: Dear Customer, your HSBC A/c 041234***-001 has been debited with INR 1.00- on 28DEC as payment towards card ending with 9012 . Your avl Bal is 1.00.", new Date(2027, 0, 3, 9)).date, "2026-12-28");
eq("accounts: names are optional", accountsError([{ bank: "SBI", account: { last4: "1234", name: "", upi: [] }, cards: [] }]), null);
eq("accounts: empty name shown when paid", accountsError([{ bank: "SBI", account: { last4: "1234", name: "", upi: [], names: [""] }, cards: [] }]), "Name shown when paid is empty");
eq("accounts: valid list", accountsError(MINE), null);
eq("accounts: bank with nothing yet is fine", accountsError([{ bank: "ICICI", account: null, cards: [] }]), null);
eq("accounts: same bank twice", accountsError([{ bank: "SBI", account: null, cards: [] }, { bank: "sbi", account: null, cards: [] }]), "sbi is listed twice");
eq("accounts: last 4 must be 4 digits", accountsError([{ bank: "SBI", account: { last4: "12", name: "", upi: [] }, cards: [] }]), "SBI account: last 4 digits must be 4 digits");
eq("accounts: card last 4", accountsError([{ bank: "SBI", account: null, cards: [{ last4: "", name: "", bills: [] }] }]), "SBI card: last 4 digits must be 4 digits");
eq("accounts: UPI ID needs @", accountsError([{ bank: "SBI", account: { last4: "1234", name: "", upi: ["9876543210"] }, cards: [] }]), "9876543210 is not a UPI ID (like name@bank)");
eq("accounts: empty bill name", accountsError([{ bank: "SBI", account: null, cards: [{ last4: "1234", name: "", bills: [" "] }] }]), "Bill name is empty");
eq("accounts: not a list", accountsError({}), "accounts must be a list");
eq("accountLabel", accountLabel("HSBC", { last4: "6001", name: "Savings" }), "HSBC Savings ··6001");

// Budgets: every budget is a yearly amount (docs/plans/2026-12-08-1622-feat-category-budgets-plan.md).
const yearly = (budgets, year) => {
  const entry = budgetEntry(budgets, year);
  return entry && { paise: budgetPaise(entry), from: entry.from };
};
const giftsAug = setBudget(undefined, 2026, "year", 2400000, 8);
eq("budget: a yearly amount set in Aug covers the whole year (AE1)", yearly(giftsAug, 2026), { paise: 2400000, from: 1 });
const travelAug = setBudget(undefined, 2026, "month", 500000, 8);
eq("budget: a monthly amount set in Aug covers Aug-Dec (AE2)", yearly(travelAug, 2026), { paise: 2500000, from: 8 });
eq("budget: the next year is 12 months from Jan (AE3)", yearly(travelAug, 2027), { paise: 6000000, from: 1 });
eq("budget: the first year keeps its own amount (AE3)", yearly(travelAug, 2026).paise, 2500000);
eq("budget: no budget before it was set", yearly(travelAug, 2025), null);
const travelJan = setBudget(undefined, 2026, "month", 500000, 1);
eq("budget: raising a monthly amount covers the whole year (AE4)", yearly(setBudget(travelJan, 2026, "month", 800000, 7), 2026), { paise: 9600000, from: 1 });
eq("budget: changing a yearly amount replaces it (AE5)", yearly(setBudget(giftsAug, 2026, "year", 3000000, 10), 2026), { paise: 3000000, from: 1 });
eq("budget: switching to per year keeps the months (AE6)", yearly(setBudget(travelAug, 2026, "year", 4000000, 10), 2026), { paise: 4000000, from: 8 });
const changedNextYear = setBudget(travelAug, 2027, "month", 600000, 3);
eq("budget: a change in a later year starts from Jan", yearly(changedNextYear, 2027), { paise: 7200000, from: 1 });
eq("budget: an earlier year keeps its budget after a later change", yearly(changedNextYear, 2026), { paise: 2500000, from: 8 });
eq("budget: removing the only year leaves nothing", removeBudget(travelAug, 2026), undefined);
const removedLater = removeBudget(travelAug, 2027);
eq("budget: removing in a later year keeps earlier years", [yearly(removedLater, 2026), yearly(removedLater, 2027), yearly(removedLater, 2028)],
  [{ paise: 2500000, from: 8 }, null, null]);
eq("budget: setting again after removal starts fresh", yearly(setBudget(removedLater, 2027, "month", 500000, 9), 2027), { paise: 2000000, from: 9 });

print(failures ? `[PROGRESS] ${failures}/${count} tests failed` : `[PROGRESS] All ${count} tests passed`);
if (failures) throw new Error("tests failed");
