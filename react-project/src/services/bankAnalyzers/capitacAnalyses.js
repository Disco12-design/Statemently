
// ============================================================
// CAPITEC BANK STATEMENT ANALYZER
//
// Capitec PDF text format:
//
// 23/10/2024 Checkers Nelspruit (Card 2538) Groceries -244.98 31.58
// 24/10/2024 Live Better Round-up Transfer Transfer -1.02 30.56
// 27/10/2024 Payment Received: S Ngobeni Other Income 200.00 230.56
// 31/10/2024 Interest Received Interest 0.37 189.88
//
// Structure:
//
// DATE
// DESCRIPTION
// CATEGORY
// AMOUNT
// BALANCE
//
// Negative amount = DEBIT
// Positive amount = CREDIT
// ============================================================


// ============================================================
// CAPITEC TRANSACTION LINE REGEX
//
// Capture groups:
//
// 1 = date
// 2 = description + category
// 3 = signed amount
// 4 = balance
//
// We deliberately do NOT use a generic "grab all numbers"
// approach.
//
// The line must contain:
//
// DD/MM/YYYY
// description
// signed amount with 2 decimals
// balance with 2 decimals
// ============================================================

const CAPITEC_TRANSACTION_PATTERN =
  /^(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?\d+(?:,\d{3})*\.\d{2})\s+(-?\d+(?:,\d{3})*\.\d{2})$/


// ============================================================
// CAPITEC HEADER / FOOTER NOISE
// ============================================================

const CAPITEC_NOISE_PATTERNS = [

  /^page\s+\d+/i,

  /^capitec\s+bank/i,

  /^statement/i,

  /^account\s+statement/i,

  /^transaction\s+history/i,

  /^date\s+description/i,

  /^date\s+details/i,

  /^opening\s+balance/i,

  /^closing\s+balance/i,

  /^available\s+balance/i,

  /^account\s+number/i,

  /^account\s+holder/i,

  /^branch\s+code/i,

  /^account\s+type/i,

  /^\*?\s*includes\s+vat/i,

  /^24hr\s+client\s+care/i,

  /^clientcare@capitecbank\.co\.za/i,

  /^capitecbank\.co\.za/i,

  /^capitec\s+bank\s+is\s+an\s+authorised/i,

  /^unique\s+document\s+no/i,

]


// ============================================================
// MONEY CLEANER
// ============================================================

function cleanMoney(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return null
  }

  let text =
    String(value)
      .trim()
      .replace(/\s+/g, '')
      .replace(/,/g, '')


  const number =
    Number(text)


  if (
    !Number.isFinite(number)
  ) {
    return null
  }


  return number
}


// ============================================================
// NORMALIZE TEXT
// ============================================================

function normalizeCapitecText(text) {

  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}


// ============================================================
// DATE FORMATTER
//
// Input:
//
// 23/10/2024
//
// Output:
//
// 23 Oct 2024
// ============================================================

function formatCapitecDate(dateString) {

  if (!dateString) {
    return null
  }


  const match =
    dateString.match(
      /^(\d{2})\/(\d{2})\/(\d{4})$/
    )


  if (!match) {
    return null
  }


  const day =
    Number(match[1])

  const month =
    Number(match[2])

  const year =
    Number(match[3])


  const date =
    new Date(
      year,
      month - 1,
      day
    )


  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return null
  }


  return date.toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }
  )
}


// ============================================================
// NOISE DETECTION
// ============================================================

function isCapitecNoise(line) {

  if (!line) {
    return true
  }


  return CAPITEC_NOISE_PATTERNS.some(
    pattern =>
      pattern.test(line.trim())
  )
}


// ============================================================
// TRANSACTION LINE DETECTION
// ============================================================

function isCapitecTransactionLine(line) {

  if (!line) {
    return false
  }


  return CAPITEC_TRANSACTION_PATTERN.test(
    line.trim()
  )
}


// ============================================================
// CAPITEC TRANSACTION EXTRACTION
//
// Capture groups only.
//
// No guessing which number is the amount.
// No balance-delta calculation required.
//
// Example:
//
// 23/10/2024 Checkers Nelspruit (Card 2538) Groceries -244.98 31.58
//
// group 1 = 23/10/2024
// group 2 = Checkers Nelspruit (Card 2538) Groceries
// group 3 = -244.98
// group 4 = 31.58
// ============================================================

function extractCapitecTransaction(line) {

  const match =
    line
      .trim()
      .match(
        CAPITEC_TRANSACTION_PATTERN
      )


  if (!match) {
    return null
  }


  const date =
    formatCapitecDate(
      match[1]
    )


  const description =
    match[2]
      .trim()


  const signedAmount =
    cleanMoney(
      match[3]
    )


  const balance =
    cleanMoney(
      match[4]
    )


  if (
    signedAmount === null ||
    balance === null
  ) {
    return null
  }


  return {

    date,

    description,

    amount:
      Math.abs(signedAmount),

    signedAmount,

    balance,

  }
}


// ============================================================
// DESCRIPTION CLEANER
// ============================================================

