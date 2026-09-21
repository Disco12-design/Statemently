// =========================================================
// NEDBANK STATEMENT ANALYZER
// =========================================================

const moneyToNumber = (value = "") => {
  if (value === null || value === undefined) return 0;

  let cleaned = String(value)
    .replace(/R/gi, "")
    .replace(/\s/g, "")
    .replace(/,/g, "");

  const isNegative = cleaned.includes("-") || /^\(.*\)$/.test(cleaned);

  cleaned = cleaned.replace(/[()]/g, "").replace(/[^0-9.-]/g, "");

  const number = Number(cleaned);

  if (Number.isNaN(number)) return 0;

  return isNegative ? -Math.abs(number) : number;
};

// ---------------------------------------------------------
// Clean description
// ---------------------------------------------------------

const cleanDescription = (description = "") => {
  return description
    .replace(/\s+/g, " ")
    .replace(/\s+\*/g, "")
    .trim();
};

// ---------------------------------------------------------
// Check if a string looks like a date
// ---------------------------------------------------------

const isDate = (value = "") => {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(value);
};

// ---------------------------------------------------------
// Extract money value from text
// ---------------------------------------------------------

const extractMoney = (value = "") => {
  const match = String(value).match(
    /-?\(?R?\s*[\d\s,]+(?:\.\d{2})\)?/
  );

  return match ? moneyToNumber(match[0]) : null;
};

// ---------------------------------------------------------
// Determine transaction type
// ---------------------------------------------------------

const determineTransactionType = ({
  description = "",
  amount = 0,
  debit = null,
  credit = null,
}) => {
  const lower = description.toLowerCase();

  // Explicit credit column
  if (credit !== null && credit !== 0) {
    return "credit";
  }

  // Explicit debit column
  if (debit !== null && debit !== 0) {
    return "debit";
  }

  // Negative amounts are normally debits
  if (amount < 0) {
    return "debit";
  }

  // Common Nedbank credit descriptions
  const creditKeywords = [
    "deposit",
    "cash deposit",
    "cash dep",
    "credit",
    "funds received",
    "salary",
    "wages",
    "payment received",
    "transfer received",
    "eft received",
    "internet banking received",
    "interest",
    "refund",
    "refund received",
    "reversal",
    "credit transfer",
    "incoming",
    "receipt",
    "received",
    "dividend",
  ];

  if (creditKeywords.some((keyword) => lower.includes(keyword))) {
    return "credit";
  }

  // Common debit descriptions
  const debitKeywords = [
    "payment",
    "purchase",
    "withdrawal",
    "atm",
    "cash withdrawal",
    "debit",
    "fee",
    "commission",
    "service fee",
    "bank charge",
    "monthly fee",
    "card",
    "pos",
    "debit order",
    "debitorder",
    "stop order",
    "transfer",
    "eft",
    "pay",
    "paid",
  ];

  if (debitKeywords.some((keyword) => lower.includes(keyword))) {
    return "debit";
  }

  // Default
  return "debit";
};

// ---------------------------------------------------------
// Find account number
// ---------------------------------------------------------

const extractAccountNumber = (text) => {
  const patterns = [
    /Current\s+account\s+(\d{6,})/i,
    /Account\s+(?:number|no\.?)\s*:?\s*(\d{6,})/i,
    /Account\s+number\s+(\d{6,})/i,
    /Account\s*:\s*(\d{6,})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
};

// ---------------------------------------------------------
// Find statement date
// ---------------------------------------------------------

const extractStatementDate = (text) => {
  const patterns = [
    /Statement\s+date\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i,
    /Statement\s+date\s+(\d{2}\/\d{2}\/\d{4})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
};

// ---------------------------------------------------------
// Find statement period
// ---------------------------------------------------------

const extractStatementPeriod = (text) => {
  const patterns = [
    /Statement\s+period\s*:?\s*(\d{2}\/\d{2}\/\d{4})\s*(?:-|–|—|to)\s*(\d{2}\/\d{2}\/\d{4})/i,

    /Statement\s+period\s+(\d{2}\/\d{2}\/\d{4})\s*(?:-|–|—|to)\s*(\d{2}\/\d{2}\/\d{4})/i,

    /From\s*:?\s*(\d{2}\/\d{2}\/\d{4})\s*(?:to|-|–|—)\s*(\d{2}\/\d{2}\/\d{4})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match) {
      return `${match[1]} – ${match[2]}`;
    }
  }

  return null;
};

// ---------------------------------------------------------
// Find balance information
// ---------------------------------------------------------

const extractBalance = (text, type) => {
  const patterns =
    type === "opening"
      ? [
          /Opening\s+balance\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Opening\s+balance\s+R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Balance\s+brought\s+forward\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
        ]
      : [
          /Closing\s+balance\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Closing\s+balance\s+R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Balance\s+carried\s+forward\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
        ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return moneyToNumber(match[1]);
    }
  }

  return 0;
};

