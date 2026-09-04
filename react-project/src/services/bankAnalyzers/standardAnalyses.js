// ============================================================
// BANK STATEMENT ANALYZER ENGINE — South African Banks
// Supports: FNB, Capitec, Standard Bank, Absa, Nedbank, Generic
//
// Debit  = money leaving the account
// Credit = money entering the account
// A transaction is never both.
// ============================================================

export const BANKS = [
  { id: 'auto', name: 'Automatically Detect' },
  { id: 'fnb', name: 'FNB' },
  { id: 'capitec', name: 'Capitec' },
  { id: 'standardbank', name: 'Standard Bank' },
  { id: 'absa', name: 'Absa' },
  { id: 'nedbank', name: 'Nedbank' },
  { id: 'generic', name: 'Other / Generic Bank' },
]

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
}

// Capturing version (used where the month name itself needs to be
// extracted, e.g. match[2] in CAPITEC_DATE_PATTERNS[0]).
const MONTH_NAME = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'

// Non-capturing version — use this whenever the month name is embedded
// inside a larger pattern that has its own capture groups, so it doesn't
// shift the numbering of the groups around it.
const MONTH_NAME_NC = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'

const FULL_DATE_PATTERN = new RegExp(`\\b\\d{1,2}\\s+${MONTH_NAME}\\s+\\d{4}\\b`, 'gi')
const NUMERIC_DATE_PATTERN = /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g
const ISO_DATE_PATTERN = /\b\d{4}-\d{1,2}-\d{1,2}\b/g
const MONEY_PATTERN = /(?:R\s*)?(?:-?\(?\s*\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})\s*\)?|-?\(?\s*\d+(?:\.\d{2})\s*\)?)/g

// ============================================================
// SHARED HELPERS
// ============================================================

export function cleanMoney(value) {
  if (value === null || value === undefined) return null

  let text = String(value).trim().replace(/^R\s*/i, '').replace(/\s+/g, '').replace(/,/g, '')
  const negative = text.startsWith('-') || (text.startsWith('(') && text.endsWith(')'))

  text = text.replace(/[()]/g, '').replace(/[^0-9.]/g, '')
  if (!text) return null

  const number = Number(text)
  if (!Number.isFinite(number)) return null

  return negative ? -number : number
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Apply a list of [pattern, replacement] pairs in sequence.
function applyReplacements(text, pairs) {
  return pairs.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), String(text || ''))
}

function detectStatementYear(text) {
  const match = String(text || '').match(/\b(20\d{2})\b/)
  return match ? Number(match[1]) : new Date().getFullYear()
}

function detectStandardBankYear(text) {
  const match = String(text || '').match(/Statement\s+from\s+\d{1,2}\s+[A-Za-z]+\s+(20\d{2})\s+to/i)
  return match ? Number(match[1]) : detectStatementYear(text)
}

