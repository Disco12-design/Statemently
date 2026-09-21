const DATE_REGEX = /^\d{1,2}\/\d{1,2}\/\d{4}$/;
const DATE_AT_START_REGEX = /^(\d{1,2}\/\d{1,2}\/\d{4})\s+(.+)$/;
const AMOUNT_REGEX = /-?\d{1,3}(?:\s\d{3})*(?:\.\d{2})-?/g;
const TRAILING_AMOUNT_REGEX = /(-?\d{1,3}(?:\s\d{3})*(?:\.\d{2})-?)$/;

export function analyzeAbsa(text) {
  if (!text || typeof text !== "string") return [];

  const lines = cleanAbsaText(text)
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean);

  const transactions = [];
  let current = null;
  let previousBalance = null;

  for (const line of lines) {
    if (isAbsaNoise(line)) continue;

    const dateMatch = line.match(DATE_AT_START_REGEX);
    if (dateMatch) {
      if (current) {
        const finalized = finalizeTransaction(current, previousBalance);
        if (finalized) {
          transactions.push(finalized);
          if (finalized.balance !== null) previousBalance = finalized.balance;
        }
      }

      const [_, date, remainder] = dateMatch;
      const parsed = extractAmountsFromTransactionLine(remainder.trim());

      current = {
        date,
        descriptionParts: parsed.description ? [parsed.description] : [],
        amount: parsed.amount,
        explicitDebit: parsed.explicitDebit,
        explicitCredit: parsed.explicitCredit,
        balance: parsed.balance,
        rawLines: [line],
      };
      continue;
    }

    if (current) {
      current.rawLines.push(line);
      processContinuationLine(current, line);
    }
  }

  if (current) {
    const finalized = finalizeTransaction(current, previousBalance);
    if (finalized) transactions.push(finalized);
  }

  return removeDuplicateTransactions(transactions);
}

// -------------------------
// Helpers: cleaning & noise
// -------------------------