// ---------------------------------------------------------
// Find totals
// ---------------------------------------------------------

const extractTotal = (text, type) => {
  const patterns =
    type === "credit"
      ? [
          /Funds\s+received\/Credits\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Funds\s+received\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Total\s+credits?\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Credits?\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
        ]
      : [
          /Funds\s+used\/Debits\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Funds\s+used\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Total\s+debits?\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
          /Debits?\s*:?\s*R?\s*([\d,\s]+(?:\.\d{2})?)/i,
        ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return moneyToNumber(match[1]);
    }
  }

  return 0;
};

// ---------------------------------------------------------
// Analyze one transaction line
// ---------------------------------------------------------

const analyzeTransactionLine = (line) => {
  if (!line) return null;

  /*
    Supported examples:

    05/07/2024 Checkers Nelspruit 244.98 31.58

    05/07/2024 Checkers Nelspruit -244.98 31.58

    123456 05/07/2024 Checkers Nelspruit 244.98 31.58

    05/07/2024 SALARY PAYMENT 15000.00 15320.50
  */

  const pattern =
    /^(?:\d{4,8}\s+)?(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?\(?R?\s*[\d,\s]+(?:\.\d{2})?\)?)\s+\*?\s*(-?\(?R?\s*[\d,\s]+(?:\.\d{2})?\)?)$/i;

  const match = line.match(pattern);

  if (!match) {
    return null;
  }

  const date = match[1];

  let description = match[2].trim();

  const amountRaw = match[3];
  const balanceRaw = match[4];

  const amount = moneyToNumber(amountRaw);
  const balance = moneyToNumber(balanceRaw);

  description = cleanDescription(description);

  const type = determineTransactionType({
    description,
    amount,
  });

  return {
    date,
    description,
    amount: Math.abs(amount),
    balance,
    type,
  };
};

// ---------------------------------------------------------
// Alternative transaction analyzer
// ---------------------------------------------------------

const analyzeFlexibleTransaction = (line) => {
  const dateMatch = line.match(/^(\d{2}\/\d{2}\/\d{4})\b/);

  if (!dateMatch) {
    return null;
  }

  const date = dateMatch[1];

  let remainder = line.substring(date.length).trim();

  /*
    Remove transaction/reference numbers that sometimes
    appear directly after the date.
  */
  remainder = remainder.replace(/^\d{4,8}\s+/, "");

  const moneyMatches = [
    ...remainder.matchAll(
      /-?\(?R?\s*[\d,\s]+(?:\.\d{2})?\)?/gi
    ),
  ];

  if (moneyMatches.length < 2) {
    return null;
  }

  const lastMoney = moneyMatches[moneyMatches.length - 1];

  const balance = moneyToNumber(lastMoney[0]);

  const amountMatch =
    moneyMatches[moneyMatches.length - 2];

  const amount = moneyToNumber(amountMatch[0]);

  const descriptionEnd = amountMatch.index;

  if (descriptionEnd === undefined) {
    return null;
  }

  let description = remainder
    .substring(0, descriptionEnd)
    .trim();

  /*
    Remove common separator characters.
  */
  description = description
    .replace(/\s{2,}/g, " ")
    .replace(/[|]+/g, " ")
    .trim();

  if (!description) {
    return null;
  }

  const type = determineTransactionType({
    description,
    amount,
  });

  return {
    date,
    description,
    amount: Math.abs(amount),
    balance,
    type,
  };
};

// ---------------------------------------------------------
// Remove duplicate transactions
// ---------------------------------------------------------

const removeDuplicateTransactions = (transactions) => {
  const seen = new Set();

  return transactions.filter((transaction) => {
    const key = [
      transaction.date,
      transaction.description,
      transaction.amount,
      transaction.balance,
      transaction.type,
    ].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);

    return true;
  });
};

// ---------------------------------------------------------
// Calculate totals from transactions
// ---------------------------------------------------------

const calculateTransactionTotals = (transactions) => {
  let credits = 0;
  let debits = 0;

  for (const transaction of transactions) {
    if (transaction.type === "credit") {
      credits += Math.abs(transaction.amount);
    } else {
      debits += Math.abs(transaction.amount);
    }
  }

  return {
    credits,
    debits,
  };
};

