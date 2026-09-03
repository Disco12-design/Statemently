// ============================================================
// BANK STATEMENT ANALYZER ENGINE
// South African Banks
//
// Supports:
// 1. FNB
// 2. Capitec
// 3. Standard Bank
// 4. Absa
// 5. Nedbank
// 6. Generic fallback
//
// IMPORTANT:
// Debit and Credit are treated as separate financial fields.
//
// Debit  = money leaving the account
// Credit = money entering the account
//
// Standard Bank analyzer is kept separate and unchanged.
// ============================================================


// ============================================================
// BANK DEFINITIONS
// ============================================================

export const BANKS = [
  {
    id: 'auto',
    name: 'Automatically Detect',
  },
  {
    id: 'fnb',
    name: 'FNB',
  },
  {
    id: 'capitec',
    name: 'Capitec',
  },
  {
    id: 'standardbank',
    name: 'Standard Bank',
  },
  {
    id: 'absa',
    name: 'Absa',
  },
  {
    id: 'nedbank',
    name: 'Nedbank',
  },
  {
    id: 'generic',
    name: 'Other / Generic Bank',
  },
]


// ============================================================
// MONTHS
// ============================================================

const MONTHS = {
  jan: 0,
  january: 0,

  feb: 1,
  february: 1,

  mar: 2,
  march: 2,

  apr: 3,
  april: 3,

  may: 4,

  jun: 5,
  june: 5,

  jul: 6,
  july: 6,

  aug: 7,
  august: 7,

  sep: 8,
  september: 8,

  oct: 9,
  october: 9,

  nov: 10,
  november: 10,

  dec: 11,
  december: 11,
}


// ============================================================
// DATE PATTERNS
// ============================================================

const FULL_DATE_PATTERN =
  /\b\d{1,2}\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}\b/gi


const NUMERIC_DATE_PATTERN =
  /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g


const ISO_DATE_PATTERN =
  /\b\d{4}-\d{1,2}-\d{1,2}\b/g


// ============================================================
// MONEY
// ============================================================

const MONEY_PATTERN =
  /(?:R\s*)?(?:-?\(?\s*\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})\s*\)?|-?\(?\s*\d+(?:\.\d{2})\s*\)?)/g


// ============================================================
// CLEAN MONEY
// ============================================================

export function cleanMoney(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return null
  }

  let text =
    String(value)
      .trim()
      .replace(/^R\s*/i, '')
      .replace(/\s+/g, '')
      .replace(/,/g, '')

  let negative = false

  if (
    text.startsWith('-') ||
    (
      text.startsWith('(') &&
      text.endsWith(')')
    )
  ) {
    negative = true
  }

  text =
    text.replace(/[()]/g, '')

  text =
    text.replace(/[^0-9.]/g, '')

  if (!text) {
    return null
  }

  const number =
    Number(text)

  if (!Number.isFinite(number)) {
    return null
  }

  return negative
    ? -number
    : number
}


// ============================================================
// NORMALIZE TEXT
// ============================================================

function normalizeText(text) {

  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}


// ============================================================
// YEAR DETECTION
// ============================================================

function detectStatementYear(text) {

  const match =
    String(text || '').match(
      /\b(20\d{2})\b/
    )

  return match
    ? Number(match[1])
    : new Date().getFullYear()
}


// ============================================================
// STANDARD BANK YEAR
// ============================================================

function detectStandardBankYear(text) {

  const match =
    String(text || '').match(
      /Statement\s+from\s+\d{1,2}\s+[A-Za-z]+\s+(20\d{2})\s+to/i
    )

  if (match) {
    return Number(match[1])
  }

  return detectStatementYear(text)
}


// ============================================================
// FORMAT DATE
// ============================================================