function formatDate(day, month, year) {
  const monthNumber = MONTHS[String(month).toLowerCase()]
  const numericDay = Number(day)
  if (monthNumber === undefined || numericDay < 1 || numericDay > 31) return null

  const date = new Date(year, monthNumber, numericDay)
  if (Number.isNaN(date.getTime())) return null

  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatNumericDate(month, day, year) {
  const monthNumber = Number(month)
  const dayNumber = Number(day)
  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 31) return null

  const date = new Date(year, monthNumber - 1, dayNumber)
  if (Number.isNaN(date.getTime())) return null

  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function extractMoneyValues(text) {
  if (!text) return []
  const matches = text.match(MONEY_PATTERN) || []
  return matches
    .map(raw => ({ raw, value: cleanMoney(raw) }))
    .filter(item => item.value !== null)
}

// Classify a description using credit/debit keyword lists.
// Returns 'Credit' | 'Debit' | 'Unknown'.
function classifyByKeywords(description, creditWords, debitWords) {
  const lower = String(description || '').toLowerCase()
  const isCredit = creditWords.some(word => lower.includes(word))
  const isDebit = debitWords.some(word => lower.includes(word))

  if (isCredit && !isDebit) return 'Credit'
  if (isDebit && !isCredit) return 'Debit'
  return 'Unknown'
}

// Classify by comparing balance to the previous balance.
function classifyByBalanceDelta(balance, previousBalance, tolerance = 0.001) {
  if (balance === null || previousBalance === null) return 'Unknown'
  const diff = Number(balance) - Number(previousBalance)
  if (diff > tolerance) return 'Credit'
  if (diff < -tolerance) return 'Debit'
  return 'Unknown'
}

function movementFromType(type, amount) {
  if (type === 'Credit') return { debit: 0, credit: Math.abs(amount), type }
  if (type === 'Debit') return { debit: Math.abs(amount), credit: 0, type }
  return { debit: 0, credit: 0, type: 'Unknown' }
}

function removeNoise(text, noisePatterns) {
  return normalizeText(text)
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .filter(line => !noisePatterns.some(pattern => pattern.test(line)))
}

// ============================================================
// BANK DETECTION
// ============================================================

const BANK_SIGNALS = {
  fnb: [
    [/\bfirst\s+national\s+bank\b/, 10],
    [/\bfnb\b/, 8],
    [/first\s*rand/, 3],
  ],
  capitec: [
    [/\bcapitec\s+bank\b/, 10],
    [/\bcapitec\b/, 8],
  ],
  standardbank: [
    [/\bstandard\s+bank\b/, 15],
    [/\bstandardbank\b/, 10],
    [/\bstanbic\b/, 5],
    [/mymo\s+current\s+account/, 10],
    [/cheque\s+card\s+purchase/, 5],
    [/payshap\s+payment\s+from/, 3],
  ],
  absa: [
    [/\babsa\s+bank\b/, 10],
    [/\babsa\b/, 8],
  ],
  nedbank: [
    [/\bnedbank\b/, 10],
    [/\bnetbank\b/, 8],
  ],
}

export function detectBank(text) {
  const normalized = normalizeText(text).toLowerCase()
  const scores = { fnb: 0, capitec: 0, standardbank: 0, absa: 0, nedbank: 0 }

  for (const [bank, signals] of Object.entries(BANK_SIGNALS)) {
    for (const [pattern, points] of signals) {
      if (pattern.test(normalized)) scores[bank] += points
    }
  }

  let detectedBank = 'generic'
  let highestScore = 0
  for (const [bank, score] of Object.entries(scores)) {
    if (score > highestScore) {
      highestScore = score
      detectedBank = bank
    }
  }

  return { bank: highestScore > 0 ? detectedBank : 'generic', score: highestScore, scores }
}

// ============================================================
// CAPITEC ANALYZER
//
// Priority for classifying each row:
//   1. Explicit Money In/Out (or signed) columns
//   2. Transaction wording (deposit, purchase, etc.)
//   3. Balance movement (fallback only)
// ============================================================

const CAPITEC_DATE_PATTERNS = [
  new RegExp(`\\b(\\d{1,2})\\s+${MONTH_NAME}\\s+(20\\d{2})\\b`, 'i'),
  /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/,
  /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/,
  /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i,
]

function toDisplayDate(year, month, day) {
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function extractCapitecDate(line, year) {
  const text = String(line || '')

  let match = text.match(CAPITEC_DATE_PATTERNS[0]) // 07 May 2024
  if (match) return formatDate(match[1], match[2], Number(match[3]))

  match = text.match(CAPITEC_DATE_PATTERNS[1]) // 07/05/2024
  if (match) return toDisplayDate(Number(match[3]), Number(match[2]), Number(match[1]))

  match = text.match(CAPITEC_DATE_PATTERNS[2]) // 2024-05-07
  if (match) return toDisplayDate(Number(match[1]), Number(match[2]), Number(match[3]))

  match = text.match(CAPITEC_DATE_PATTERNS[3]) // 07 May
  if (match) return formatDate(match[1], match[2], year)

  return null
}

function removeCapitecDate(text) {
  return applyReplacements(text, [
    [new RegExp(`\\b\\d{1,2}\\s+${MONTH_NAME}\\s+20\\d{2}\\b`, 'gi'), ' '],
    [/\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b/g, ' '],
    [/\b20\d{2}-\d{1,2}-\d{1,2}\b/g, ' '],
    [/\b\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/gi, ' '],
  ])
}

const CAPITEC_DEBIT_WORDS = [
  'purchase', 'card purchase', 'cash withdrawal', 'cash withdraw', 'withdrawal',
  'atm withdrawal', 'payment', 'payment to', 'debit order', 'debit', 'fee',
  'bank fee', 'monthly fee', 'service fee', 'electricity', 'electricity purchase',
  'airtime', 'data', 'prepaid', 'transfer to', 'send money', 'money sent',
  'pay beneficiary', 'beneficiary payment', 'cash send',
]

const CAPITEC_CREDIT_WORDS = [
  'payment received', 'received', 'money received', 'cash deposit', 'deposit',
  'salary', 'salary payment', 'interest received', 'interest', 'refund',
  'purchase refund', 'refund received', 'credit', 'credit transfer',
  'transfer received', 'payment from', 'received from', 'money in', 'cash in',
]

function cleanCapitecDescription(text) {
  if (!text) return 'Unknown Transaction'

  let result = applyReplacements(text, [
    [/Date\s+Description\s+(?:Money\s+In|Credit)\s+(?:Money\s+Out|Debit)\s+Balance/gi, ' '],
    [/Date\s+Description\s+Debit\s+Credit\s+Balance/gi, ' '],
    [/Date\s+Details\s+Debit\s+Credit\s+Balance/gi, ' '],
    [/Money\s+In\s+Money\s+Out\s+Balance/gi, ' '],
    [/Debit\s+Credit\s+Balance/gi, ' '],
  ])

  result = removeCapitecDate(result)

  result = applyReplacements(result, [
    [MONEY_PATTERN, ' '],
    [/\bAccount\s+Number\s*:?\s*\d[\d\s-]*/gi, ' '],
    [/\bBranch\s+Code\s*:?\s*\d+/gi, ' '],
    [/\bStatement\s+Period\b.*$/gi, ' '],
    [/\bOpening\s+Balance\b.*$/gi, ' '],
    [/\bClosing\s+Balance\b.*$/gi, ' '],
    [/\bAvailable\s+Balance\b.*$/gi, ' '],
    [/\bPage\s+\d+(?:\s+of\s+\d+)?\b/gi, ' '],
    [/\bCapitec\s+Bank\s+Limited\b/gi, ' '],
    [/\bCapitec\s+Bank\b/gi, ' '],
  ]).replace(/\s+/g, ' ').trim()

  return result || 'Unknown Transaction'
}

// Fallback: infer movement from the change in balance (used only when
// the extracted text gives us no explicit column/wording signal).
function determineCapitecFromBalance(amount, balance, previousBalance) {
  const type = classifyByBalanceDelta(balance, previousBalance)
  return movementFromType(type, amount)
}

const CAPITEC_TRANSACTION_LINE_PATTERN = new RegExp(
  `^(\\d{1,2}\\s+${MONTH_NAME_NC}\\s+20\\d{2})\\s+(.+?)\\s+(-?\\(?\\d{1,3}(?:[,\\s]\\d{3})*(?:\\.\\d{2})?\\)?|-\\d+(?:\\.\\d{2})?)\\s+(-?\\(?\\d{1,3}(?:[,\\s]\\d{3})*(?:\\.\\d{2})?\\)?|-\\d+(?:\\.\\d{2})?)\\s+(-?\\(?\\d{1,3}(?:[,\\s]\\d{3})*(?:\\.\\d{2})?\\)?|-\\d+(?:\\.\\d{2})?)$`,
  'i'
)

const CAPITEC_NUMERIC_TRANSACTION_LINE_PATTERN =
  /^(\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+(.+?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)\s+(-?\(?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?\)?|-\d+(?:\.\d{2})?)$/i

function extractCapitecTransactionLine(line, year) {
  const text = String(line || '').trim()

  for (const pattern of [CAPITEC_TRANSACTION_LINE_PATTERN, CAPITEC_NUMERIC_TRANSACTION_LINE_PATTERN]) {
    const match = text.match(pattern)
    if (!match) continue

    return {
      date: extractCapitecDate(match[1], year),
      description: match[2].trim(),
      amount1: cleanMoney(match[3]),
      amount2: cleanMoney(match[4]),
      balance: cleanMoney(match[5]),
      rawAmountColumns: [match[3], match[4]],
    }
  }

  return null
}

function getCapitecExplicitSign(rawAmount) {
  if (!rawAmount) return null
  const value = String(rawAmount).trim()
  if (value.startsWith('-') || (value.startsWith('(') && value.endsWith(')'))) return 'Debit'
  if (value.startsWith('+')) return 'Credit'
  return null
}

// amount1 = Money In / Credit column, amount2 = Money Out / Debit column.
// We never infer movement from the magnitude of a number, only from
// explicit signs or which column is populated.
function determineCapitecColumnMovement(amount1, amount2, rawAmountColumns) {
  const [raw1 = '', raw2 = ''] = rawAmountColumns || []
  const sign1 = getCapitecExplicitSign(raw1)
  const sign2 = getCapitecExplicitSign(raw2)

  if (sign1 === 'Debit') return { ...movementFromType('Debit', amount1 ?? 0), signal: 'explicit-negative' }
  if (sign1 === 'Credit') return { ...movementFromType('Credit', amount1 ?? 0), signal: 'explicit-positive' }
  if (sign2 === 'Debit') return { ...movementFromType('Debit', amount2 ?? 0), signal: 'explicit-negative' }
  if (sign2 === 'Credit') return { ...movementFromType('Credit', amount2 ?? 0), signal: 'explicit-positive' }

  const hasAmount1 = amount1 !== null && amount1 !== 0
  const hasAmount2 = amount2 !== null && amount2 !== 0

  if (!hasAmount1 && !hasAmount2) return { debit: 0, credit: 0, type: 'Unknown', signal: 'empty-columns' }
  if (hasAmount1 && !hasAmount2) return { ...movementFromType('Credit', amount1), signal: 'money-in-column' }
  if (hasAmount2 && !hasAmount1) return { ...movementFromType('Debit', amount2), signal: 'money-out-column' }

  return { debit: 0, credit: 0, type: 'Unknown', signal: 'ambiguous-columns' }
}

function determineCapitecMovement({ description, amount1, amount2, balance, previousBalance, rawAmountColumns }) {
  const columnMovement = determineCapitecColumnMovement(amount1, amount2, rawAmountColumns)
  if (columnMovement.type !== 'Unknown') return columnMovement

  const wordType = classifyByKeywords(description, CAPITEC_CREDIT_WORDS, CAPITEC_DEBIT_WORDS)
  if (wordType !== 'Unknown') {
    const amount = amount1 || amount2 || 0
    return { ...movementFromType(wordType, amount), signal: `description-${wordType.toLowerCase()}` }
  }

  const amount = amount1 || amount2 || 0
  return { ...determineCapitecFromBalance(amount, balance, previousBalance), signal: 'balance-delta' }
}

const CAPITEC_NOISE_PATTERNS = [
  /^page\s+\d+/i, /^capitec/i, /^statement/i, /^account\s+number/i, /^branch\s+code/i,
  /^date\s+description/i, /^date\s+details/i, /^money\s+in/i, /^money\s+out/i,
  /^debit\s+credit/i, /^opening\s+balance/i, /^closing\s+balance/i,
  /^available\s+balance/i, /^balance\s+brought\s+forward/i, /^total/i,
]

function isCapitecNoiseLine(line) {
  const trimmed = String(line || '').trim()
  return !trimmed || CAPITEC_NOISE_PATTERNS.some(pattern => pattern.test(trimmed))
}

function looksLikeCapitecTransaction(line) {
  return Boolean(line) && Boolean(extractCapitecTransactionLine(line, detectStatementYear(line)))
}

// Some PDF extraction engines split a transaction's description from its
// numeric columns across several lines — join up to 4 consecutive lines
// until they form a recognizable transaction row.
function buildCapitecCandidateLines(text) {
  const lines = normalizeText(text).split('\n').map(line => line.trim()).filter(Boolean)
  const candidates = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isCapitecNoiseLine(line)) continue

    if (looksLikeCapitecTransaction(line)) {
      candidates.push(line)
      continue
    }

    let combined = line
    for (let j = 1; j <= 3 && i + j < lines.length; j++) {
      const next = lines[i + j]
      if (isCapitecNoiseLine(next)) break

      combined = `${combined} ${next}`
      if (looksLikeCapitecTransaction(combined)) {
        candidates.push(combined)
        i += j
        break
      }
    }
  }

  return candidates
}

export function analyzeCapitecStatement(text) {
  const normalized = normalizeText(prepareBankText(text, 'capitec'))
  const year = detectStatementYear(normalized)
  const candidateLines = buildCapitecCandidateLines(normalized)

  const transactions = []
  let previousBalance = null

  for (const line of candidateLines) {
    const row = extractCapitecTransactionLine(line, year)
    if (!row || row.balance === null) continue

    const description = cleanCapitecDescription(row.description)
    const movement = determineCapitecMovement({ description, ...row, previousBalance })

    transactions.push({
      date: row.date,
      description,
      debit: movement.type === 'Debit' ? Math.abs(movement.debit || row.amount1 || row.amount2 || 0) : 0,
      credit: movement.type === 'Credit' ? Math.abs(movement.credit || row.amount1 || row.amount2 || 0) : 0,
      balance: row.balance,
      type: movement.type,
    })

    previousBalance = row.balance
  }

  return transactions
}

// ============================================================
// GENERIC ANALYZER (used for FNB, Absa, Nedbank, and fallback)
// ============================================================

function createTransactionGroups(text) {
  const normalized = normalizeText(text)
  const matches = []

  for (const pattern of [FULL_DATE_PATTERN, NUMERIC_DATE_PATTERN, ISO_DATE_PATTERN]) {
    pattern.lastIndex = 0
    for (const match of normalized.matchAll(pattern)) {
      matches.push({ date: match[0], index: match.index })
    }
  }

  matches.sort((a, b) => a.index - b.index)

  const uniqueMatches = matches.filter((match, i) => {
    const previous = matches[i - 1]
    return !previous || Math.abs(previous.index - match.index) > 1
  })

  return uniqueMatches.map((current, i) => {
    const next = uniqueMatches[i + 1]
    const start = current.index + current.date.length
    const end = next ? next.index : normalized.length
    return { date: current.date, content: normalized.slice(start, end).trim() }
  })
}

function cleanDescription(text) {
  if (!text) return 'Unknown Transaction'

  const result = applyReplacements(text, [
    [/Date\s+Description\s+Debit\s+Credit\s+Balance/gi, ''],
    [/Date\s+Details\s+Debit\s+Credit\s+Balance/gi, ''],
    [/Date\s+Transaction\s+Debit\s+Credit\s+Balance/gi, ''],
    [/Debit\s+Credit\s+Balance/gi, ''],
    [/Credit\s+Debit\s+Balance/gi, ''],
    [MONEY_PATTERN, ' '],
  ]).replace(/\s+/g, ' ').trim()

  return result || 'Unknown Transaction'
}

const GENERIC_CREDIT_WORDS = [
  'salary', 'deposit', 'credit', 'cash deposit', 'interest', 'refund',
  'received', 'payment received', 'transfer received', 'income',
]

const GENERIC_DEBIT_WORDS = [
  'atm', 'withdrawal', 'debit', 'purchase', 'payment', 'fee', 'charge',
  'debit order', 'withdraw', 'pos', 'card purchase', 'cash withdrawal',
]

function determineGenericType({ amount, balance, previousBalance, description }) {
  const wordType = classifyByKeywords(description, GENERIC_CREDIT_WORDS, GENERIC_DEBIT_WORDS)
  if (wordType !== 'Unknown') return movementFromType(wordType, amount)

  const balanceType = classifyByBalanceDelta(balance, previousBalance, 0)
  return movementFromType(balanceType, amount)
}

export function analyzeGeneric(text) {
  const groups = createTransactionGroups(text)
  if (!groups.length) return []

  const transactions = []
  let previousBalance = null

  for (const group of groups) {
    const numbers = extractMoneyValues(group.content).map(item => item.value)
    if (!numbers.length) continue

    const balance = numbers[numbers.length - 1]
    const candidates = numbers.filter(value => value !== balance)
    const amount = candidates[candidates.length - 1] ?? 0
    const description = cleanDescription(group.content)
    const movement = determineGenericType({ amount, balance, previousBalance, description })

    transactions.push({ date: group.date, description, debit: movement.debit, credit: movement.credit, balance, type: movement.type })
    previousBalance = balance
  }

  return transactions
}

// ============================================================
// BANK-NAME NORMALIZATION
// ============================================================

const BANK_NAME_REPLACEMENTS = {
  fnb: [
    [/\bFirst\s+National\s+Bank\b/gi, 'FNB'],
    [/\bFirst\s+Rand\s+Bank\b/gi, 'FNB'],
  ],
  capitec: [[/\bCapitec\s+Bank\s+Limited\b/gi, 'Capitec Bank']],
  standardbank: [[/\bStandard\s+Bank\s+of\s+South\s+Africa\b/gi, 'Standard Bank']],
  absa: [[/\bAbsa\s+Bank\s+Limited\b/gi, 'Absa Bank']],
  nedbank: [[/\bNedbank\s+Limited\b/gi, 'Nedbank']],
}

function prepareBankText(text, bank) {
  const replacements = BANK_NAME_REPLACEMENTS[bank]
  const normalized = normalizeText(text)
  return replacements ? applyReplacements(normalized, replacements) : normalized
}

export function analyzeFNB(text) {
  return analyzeGeneric(prepareBankText(text, 'fnb'))
}

// Capitec has its own dedicated analyzer — do not use analyzeGeneric() for it.
export function analyzeCapitec(text) {
  return analyzeCapitecStatement(text)
}

export function analyzeAbsa(text) {
  return analyzeGeneric(prepareBankText(text, 'absa'))
}

export function analyzeNedbank(text) {
  return analyzeGeneric(prepareBankText(text, 'nedbank'))
}

// ============================================================
// STANDARD BANK ANALYZER (kept separate — its layout differs
// enough from the other banks to need dedicated parsing)
// ============================================================

function cleanStandardBankDescription(text) {
  if (!text) return 'Unknown Transaction'

  const result = applyReplacements(text, [
    [/BANK STATEMENT\s*\/\s*TAX INVOICE/gi, ' '],
    [/MYMO CURRENT ACCOUNT/gi, ' '],
    [/Account Number\s+\d[\d\s]*/gi, ' '],
    [/Month-end Balance Details/gi, ' '],
    [/Details Service Fee Debits Credits Date Balance/gi, ' '],
    [/Service Fee Debits Credits Date Balance/gi, ' '],
    [/Balance Debits Credits Fee/gi, ' '],
    [/\d{4}\*\d{4}/g, ' '],
    [FULL_DATE_PATTERN, ' '],
    [/\b\d{1,2}\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi, ' '],
    [/\b\d{1,2}\s+\d{1,2}\b/g, ' '],
    [MONEY_PATTERN, ' '],
    [/[-]+/g, ' '],
    [/\bBALANCE\s+BROUGHT\s+FORWARD\b/gi, ' '],
    [/\bBALANCE\s+AT\s+DATE\s+OF\s+STATEMENT\b/gi, ' '],
    [/\bPLEASE\s+VERIFY.*$/i, ' '],
  ]).replace(/\s+/g, ' ').trim()

  return result || 'Unknown Transaction'
}

const STANDARD_BANK_DEBIT_WORDS = [
  'cheque card purchase', 'card purchase', 'debit order', 'monthly management fee',
  'membership fee', 'fee', 'withdrawal', 'atm', 'purchase', 'payment',
  'electricity purchase', 'telephone account', 'telkom', 'ucount',
]

const STANDARD_BANK_CREDIT_WORDS = [
  'credit transfer', 'credit', 'payshap payment from', 'payment from', 'received',
  'deposit', 'salary', 'refund', 'income', 'ib payment from', 'magtape credit',
]

function determineStandardBankType(description, amount, balance, previousBalance) {
  const wordType = classifyByKeywords(description, STANDARD_BANK_CREDIT_WORDS, STANDARD_BANK_DEBIT_WORDS)
  if (wordType !== 'Unknown') return movementFromType(wordType, amount)

  const balanceType = classifyByBalanceDelta(balance, previousBalance)
  return movementFromType(balanceType, amount)
}

// e.g. "SOME DESC 123.45- 05 12 1836.16" (trailing "-" marks a debit)
const STANDARD_BANK_TRANSACTION_LINE_PATTERN =
  /^(.*?)\s+((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})(-)?\s+(\d{2})\s+(\d{2})\s+((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})$/

function isStandardBankTransactionLine(line) {
  return Boolean(line) && STANDARD_BANK_TRANSACTION_LINE_PATTERN.test(line.trim())
}

function extractStandardBankTransactionLine(line) {
  const match = line.trim().match(STANDARD_BANK_TRANSACTION_LINE_PATTERN)
  if (!match) return null

  return {
    description: match[1].trim(),
    amount: Math.abs(cleanMoney(match[2]) ?? 0),
    negative: Boolean(match[3]),
    month: Number(match[4]),
    day: Number(match[5]),
    balance: cleanMoney(match[6]),
  }
}

function cleanStandardBankDetail(line) {
  if (!line) return ''

  return applyReplacements(line, [
    [/\d{4}\*\d{4}/g, ' '],
    [/\b\d{1,2}\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi, ' '],
    [/^C\*/i, ''],
  ]).replace(/\s+/g, ' ').trim()
}

function buildStandardBankDescription(mainDescription, detail) {
  const main = cleanStandardBankDescription(mainDescription)
  const cleanedDetail = cleanStandardBankDetail(detail)

  if (!cleanedDetail) return main
  if (/cheque\s+card\s+purchase/i.test(main)) return cleanedDetail
  if (main === 'Unknown Transaction') return cleanedDetail

  return `${main} ${cleanedDetail}`
}

const STANDARD_BANK_SKIP_LINE_PATTERNS = [
  /^Statement from/i, /^BANK STATEMENT/i, /^MYMO CURRENT ACCOUNT/i,
  /^Details Service/i, /^Details\s+Service\s+Fee/i, /^VAT Summary/i,
  /^Account Summary/i, /^Details of Agreement/i, /^Balance at date of statement/i,
]

// Lines that, if they follow a transaction, are treated as extra detail
// (e.g. a merchant/reference name) rather than a new transaction.
function looksLikeStandardBankDetailLine(line) {
  return (
    /^C\*/i.test(line) || /^\*?ANDILE$/i.test(line) || /^\*?SHAHNAAZ/i.test(line) ||
    /^CAPITEC/i.test(line) || /^SKILLS$/i.test(line) || /^VAS/i.test(line) ||
    /^TELKOM/i.test(line) || /^UCOUNT$/i.test(line)
  )
}

function analyzeStandardBank(text) {
  const normalized = normalizeText(text)
  const year = detectStandardBankYear(normalized)
  const lines = normalized.split('\n').map(line => line.trim()).filter(Boolean)

  const transactions = []
  let previousBalance = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (STANDARD_BANK_SKIP_LINE_PATTERNS.some(pattern => pattern.test(line))) continue

    if (/^BALANCE\s+BROUGHT\s+FORWARD/i.test(line)) {
      const money = extractMoneyValues(line)
      if (money.length) previousBalance = money[money.length - 1].value
      continue
    }

    const transaction = extractStandardBankTransactionLine(line)
    if (!transaction) continue

    let detail = ''
    const nextLine = lines[i + 1]
    if (nextLine && !isStandardBankTransactionLine(nextLine) && looksLikeStandardBankDetailLine(nextLine)) {
      const possibleDetail = cleanStandardBankDetail(nextLine)
      if (possibleDetail) {
        detail = nextLine
        i++
      }
    }

    const description = buildStandardBankDescription(transaction.description, detail)

    let movement
    if (transaction.negative) {
      movement = { debit: transaction.amount, credit: 0, type: 'Debit' }
    } else {
      movement = determineStandardBankType(description, transaction.amount, transaction.balance, previousBalance)

      if (movement.type === 'Unknown' && previousBalance !== null) {
        const difference = transaction.balance - previousBalance
        if (difference < 0) movement = { debit: transaction.amount, credit: 0, type: 'Debit' }
        else if (difference > 0) movement = { debit: 0, credit: transaction.amount, type: 'Credit' }
      }
    }

    transactions.push({
      date: formatNumericDate(transaction.month, transaction.day, year),
      description,
      debit: movement.debit,
      credit: movement.credit,
      balance: transaction.balance,
      type: movement.type,
    })

    previousBalance = transaction.balance
  }

  return transactions
}

