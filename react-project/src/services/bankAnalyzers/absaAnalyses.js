

const DATE_REGEX = /^\d{1,2}\/\d{1,2}\/\d{4}$/;

const DATE_AT_START_REGEX =
  /^(\d{1,2}\/\d{1,2}\/\d{4})\s+(.+)$/;

const AMOUNT_REGEX =
  /-?\d{1,3}(?:\s\d{3})*(?:\.\d{2})-?/g;

const TRAILING_AMOUNT_REGEX =
  /(-?\d{1,3}(?:\s\d{3})*(?:\.\d{2})-?)$/;


// =========================================================
// MAIN FUNCTION
// =========================================================

export function analyzeAbsa(text) {
  if (!text || typeof text !== "string") {
    return [];
  }

  const cleanedText = cleanAbsaText(text);

  const lines = cleanedText
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);

  const transactions = [];

  let currentTransaction = null;
  let previousBalance = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // -----------------------------------------------------
    // Skip known Absa headers / footer content
    // -----------------------------------------------------

    if (isAbsaNoise(line)) {
      continue;
    }

    // -----------------------------------------------------
    // Detect transaction starting with a date
    // -----------------------------------------------------

    const dateMatch = line.match(DATE_AT_START_REGEX);

    if (dateMatch) {
      // Save previous transaction first
      if (currentTransaction) {
        const finalized = finalizeTransaction(
          currentTransaction,
          previousBalance
        );

        if (finalized) {
          transactions.push(finalized);

          if (finalized.balance !== null) {
            previousBalance = finalized.balance;
          }
        }
      }

      const date = dateMatch[1];
      const remainder = dateMatch[2].trim();

      currentTransaction = {
        date,
        descriptionParts: [],
        amount: null,
        explicitDebit: false,
        explicitCredit: false,
        balance: null,
        rawLines: [line],
      };

      // ---------------------------------------------------
      // Extract transaction information from same line
      // ---------------------------------------------------

      const parsed = extractAmountsFromTransactionLine(remainder);

      currentTransaction.amount = parsed.amount;
      currentTransaction.balance = parsed.balance;

      if (parsed.description) {
        currentTransaction.descriptionParts.push(
          parsed.description
        );
      }

      if (parsed.explicitDebit) {
        currentTransaction.explicitDebit = true;
      }

      if (parsed.explicitCredit) {
        currentTransaction.explicitCredit = true;
      }

      continue;
    }

    // -----------------------------------------------------
    // Continuation line
    // -----------------------------------------------------

    if (currentTransaction) {
      currentTransaction.rawLines.push(line);

      processContinuationLine(
        currentTransaction,
        line
      );
    }
  }

  // -------------------------------------------------------
  // Final transaction
  // -------------------------------------------------------

  if (currentTransaction) {
    const finalized = finalizeTransaction(
      currentTransaction,
      previousBalance
    );

    if (finalized) {
      transactions.push(finalized);
    }
  }

  // -------------------------------------------------------
  // Remove duplicates and invalid transactions
  // -------------------------------------------------------

  return removeDuplicateTransactions(
    transactions
  );
}


// =========================================================
// CLEAN PDF TEXT
// =========================================================

function cleanAbsaText(text) {
  return text
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}


// =========================================================
// ABSA NOISE DETECTION
// =========================================================

function isAbsaNoise(line) {
  const normalized = line
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return true;
  }

  const noisePatterns = [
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

  return noisePatterns.some(
    pattern => pattern.test(normalized)
  );
}


// =========================================================
// EXTRACT AMOUNTS FROM TRANSACTION LINE
// =========================================================