function formatDate(
  day,
  month,
  year
) {

  const monthNumber =
    MONTHS[
      String(month).toLowerCase()
    ]

  if (
    monthNumber === undefined
  ) {
    return null
  }

  const numericDay =
    Number(day)

  if (
    numericDay < 1 ||
    numericDay > 31
  ) {
    return null
  }

  const date =
    new Date(
      year,
      monthNumber,
      numericDay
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
// STANDARD BANK NUMERIC DATE
// ============================================================

function formatStandardBankNumericDate(
  month,
  day,
  year
) {

  const monthNumber =
    Number(month)

  const dayNumber =
    Number(day)

  if (
    monthNumber < 1 ||
    monthNumber > 12
  ) {
    return null
  }

  if (
    dayNumber < 1 ||
    dayNumber > 31
  ) {
    return null
  }

  const date =
    new Date(
      year,
      monthNumber - 1,
      dayNumber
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
// REMOVE COMMON NOISE
// ============================================================

function removeNoise(text) {

  const lines =
    normalizeText(text)
      .split('\n')
      .map(
        line => line.trim()
      )
      .filter(Boolean)

  const noisePatterns = [

    /^page\s+\d+/i,

    /^statement\s+of\s+account/i,

    /^account\s+statement/i,

    /^transaction\s+history/i,

    /^transaction\s+details/i,

    /^date\s+description/i,

    /^date\s+details/i,

    /^date\s+transaction/i,

    /^date\s+details\s+debit/i,

    /^opening\s+balance/i,

    /^closing\s+balance/i,

    /^available\s+balance/i,

    /^statement\s+date/i,

    /^account\s+number/i,

    /^branch\s+code/i,

    /^account\s+holder/i,

    /^customer\s+name/i,

    /^please\s+verify/i,

    /^please\s+visit/i,

    /^the\s+standard\s+bank/i,

    /^authorised\s+financial/i,

    /^registered\s+credit/i,

    /^we\s+subscribe/i,

    /^online\s+banking/i,

    /^po\s+box/i,

    /^customer\s+care/i,

    /^email/i,

    /^vat\s+summary/i,

    /^total\s+charge/i,

    /^account\s+summary/i,

    /^details\s+of\s+agreement/i,

  ]

  return lines.filter(
    line =>
      !noisePatterns.some(
        pattern =>
          pattern.test(line)
      )
  )
}


// ============================================================
// BANK DETECTION
// ============================================================

export function detectBank(text) {

  const normalized =
    normalizeText(text)
      .toLowerCase()

  const scores = {
    fnb: 0,
    capitec: 0,
    standardbank: 0,
    absa: 0,
    nedbank: 0,
  }


  // FNB

  if (
    /\bfirst\s+national\s+bank\b/
      .test(normalized)
  ) {
    scores.fnb += 10
  }

  if (
    /\bfnb\b/
      .test(normalized)
  ) {
    scores.fnb += 8
  }

  if (
    /first\s*rand/
      .test(normalized)
  ) {
    scores.fnb += 3
  }


  // CAPITEC

  if (
    /\bcapitec\s+bank\b/
      .test(normalized)
  ) {
    scores.capitec += 10
  }

  if (
    /\bcapitec\b/
      .test(normalized)
  ) {
    scores.capitec += 8
  }


  // STANDARD BANK

  if (
    /\bstandard\s+bank\b/
      .test(normalized)
  ) {
    scores.standardbank += 15
  }

  if (
    /\bstandardbank\b/
      .test(normalized)
  ) {
    scores.standardbank += 10
  }

  if (
    /\bstanbic\b/
      .test(normalized)
  ) {
    scores.standardbank += 5
  }

  if (
    /mymo\s+current\s+account/
      .test(normalized)
  ) {
    scores.standardbank += 10
  }

  if (
    /cheque\s+card\s+purchase/
      .test(normalized)
  ) {
    scores.standardbank += 5
  }

  if (
    /payshap\s+payment\s+from/
      .test(normalized)
  ) {
    scores.standardbank += 3
  }


  // ABSA

  if (
    /\babsa\s+bank\b/
      .test(normalized)
  ) {
    scores.absa += 10
  }

  if (
    /\babsa\b/
      .test(normalized)
  ) {
    scores.absa += 8
  }


  // NEDBANK

  if (
    /\bnedbank\b/
      .test(normalized)
  ) {
    scores.nedbank += 10
  }

  if (
    /\bnetbank\b/
      .test(normalized)
  ) {
    scores.nedbank += 8
  }


  let detectedBank =
    'generic'

  let highestScore = 0

  for (
    const [bank, score]
    of Object.entries(scores)
  ) {

    if (
      score >
      highestScore
    ) {

      highestScore =
        score

      detectedBank =
        bank
    }
  }


  return {
    bank:
      highestScore > 0
        ? detectedBank
        : 'generic',

    score:
      highestScore,

    scores,
  }
}


// ============================================================
// GENERIC MONEY EXTRACTION
// ============================================================

function extractMoneyValues(text) {

  if (!text) {
    return []
  }

  const matches =
    text.match(
      MONEY_PATTERN
    ) || []


  return matches
    .map(
      raw => ({
        raw,
        value:
          cleanMoney(raw),
      })
    )
    .filter(
      item =>
        item.value !== null
    )
}


// ============================================================
// ============================================================
// CAPITEC ANALYZER
// ============================================================
// ============================================================
//
// The Capitec analyzer is intentionally separate from the
// generic analyzer.
//
// The most important business rule:
//
//      MONEY OUT  -> DEBIT
//      MONEY IN   -> CREDIT
//
// We never populate both columns.
//
// The analyzer first looks for explicit Capitec signals:
//
// 1. Money Out / Money In columns
// 2. Debit / Credit columns
// 3. Explicit +/- signs
// 4. Capitec transaction wording
// 5. Balance movement as final validation/fallback
//
// ============================================================


// ============================================================
// CAPITEC DATE PATTERNS
// ============================================================

const CAPITEC_DATE_PATTERNS = [

  // 07 May 2024
  /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i,

  // 07/05/2024
  /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/,

  // 2024-05-07
  /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/,

  // 07 May
  /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i,

]


// ============================================================
// CAPITEC DATE EXTRACTION
// ============================================================

function extractCapitecDate(
  line,
  year
) {

  const text =
    String(line || '')


  // ----------------------------------------------------------
  // 07 May 2024
  // ----------------------------------------------------------

  let match =
    text.match(
      CAPITEC_DATE_PATTERNS[0]
    )


  if (match) {

    return formatDate(
      match[1],
      match[2],
      Number(match[3])
    )
  }


  // ----------------------------------------------------------
  // 07/05/2024
  // ----------------------------------------------------------

  match =
    text.match(
      CAPITEC_DATE_PATTERNS[1]
    )


  if (match) {

    const day =
      Number(match[1])

    const month =
      Number(match[2])

    const date =
      new Date(
        Number(match[3]),
        month - 1,
        day
      )

    if (
      !Number.isNaN(
        date.getTime()
      )
    ) {

      return date.toLocaleDateString(
        'en-GB',
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }
      )
    }
  }


  // ----------------------------------------------------------
  // 2024-05-07
  // ----------------------------------------------------------

  match =
    text.match(
      CAPITEC_DATE_PATTERNS[2]
    )


  if (match) {

    const date =
      new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
      )

    if (
      !Number.isNaN(
        date.getTime()
      )
    ) {

      return date.toLocaleDateString(
        'en-GB',
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }
      )
    }
  }


  // ----------------------------------------------------------
  // 07 May
  // ----------------------------------------------------------

  match =
    text.match(
      CAPITEC_DATE_PATTERNS[3]
    )


  if (match) {

    return formatDate(
      match[1],
      match[2],
      year
    )
  }


  return null
}


// ============================================================
// CAPITEC DATE REMOVER
// ============================================================

function removeCapitecDate(
  text
) {

  let result =
    String(text || '')


  result =
    result.replace(
      /\b\d{1,2}\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}\b/gi,
      ' '
    )


  result =
    result.replace(
      /\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b/g,
      ' '
    )


  result =
    result.replace(
      /\b20\d{2}-\d{1,2}-\d{1,2}\b/g,
      ' '
    )


  result =
    result.replace(
      /\b\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/gi,
      ' '
    )


  return result
}


// ============================================================
// CAPITEC EXPLICIT MONEY COLUMNS
// ============================================================
//
// Supports extracted text such as:
//
// Date Description Money In Money Out Balance
//
// or:
//
// Date Description Debit Credit Balance
//
// The actual amount is assigned only to the column it belongs
// to.
//
// ============================================================

const CAPITEC_COLUMN_HEADER_PATTERN =
  /\b(?:money\s+in|credit)\b.*\b(?:money\s+out|debit)\b.*\bbalance\b/i


// ============================================================
// CAPITEC DEBIT WORDS
// ============================================================

