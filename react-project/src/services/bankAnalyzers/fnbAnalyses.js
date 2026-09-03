

export function analyzeFnb(text) {
  // ----------------------------------------------------------
  // SAFETY CHECK
  // ----------------------------------------------------------

  if (!text || typeof text !== 'string') {
    return [];
  }

  // ----------------------------------------------------------
  // CLEAN THE EXTRACTED PDF TEXT
  // ----------------------------------------------------------

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // ----------------------------------------------------------
  // FIND THE TRANSACTION SECTION
  // ----------------------------------------------------------

  const transactionStart = lines.findIndex((line) =>
    line.toLowerCase().includes('transactions in rand')
  );

  if (transactionStart === -1) {
    return [];
  }

  // ----------------------------------------------------------
  // FIND STATEMENT YEAR
  //
  // Example:
  //
  // Statement Period : 22 October 2025 to 22 November 2025
  // ----------------------------------------------------------

  let statementYear = new Date().getFullYear().toString();

  const statementYearMatch = text.match(
    /Statement Period\s*:\s*\d{1,2}\s+\w+\s+(\d{4})/i
  );

  if (statementYearMatch) {
    statementYear = statementYearMatch[1];
  }

  // ----------------------------------------------------------
  // MONTH MAP
  // ----------------------------------------------------------

  const months = {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12',
  };

  // ----------------------------------------------------------
  // TRANSACTION SECTION STOP CONDITIONS
  // ----------------------------------------------------------

  const stopPatterns = [
    /^closing balance\b/i,
    /^turnover for statement period/i,
    /^no\. credit transactions/i,
    /^no\. debit transactions/i,
    /^please contact us/i,
    /^for more information/i,
    /^\*\*for the latest credit rates/i,
    /^\*debit rate/i,
    /^first national bank/i,
    /^on \d{1,2}\s+\w+\s+\d{4}/i,
  ];

  // ----------------------------------------------------------
  // RESULT ARRAY
  // ----------------------------------------------------------

  const transactions = [];

  // ----------------------------------------------------------
  // PROCESS EACH LINE
  // ----------------------------------------------------------

  for (let i = transactionStart + 1; i < lines.length; i++) {
    const line = lines[i];

    // --------------------------------------------------------
    // STOP WHEN WE REACH THE FOOTER
    // --------------------------------------------------------

    if (stopPatterns.some((pattern) => pattern.test(line))) {
      break;
    }

    // --------------------------------------------------------
    // IGNORE COLUMN HEADINGS
    // --------------------------------------------------------

    if (
      /^accrued\b/i.test(line) ||
      /^date description amount balance/i.test(line) ||
      /^bank charges/i.test(line)
    ) {
      continue;
    }

    // --------------------------------------------------------
    // IGNORE PAGE / ACCOUNT FOOTERS
    // --------------------------------------------------------

    if (
      /^xstzfn/i.test(line) ||
      /^page \d+ of \d+/i.test(line) ||
      /^delivery method/i.test(line) ||
      /^branch number/i.test(line) ||
      /^ns\//i.test(line) ||
      /^313 313/i.test(line)
    ) {
      continue;
    }

    // --------------------------------------------------------
    // FIND TRANSACTION DATE
    //
    // Examples:
    //
    // 22 Oct
    // 31 Oct
    // 01 Nov
    // 17 Nov
    // 22 Nov
    // --------------------------------------------------------

    const dateMatch = line.match(
      /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i
    );

    if (!dateMatch) {
      continue;
    }

    const day = dateMatch[1].padStart(2, '0');

    const monthText = dateMatch[2].toLowerCase();

    const month = months[monthText];

    if (!month) {
      continue;
    }

    // --------------------------------------------------------
    // BUILD DATE
    // --------------------------------------------------------

    const date = `${statementYear}-${month}-${day}`;

    // --------------------------------------------------------
    // REMOVE DATE FROM THE LINE
    // --------------------------------------------------------

    let remainder = line
      .replace(
        /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i,
        ''
      )
      .trim();

    if (!remainder) {
      continue;
    }

    // --------------------------------------------------------
    // FIND ALL MONETARY VALUES
    //
    // Examples:
    //
    // 10,716.37Cr
    // 10,617.85Cr
    // 1,500.00
    // 8,913.85Cr
    // 1.60
    // --------------------------------------------------------

    const moneyRegex = /(\d[\d,]*\.\d{2})(Cr)?/gi;

    const moneyValues = [];

    let moneyMatch;

    while ((moneyMatch = moneyRegex.exec(remainder)) !== null) {
      moneyValues.push({
        raw: moneyMatch[1],

        value: parseAmount(moneyMatch[1]),

        isCredit: Boolean(moneyMatch[2]),

        start: moneyMatch.index,

        end: moneyRegex.lastIndex,
      });
    }

    // --------------------------------------------------------
    // A VALID FNB TRANSACTION MUST HAVE AT LEAST:
    //
    // Amount + Balance
    // --------------------------------------------------------

    if (moneyValues.length < 2) {
      continue;
    }

    // --------------------------------------------------------
    // FNB TRANSACTION STRUCTURE
    //
    // Normal:
    //
    // Amount Balance
    //
    // Example:
    //
    // 1,500.00 8,913.85Cr
    //
    // --------------------------------------------------------
    //
    // With bank charge:
    //
    // Amount Balance BankCharge
    //
    // Example:
    //
    // 50.00 0.57Cr 1.60
    //
    // --------------------------------------------------------

    let amountInfo;
    let balanceInfo;
    let bankChargeInfo = null;

    if (moneyValues.length === 2) {
      // ------------------------------------------------------
      // NORMAL TRANSACTION
      // ------------------------------------------------------

      amountInfo = moneyValues[0];

      balanceInfo = moneyValues[1];
    } else {
      // ------------------------------------------------------
      // TRANSACTION WITH BANK CHARGE
      // ------------------------------------------------------

      amountInfo = moneyValues[moneyValues.length - 3];

      balanceInfo = moneyValues[moneyValues.length - 2];

      bankChargeInfo = moneyValues[moneyValues.length - 1];
    }

    // --------------------------------------------------------
    // SAFETY CHECK
    // --------------------------------------------------------

    if (!amountInfo || !balanceInfo) {
      continue;
    }

    if (
      !Number.isFinite(amountInfo.value) ||
      !Number.isFinite(balanceInfo.value)
    ) {
      continue;
    }

    // --------------------------------------------------------
    // DESCRIPTION
    //
    // Everything before the transaction amount.
    //
    // Example:
    //
    // FNB App Payment To Dzire_Tyme
    //
    // --------------------------------------------------------

    let description = remainder
      .substring(0, amountInfo.start)
      .trim();

    // --------------------------------------------------------
    // NORMALIZE SPACES
    // --------------------------------------------------------

    description = description.replace(/\s+/g, ' ').trim();

    // --------------------------------------------------------
    // TRANSACTIONS WITHOUT A DESCRIPTION
    //
    // Example:
    //
    // 22 Oct 2.00 98.52
    //
    // --------------------------------------------------------

    if (!description) {
      description = 'Bank Transaction';
    }

    // --------------------------------------------------------
    // DETERMINE CREDIT OR DEBIT
    //
    // FNB places "Cr" after the amount for credits.
    //
    // Credit:
    //
    // 250.00Cr
    //
    // Debit:
    //
    // 250.00
    // --------------------------------------------------------

    const isCredit = amountInfo.isCredit;

    const type = isCredit ? 'Credit' : 'Debit';

    // --------------------------------------------------------
    // CREDIT / DEBIT VALUES
    // --------------------------------------------------------

    const debit = isCredit ? 0 : amountInfo.value;

    const credit = isCredit ? amountInfo.value : 0;

    // --------------------------------------------------------
    // SIGNED AMOUNT
    //
    // Credit = positive
    // Debit = negative
    // --------------------------------------------------------

    const signedAmount = isCredit
      ? amountInfo.value
      : -amountInfo.value;

    // --------------------------------------------------------
    // BANK CHARGE
    // --------------------------------------------------------

    let bankCharge = 0;

    if (bankChargeInfo) {
      bankCharge = bankChargeInfo.value;
    }

    // --------------------------------------------------------
    // ADD TRANSACTION
    // --------------------------------------------------------

    transactions.push({
      date,

      description,

      debit,

      credit,

      amount: signedAmount,

      balance: balanceInfo.value,

      bankCharge,

      type,
    });
  }

  // ----------------------------------------------------------
  // RETURN TRANSACTIONS
  // ----------------------------------------------------------

  return transactions;
}

// ============================================================
// PARSE MONETARY VALUE
// ============================================================
//
// Converts:
//
// 10,716.37
// 1,500.00
// 121.03
//
// Into:
//
// 10716.37
// 1500
// 121.03
// ============================================================

function parseAmount(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const cleaned = String(value)
    .replace(/R/gi, '')
    .replace(/,/g, '')
    .replace(/\s/g, '')
    .trim();

  const number = Number(cleaned);

  return Number.isFinite(number) ? number : null;
}