function extractAmountsFromTransactionLine(line) {
  const result = {
    description: line,
    amount: null,
    balance: null,
    explicitDebit: false,
    explicitCredit: false,
  };

  if (!line) {
    return result;
  }

  // -------------------------------------------------------
  // Explicit debit amount ending with "-"
  //
  // Example:
  // Lotto Purchase (010825) 600.00-
  // -------------------------------------------------------

  const explicitDebitMatch =
    line.match(/(\d{1,3}(?:\s\d{3})*\.\d{2})-\s*$/);

  if (explicitDebitMatch) {
    result.amount = parseAbsaAmount(
      explicitDebitMatch[1]
    );

    result.explicitDebit = true;

    result.description = line
      .replace(explicitDebitMatch[0], "")
      .trim();

    return result;
  }

  // -------------------------------------------------------
  // Find all amounts
  // -------------------------------------------------------

  const amounts = [...line.matchAll(AMOUNT_REGEX)];

  if (amounts.length === 0) {
    return result;
  }

  // Usually the final number is the balance.
  // The number before it is the transaction amount.
  if (amounts.length >= 2) {
    const balanceMatch =
      amounts[amounts.length - 1];

    const amountMatch =
      amounts[amounts.length - 2];

    result.amount = parseAbsaAmount(
      amountMatch[0]
    );

    result.balance = parseAbsaAmount(
      balanceMatch[0]
    );

    const balanceStart =
      balanceMatch.index;

    const amountStart =
      amountMatch.index;

    result.description = line
      .slice(0, amountStart)
      .trim();

    return result;
  }

  // -------------------------------------------------------
  // Only one amount
  //
  // This can be:
  // - a charge
  // - an explicit transaction amount
  // - a continuation line
  // -------------------------------------------------------

  const onlyAmount = amounts[0];

  const amountValue =
    parseAbsaAmount(onlyAmount[0]);

  const beforeAmount =
    line.slice(0, onlyAmount.index).trim();

  const afterAmount =
    line
      .slice(
        onlyAmount.index + onlyAmount[0].length
      )
      .trim();

  // If text follows the amount, this is probably
  // not a simple transaction balance.
  if (afterAmount) {
    result.description =
      `${beforeAmount} ${afterAmount}`.trim();

    result.amount = amountValue;

    return result;
  }

  result.description = beforeAmount;
  result.amount = amountValue;

  return result;
}


// =========================================================
// CONTINUATION LINE PROCESSOR
// =========================================================

function processContinuationLine(
  transaction,
  line
) {
  if (!line) {
    return;
  }

  // -------------------------------------------------------
  // Ignore known non-description lines
  // -------------------------------------------------------

  if (isAbsaNoise(line)) {
    return;
  }

  // -------------------------------------------------------
  // Explicit debit line
  //
  // Example:
  // Imdte Digital Pmt (280725) 3500.00-
  // -------------------------------------------------------

  const debitMatch =
    line.match(
      /^(.+?)\s+(\d{1,3}(?:\s\d{3})*\.\d{2})-\s*$/
    );

  if (debitMatch) {
    const description = debitMatch[1].trim();

    const amount = parseAbsaAmount(
      debitMatch[2]
    );

    if (description) {
      transaction.descriptionParts.push(
        description
      );
    }

    transaction.amount =
      transaction.amount ?? amount;

    transaction.explicitDebit = true;

    return;
  }

  // -------------------------------------------------------
  // Ignore effective date lines
  // -------------------------------------------------------

  if (/^\(Effective\s+\d{1,2}\/\d{1,2}\/\d{4}\)$/i.test(line)) {
    return;
  }

  // -------------------------------------------------------
  // Ignore card number by itself
  // -------------------------------------------------------

  if (/^Card No\.\s+\d+$/i.test(line)) {
    return;
  }

  // -------------------------------------------------------
  // If line contains an amount
  // -------------------------------------------------------

  const amountMatch =
    line.match(
      /(\d{1,3}(?:\s\d{3})*\.\d{2})/
    );

  if (amountMatch) {
    const amount =
      parseAbsaAmount(amountMatch[1]);

    const description =
      line
        .replace(amountMatch[1], "")
        .trim();

    if (description) {
      transaction.descriptionParts.push(
        description
      );
    }

    if (transaction.amount === null) {
      transaction.amount = amount;
    }

    return;
  }

  // -------------------------------------------------------
  // Normal continuation description
  // -------------------------------------------------------

  transaction.descriptionParts.push(
    line
  );
}


// =========================================================
// FINALIZE TRANSACTION
// =========================================================