function cleanAbsaText(text) {
  return text
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function isAbsaNoise(line) {
  const n = line.toLowerCase().replace(/\s+/g, " ").trim();
  if (!n) return true;

  const patterns = [
    /^--- page \d+ ---$/i,
    /^estamp$/i,
    /^general enquiries$/i,
    /^08600 08600$/i,
    /^return address:/i,
    /^absa bank ltd$/i,
    /^private bag/i,
    /^cheque account number:/i,
    /^your transactions$/i,
    /^your transactions \(continued\)$/i,
    /^date transaction description/i,
    /^charge debit amount credit amount balance$/i,
    /^account summary:/i,
    /^balance brought forward/i,
    /^deposits/i,
    /^sundry credits/i,
    /^cash, cheque and atm withdrawals/i,
    /^sundry debits/i,
    /^charges/i,
    /^overdraft limit/i,
    /^account type:/i,
    /^issued on:/i,
    /^statement no:/i,
    /^client vat reg no:/i,
    /^our privacy notice/i,
    /^page \d+ of \d+/i,
    /^authorised financial services provider/i,
    /^registered credit provider/i,
    /^registration number/i,
    /^vat registration number/i,
    /^csp\d+/i,
    /^your pricing plan/i,
    /^credit interest rate/i,
    /^debit interest rate/i,
    /^excess interest rate/i,
    /^\* = vat/i,
    /^card no\./i,
    /^\(effective/i,
    /^account number:/i,
    /^malelane$/i,
    /^nelspruit$/i,
    /^1200$/i,
    /^1320$/i,
    /^000 \d+/i,
    /^008\d+$/i,
    /^\d{8,}$/i,
  ];

  return patterns.some(p => p.test(n));
}

// -------------------------
// Amount extraction
// -------------------------

function extractAmountsFromTransactionLine(line) {
  const result = {
    description: line,
    amount: null,
    balance: null,
    explicitDebit: false,
    explicitCredit: false,
  };

  if (!line) return result;

  // Explicit debit ending with "-"
  const explicitDebitMatch = line.match(/(\d{1,3}(?:\s\d{3})*\.\d{2})-\s*$/);
  if (explicitDebitMatch) {
    result.amount = parseAbsaAmount(explicitDebitMatch[1]);
    result.explicitDebit = true;
    result.description = line.replace(explicitDebitMatch[0], "").trim();
    return result;
  }

  const amounts = [...line.matchAll(AMOUNT_REGEX)];
  if (!amounts.length) return result;

  if (amounts.length >= 2) {
    const balanceMatch = amounts[amounts.length - 1];
    const amountMatch = amounts[amounts.length - 2];

    result.amount = parseAbsaAmount(amountMatch[0]);
    result.balance = parseAbsaAmount(balanceMatch[0]);
    result.description = line.slice(0, amountMatch.index).trim();
    return result;
  }

  const [onlyAmount] = amounts;
  const amountValue = parseAbsaAmount(onlyAmount[0]);
  const before = line.slice(0, onlyAmount.index).trim();
  const after = line.slice(onlyAmount.index + onlyAmount[0].length).trim();

  if (after) {
    result.description = `${before} ${after}`.trim();
  } else {
    result.description = before;
  }

  result.amount = amountValue;
  return result;
}

// -------------------------
// Continuation lines
// -------------------------

function processContinuationLine(transaction, line) {
  if (!line || isAbsaNoise(line)) return;

  // Explicit debit line
  const debitMatch = line.match(/^(.+?)\s+(\d{1,3}(?:\s\d{3})*\.\d{2})-\s*$/);
  if (debitMatch) {
    const [_, desc, amt] = debitMatch;
    if (desc.trim()) transaction.descriptionParts.push(desc.trim());
    transaction.amount ??= parseAbsaAmount(amt);
    transaction.explicitDebit = true;
    return;
  }

  // Ignore effective date & card-only lines
  if (/^\(Effective\s+\d{1,2}\/\d{1,2}\/\d{4}\)$/i.test(line)) return;
  if (/^Card No\.\s+\d+$/i.test(line)) return;

  const amountMatch = line.match(/(\d{1,3}(?:\s\d{3})*\.\d{2})/);
  if (amountMatch) {
    const amount = parseAbsaAmount(amountMatch[1]);
    const desc = line.replace(amountMatch[1], "").trim();
    if (desc) transaction.descriptionParts.push(desc);
    if (transaction.amount === null) transaction.amount = amount;
    return;
  }

  transaction.descriptionParts.push(line);
}

// -------------------------
// Finalize transaction
// -------------------------

function finalizeTransaction(transaction, previousBalance) {
  if (!transaction) return null;

  const description = cleanDescription(transaction.descriptionParts.join(" "));
  if (!description || isNonTransactionDescription(description)) return null;

  const balance = transaction.balance !== null ? transaction.balance : null;
  let amount = transaction.amount !== null ? transaction.amount : null;

  let debit = 0;
  let credit = 0;

  if (transaction.explicitDebit && amount !== null) {
    debit = amount;
  } else if (transaction.explicitCredit && amount !== null) {
    credit = amount;
  } else if (previousBalance !== null && balance !== null && amount !== null) {
    const diff = roundMoney(balance - previousBalance);

    if (Math.abs(diff - amount) < 0.01) {
      credit = amount;
    } else if (Math.abs(Math.abs(diff) - amount) < 0.01) {
      debit = amount;
    } else if (diff > 0) {
      credit = amount;
    } else if (diff < 0) {
      debit = amount;
    }
  } else {
    if (isLikelyCredit(description)) {
      credit = amount ?? 0;
    } else {
      debit = amount ?? 0;
    }
  }

  const type = debit > 0 ? "Debit" : credit > 0 ? "Credit" : "Unknown";

  return {
    date: normalizeAbsaDate(transaction.date),
    description,
    debit: roundMoney(debit),
    credit: roundMoney(credit),
    balance: balance !== null ? roundMoney(balance) : null,
    type,
  };
}

// -------------------------
// Description helpers
// -------------------------

function cleanDescription(description) {
  return description
    .replace(/\s+/g, " ")
    .replace(/\s+\./g, ".")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim();
}

function isNonTransactionDescription(description) {
  const n = description.toLowerCase();
  const ignored = [
    "bal brought forward",
    "balance brought forward",
    "your transactions",
    "your transactions continued",
    "transaction description",
    "date transaction description",
  ];
  return ignored.some(v => n === v);
}

function isLikelyCredit(description) {
  const text = description.toLowerCase();
  const keywords = [
    "winnings",
    "credit",
    "deposit",
    "cash acceptor dep",
    "transfer from",
    "immediate trf cr",
    "digital transf cr",
    "acb credit",
    "payshap ext credit",
    "beacon payment",
    "salary",
    "payment aug",
    "refund",
    "interest rebate",
  ];
  return keywords.some(k => text.includes(k));
}

// -------------------------
// Classification
// -------------------------

function classifyAbsaTransaction(description, debit, credit) {
  const text = description.toLowerCase();

  if (credit > 0 && (text.includes("salary") || text.includes("beacon payment") || text.includes("payment aug"))) {
    return "Income";
  }
  if (text.includes("lotto winnings")) return "Lotto Winnings";
  if (text.includes("lotto purchase")) return "Lotto";

  if (
    text.includes("transaction fee") ||
    text.includes("monthly acc fee") ||
    text.includes("archive stmt enq") ||
    text.includes("proof of paymt sms")
  ) {
    return "Bank Charges";
  }

  if (text.includes("atm withdrawal")) return "Cash Withdrawal";
  if (text.includes("cash acceptor dep")) return "Cash Deposit";

  if (text.includes("payshap ext debit")) return "PayShap";
  if (text.includes("payshap ext credit")) return "PayShap Income";

  if (
    text.includes("digital transf") ||
    text.includes("digital payment") ||
    text.includes("immediate trf") ||
    text.includes("transfer from")
  ) {
    return credit > 0 ? "Transfer Income" : "Transfer";
  }

  if (text.includes("loan") || text.includes("rcs loan")) return "Loan Payment";
  if (text.includes("outsurance") || text.includes("sbd life")) return "Insurance";
  if (text.includes("cartrack")) return "Vehicle";
  if (text.includes("m-choice")) return "Entertainment";
  if (text.includes("airtime")) return "Airtime";
  if (text.includes("prepaid") && text.includes("electricity")) return "Electricity";

  if (text.includes("superspar") || text.includes("shoprite") || text.includes("woolworth")) {
    return "Groceries";
  }

  if (text.includes("engen") || text.includes("shell") || text.includes("bp ") || text.includes("petrol")) {
    return "Fuel";
  }

  if (text.includes("buco")) return "Hardware";
  if (text.includes("wimpy") || text.includes("restaurant") || text.includes("dlish")) return "Food";
  if (text.includes("liquorshop")) return "Liquor";
  if (text.includes("pos purchase")) return "Card Purchase";

  if (credit > 0) return "Income";
  if (debit > 0) return "Expense";

  return "Unknown";
}

// -------------------------
// Parsing & formatting
// -------------------------

function parseAbsaAmount(value) {
  if (value == null) return null;

  let cleaned = String(value).replace(/\s/g, "").replace(/,/g, "").trim();
  let negative = false;

  if (cleaned.endsWith("-")) {
    negative = true;
    cleaned = cleaned.slice(0, -1);
  }

  const number = parseFloat(cleaned);
  return Number.isNaN(number) ? null : negative ? -number : number;
}

function normalizeAbsaDate(date) {
  if (!date) return "";
  const [d, m, y] = date.split("/");
  if (!d || !m || !y) return date;
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
}

function roundMoney(value) {
  if (value == null || Number.isNaN(Number(value))) return 0;
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function removeDuplicateTransactions(transactions) {
  const seen = new Set();
  return transactions.filter(t => {
    const key = [
      t.date,
      t.description,
      t.debit.toFixed(2),
      t.credit.toFixed(2),
      t.balance !== null ? t.balance.toFixed(2) : "",
    ].join("|");

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isAbsaStatement(text) {
  if (!text || typeof text !== "string") return false;

  const n = text.toLowerCase();
  const indicators = [
    "absa bank limited",
    "absa bank ltd",
    "cheque account statement",
    "cheque account number",
    "your transactions",
    "absa current account",
  ];

  return indicators.filter(i => n.includes(i)).length >= 2;
}

export default analyzeAbsa;