
// standardBusinessAnalyzer.js

const cleanAmount = (value) => {
  if (!value) return 0;

  return Number(
    value
      .replace(/,/g, "")
      .replace(/[^\d.-]/g, "")
  ) || 0;
};

const cleanDescription = (value) => {
  return value
    .replace(/\s+/g, " ")
    .trim();
};

const parseStandardDate = (value) => {
  if (!/^\d{8}$/.test(value)) return "";

  return `${value.substring(0, 4)}-${value.substring(4, 6)}-${value.substring(6, 8)}`;
};

const isFooter = (line) => {
  return (
    /^DATE\s+\d{8}/i.test(line) ||
    /^Standard Bank of South Africa/i.test(line) ||
    /^The Standard Bank/i.test(line) ||
    /^CURRENT ACCOUNT/i.test(line) ||
    /^Account\s+/i.test(line) ||
    /^Branch\s+/i.test(line) ||
    /^Page\s+Details/i.test(line)
  );
};

const isBalanceLine = (line) => {
  return /^BALANCE BROUGHT FORWARD/i.test(line);
};

export const analyzeStandardBusiness = (text) => {
  if (!text || typeof text !== "string") {
    return [];
  }

  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const transactions = [];

  let current = null;

 

  const transactionEndRegex =
    /^(.*?)\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(\d{8})\s+(-?[\d,]+\.\d{2})$/;

  const transactionWithPageRegex =
    /^\d+\s+(.*?)\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(\d{8})\s+(-?[\d,]+\.\d{2})$/;

  // Match fields-only rows (no description prefix): used for split-row format
  const fieldsOnlyRegex =
    /^(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(\d{8})\s+(-?[\d,]+\.\d{2})$/;

  let bufferedDescription = null; // Buffer for description lines that appear separately

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (isFooter(line)) {
      continue;
    }

    /*
     * Ignore balance brought forward.
     *
     * These are not actual transactions.
     */
    if (isBalanceLine(line)) {
      bufferedDescription = null; // Clear buffer on metadata lines
      continue;
    }

    let match = line.match(transactionWithPageRegex);

    if (!match) {
      match = line.match(transactionEndRegex);
    }

    // Check for fields-only row (split-row format)
    let fieldsMatch = null;
    if (!match) {
      fieldsMatch = line.match(fieldsOnlyRegex);
    }

    if (match) {
      /*
       * If there was a previous transaction waiting for
       * continuation text, save it first.
       */
      if (current) {
        transactions.push(current);
        current = null;
      }

      const hasPageNumber = /^\d+\s+/.test(line);

      const description = hasPageNumber
        ? match[1]
        : match[1];

      const serviceFee = cleanAmount(match[2]);
      const debitRaw = cleanAmount(match[3]);
      const creditRaw = cleanAmount(match[4]);
      const date = parseStandardDate(match[5]);
      const balance = cleanAmount(match[6]);

      const debit = Math.abs(debitRaw);
      const credit = Math.abs(creditRaw);

      /*
       * Service fees appear in their own column.
       * They are still a debit when no debit/credit amount
       * is present.
       */
      let finalDebit = debit;
      let finalCredit = credit;

      if (finalDebit === 0 && finalCredit === 0 && serviceFee > 0) {
        finalDebit = serviceFee;
      }

      const type = finalDebit > 0 ? 'Debit' : (finalCredit > 0 ? 'Credit' : 'Unknown');

      current = {
        date,
        description: cleanDescription(description),
        debit: finalDebit,
        credit: finalCredit,
        balance,
        fee: serviceFee,
        type
      };

      bufferedDescription = null; // Clear buffer after using description
      continue;
    } else if (fieldsMatch) {
      /*
       * Fields-only row (split-row format).
       * Use buffered description if available.
       */
      if (current) {
        transactions.push(current);
        current = null;
      }

      const serviceFee = cleanAmount(fieldsMatch[1]);
      const debitRaw = cleanAmount(fieldsMatch[2]);
      const creditRaw = cleanAmount(fieldsMatch[3]);
      const date = parseStandardDate(fieldsMatch[4]);
      const balance = cleanAmount(fieldsMatch[5]);

      const debit = Math.abs(debitRaw);
      const credit = Math.abs(creditRaw);

      let finalDebit = debit;
      let finalCredit = credit;

      if (finalDebit === 0 && finalCredit === 0 && serviceFee > 0) {
        finalDebit = serviceFee;
      }

      const type = finalDebit > 0 ? 'Debit' : (finalCredit > 0 ? 'Credit' : 'Unknown');

      current = {
        date,
        description: bufferedDescription ? cleanDescription(bufferedDescription) : 'Transaction',
        debit: finalDebit,
        credit: finalCredit,
        balance,
        fee: serviceFee,
        type
      };

      bufferedDescription = null; // Clear buffer after using description
      continue;
    }

    /*
     * Continuation line or buffered description.
     *
     * Example of split-row format:
     *
     * 1 ELECTRONIC BANKING PAYMENT TO
     * AAA11 TIGER WHEELS UJH6410:55
     *
     * The second line belongs to the transaction above it.
     * The first line (if not yet matched) is buffered as description.
     */
    if (current) {
      if (!isFooter(line)) {
        current.description = cleanDescription(
          `${current.description} ${line}`
        );
      }
    } else if (!isFooter(line)) {
      // Buffer description/page text that appears separately
      bufferedDescription = line;
    }
  }

  /*
   * Save the final transaction.
   */
  if (current) {
    transactions.push(current);
  }

  /*
   * Remove anything that isn't a genuine transaction.
   */
  return transactions.filter(transaction => {
    return (
      transaction.date &&
      (
        transaction.debit > 0 ||
        transaction.credit > 0
      )
    );
  });
};

export default analyzeStandardBusiness;