function cleanCapitecDescription(
  description
) {

  if (!description) {
    return 'Unknown Transaction'
  }


  let result =
    String(description)


  result =
    result
      .replace(
        /\s+/g,
        ' '
      )
      .trim()


  return (
    result ||
    'Unknown Transaction'
  )
}


// ============================================================
// CAPITEC TYPE DETERMINATION
//
// THIS IS THE IMPORTANT PART.
//
// Capitec gives us an explicit transaction sign.
//
// Negative:
//
// -244.98
//
// means:
//
// Debit = 244.98
// Credit = 0
//
// Positive:
//
// 200.00
//
// means:
//
// Debit = 0
// Credit = 200.00
//
// We therefore DO NOT use balance movement to determine
// Debit/Credit.
// ============================================================

function determineCapitecType(
  signedAmount
) {

  if (
    signedAmount < 0
  ) {

    return {

      debit:
        Math.abs(signedAmount),

      credit:
        0,

      type:
        'Debit',

    }
  }


  if (
    signedAmount > 0
  ) {

    return {

      debit:
        0,

      credit:
        Math.abs(signedAmount),

      type:
        'Credit',

    }
  }


  return {

    debit:
      0,

    credit:
      0,

    type:
      'Unknown',

  }
}


// ============================================================
// CONTINUATION LINE DETECTION
//
// Capitec can split a description across PDF lines.
//
// Example:
//
// 30/10/2024 The Crazy Store Nelspr Nelspruit (Card 2538) Other Personal & -39.98 189.88
// Family
//
// "Family" belongs to the previous transaction.
//
// We only attach continuation lines when they are NOT:
//
// - another transaction
// - header
// - footer
// - page information
// ============================================================

function isCapitecContinuationLine(
  line
) {

  if (!line) {
    return false
  }


  const trimmed =
    line.trim()


  if (!trimmed) {
    return false
  }


  if (
    isCapitecTransactionLine(
      trimmed
    )
  ) {
    return false
  }


  if (
    isCapitecNoise(
      trimmed
    )
  ) {
    return false
  }


  // Lines containing the Capitec footer
  // are never transaction continuations.

  if (
    /capitecbank\.co\.za/i.test(trimmed)
  ) {
    return false
  }


  if (
    /client\s+care/i.test(trimmed)
  ) {
    return false
  }


  if (
    /unique\s+document/i.test(trimmed)
  ) {
    return false
  }


  return true
}


// ============================================================
// CAPITEC ANALYZER
// ============================================================

export function analyzeCapitecStatement(
  text
) {

  if (
    !text ||
    typeof text !== 'string'
  ) {

    return []
  }


  const normalized =
    normalizeCapitecText(
      text
    )


  const lines =
    normalized
      .split('\n')
      .map(
        line =>
          line.trim()
      )
      .filter(Boolean)


  const transactions = []


  for (
    let i = 0;
    i < lines.length;
    i++
  ) {

    const line =
      lines[i]


    // --------------------------------------------------------
    // Skip noise
    // --------------------------------------------------------

    if (
      isCapitecNoise(line)
    ) {
      continue
    }


    // --------------------------------------------------------
    // Only process actual Capitec transaction rows
    // --------------------------------------------------------

    const transaction =
      extractCapitecTransaction(
        line
      )


    if (!transaction) {
      continue
    }


    // --------------------------------------------------------
    // Description
    // --------------------------------------------------------

    let description =
      cleanCapitecDescription(
        transaction.description
      )


    // --------------------------------------------------------
    // Check for a continuation line
    //
    // Example:
    //
    // 30/10/2024 ... -39.98 189.88
    // Family
    //
    // becomes:
    //
    // The Crazy Store ... Family
    // --------------------------------------------------------

    const nextLine =
      lines[i + 1]


    if (
      nextLine &&
      isCapitecContinuationLine(
        nextLine
      )
    ) {

      // Only attach short continuation text.
      //
      // This prevents accidentally attaching
      // unrelated footer text.

      if (
        nextLine.length <= 100
      ) {

        description =
          `${description} ${nextLine}`

        i++
      }
    }


    // --------------------------------------------------------
    // Determine Debit / Credit
    // --------------------------------------------------------

    const movement =
      determineCapitecType(
        transaction.signedAmount
      )


    // --------------------------------------------------------
    // Add transaction
    // --------------------------------------------------------

    transactions.push({

      date:
        transaction.date,

      description,

      debit:
        movement.debit,

      credit:
        movement.credit,

      balance:
        transaction.balance,

      type:
        movement.type,

    })
  }


  return transactions
}


// ============================================================
// FULL RESULT WRAPPER
//
// This gives Reader.jsx a consistent result.
//
// ============================================================

export function analyzeCapitec(
  text
) {

  const transactions =
    analyzeCapitecStatement(
      text
    )


  return {

    success:
      transactions.length > 0,

    bank:
      'capitec',

    transactionCount:
      transactions.length,

    transactions,

    message:
      transactions.length > 0
        ? `Successfully analyzed ${transactions.length} Capitec transactions.`
        : 'Could not find Capitec transactions.',

  }
}