const CAPITEC_DEBIT_WORDS = [

  'purchase',

  'card purchase',

  'cash withdrawal',

  'cash withdraw',

  'withdrawal',

  'atm withdrawal',

  'payment',

  'payment to',

  'debit order',

  'debit',

  'fee',

  'bank fee',

  'monthly fee',

  'service fee',

  'electricity',

  'electricity purchase',

  'airtime',

  'data',

  'prepaid',

  'transfer to',

  'send money',

  'money sent',

  'pay beneficiary',

  'beneficiary payment',

  'cash send',

]


// ============================================================
// CAPITEC CREDIT WORDS
// ============================================================

const CAPITEC_CREDIT_WORDS = [

  'payment received',

  'received',

  'money received',

  'cash deposit',

  'deposit',

  'salary',

  'salary payment',

  'interest received',

  'interest',

  'refund',

  'purchase refund',

  'refund received',

  'credit',

  'credit transfer',

  'transfer received',

  'payment from',

  'received from',

  'money in',

  'cash in',

]


// ============================================================
// CAPITEC DESCRIPTION CLEANER
// ============================================================

function cleanCapitecDescription(
  text
) {

  if (!text) {
    return 'Unknown Transaction'
  }


  let result =
    String(text)


  // ----------------------------------------------------------
  // Remove Capitec headers
  // ----------------------------------------------------------

  result =
    result.replace(
      /Date\s+Description\s+(?:Money\s+In|Credit)\s+(?:Money\s+Out|Debit)\s+Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Date\s+Description\s+Debit\s+Credit\s+Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Date\s+Details\s+Debit\s+Credit\s+Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Money\s+In\s+Money\s+Out\s+Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Debit\s+Credit\s+Balance/gi,
      ' '
    )


  // ----------------------------------------------------------
  // Remove date
  // ----------------------------------------------------------

  result =
    removeCapitecDate(
      result
    )


  // ----------------------------------------------------------
  // Remove money
  // ----------------------------------------------------------

  result =
    result.replace(
      MONEY_PATTERN,
      ' '
    )


  // ----------------------------------------------------------
  // Remove common Capitec statement noise
  // ----------------------------------------------------------

  result =
    result.replace(
      /\bAccount\s+Number\s*:?\s*\d[\d\s-]*/gi,
      ' '
    )


  result =
    result.replace(
      /\bBranch\s+Code\s*:?\s*\d+/gi,
      ' '
    )


  result =
    result.replace(
      /\bStatement\s+Period\b.*$/gi,
      ' '
    )


  result =
    result.replace(
      /\bOpening\s+Balance\b.*$/gi,
      ' '
    )


  result =
    result.replace(
      /\bClosing\s+Balance\b.*$/gi,
      ' '
    )


  result =
    result.replace(
      /\bAvailable\s+Balance\b.*$/gi,
      ' '
    )


  result =
    result.replace(
      /\bPage\s+\d+(?:\s+of\s+\d+)?\b/gi,
      ' '
    )


  result =
    result.replace(
      /\bCapitec\s+Bank\s+Limited\b/gi,
      ' '
    )


  result =
    result.replace(
      /\bCapitec\s+Bank\b/gi,
      ' '
    )


  result =
    result.replace(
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
// CAPITEC TYPE FROM DESCRIPTION
// ============================================================

function determineCapitecTypeFromDescription(
  description
) {

  const lower =
    String(description || '')
      .toLowerCase()


  const creditMatch =
    CAPITEC_CREDIT_WORDS.some(
      word =>
        lower.includes(word)
    )


  const debitMatch =
    CAPITEC_DEBIT_WORDS.some(
      word =>
        lower.includes(word)
    )


  // ----------------------------------------------------------
  // Credit has priority for explicit incoming transactions.
  // ----------------------------------------------------------

  if (
    creditMatch &&
    !debitMatch
  ) {

    return {
      debit: 0,
      credit: null,
      type: 'Credit',
      signal: 'description-credit',
    }
  }


  // ----------------------------------------------------------
  // Debit
  // ----------------------------------------------------------

  if (
    debitMatch &&
    !creditMatch
  ) {

    return {
      debit: null,
      credit: 0,
      type: 'Debit',
      signal: 'description-debit',
    }
  }


  return {
    debit: null,
    credit: null,
    type: 'Unknown',
    signal: 'none',
  }
}


// ============================================================
// CAPITEC BALANCE FALLBACK
// ============================================================
//
// This is NOT the primary classification method.
//
// It is only used when the extracted PDF text does not expose
// an explicit Money In / Money Out or Debit / Credit signal.
//
// ============================================================

function determineCapitecFromBalance(
  amount,
  balance,
  previousBalance
) {

  if (
    balance === null ||
    previousBalance === null
  ) {

    return {
      debit: 0,
      credit: 0,
      type: 'Unknown',
    }
  }


  const difference =
    Number(balance) -
    Number(previousBalance)


  const tolerance =
    0.001


  // Money entered the account.

  if (
    difference > tolerance
  ) {

    return {
      debit: 0,
      credit:
        Math.abs(amount),
      type: 'Credit',
    }
  }


  // Money left the account.

  if (
    difference < -tolerance
  ) {

    return {
      debit:
        Math.abs(amount),
      credit: 0,
      type: 'Debit',
    }
  }


  return {
    debit: 0,
    credit: 0,
    type: 'Unknown',
  }
}


// ============================================================
// CAPITEC STRICT TRANSACTION LINE
// ============================================================
//
// This supports the common extracted shapes:
//
// 07 May 2024 Description 43.24 0 1836.16
//
// 07 May 2024 Description -43.24 1836.16
//
// 07/05/2024 Description 43.24 0 1836.16
//
// The analyzer deliberately captures the columns rather than
// simply taking "the last number" and guessing everything else.
//
// ============================================================

const CAPITEC_TRANSACTION_LINE_PATTERN =
  /^(\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2})\s+(.+?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)$/i


// ============================================================
// CAPITEC NUMERIC DATE TRANSACTION
// ============================================================

const CAPITEC_NUMERIC_TRANSACTION_LINE_PATTERN =
  /^(\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+(.+?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)$/i


// ============================================================
// CAPITEC TRANSACTION EXTRACTION
// ============================================================

function extractCapitecTransactionLine(
  line,
  year
) {

  const text =
    String(line || '')
      .trim()


  let match =
    text.match(
      CAPITEC_TRANSACTION_LINE_PATTERN
    )


  // ----------------------------------------------------------
  // Full month-name date format
  // ----------------------------------------------------------

  if (match) {

    const date =
      extractCapitecDate(
        match[1],
        year
      )


    const description =
      match[2]
        .trim()


    const amount1 =
      cleanMoney(match[3])


    const amount2 =
      cleanMoney(match[4])


    const balance =
      cleanMoney(match[5])


    return {
      date,
      description,
      amount1,
      amount2,
      balance,
      rawAmountColumns: [
        match[3],
        match[4],
      ],
    }
  }


  // ----------------------------------------------------------
  // Numeric date format
  // ----------------------------------------------------------

  match =
    text.match(
      CAPITEC_NUMERIC_TRANSACTION_LINE_PATTERN
    )


  if (match) {

    const date =
      extractCapitecDate(
        match[1],
        year
      )


    const description =
      match[2]
        .trim()


    const amount1 =
      cleanMoney(match[3])


    const amount2 =
      cleanMoney(match[4])


    const balance =
      cleanMoney(match[5])


    return {
      date,
      description,
      amount1,
      amount2,
      balance,
      rawAmountColumns: [
        match[3],
        match[4],
      ],
    }
  }


  return null
}


// ============================================================
// CAPITEC EXPLICIT SIGN
// ============================================================

function getCapitecExplicitSign(
  rawAmount
) {

  if (!rawAmount) {
    return null
  }


  const value =
    String(rawAmount)
      .trim()


  if (
    value.startsWith('-') ||
    (
      value.startsWith('(') &&
      value.endsWith(')')
    )
  ) {

    return 'Debit'
  }


  if (
    value.startsWith('+')
  ) {

    return 'Credit'
  }


  return null
}


// ============================================================
// CAPITEC COLUMN MOVEMENT
// ============================================================
//
// If two amount columns are present:
//
// amount1 = Money In / Credit
// amount2 = Money Out / Debit
//
// We do not infer from the size of the number.
//
// ============================================================

function determineCapitecColumnMovement(
  amount1,
  amount2,
  rawAmountColumns
) {

  const raw1 =
    rawAmountColumns?.[0] ?? ''

  const raw2 =
    rawAmountColumns?.[1] ?? ''


  const sign1 =
    getCapitecExplicitSign(
      raw1
    )


  const sign2 =
    getCapitecExplicitSign(
      raw2
    )


  // Explicit negative first column.

  if (
    sign1 === 'Debit'
  ) {

    return {
      debit:
        Math.abs(amount1 ?? 0),

      credit: 0,

      type: 'Debit',

      signal:
        'explicit-negative',
    }
  }


  // Explicit positive first column.

  if (
    sign1 === 'Credit'
  ) {

    return {
      debit: 0,

      credit:
        Math.abs(amount1 ?? 0),

      type: 'Credit',

      signal:
        'explicit-positive',
    }
  }


  // Explicit negative second column.

  if (
    sign2 === 'Debit'
  ) {

    return {
      debit:
        Math.abs(amount2 ?? 0),

      credit: 0,

      type: 'Debit',

      signal:
        'explicit-negative',
    }
  }


  // Explicit positive second column.

  if (
    sign2 === 'Credit'
  ) {

    return {
      debit: 0,

      credit:
        Math.abs(amount2 ?? 0),

      type: 'Credit',

      signal:
        'explicit-positive',
    }
  }


  // Both columns empty.

  if (
    (!amount1 || amount1 === 0) &&
    (!amount2 || amount2 === 0)
  ) {

    return {
      debit: 0,
      credit: 0,
      type: 'Unknown',
      signal: 'empty-columns',
    }
  }


  // First column only.

  if (
    amount1 !== null &&
    amount1 !== 0 &&
    (
      amount2 === null ||
      amount2 === 0
    )
  ) {

    return {
      debit: 0,

      credit:
        Math.abs(amount1),

      type: 'Credit',

      signal:
        'money-in-column',
    }
  }


  // Second column only.

  if (
    amount2 !== null &&
    amount2 !== 0 &&
    (
      amount1 === null ||
      amount1 === 0
    )
  ) {

    return {
      debit:
        Math.abs(amount2),

      credit: 0,

      type: 'Debit',

      signal:
        'money-out-column',
    }
  }


  return {
    debit: 0,
    credit: 0,
    type: 'Unknown',
    signal: 'ambiguous-columns',
  }
}


// ============================================================
// CAPITEC TRANSACTION ROW MOVEMENT
// ============================================================

function determineCapitecMovement({
  description,
  amount1,
  amount2,
  balance,
  previousBalance,
  rawAmountColumns,
}) {

  // ----------------------------------------------------------
  // STEP 1
  //
  // Explicit column/sign information.
  // ----------------------------------------------------------

  const columnMovement =
    determineCapitecColumnMovement(
      amount1,
      amount2,
      rawAmountColumns
    )


  if (
    columnMovement.type !== 'Unknown'
  ) {

    return columnMovement
  }


  // ----------------------------------------------------------
  // STEP 2
  //
  // Explicit transaction wording.
  // ----------------------------------------------------------

  const descriptionMovement =
    determineCapitecTypeFromDescription(
      description
    )


  if (
    descriptionMovement.type === 'Credit'
  ) {

    const amount =
      amount1 ||
      amount2 ||
      0


    return {
      debit: 0,

      credit:
        Math.abs(amount),

      type: 'Credit',

      signal:
        descriptionMovement.signal,
    }
  }


  if (
    descriptionMovement.type === 'Debit'
  ) {

    const amount =
      amount1 ||
      amount2 ||
      0


    return {
      debit:
        Math.abs(amount),

      credit: 0,

      type: 'Debit',

      signal:
        descriptionMovement.signal,
    }
  }


  // ----------------------------------------------------------
  // STEP 3
  //
  // Balance movement fallback.
  //
  // Only reached when the PDF does not expose enough
  // information in the transaction row itself.
  // ----------------------------------------------------------

  const amount =
    amount1 ||
    amount2 ||
    0


  return {
    ...determineCapitecFromBalance(
      amount,
      balance,
      previousBalance
    ),

    signal:
      'balance-delta',
  }
}


// ============================================================
// CAPITEC DETAIL LINE
// ============================================================

function isCapitecNoiseLine(
  line
) {

  const lower =
    String(line || '')
      .toLowerCase()
      .trim()


  if (!lower) {
    return true
  }


  const noisePatterns = [

    /^page\s+\d+/i,

    /^capitec/i,

    /^statement/i,

    /^account\s+number/i,

    /^branch\s+code/i,

    /^date\s+description/i,

    /^date\s+details/i,

    /^money\s+in/i,

    /^money\s+out/i,

    /^debit\s+credit/i,

    /^opening\s+balance/i,

    /^closing\s+balance/i,

    /^available\s+balance/i,

    /^balance\s+brought\s+forward/i,

    /^total/i,

  ]


  return noisePatterns.some(
    pattern =>
      pattern.test(line)
  )
}


// ============================================================
// CAPITEC TRANSACTION-LIKE LINE
// ============================================================

function looksLikeCapitecTransaction(
  line
) {

  if (!line) {
    return false
  }


  if (
    extractCapitecTransactionLine(
      line,
      detectStatementYear(line)
    )
  ) {
    return true
  }


  return false
}


// ============================================================
// CAPITEC MULTI-LINE TRANSACTION SUPPORT
// ============================================================
//
// Some PDF extraction engines separate the description from
// the numerical columns.
//
// Example:
//
// 07 May 2024
// Payment Received
// 420.00
// 0.00
// 446.32
//
// We join consecutive lines before analysis.
//
// ============================================================

function buildCapitecCandidateLines(
  text
) {

  const lines =
    normalizeText(text)
      .split('\n')
      .map(
        line =>
          line.trim()
      )
      .filter(Boolean)


  const candidates = []


  for (
    let i = 0;
    i < lines.length;
    i++
  ) {

    const line =
      lines[i]


    if (
      isCapitecNoiseLine(
        line
      )
    ) {
      continue
    }


    if (
      looksLikeCapitecTransaction(
        line
      )
    ) {

      candidates.push(
        line
      )

      continue
    }


    // --------------------------------------------------------
    // Try joining up to four lines.
    // --------------------------------------------------------

    let combined =
      line


    for (
      let j = 1;
      j <= 3 &&
      i + j < lines.length;
      j++
    ) {

      const next =
        lines[i + j]


      if (
        isCapitecNoiseLine(
          next
        )
      ) {
        break
      }


      combined =
        `${combined} ${next}`


      if (
        looksLikeCapitecTransaction(
          combined
        )
      ) {

        candidates.push(
          combined
        )

        i += j

        break
      }
    }
  }


  return candidates
}


// ============================================================
// CAPITEC ANALYZER
// ============================================================

export function analyzeCapitecStatement(
  text
) {

  const prepared =
    prepareBankText(
      text,
      'capitec'
    )


  const normalized =
    normalizeText(
      prepared
    )


  const year =
    detectStatementYear(
      normalized
    )


  const candidateLines =
    buildCapitecCandidateLines(
      normalized
    )


  const transactions = []


  let previousBalance =
    null


  for (
    const line
    of candidateLines
  ) {

    const row =
      extractCapitecTransactionLine(
        line,
        year
      )


    if (!row) {
      continue
    }


    // --------------------------------------------------------
    // Ignore invalid rows.
    // --------------------------------------------------------

    if (
      row.balance === null
    ) {
      continue
    }


    // --------------------------------------------------------
    // Clean description.
    // --------------------------------------------------------

    const description =
      cleanCapitecDescription(
        row.description
      )


    // --------------------------------------------------------
    // Determine financial movement.
    // --------------------------------------------------------

    const movement =
      determineCapitecMovement({

        description,

        amount1:
          row.amount1,

        amount2:
          row.amount2,

        balance:
          row.balance,

        previousBalance,

        rawAmountColumns:
          row.rawAmountColumns,

      })


    // --------------------------------------------------------
    // Determine transaction amount.
    // --------------------------------------------------------

    let debit =
      Number(
        movement.debit || 0
      )


    let credit =
      Number(
        movement.credit || 0
      )


    // --------------------------------------------------------
    // BUSINESS ACCOUNT SAFETY RULE
    //
    // A transaction can NEVER be both Debit and Credit.
    // --------------------------------------------------------

    if (
      movement.type === 'Debit'
    ) {

      credit = 0

      debit =
        Math.abs(
          debit ||
          row.amount1 ||
          row.amount2 ||
          0
        )
    }


    if (
      movement.type === 'Credit'
    ) {

      debit = 0

      credit =
        Math.abs(
          credit ||
          row.amount1 ||
          row.amount2 ||
          0
        )
    }


    // --------------------------------------------------------
    // Unknown transaction.
    // --------------------------------------------------------

    if (
      movement.type === 'Unknown'
    ) {

      debit = 0

      credit = 0
    }


    transactions.push({

      date:
        row.date,

      description,

      debit,

      credit,

      balance:
        row.balance,

      type:
        movement.type,

    })


    // --------------------------------------------------------
    // Update previous balance.
    // --------------------------------------------------------

    previousBalance =
      row.balance
  }


  return transactions
}


// ============================================================
// GENERIC DATE GROUPS
// ============================================================

function createTransactionGroups(
  text
) {

  const normalized =
    normalizeText(text)


  const matches = []


  const patterns = [
    FULL_DATE_PATTERN,
    NUMERIC_DATE_PATTERN,
    ISO_DATE_PATTERN,
  ]


  for (
    const pattern of patterns
  ) {

    pattern.lastIndex = 0

    for (
      const match
      of normalized.matchAll(pattern)
    ) {

      matches.push({
        date: match[0],
        index: match.index,
      })
    }
  }


  matches.sort(
    (a, b) =>
      a.index -
      b.index
  )


  const uniqueMatches = []


  for (
    const match of matches
  ) {

    const previous =
      uniqueMatches[
        uniqueMatches.length - 1
      ]


    if (
      !previous ||
      Math.abs(
        previous.index -
        match.index
      ) > 1
    ) {

      uniqueMatches.push(
        match
      )
    }
  }


  const groups = []


  for (
    let i = 0;
    i < uniqueMatches.length;
    i++
  ) {

    const current =
      uniqueMatches[i]

    const next =
      uniqueMatches[i + 1]


    const start =
      current.index +
      current.date.length


    const end =
      next
        ? next.index
        : normalized.length


    groups.push({

      date:
        current.date,

      content:
        normalized
          .slice(
            start,
            end
          )
          .trim(),

    })
  }


  return groups
}


// ============================================================
// GENERIC DESCRIPTION
// ============================================================

function cleanDescription(text) {

  if (!text) {
    return 'Unknown Transaction'
  }


  let result =
    String(text)


  result =
    result
      .replace(
        /Date\s+Description\s+Debit\s+Credit\s+Balance/gi,
        ''
      )
      .replace(
        /Date\s+Details\s+Debit\s+Credit\s+Balance/gi,
        ''
      )
      .replace(
        /Date\s+Transaction\s+Debit\s+Credit\s+Balance/gi,
        ''
      )
      .replace(
        /Debit\s+Credit\s+Balance/gi,
        ''
      )
      .replace(
        /Credit\s+Debit\s+Balance/gi,
        ''
      )
      .replace(
        /\s+/g,
        ' '
      )
      .trim()


  result =
    result
      .replace(
        MONEY_PATTERN,
        ' '
      )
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
// GENERIC TYPE DETECTION
// ============================================================

function determineGenericType({
  amount,
  balance,
  previousBalance,
  description,
}) {

  const lower =
    String(description || '')
      .toLowerCase()


  const creditWords = [
    'salary',
    'deposit',
    'credit',
    'cash deposit',
    'interest',
    'refund',
    'received',
    'payment received',
    'transfer received',
    'income',
  ]


  const debitWords = [
    'atm',
    'withdrawal',
    'debit',
    'purchase',
    'payment',
    'fee',
    'charge',
    'debit order',
    'withdraw',
    'pos',
    'card purchase',
    'cash withdrawal',
  ]


  const creditMatch =
    creditWords.some(
      word =>
        lower.includes(word)
    )


  const debitMatch =
    debitWords.some(
      word =>
        lower.includes(word)
    )


  if (
    creditMatch &&
    !debitMatch
  ) {

    return {
      debit: 0,
      credit: Math.abs(amount),
      type: 'Credit',
    }
  }


  if (
    debitMatch &&
    !creditMatch
  ) {

    return {
      debit: Math.abs(amount),
      credit: 0,
      type: 'Debit',
    }
  }


  if (
    previousBalance !== null &&
    balance !== null
  ) {

    const difference =
      balance -
      previousBalance


    if (
      difference > 0
    ) {

      return {
        debit: 0,
        credit: Math.abs(amount),
        type: 'Credit',
      }
    }


    if (
      difference < 0
    ) {

      return {
        debit: Math.abs(amount),
        credit: 0,
        type: 'Debit',
      }
    }
  }


  return {
    debit: 0,
    credit: 0,
    type: 'Unknown',
  }
}


// ============================================================
// GENERIC ANALYZER
// ============================================================

export function analyzeGeneric(
  text
) {

  const groups =
    createTransactionGroups(
      text
    )


  if (
    !groups.length
  ) {
    return []
  }


  const transactions = []


  let previousBalance =
    null


  for (
    const group
    of groups
  ) {

    const moneyValues =
      extractMoneyValues(
        group.content
      )


    if (
      !moneyValues.length
    ) {
      continue
    }


    const numbers =
      moneyValues
        .map(
          item =>
            item.value
        )


    const balance =
      numbers[
        numbers.length - 1
      ]


    const candidates =
      numbers.filter(
        value =>
          value !== balance
      )


    const amount =
      candidates[
        candidates.length - 1
      ] ?? 0


    const description =
      cleanDescription(
        group.content
      )


    const movement =
      determineGenericType({

        amount,

        balance,

        previousBalance,

        description,

      })


    transactions.push({

      date:
        group.date,

      description,

      debit:
        movement.debit,

      credit:
        movement.credit,

      balance,

      type:
        movement.type,

    })


    previousBalance =
      balance
  }


  return transactions
}


// ============================================================
// BANK PREPARATION
// ============================================================

function prepareBankText(
  text,
  bank
) {

  let result =
    normalizeText(text)


  if (
    bank === 'fnb'
  ) {

    result =
      result
        .replace(
          /\bFirst\s+National\s+Bank\b/gi,
          'FNB'
        )
        .replace(
          /\bFirst\s+Rand\s+Bank\b/gi,
          'FNB'
        )
  }


  if (
    bank === 'capitec'
  ) {

    result =
      result.replace(
        /\bCapitec\s+Bank\s+Limited\b/gi,
        'Capitec Bank'
      )
  }


  if (
    bank === 'standardbank'
  ) {

    result =
      result.replace(
        /\bStandard\s+Bank\s+of\s+South\s+Africa\b/gi,
        'Standard Bank'
      )
  }


  if (
    bank === 'absa'
  ) {

    result =
      result.replace(
        /\bAbsa\s+Bank\s+Limited\b/gi,
        'Absa Bank'
      )
  }


  if (
    bank === 'nedbank'
  ) {

    result =
      result.replace(
        /\bNedbank\s+Limited\b/gi,
        'Nedbank'
      )
  }


  return result
}


// ============================================================
// FNB
// ============================================================

export function analyzeFNB(
  text
) {

  return analyzeGeneric(
    prepareBankText(
      text,
      'fnb'
    )
  )
}


// ============================================================
// CAPITEC
// ============================================================
//
// IMPORTANT:
// This now uses the dedicated Capitec analyzer.
//
// Do NOT use analyzeGeneric() for Capitec.
// ============================================================

export function analyzeCapitec(
  text
) {

  return analyzeCapitecStatement(
    text
  )
}


// ============================================================
// ABSA
// ============================================================

export function analyzeAbsa(
  text
) {

  return analyzeGeneric(
    prepareBankText(
      text,
      'absa'
    )
  )
}


// ============================================================
// NEDBANK
// ============================================================

export function analyzeNedbank(
  text
) {

  return analyzeGeneric(
    prepareBankText(
      text,
      'nedbank'
    )
  )
}


// ============================================================
// STANDARD BANK DESCRIPTION CLEANER
// ============================================================

function cleanStandardBankDescription(
  text
) {

  if (!text) {
    return 'Unknown Transaction'
  }

  let result =
    String(text)


  result =
    result.replace(
      /BANK STATEMENT\s*\/\s*TAX INVOICE/gi,
      ' '
    )


  result =
    result.replace(
      /MYMO CURRENT ACCOUNT/gi,
      ' '
    )


  result =
    result.replace(
      /Account Number\s+\d[\d\s]*/gi,
      ' '
    )


  result =
    result.replace(
      /Month-end Balance Details/gi,
      ' '
    )


  result =
    result.replace(
      /Details Service Fee Debits Credits Date Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Service Fee Debits Credits Date Balance/gi,
      ' '
    )


  result =
    result.replace(
      /Balance Debits Credits Fee/gi,
      ' '
    )


  result =
    result.replace(
      /\d{4}\*\d{4}/g,
      ' '
    )


  result =
    result.replace(
      FULL_DATE_PATTERN,
      ' '
    )


  result =
    result.replace(
      /\b\d{1,2}\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi,
      ' '
    )


  result =
    result.replace(
      /\b\d{1,2}\s+\d{1,2}\b/g,
      ' '
    )


  result =
    result.replace(
      MONEY_PATTERN,
      ' '
    )


  result =
    result.replace(
      /[-]+/g,
      ' '
    )


  result =
    result.replace(
      /\bBALANCE\s+BROUGHT\s+FORWARD\b/gi,
      ' '
    )


  result =
    result.replace(
      /\bBALANCE\s+AT\s+DATE\s+OF\s+STATEMENT\b/gi,
      ' '
    )


  result =
    result.replace(
      /\bPLEASE\s+VERIFY.*$/i,
      ' '
    )


  result =
    result.replace(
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
// STANDARD BANK KEYWORDS
// ============================================================

const STANDARD_BANK_DEBIT_WORDS = [

  'cheque card purchase',

  'card purchase',

  'debit order',

  'monthly management fee',

  'membership fee',

  'fee',

  'withdrawal',

  'atm',

  'purchase',

  'payment',

  'electricity purchase',

  'telephone account',

  'telkom',

  'ucount',

]


const STANDARD_BANK_CREDIT_WORDS = [

  'credit transfer',

  'credit',

  'payshap payment from',

  'payment from',

  'received',

  'deposit',

  'salary',

  'refund',

  'income',

  'ib payment from',

  'magtape credit',

]


// ============================================================
// STANDARD BANK TYPE
// ============================================================

function determineStandardBankType(
  description,
  amount,
  balance,
  previousBalance
) {

  const lower =
    String(description || '')
      .toLowerCase()


  const creditMatch =
    STANDARD_BANK_CREDIT_WORDS.some(
      word =>
        lower.includes(word)
    )


  const debitMatch =
    STANDARD_BANK_DEBIT_WORDS.some(
      word =>
        lower.includes(word)
    )


  if (
    creditMatch &&
    !debitMatch
  ) {

    return {
      debit: 0,
      credit: Math.abs(amount),
      type: 'Credit',
    }
  }


  if (
    debitMatch &&
    !creditMatch
  ) {

    return {
      debit: Math.abs(amount),
      credit: 0,
      type: 'Debit',
    }
  }


  if (
    previousBalance !== null &&
    balance !== null
  ) {

    const difference =
      balance -
      previousBalance


    if (
      difference > 0.001
    ) {

      return {
        debit: 0,
        credit: Math.abs(amount),
        type: 'Credit',
      }
    }


    if (
      difference < -0.001
    ) {

      return {
        debit: Math.abs(amount),
        credit: 0,
        type: 'Debit',
      }
    }
  }


  return {
    debit: 0,
    credit: 0,
    type: 'Unknown',
  }
}


// ============================================================
// STANDARD BANK TRANSACTION REGEX
// ============================================================

const STANDARD_BANK_TRANSACTION_LINE_PATTERN =
  /^(.*?)\s+((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})(-)?\s+(\d{2})\s+(\d{2})\s+((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})$/


// ============================================================
// STANDARD BANK TRANSACTION CHECK
// ============================================================

function isStandardBankTransactionLine(
  line
) {

  if (!line) {
    return false
  }

  return STANDARD_BANK_TRANSACTION_LINE_PATTERN
    .test(
      line.trim()
    )
}


// ============================================================
// STANDARD BANK TRANSACTION EXTRACTION
// ============================================================

function extractStandardBankTransactionLine(
  line
) {

  const match =
    line
      .trim()
      .match(
        STANDARD_BANK_TRANSACTION_LINE_PATTERN
      )


  if (!match) {
    return null
  }


  const description =
    match[1]
      .trim()


  const amount =
    cleanMoney(
      match[2]
    )


  const negative =
    Boolean(
      match[3]
    )


  const month =
    Number(
      match[4]
    )


  const day =
    Number(
      match[5]
    )


  const balance =
    cleanMoney(
      match[6]
    )


  return {

    description,

    amount:
      Math.abs(amount ?? 0),

    negative,

    month,

    day,

    balance,

  }
}


// ============================================================
// STANDARD BANK DETAIL CLEANER
// ============================================================

function cleanStandardBankDetail(
  line
) {

  if (!line) {
    return ''
  }


  let result =
    String(line)


  result =
    result.replace(
      /\d{4}\*\d{4}/g,
      ' '
    )


  result =
    result.replace(
      /\b\d{1,2}\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi,
      ' '
    )


  result =
    result.replace(
      /^C\*/i,
      ''
    )


  result =
    result.replace(
      /^ANDILE$/i,
      'ANDILE'
    )


  result =
    result.replace(
      /\s+/g,
      ' '
    )
    .trim()


  return result
}


// ============================================================
// STANDARD BANK DESCRIPTION COMBINER
// ============================================================

function buildStandardBankDescription(
  mainDescription,
  detail
) {

  const main =
    cleanStandardBankDescription(
      mainDescription
    )


  const cleanedDetail =
    cleanStandardBankDetail(
      detail
    )


  if (
    !cleanedDetail
  ) {
    return main
  }


  if (
    /cheque\s+card\s+purchase/i
      .test(main)
  ) {

    if (
      cleanedDetail
    ) {
      return cleanedDetail
    }
  }


  if (
    main ===
    'Unknown Transaction'
  ) {
    return cleanedDetail
  }


  return `${main} ${cleanedDetail}`
}


// ============================================================
// STANDARD BANK ANALYZER
// ============================================================

function analyzeStandardBank(
  text
) {

  const normalized =
    normalizeText(text)


  const year =
    detectStandardBankYear(
      normalized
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


  let previousBalance =
    null


  for (
    let i = 0;
    i < lines.length;
    i++
  ) {

    const line =
      lines[i]


    if (
      /^Statement from/i.test(line)
    ) {
      continue
    }


    if (
      /^BANK STATEMENT/i.test(line)
    ) {
      continue
    }


    if (
      /^MYMO CURRENT ACCOUNT/i.test(line)
    ) {
      continue
    }


    if (
      /^Details Service/i.test(line)
    ) {
      continue
    }


    if (
      /^Details\s+Service\s+Fee/i.test(line)
    ) {
      continue
    }


    if (
      /^VAT Summary/i.test(line)
    ) {
      continue
    }


    if (
      /^Account Summary/i.test(line)
    ) {
      continue
    }


    if (
      /^Details of Agreement/i.test(line)
    ) {
      continue
    }


    if (
      /^Balance at date of statement/i.test(line)
    ) {
      continue
    }


    if (
      /^BALANCE\s+BROUGHT\s+FORWARD/i
        .test(line)
    ) {

      const money =
        extractMoneyValues(
          line
        )


      if (
        money.length
      ) {

        previousBalance =
          money[
            money.length - 1
          ].value
      }


      continue
    }


    const transaction =
      extractStandardBankTransactionLine(
        line
      )


    if (!transaction) {
      continue
    }


    let detail =
      ''


    const nextLine =
      lines[i + 1]


    if (
      nextLine &&
      !isStandardBankTransactionLine(
        nextLine
      )
    ) {

      const possibleDetail =
        cleanStandardBankDetail(
          nextLine
        )


      const looksLikeDetail =
        /^C\*/i.test(nextLine) ||
        /^\*?ANDILE$/i.test(nextLine) ||
        /^\*?SHAHNAAZ/i.test(nextLine) ||
        /^CAPITEC/i.test(nextLine) ||
        /^SKILLS$/i.test(nextLine) ||
        /^VAS/i.test(nextLine) ||
        /^TELKOM/i.test(nextLine) ||
        /^UCOUNT$/i.test(nextLine)


      if (
        looksLikeDetail &&
        possibleDetail
      ) {

        detail =
          nextLine

        i++
      }
    }


    const description =
      buildStandardBankDescription(
        transaction.description,
        detail
      )


    let movement


    if (
      transaction.negative
    ) {

      movement = {
        debit:
          transaction.amount,

        credit:
          0,

        type:
          'Debit',
      }

    } else {

      movement =
        determineStandardBankType(
          description,
          transaction.amount,
          transaction.balance,
          previousBalance
        )


      if (
        movement.type === 'Unknown' &&
        previousBalance !== null
      ) {

        const difference =
          transaction.balance -
          previousBalance


        if (
          difference < 0
        ) {

          movement = {
            debit:
              transaction.amount,

            credit:
              0,

            type:
              'Debit',
          }

        } else if (
          difference > 0
        ) {

          movement = {
            debit:
              0,

            credit:
              transaction.amount,

            type:
              'Credit',
          }
        }
      }
    }


    const date =
      formatStandardBankNumericDate(
        transaction.month,
        transaction.day,
        year
      )


    transactions.push({

      date,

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


    previousBalance =
      transaction.balance
  }


  return transactions
}


// ============================================================
// STANDARD BANK PUBLIC ANALYZER
// ============================================================

export function analyzeStandardBankStatement(
  text
) {

  const prepared =
    prepareBankText(
      text,
      'standardbank'
    )


  return analyzeStandardBank(
    prepared
  )
}


// ============================================================
// MAIN ANALYZER
// ============================================================

export function analyzeBankStatement(
  text,
  selectedBank = 'auto'
) {

  if (
    !text ||
    typeof text !== 'string'
  ) {

    return {

      success: false,

      bank:
        selectedBank,

      transactions: [],

      transactionCount: 0,

      message:
        'No PDF text was provided.',

    }
  }


  let bank =
    selectedBank


  let detection =
    null


  // ----------------------------------------------------------
  // AUTO DETECTION
  // ----------------------------------------------------------

  if (
    selectedBank === 'auto'
  ) {

    detection =
      detectBank(
        text
      )

    bank =
      detection.bank
  }


  // ----------------------------------------------------------
  // ANALYZE
  // ----------------------------------------------------------

  let transactions = []


  switch (bank) {

    case 'fnb':

      transactions =
        analyzeFNB(
          text
        )

      break


    case 'capitec':

      // IMPORTANT:
      // Dedicated Capitec analyzer.
      transactions =
        analyzeCapitecStatement(
          text
        )

      break


    case 'standardbank':

      transactions =
        analyzeStandardBankStatement(
          text
        )

      break


    case 'absa':

      transactions =
        analyzeAbsa(
          text
        )

      break


    case 'nedbank':

      transactions =
        analyzeNedbank(
          text
        )

      break


    case 'generic':

    default:

      transactions =
        analyzeGeneric(
          text
        )

      break
  }


  // ----------------------------------------------------------
  // REMOVE DUPLICATES
  // ----------------------------------------------------------

  const uniqueTransactions = []

  const seen =
    new Set()


  for (
    const transaction
    of transactions
  ) {

    const key =
      [
        transaction.date,

        transaction.description,

        transaction.debit,

        transaction.credit,

        transaction.balance,

      ].join('|')


    if (
      !seen.has(key)
    ) {

      seen.add(key)

      uniqueTransactions.push(
        transaction
      )
    }
  }


  // ----------------------------------------------------------
  // FINAL BUSINESS ACCOUNT SAFETY CHECK
  //
  // Never allow one transaction to have both Debit and Credit.
  // ----------------------------------------------------------

  const finalTransactions =
    uniqueTransactions.map(
      transaction => {

        let debit =
          Number(
            transaction.debit || 0
          )

        let credit =
          Number(
            transaction.credit || 0
          )


        if (
          transaction.type === 'Debit'
        ) {

          credit = 0

          debit =
            Math.abs(debit)
        }


        if (
          transaction.type === 'Credit'
        ) {

          debit = 0

          credit =
            Math.abs(credit)
        }


        return {

          ...transaction,

          debit,

          credit,

        }
      }
    )


  // ----------------------------------------------------------
  // RESULT
  // ----------------------------------------------------------

  return {

    success:
      finalTransactions.length >
      0,

    bank,

    detection,

    transactionCount:
      finalTransactions.length,

    transactions:
      finalTransactions,

    message:

      finalTransactions.length >
      0

        ? `Successfully analyzed ${finalTransactions.length} transactions.`

        : `Could not find transactions using the ${bank} analyzer.`,

  }
}