// =========================================================
// MAIN NEDBANK ANALYZER
// =========================================================

export function analyzeNedbank(text) {
  if (!text || typeof text !== "string") {
    return {
      bank: "Nedbank",
      accountNumber: null,
      statementDate: null,
      statementPeriod: null,
      openingBalance: 0,
      closingBalance: 0,
      totalCredits: 0,
      totalDebits: 0,
      transactions: [],
    };
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const result = {
    bank: "Nedbank",

    accountNumber: null,

    statementDate: null,

    statementPeriod: null,

    openingBalance: 0,

    closingBalance: 0,

    totalCredits: 0,

    totalDebits: 0,

    transactions: [],
  };

  // -------------------------------------------------------
  // Account information
  // -------------------------------------------------------

  result.accountNumber = extractAccountNumber(text);

  result.statementDate = extractStatementDate(text);

  result.statementPeriod = extractStatementPeriod(text);

  // -------------------------------------------------------
  // Statement balances
  // -------------------------------------------------------

  result.openingBalance = extractBalance(
    text,
    "opening"
  );

  result.closingBalance = extractBalance(
    text,
    "closing"
  );

  // -------------------------------------------------------
  // Statement totals
  // -------------------------------------------------------

  result.totalCredits = extractTotal(
    text,
    "credit"
  );

  result.totalDebits = extractTotal(
    text,
    "debit"
  );

  // -------------------------------------------------------
  // Analyze transactions
  // -------------------------------------------------------

  for (const line of lines) {
    /*
      Ignore obvious statement/header lines.
    */

    const lower = line.toLowerCase();

    if (
      lower.includes("opening balance") ||
      lower.includes("closing balance") ||
      lower.includes("statement period") ||
      lower.includes("statement date") ||
      lower.includes("funds received") ||
      lower.includes("funds used") ||
      lower.includes("account number") ||
      lower.includes("current account")
    ) {
      continue;
    }

    let transaction = analyzeTransactionLine(line);

    /*
      If the strict analyzer doesn't find it,
      try the flexible analyzer.
    */

    if (!transaction) {
      transaction = analyzeFlexibleTransaction(line);
    }

    if (!transaction) {
      continue;
    }

    /*
      Basic validation.
    */

    if (!isDate(transaction.date)) {
      continue;
    }

    if (!transaction.description) {
      continue;
    }

    if (
      transaction.description.length < 2 ||
      transaction.description.length > 250
    ) {
      continue;
    }

    result.transactions.push(transaction);
  }

  // -------------------------------------------------------
  // Remove duplicate transactions
  // -------------------------------------------------------

  result.transactions = removeDuplicateTransactions(
    result.transactions
  );

  // -------------------------------------------------------
  // Sort transactions by date
  // -------------------------------------------------------

  result.transactions.sort((a, b) => {
    const [dayA, monthA, yearA] = a.date
      .split("/")
      .map(Number);

    const [dayB, monthB, yearB] = b.date
      .split("/")
      .map(Number);

    const dateA = new Date(
      yearA,
      monthA - 1,
      dayA
    );

    const dateB = new Date(
      yearB,
      monthB - 1,
      dayB
    );

    return dateA - dateB;
  });

  // -------------------------------------------------------
  // Calculate totals from transactions
  // -------------------------------------------------------

  const calculatedTotals =
    calculateTransactionTotals(
      result.transactions
    );

  /*
    Only use calculated totals when the statement
    itself did not provide totals.
  */

  if (result.totalCredits === 0) {
    result.totalCredits =
      calculatedTotals.credits;
  }

  if (result.totalDebits === 0) {
    result.totalDebits =
      calculatedTotals.debits;
  }

  // -------------------------------------------------------
  // Try to calculate closing balance if missing
  // -------------------------------------------------------

  if (
    result.closingBalance === 0 &&
    result.openingBalance !== 0 &&
    result.transactions.length > 0
  ) {
    let calculatedBalance =
      result.openingBalance;

    for (const transaction of result.transactions) {
      if (transaction.type === "credit") {
        calculatedBalance += Math.abs(
          transaction.amount
        );
      } else {
        calculatedBalance -= Math.abs(
          transaction.amount
        );
      }
    }

    result.closingBalance =
      Number(calculatedBalance.toFixed(2));
  }

  return result;
}

// =========================================================
// DEFAULT EXPORT
// =========================================================

export const analyzeNebank = analyzeNedbank;

export default analyzeNedbank;