function finalizeTransaction(
  transaction,
  previousBalance
) {
  if (!transaction) {
    return null;
  }

  const description =
    cleanDescription(
      transaction.descriptionParts.join(" ")
    );

  if (!description) {
    return null;
  }

  // -------------------------------------------------------
  // Skip non-transaction entries
  // -------------------------------------------------------

  if (isNonTransactionDescription(description)) {
    return null;
  }

  const balance =
    transaction.balance !== null
      ? transaction.balance
      : null;

  let amount =
    transaction.amount !== null
      ? transaction.amount
      : null;

  // -------------------------------------------------------
  // Determine debit / credit
  // -------------------------------------------------------

  let debit = 0;
  let credit = 0;

  if (
    transaction.explicitDebit &&
    amount !== null
  ) {
    debit = amount;
  } else if (
    transaction.explicitCredit &&
    amount !== null
  ) {
    credit = amount;
  } else if (
    previousBalance !== null &&
    balance !== null &&
    amount !== null
  ) {
    const difference =
      roundMoney(balance - previousBalance);

    // Credit
    if (
      Math.abs(difference - amount) < 0.01
    ) {
      credit = amount;
    }

    // Debit
    else if (
      Math.abs(Math.abs(difference) - amount) <
      0.01
    ) {
      debit = amount;
    }

    // Fallback based on balance movement
    else if (difference > 0) {
      credit = amount;
    } else if (difference < 0) {
      debit = amount;
    }
  } else {
    // -----------------------------------------------------
    // No previous balance available
    // Use description-based classification
    // -----------------------------------------------------

    if (
      isLikelyCredit(description)
    ) {
      credit = amount ?? 0;
    } else {
      debit = amount ?? 0;
    }
  }

  const type =
    debit > 0
      ? "Debit"
      : credit > 0
        ? "Credit"
        : "Unknown";

  return {
    date: normalizeAbsaDate(
      transaction.date
    ),

    description,

    debit: roundMoney(debit),

    credit: roundMoney(credit),

    balance:
      balance !== null
        ? roundMoney(balance)
        : null,

    type,
  };
}


// =========================================================
// DESCRIPTION CLEANING
// =========================================================

function cleanDescription(description) {
  return description
    .replace(/\s+/g, " ")
    .replace(/\s+\./g, ".")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim();
}


// =========================================================
// NON TRANSACTION DESCRIPTIONS
// =========================================================

function isNonTransactionDescription(
  description
) {
  const normalized =
    description.toLowerCase();

  const ignored = [
    "bal brought forward",
    "balance brought forward",
    "your transactions",
    "your transactions continued",
    "transaction description",
    "date transaction description",
  ];

  return ignored.some(
    value =>
      normalized === value
  );
}


// =========================================================
// CREDIT CLASSIFICATION
// =========================================================