export function analyzeStandardBankStatement(text) {
  return analyzeStandardBank(prepareBankText(text, 'standardbank'))
}

// ============================================================
// MAIN ANALYZER
// ============================================================

const ANALYZERS = {
  fnb: analyzeFNB,
  capitec: analyzeCapitecStatement,
  standardbank: analyzeStandardBankStatement,
  absa: analyzeAbsa,
  nedbank: analyzeNedbank,
  generic: analyzeGeneric,
}

function deduplicateTransactions(transactions) {
  const seen = new Set()
  const unique = []

  for (const transaction of transactions) {
    const key = [transaction.date, transaction.description, transaction.debit, transaction.credit, transaction.balance].join('|')
    if (!seen.has(key)) {
      seen.add(key)
      unique.push(transaction)
    }
  }

  return unique
}

// Never allow a transaction to carry both a debit and a credit amount.
function enforceSingleDirection(transaction) {
  let debit = Number(transaction.debit || 0)
  let credit = Number(transaction.credit || 0)

  if (transaction.type === 'Debit') { credit = 0; debit = Math.abs(debit) }
  if (transaction.type === 'Credit') { debit = 0; credit = Math.abs(credit) }

  return { ...transaction, debit, credit }
}

export function analyzeBankStatement(text, selectedBank = 'auto') {
  if (!text || typeof text !== 'string') {
    return { success: false, bank: selectedBank, transactions: [], transactionCount: 0, message: 'No PDF text was provided.' }
  }

  let bank = selectedBank
  let detection = null

  if (selectedBank === 'auto') {
    detection = detectBank(text)
    bank = detection.bank
  }

  const analyzer = ANALYZERS[bank] || analyzeGeneric
  const transactions = analyzer(text)

  const finalTransactions = deduplicateTransactions(transactions).map(enforceSingleDirection)

  return {
    success: finalTransactions.length > 0,
    bank,
    detection,
    transactionCount: finalTransactions.length,
    transactions: finalTransactions,
    message: finalTransactions.length > 0
      ? `Successfully analyzed ${finalTransactions.length} transactions.`
      : `Could not find transactions using the ${bank} analyzer.`,
  }
}