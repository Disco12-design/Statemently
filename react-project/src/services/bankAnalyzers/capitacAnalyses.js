
const CAPITEC_TRANSACTION_PATTERN =
  /^(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?\d+(?:,\d{3})*\.\d{2})\s+(-?\d+(?:,\d{3})*\.\d{2})$/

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

// Footer/contact text that should never be treated as a description
// continuation line, even though it isn't caught by CAPITEC_NOISE_PATTERNS
// when it appears mid-line rather than at the start.
const CAPITEC_FOOTER_FRAGMENTS = [/capitecbank\.co\.za/i, /client\s+care/i, /unique\s+document/i]

const MAX_CONTINUATION_LENGTH = 100

function cleanMoney(value) {
  if (value === null || value === undefined) return null

  const text = String(value).trim().replace(/\s+/g, '').replace(/,/g, '')
  const number = Number(text)

  return Number.isFinite(number) ? number : null
}

function normalizeCapitecText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// "23/10/2024" -> "23 Oct 2024"
function formatCapitecDate(dateString) {
  const match = String(dateString || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return null

  const [, day, month, year] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (Number.isNaN(date.getTime())) return null

  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function isCapitecNoise(line) {
  if (!line) return true
  const trimmed = line.trim()
  return CAPITEC_NOISE_PATTERNS.some(pattern => pattern.test(trimmed))
}

function isCapitecTransactionLine(line) {
  return Boolean(line) && CAPITEC_TRANSACTION_PATTERN.test(line.trim())
}

// e.g. "23/10/2024 Checkers Nelspruit (Card 2538) Groceries -244.98 31.58"
// -> { date, description: "Checkers Nelspruit (Card 2538) Groceries",
//      amount: 244.98, signedAmount: -244.98, balance: 31.58 }
function extractCapitecTransaction(line) {
  const match = line.trim().match(CAPITEC_TRANSACTION_PATTERN)
  if (!match) return null

  const signedAmount = cleanMoney(match[3])
  const balance = cleanMoney(match[4])
  if (signedAmount === null || balance === null) return null

  return {
    date: formatCapitecDate(match[1]),
    description: match[2].trim(),
    amount: Math.abs(signedAmount),
    signedAmount,
    balance,
  }
}

function cleanCapitecDescription(description) {
  const cleaned = String(description || '').replace(/\s+/g, ' ').trim()
  return cleaned || 'Unknown Transaction'
}

// Capitec gives an explicit signed amount, so we trust it directly
// rather than inferring from balance movement.
function determineCapitecType(signedAmount) {
  if (signedAmount < 0) return { debit: Math.abs(signedAmount), credit: 0, type: 'Debit' }
  if (signedAmount > 0) return { debit: 0, credit: Math.abs(signedAmount), type: 'Credit' }
  return { debit: 0, credit: 0, type: 'Unknown' }
}

// Capitec can split a description across PDF lines, e.g.:
//   30/10/2024 The Crazy Store Nelspr Nelspruit (Card 2538) Other Personal & -39.98 189.88
//   Family
// "Family" belongs to the previous transaction. We only attach a line when
// it's not itself a transaction, noise, or footer/contact text, and is
// short enough to plausibly be trailing description text rather than
// unrelated page content.
function isCapitecContinuationLine(line) {
  if (!line) return false
  const trimmed = line.trim()
  if (!trimmed) return false

  if (isCapitecTransactionLine(trimmed)) return false
  if (isCapitecNoise(trimmed)) return false
  if (CAPITEC_FOOTER_FRAGMENTS.some(pattern => pattern.test(trimmed))) return false

  return true
}

export function analyzeCapitecStatement(text) {
  if (!text || typeof text !== 'string') return []

  const lines = normalizeCapitecText(text).split('\n').map(line => line.trim()).filter(Boolean)
  const transactions = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isCapitecNoise(line)) continue

    const transaction = extractCapitecTransaction(line)
    if (!transaction) continue

    let description = cleanCapitecDescription(transaction.description)

    const nextLine = lines[i + 1]
    if (nextLine && isCapitecContinuationLine(nextLine) && nextLine.length <= MAX_CONTINUATION_LENGTH) {
      description = `${description} ${nextLine}`
      i++
    }

    const movement = determineCapitecType(transaction.signedAmount)

    transactions.push({
      date: transaction.date,
      description,
      debit: movement.debit,
      credit: movement.credit,
      balance: transaction.balance,
      type: movement.type,
    })
  }

  return transactions
}

export function analyzeCapitec(text) {
  const transactions = analyzeCapitecStatement(text)

  return {
    success: transactions.length > 0,
    bank: 'capitec',
    transactionCount: transactions.length,
    transactions,
    message: transactions.length > 0
      ? `Successfully analyzed ${transactions.length} Capitec transactions.`
      : 'Could not find Capitec transactions.',
  }
}