function isLikelyCredit(description) {
  const text =
    description.toLowerCase();

  const creditKeywords = [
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

  return creditKeywords.some(
    keyword =>
      text.includes(keyword)
  );
}


// =========================================================
// TRANSACTION CLASSIFICATION
// =========================================================

function classifyAbsaTransaction(
  description,
  debit,
  credit
) {
  const text =
    description.toLowerCase();

  // -------------------------------------------------------
  // Income
  // -------------------------------------------------------

  if (
    credit > 0 &&
    (
      text.includes("salary") ||
      text.includes("beacon payment") ||
      text.includes("payment aug")
    )
  ) {
    return "Income";
  }

  // -------------------------------------------------------
  // Lotto
  // -------------------------------------------------------

  if (
    text.includes("lotto winnings")
  ) {
    return "Lotto Winnings";
  }

  if (
    text.includes("lotto purchase")
  ) {
    return "Lotto";
  }

  // -------------------------------------------------------
  // Bank Charges
  // -------------------------------------------------------

  if (
    text.includes("transaction fee") ||
    text.includes("monthly acc fee") ||
    text.includes("archive stmt enq") ||
    text.includes("proof of paymt sms")
  ) {
    return "Bank Charges";
  }

  // -------------------------------------------------------
  // ATM / Cash
  // -------------------------------------------------------

  if (
    text.includes("atm withdrawal")
  ) {
    return "Cash Withdrawal";
  }

  if (
    text.includes("cash acceptor dep")
  ) {
    return "Cash Deposit";
  }

  // -------------------------------------------------------
  // PayShap
  // -------------------------------------------------------

  if (
    text.includes("payshap ext debit")
  ) {
    return "PayShap";
  }

  if (
    text.includes("payshap ext credit")
  ) {
    return "PayShap Income";
  }

  // -------------------------------------------------------
  // Transfers
  // -------------------------------------------------------

  if (
    text.includes("digital transf") ||
    text.includes("digital payment") ||
    text.includes("immediate trf") ||
    text.includes("transfer from")
  ) {
    if (credit > 0) {
      return "Transfer Income";
    }

    return "Transfer";
  }

  // -------------------------------------------------------
  // Loans
  // -------------------------------------------------------

  if (
    text.includes("loan") ||
    text.includes("rcs loan")
  ) {
    return "Loan Payment";
  }

  // -------------------------------------------------------
  // Insurance
  // -------------------------------------------------------

  if (
    text.includes("outsurance") ||
    text.includes("sbd life")
  ) {
    return "Insurance";
  }

  // -------------------------------------------------------
  // Vehicle / Tracking
  // -------------------------------------------------------

  if (
    text.includes("cartrack")
  ) {
    return "Vehicle";
  }

  // -------------------------------------------------------
  // Entertainment / Subscription
  // -------------------------------------------------------

  if (
    text.includes("m-choice")
  ) {
    return "Entertainment";
  }

  // -------------------------------------------------------
  // Airtime
  // -------------------------------------------------------

  if (
    text.includes("airtime")
  ) {
    return "Airtime";
  }

  // -------------------------------------------------------
  // Electricity
  // -------------------------------------------------------

  if (
    text.includes("prepaid") &&
    text.includes("electricity")
  ) {
    return "Electricity";
  }

  // -------------------------------------------------------
  // Groceries
  // -------------------------------------------------------

  if (
    text.includes("superspar") ||
    text.includes("shoprite") ||
    text.includes("woolworth")
  ) {
    return "Groceries";
  }

  // -------------------------------------------------------
  // Fuel
  // -------------------------------------------------------

  if (
    text.includes("engen") ||
    text.includes("shell") ||
    text.includes("bp ") ||
    text.includes("petrol")
  ) {
    return "Fuel";
  }

  // -------------------------------------------------------
  // Building / Hardware
  // -------------------------------------------------------

  if (
    text.includes("buco")
  ) {
    return "Hardware";
  }

  // -------------------------------------------------------
  // Food
  // -------------------------------------------------------

  if (
    text.includes("wimpy") ||
    text.includes("restaurant") ||
    text.includes("dlish")
  ) {
    return "Food";
  }

  // -------------------------------------------------------
  // Liquor
  // -------------------------------------------------------

  if (
    text.includes("liquorshop")
  ) {
    return "Liquor";
  }

  // -------------------------------------------------------
  // Generic POS
  // -------------------------------------------------------

  if (
    text.includes("pos purchase")
  ) {
    return "Card Purchase";
  }

  // -------------------------------------------------------
  // Credit
  // -------------------------------------------------------

  if (
    credit > 0
  ) {
    return "Income";
  }

  // -------------------------------------------------------
  // Generic debit
  // -------------------------------------------------------

  if (
    debit > 0
  ) {
    return "Expense";
  }

  return "Unknown";
}


// =========================================================
// AMOUNT CONVERSION
// =========================================================

function parseAbsaAmount(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  let cleaned =
    String(value)
      .replace(/\s/g, "")
      .replace(/,/g, "")
      .trim();

  let negative = false;

  if (cleaned.endsWith("-")) {
    negative = true;
    cleaned =
      cleaned.slice(0, -1);
  }

  const number =
    parseFloat(cleaned);

  if (Number.isNaN(number)) {
    return null;
  }

  return negative
    ? -number
    : number;
}


// =========================================================
// DATE NORMALIZATION
// =========================================================

function normalizeAbsaDate(date) {
  if (!date) {
    return "";
  }

  const parts =
    date.split("/");

  if (parts.length !== 3) {
    return date;
  }

  const day =
    parts[0].padStart(2, "0");

  const month =
    parts[1].padStart(2, "0");

  const year =
    parts[2];

  return `${day}/${month}/${year}`;
}


function roundMoney(value) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(Number(value))
  ) {
    return 0;
  }

  return Math.round(
    (Number(value) + Number.EPSILON) *
      100
  ) / 100;
}


function removeDuplicateTransactions(
  transactions
) {
  const seen = new Set();

  return transactions.filter(
    transaction => {
      const key = [
        transaction.date,
        transaction.description,
        transaction.debit.toFixed(2),
        transaction.credit.toFixed(2),
        transaction.balance !== null
          ? transaction.balance.toFixed(2)
          : "",
      ].join("|");

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);

      return true;
    }
  );
}


export function isAbsaStatement(text) {
  if (!text || typeof text !== "string") {
    return false;
  }

  const normalized =
    text.toLowerCase();

  const indicators = [
    "absa bank limited",
    "absa bank ltd",
    "cheque account statement",
    "cheque account number",
    "your transactions",
    "absa current account",
  ];

  const matches =
    indicators.filter(
      indicator =>
        normalized.includes(indicator)
    );

  return matches.length >= 2;
}


export default analyzeAbsa;