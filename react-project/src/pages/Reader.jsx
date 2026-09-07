import { useEffect, useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import { analyzeCapitec } from '../services/bankAnalyzers/capitacAnalyses'
import { analyzeFnb } from '../services/bankAnalyzers/fnbAnalyses'
import { analyzeAbsa } from '../services/bankAnalyzers/absaAnalyses'
import { analyzeNedbank } from '../services/bankAnalyzers/netbankAnalyses'
import { saveHistoryEntry, saveProcessedTransactions } from '../services/firestoreStorage'
import { analyzeStandardBusiness } from '../services/BusinessAnalyzers/standardBusinessAnalyzer'
import { toast } from 'react-toastify'
import {
  FileText,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Download,
  Building2,
  RefreshCw,
} from 'lucide-react'

// Fix for Vite: Use absolute import path instead of relative node_modules path
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
let pdfjsLibPromise = null

function getPdfJs() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import('pdfjs-dist').then((pdfjsLib) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl
      return pdfjsLib
    })
  }

  return pdfjsLibPromise
}

let exceljsPromise = null

function getExcelJS() {
  if (!exceljsPromise) {
    exceljsPromise = import('exceljs').then((module) => module.default)
  }

  return exceljsPromise
}

function readFileAsDataUrl(file) { 
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Could not save the PDF preview.'))
    reader.readAsDataURL(file)
  })
}

// =========================================================
// SUPPORTED BANKS
// =========================================================

const BANKS = [
  { id: 'fnb', name: 'FNB' },
  { id: 'capitec', name: 'Capitec' },
  { id: 'standard-bank', name: 'Standard Bank' },
  { id: 'absa', name: 'Absa' },
  { id: 'nedbank', name: 'Nedbank' },
  { id: 'business-account', name: 'Business Account (Standard Bank)' },
]

// =========================================================
// SHARED PATTERNS
// =========================================================

const DATE_REGEX =
  /\b(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{2,4})\b/gi

const MONEY_REGEX =
  /(?:R\s*)?\(?-?\d{1,3}(?:,\d{3})*(?:\.\d{2})\)?-?|(?:R\s*)?\(?-?\d+(?:\.\d{2})\)?-?/g

// =========================================================
// TEXT / MONEY HELPERS
// =========================================================

function normaliseText(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function cleanMoney(value) {
  if (value === null || value === undefined || value === '') return null

  let cleaned = String(value).replace(/R/gi, '').replace(/\s/g, '').replace(/,/g, '').trim()
  let negative = false

  if (cleaned.endsWith('-')) {
    negative = true
    cleaned = cleaned.slice(0, -1)
  }
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true
    cleaned = cleaned.slice(1, -1).trim()
  }
  if (cleaned.startsWith('-')) negative = true

  cleaned = cleaned.replace(/[^0-9.-]/g, '')
  const number = Number(cleaned)

  if (!Number.isFinite(number)) return null
  return negative ? -Math.abs(number) : Math.abs(number)
}

function extractMoneyTokens(text) {
  const matches = String(text || '').match(MONEY_REGEX) || []

  return matches
    .map((raw) => ({
      raw,
      value: cleanMoney(raw),
      negative:
        String(raw).trim().endsWith('-') ||
        String(raw).trim().startsWith('-') ||
        (String(raw).trim().startsWith('(') && String(raw).trim().endsWith(')')),
    }))
    .filter((item) => item.value !== null && Number.isFinite(item.value))
}

function extractMoneyValues(text) {
  return extractMoneyTokens(text).map((item) => item.value)
}

function normaliseDate(value) {
  if (!value) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

// =========================================================
// STANDARD BANK DATE HELPERS
// =========================================================

function standardBankDate(month, day, statementStartDate = null, statementEndDate = null) {
  const monthNumber = Number(month)
  const dayNumber = Number(day)

  if (
    !Number.isInteger(monthNumber) || !Number.isInteger(dayNumber) ||
    monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 31
  ) {
    return ''
  }

  let year = statementStartDate ? statementStartDate.getFullYear() : new Date().getFullYear()

  if (statementStartDate && statementEndDate) {
    const startMonth = statementStartDate.getMonth() + 1
    const endMonth = statementEndDate.getMonth() + 1
    if (startMonth > endMonth && monthNumber <= endMonth) year = statementEndDate.getFullYear()
  }

  const date = new Date(year, monthNumber - 1, dayNumber)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function extractStandardBankStatementDates(text) {
  const match = String(text || '').match(
    /Statement\s+from\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s+to\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i
  )
  if (!match) return { start: null, end: null }

  const start = new Date(match[1])
  const end = new Date(match[2])

  return {
    start: Number.isNaN(start.getTime()) ? null : start,
    end: Number.isNaN(end.getTime()) ? null : end,
  }
}

// =========================================================
// BUILD PDF LINES (group PDF.js text items into visual rows)
// =========================================================

function buildPdfLines(textContent) {
  const usableItems = (textContent?.items || []).filter(
    (item) => typeof item.str === 'string' && item.str.trim()
  )
  if (usableItems.length === 0) return []

  const rows = []
  usableItems.forEach((item) => {
    const transform = item.transform || []
    const x = Number(transform[4]) || 0
    const y = Number(transform[5]) || 0

    let row = rows.find((existingRow) => Math.abs(existingRow.y - y) < 3)
    if (!row) {
      row = { y, items: [] }
      rows.push(row)
    }
    row.items.push({ x, text: item.str.trim() })
  })

  rows.sort((a, b) => b.y - a.y)

  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x)
    return row.items.map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim()
  })
}

// =========================================================
// STANDARD BANK ANALYZER
// =========================================================

const STANDARD_BANK_TRANSACTION_REGEX =
  /^(.*?)\s+(-?\(?[\d,]+\.\d{2}\)?-?)\s+(\d{2})\s+(\d{2})\s+([\d,]+\.\d{2})$/

const STANDARD_BANK_CREDIT_REGEX =
  /^(.*?)\s+([\d,]+\.\d{2})\s+(\d{2})\s+(\d{2})\s+([\d,]+\.\d{2})$/

// Header/footer/metadata lines that never carry transaction data.
const STANDARD_BANK_SKIP_PATTERNS = [
  /ONLINE BANKING/,
  /CUSTOMER CARE CENTRE/,
  /BANK STATEMENT \/ TAX INVOICE/,
  /STATEMENT FREQUENCY/,
  /^STATEMENT FROM/,
  /ACCOUNT NUMBER/,
  /^DETAILS SERVICE DATE BALANCE$/,
  /^DEBITS CREDITS FEE$/,
  /PLEASE VERIFY ALL TRANSACTIONS/,
  /PLEASE VISIT OUR WEBSITE/,
  /THE STANDARD BANK OF SOUTH AFRICA/,
  /VAT REG NO/,
  /REGISTERED CREDIT PROVIDER/,
  /WE SUBSCRIBE TO THE CODE/,
  /^## THESE FEES/,
  /^VAT SUMMARY$/,
  /^TOTAL CHARGE AMOUNT/,
  /^TOTAL VAT/,
  /^ACCOUNT SUMMARY$/,
  /^DETAILS OF AGREEMENT$/,
  /^BALANCE AT DATE OF STATEMENT/,
  /STATEMENT NO:/,
  /PAGE [123] OF/,
]

// Lines that continue the previous transaction's description rather than
// starting a new one, but should not be appended if they're clearly noise.
const STANDARD_BANK_CONTINUATION_NOISE =
  /^(ONLINE BANKING|PO BOX|BOOYSENS|CUSTOMER CARE|E-MAIL|MISS\s|STATEMENT|MONTHLY EMAIL|BANK STATEMENT|MYMO CURRENT ACCOUNT|PLEASE|THE STANDARD BANK|VAT|ACCOUNT SUMMARY|DETAILS OF AGREEMENT)/i

function parseStandardBank(lines, fullText = '') {
  const transactions = []
  const statementDates = extractStandardBankStatementDates(fullText)
  let pendingTransaction = null

  const flushPending = () => {
    if (!pendingTransaction) return
    transactions.push({
      date: pendingTransaction.date,
      description: pendingTransaction.description || 'Standard Bank Transaction',
      debit: pendingTransaction.debit,
      credit: pendingTransaction.credit,
      balance: pendingTransaction.balance,
      type: pendingTransaction.type,
    })
    pendingTransaction = null
  }

  for (let index = 0; index < lines.length; index++) {
    const originalLine = String(lines[index] || '').trim()
    if (!originalLine) continue

    const line = originalLine.replace(/\s+/g, ' ').trim()
    const upper = line.toUpperCase()

    if (STANDARD_BANK_SKIP_PATTERNS.some((pattern) => pattern.test(upper))) continue

    if (upper.startsWith('BALANCE BROUGHT FORWARD')) {
      flushPending()
      continue
    }

    // Debit / credit transaction (amount may carry a trailing "-" for debit)
    const debitOrCreditMatch = line.match(STANDARD_BANK_TRANSACTION_REGEX)
    if (debitOrCreditMatch) {
      flushPending()

      const description = debitOrCreditMatch[1].trim()
      const amountRaw = debitOrCreditMatch[2]
      const month = debitOrCreditMatch[3]
      const day = debitOrCreditMatch[4]
      const balance = cleanMoney(debitOrCreditMatch[5])
      const amount = Math.abs(cleanMoney(amountRaw) || 0)
      const isDebit = String(amountRaw).trim().endsWith('-') || String(amountRaw).trim().startsWith('-')
      const date = standardBankDate(month, day, statementDates.start, statementDates.end)

      pendingTransaction = {
        date,
        description,
        debit: isDebit ? amount : 0,
        credit: isDebit ? 0 : amount,
        balance: balance || 0,
        type: isDebit ? 'Debit' : 'Credit',
      }
      continue
    }

    // Credit transaction without a trailing sign — only accepted when the
    // description wording actually looks like an incoming payment.
    const creditMatch = line.match(STANDARD_BANK_CREDIT_REGEX)
    if (creditMatch) {
      const description = creditMatch[1].trim()
      const looksLikeTransaction =
        /PAYMENT|CREDIT|TRANSFER|DEPOSIT|RECEIVED|INCOME|REFUND|PAYSHAP|MAGTAPE|IB PAYMENT/i.test(description)

      if (looksLikeTransaction) {
        flushPending()

        const amount = Math.abs(cleanMoney(creditMatch[2]) || 0)
        const balance = cleanMoney(creditMatch[5])
        const date = standardBankDate(creditMatch[3], creditMatch[4], statementDates.start, statementDates.end)

        pendingTransaction = { date, description, debit: 0, credit: amount, balance: balance || 0, type: 'Credit' }
        continue
      }
    }

    // Otherwise, treat as a continuation of the previous description.
    if (pendingTransaction && !STANDARD_BANK_CONTINUATION_NOISE.test(line)) {
      pendingTransaction.description = `${pendingTransaction.description} ${line}`.replace(/\s+/g, ' ').trim()
    }
  }

  flushPending()
  return transactions
}

// =========================================================
// GENERIC TRANSACTION ANALYZER (last-resort fallback)
// =========================================================

function genericTransactionParser(lines) {
  const transactions = []
  if (!Array.isArray(lines) || lines.length === 0) return transactions

  let current = null
  let previousBalance = null

  const flushCurrent = () => {
    if (!current) return

    const moneyValues = extractMoneyValues(current.text)
    if (!current.date || moneyValues.length === 0) {
      current = null
      return
    }

    const balance = moneyValues[moneyValues.length - 1]
    const candidates = moneyValues.slice(0, -1)
    let amount = null

    if (previousBalance !== null) {
      const absolute = Math.abs(balance - previousBalance)
      amount = candidates.find((candidate) => Math.abs(candidate - absolute) < 0.02)
    }
    if (amount === null && candidates.length > 0) {
      const nonZeroCandidates = candidates.filter((candidate) => candidate > 0)
      amount = nonZeroCandidates[nonZeroCandidates.length - 1] ?? candidates[candidates.length - 1]
    }

    let debit = 0
    let credit = 0
    let type = 'Unknown'

    if (previousBalance !== null && amount !== null) {
      const difference = balance - previousBalance
      if (difference > 0) { credit = amount; type = 'Credit' }
      else if (difference < 0) { debit = amount; type = 'Debit' }
    }

    const description =
      current.text.replace(DATE_REGEX, '').replace(MONEY_REGEX, '').replace(/\s+/g, ' ').trim() ||
      'Bank Transaction'

    transactions.push({ date: current.date, description, debit, credit, balance, type })
    previousBalance = balance
    current = null
  }

  lines.forEach((line) => {
    const dates = [...String(line || '').matchAll(DATE_REGEX)]
    if (dates.length > 0) {
      flushCurrent()
      current = { date: normaliseDate(dates[0][0]), text: line }
    } else if (current) {
      current.text += ' ' + line
    }
  })

  flushCurrent()
  return transactions
}

// =========================================================
// BANK PARSER ENGINE
// =========================================================

// Normalize a bank analyzer's return value — either a plain array, or an
// { transactions: [...] } wrapper — down to a plain array.
function toTransactionArray(result) {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.transactions)) return result.transactions
  return []
}

function bankSpecificParser(bank, lines, fullText) {
  switch (bank) {
    case 'fnb':
      return toTransactionArray(analyzeFnb(fullText))

    case 'capitec':
      return toTransactionArray(analyzeCapitec(fullText))

    case 'standard-bank':
      return parseStandardBank(lines, fullText)

    case 'absa':
      return toTransactionArray(analyzeAbsa(fullText))

    // Nedbank analyzer returns { amount, type: 'credit'|'debit' } per
    // transaction, so it is adapted here to the shared
    // { debit, credit, type: 'Credit'|'Debit' } shape used by every
    // other bank and by the Reader's table/export.
    case 'nedbank':
    case 'netbank': {
      const rawNedbankTransactions = toTransactionArray(analyzeNedbank(fullText))

      return rawNedbankTransactions.map((transaction) => {
        const isCredit = String(transaction.type).toLowerCase() === 'credit'
        const amount = Math.abs(Number(transaction.amount) || 0)

        return {
          date: transaction.date,
          description: transaction.description,
          debit: isCredit ? 0 : amount,
          credit: isCredit ? amount : 0,
          balance: Number(transaction.balance) || 0,
          type: isCredit ? 'Credit' : 'Debit',
        }
      })
    }

    case 'business-account':
      return toTransactionArray(analyzeStandardBusiness(fullText))

    default:
      return []
  }
}

// =========================================================
// COMMON BALANCE DIFFERENCE ENGINE
// (shared by the local Capitec/Absa/Nedbank fallback parsers below)
// =========================================================

function calculateTransactionsFromRows(rows) {
  const result = []
  let previousBalance = null

  rows.forEach((row) => {
    const values = row.moneyValues || []
    if (!row.date || values.length === 0) return

    const tokens = row.moneyTokens || []
    const balance = values[values.length - 1]
    const candidates = values.slice(0, -1)

    let amount = null
    let debit = 0
    let credit = 0
    let type = 'Unknown'

    const lowerDescription = String(row.description || '').toLowerCase()
    const hasCreditWording =
      /money\s+in|salary|deposit|credit|refund|received|income|interest|payment\s+received|transfer\s+received/.test(
        lowerDescription
      )
    const hasDebitWording =
      /money\s+out|withdrawal|debit|purchase|payment|fee|charge|debit\s+order|pos|cash\s+withdrawal/.test(
        lowerDescription
      )

    const signedAmount = tokens.find((token) => token.negative)

    if (row.transactionType === 'Credit') type = 'Credit'
    else if (row.transactionType === 'Debit') type = 'Debit'

    if (signedAmount) {
      debit = Math.abs(signedAmount.value)
      type = 'Debit'
    } else if (hasCreditWording && !hasDebitWording) {
      type = 'Credit'
    } else if (hasDebitWording && !hasCreditWording) {
      type = 'Debit'
    }

    if (previousBalance !== null) {
      const difference = balance - previousBalance
      const absolute = Math.abs(difference)

      amount = candidates.find((candidate) => Math.abs(candidate - absolute) < 0.02)
      if (amount === null && candidates.length > 0) amount = candidates[candidates.length - 1]

      if (amount !== null) {
        if (type === 'Credit') credit = amount
        else if (type === 'Debit') debit = amount
        else if (difference > 0) { credit = amount; type = 'Credit' }
        else if (difference < 0) { debit = amount; type = 'Debit' }
      }
    }

    if (amount === null && candidates.length > 0) amount = candidates[candidates.length - 1]

    if (amount !== null && type === 'Credit') { debit = 0; credit = amount }
    else if (amount !== null && type === 'Debit') { debit = amount; credit = 0 }

    // Capitec-specific fallback: if no candidate amount was found at all,
    // fall back to the raw balance movement.
    if (row.bank === 'capitec' && amount === null && previousBalance !== null) {
      const balanceMovement = Math.abs(balance - previousBalance)
      if (type === 'Debit') debit = balanceMovement
      else if (type === 'Credit') credit = balanceMovement
    }

    const description = row.description || 'Bank Transaction'
    result.push({ date: row.date, description, debit, credit, balance, type })
    previousBalance = balance
  })

  return result
}

// Shared row-builder for the three simple date-based local fallback
// parsers below. `detectDirection`, when given, can tag a row's
// transactionType and rewrite its description — used by the Capitec
// fallback to flag explicit "Money In" / "Money Out" wording.
function buildDateBasedRows(lines, { bank = null, defaultDescription = 'Bank Transaction', detectDirection = null } = {}) {
  const rows = []

  lines.forEach((line) => {
    const source = String(line || '').trim()
    const dateMatch = source.match(DATE_REGEX)
    if (!dateMatch) return

    const values = extractMoneyValues(source)
    if (values.length === 0) return

    let description = source.replace(dateMatch[0], '').replace(MONEY_REGEX, '').replace(/\s+/g, ' ').trim()
    let transactionType = null

    if (detectDirection) {
      const direction = detectDirection(source, description)
      transactionType = direction.transactionType
      description = direction.description
    }

    rows.push({
      date: dateMatch[0],
      description: description || defaultDescription,
      moneyValues: values,
      moneyTokens: extractMoneyTokens(source),
      transactionType,
      bank,
    })
  })

  return rows
}

// =========================================================
// CAPITEC / ABSA / NEDBANK — LOCAL FALLBACK PARSERS
// =========================================================
// Kept for compatibility. The real analyzers are analyzeCapitec(),
// analyzeAbsa(), and analyzeNedbank(), wired in bankSpecificParser()
// above — these are only used as a last-resort fallback.
// =========================================================

function parseCapitec(lines) {
  const rows = buildDateBasedRows(lines, {
    bank: 'capitec',
    defaultDescription: 'Capitec Transaction',
    detectDirection: (source, description) => {
      const upper = source.toUpperCase()
      let updatedDescription = description
      if (upper.includes('MONEY IN')) updatedDescription = `MONEY IN ${updatedDescription}`
      if (upper.includes('MONEY OUT')) updatedDescription = `MONEY OUT ${updatedDescription}`
      const transactionType = upper.includes('MONEY IN') ? 'Credit' : upper.includes('MONEY OUT') ? 'Debit' : null
      return { transactionType, description: updatedDescription }
    },
  })

  return calculateTransactionsFromRows(rows)
}

function parseABSA(lines) {
  return calculateTransactionsFromRows(buildDateBasedRows(lines, { defaultDescription: 'Absa Transaction' }))
}

function parseNedbank(lines) {
  return calculateTransactionsFromRows(buildDateBasedRows(lines, { defaultDescription: 'Nedbank Transaction' }))
}

// =========================================================
// CLEANUP / VALIDATION
// =========================================================

function removeDuplicateTransactions(transactions) {
  const seen = new Set()

  return transactions.filter((transaction) => {
    const key = [transaction.date, transaction.description, transaction.debit, transaction.credit, transaction.balance].join('|')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function cleanTransactions(transactions) {
  return removeDuplicateTransactions(
    transactions
      .filter((transaction) => transaction && transaction.date && Number.isFinite(Number(transaction.balance)))
      .map((transaction) => ({
        date: normaliseDate(transaction.date),
        description: String(transaction.description || 'Bank Transaction').replace(/\s+/g, ' ').trim(),
        debit: Number(transaction.debit) || 0,
        credit: Number(transaction.credit) || 0,
        balance: Number(transaction.balance) || 0,
        type: transaction.type || 'Unknown',
      }))
  )
}

function validateTransactionData(transactionList) {
  if (!Array.isArray(transactionList)) return { valid: false, message: 'Transaction data is not valid.' }
  if (transactionList.length === 0) return { valid: false, message: 'No transactions were found.' }

  for (let index = 0; index < transactionList.length; index++) {
    const transaction = transactionList[index]
    const position = index + 1

    if (!transaction.date) return { valid: false, message: `Transaction ${position} is missing a date.` }
    if (!transaction.description) return { valid: false, message: `Transaction ${position} is missing a description.` }
    if (!Number.isFinite(Number(transaction.balance))) return { valid: false, message: `Transaction ${position} has an invalid balance.` }
    if (transaction.debit < 0 || transaction.credit < 0) {
      return { valid: false, message: `Transaction ${position} contains a negative debit or credit.` }
    }
    if (transaction.debit > 0 && transaction.credit > 0) {
      return { valid: false, message: `Transaction ${position} cannot have both debit and credit.` }
    }
  }

  return { valid: true, message: 'All transactions passed validation.' }
}

// =========================================================
// EXPORT ROW BUILDER (shared by CSV and Excel export)
// =========================================================

const EXPORT_HEADERS = ['Date', 'Description', 'Debit', 'Credit', 'Balance', 'Type']

function toExportRows(transactions) {
  return transactions.map((transaction) => [
    transaction.date,
    transaction.description,
    Number(transaction.debit) || 0,
    Number(transaction.credit) || 0,
    Number(transaction.balance) || 0,
    transaction.type || 'Unknown',
  ])
}

// =========================================================
// STATUS ICON (shared by the file panel and the pipeline footer)
// =========================================================

function StatusIcon({ isProcessing, isComplete, hasError, size = 16 }) {
  if (isProcessing) return <Loader2 size={size} className="animate-spin text-[#00A896]" />
  if (isComplete) return <CheckCircle2 size={size} className="text-emerald-600" />
  if (hasError) return <AlertCircle size={size} className="text-red-500" />
  return <FileText size={size} className="text-slate-400" />
}

// =========================================================
// MAIN COMPONENT
// =========================================================

function Reader() {
  const fileInputRef = useRef(null)

  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [extractedText, setExtractedText] = useState('')
  const [extractedPages, setExtractedPages] = useState([])
  const [pageCount, setPageCount] = useState(0)
  const [selectedBank, setSelectedBank] = useState('')
  const [transactions, setTransactions] = useState([])
  const [pipelineStep, setPipelineStep] = useState(1)
  const [completedSteps, setCompletedSteps] = useState([])
  const [exportConfirmed, setExportConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('Waiting for PDF')

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  // =======================================================
  // READ PDF
  // =======================================================

  const extractPdfText = async (file) => {
    if (!file) throw new Error('No PDF file was provided.')

    const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf')
    if (!isPdf) throw new Error('The selected file is not a PDF.')

    setStatus('Loading PDF engine...')
    const pdfjsLib = await getPdfJs()

    setStatus('Reading PDF file...')

    const arrayBuffer = await file.arrayBuffer()
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('The PDF file is empty or could not be read.')
    }

    let pdf
    try {
      pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    } catch {
      throw new Error('PDF.js could not open this document. The PDF may be damaged, encrypted, or unsupported.')
    }

    const totalPages = pdf.numPages
    setPageCount(totalPages)
    if (!totalPages || totalPages < 1) throw new Error('The PDF contains no readable pages.')

    const pages = []
    let fullText = ''
    let totalTextItems = 0

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      setStatus(`Reading page ${pageNumber} of ${totalPages}...`)

      const page = await pdf.getPage(pageNumber)
      const textContent = await page.getTextContent()
      const textItems = textContent?.items || []
      totalTextItems += textItems.length

      const lines = buildPdfLines(textContent)
      const pageText = lines.join('\n')

      pages.push({ pageNumber, text: pageText, lines, textItemCount: textItems.length })
      fullText += `\n\n--- PAGE ${pageNumber} ---\n\n` + pageText
    }

    const cleanedFullText = normaliseText(fullText)

    if (totalTextItems === 0 || cleanedFullText.length === 0) {
      throw new Error('PDF was opened successfully, but no readable text was found. This may be a scanned/image-only PDF.')
    }

    return {
      success: true,
      fileName: file.name,
      fileSize: file.size,
      pageCount: totalPages,
      textItemCount: totalTextItems,
      pages,
      fullText: cleanedFullText,
    }
  }

  // =======================================================
  // ANALYZE
  // =======================================================

  const analyzeTransactions = (pdfResult) => {
    const allLines = pdfResult.pages.flatMap((page) => page.lines || [])
    const bankToUse = selectedBank

    let result = bankSpecificParser(bankToUse, allLines, pdfResult.fullText)
    result = cleanTransactions(result)

    // Generic fallback — do NOT use for Capitec, which has its own
    // dedicated analyzer.
    if (result.length === 0 && bankToUse !== 'capitec') {
      result = cleanTransactions(genericTransactionParser(allLines))
    }

    // Second generic fallback — again, do not override Capitec.
    if (result.length === 0 && bankToUse !== 'capitec') {
      const flattened = pdfResult.fullText.replace(/--- PAGE \d+ ---/gi, '\n').split('\n').filter(Boolean)
      result = cleanTransactions(genericTransactionParser(flattened))
    }

    return { transactions: result, bank: bankToUse }
  }

  // =======================================================
  // STORE
  // =======================================================

  const storeTransactions = async (transactionList) => {
    try {
      const statementId = `${Date.now()}-${Math.random().toString(36).substring(7)}`
      await saveProcessedTransactions(statementId, transactionList)
      return true
    } catch {
      throw new Error('Could not save transactions to Firestore.')
    }
  }

  const storeHistoryEntry = async (analysis, previewText = extractedText) => {
    if (!selectedFile) return

    try {
      const fileDataUrl = await readFileAsDataUrl(selectedFile)

      await saveHistoryEntry({
        fileName: selectedFile.name,
        fileType: selectedFile.type === 'application/pdf' ? 'PDF' : selectedFile.name.split('.').pop()?.toUpperCase() || 'FILE',
        fileMimeType: selectedFile.type || '',
        bank: getBankName(analysis.bank),
        transactionCount: analysis.transactions.length,
        previewText: previewText.slice(0, 4000),
        fileDataUrl,
      })
    } catch {
      toast.error('Failed to save statement history')
    }
  }

  // =======================================================
  // FILE SELECT
  // =======================================================

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setError('Please select a PDF file.')
      toast.error('Please select a PDF file.')
      return
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl)

    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setExtractedText('')
    setExtractedPages([])
    setTransactions([])
    setExportConfirmed(false)
    setPageCount(0)
    setPipelineStep(1)
    setCompletedSteps([])
    setError('')
    setStatus('PDF selected')
    toast.success(`"${file.name}" selected.`)
  }

  // =======================================================
  // START PROCESSING
  // =======================================================

  const handleReadPdf = async () => {
    if (!selectedFile) {
      setError('Please select a PDF first.')
      toast.warn('Please select a PDF first.')
      return
    }
    if (!selectedBank) {
      setError('Please select a bank first.')
      toast.warn('Please select a bank before reading the PDF.')
      return
    }

    try {
      setError('')
      setIsProcessing(true)
      setExtractedText('')
      setExtractedPages([])
      setTransactions([])
      setPageCount(0)
      setPipelineStep(1)
      setCompletedSteps([])

      setPipelineStep(1)
      setStatus('Opening PDF...')
      const pdfResult = await extractPdfText(selectedFile)

      setExtractedText(pdfResult.fullText)
      setExtractedPages(pdfResult.pages)
      setCompletedSteps([1])

      setPipelineStep(2)
      setStatus('Analyzing bank statement...')
      const analysis = analyzeTransactions(pdfResult)

      if (analysis.transactions.length === 0) {
        throw new Error('The PDF was read successfully, but no transactions could be identified. Try selecting a different bank.')
      }

      setTransactions(analysis.transactions)
      setExportConfirmed(false)
      setCompletedSteps([1, 2])

      setPipelineStep(3)
      setStatus('Validating transactions...')
      const validation = validateTransactionData(analysis.transactions)
      if (!validation.valid) throw new Error(validation.message)
      setCompletedSteps([1, 2, 3])

      setPipelineStep(4)
      setStatus('Saving transactions locally...')
      storeTransactions(analysis.transactions)
      await storeHistoryEntry(analysis, pdfResult.fullText)

      setExportConfirmed(false)
      setCompletedSteps([1, 2, 3, 4])

      setPipelineStep(5)
      setStatus(`Ready to export - ${analysis.transactions.length} transactions`)
      toast.success(`${analysis.transactions.length} transactions found and ready to export.`)
    } catch (processingError) {
      const message = processingError?.message || 'Could not process this PDF.'
      setError(message)
      setStatus('Processing failed')
      toast.error(message)
    } finally {
      setIsProcessing(false)
    }
  }

  // =======================================================
  // RE-ANALYZE
  // =======================================================

  const reanalyzeWithBank = async () => {
    if (!selectedFile || extractedPages.length === 0) return
    if (!selectedBank) {
      toast.warn('Please select a bank before re-analysing.')
      return
    }

    try {
      setError('')
      setIsProcessing(true)
      setPipelineStep(2)
      setCompletedSteps([1])
      setStatus('Re-analyzing statement with selected bank...')

      const pdfResult = { fullText: extractedText, pages: extractedPages }
      const analysis = analyzeTransactions(pdfResult)

      if (analysis.transactions.length === 0) {
        throw new Error(`The ${getBankName(selectedBank)} analyzer could not find transactions in this statement.`)
      }

      setTransactions(analysis.transactions)
      setExportConfirmed(false)
      setCompletedSteps([1, 2])

      setPipelineStep(3)
      setStatus('Validating transactions...')
      const validation = validateTransactionData(analysis.transactions)
      if (!validation.valid) throw new Error(validation.message)
      setCompletedSteps([1, 2, 3])

      setPipelineStep(4)
      setStatus('Saving transactions locally...')
      storeTransactions(analysis.transactions)
      await storeHistoryEntry(analysis)
      setCompletedSteps([1, 2, 3, 4])

      setPipelineStep(5)
      setStatus(`Ready to export - ${analysis.transactions.length} transactions`)
      toast.success(`Re-analysed with ${getBankName(selectedBank)} — ${analysis.transactions.length} transactions found.`)
    } catch (analysisError) {
      const message = analysisError?.message || 'Could not analyze the statement with this bank analyzer.'
      setError(message)
      setStatus('Analysis failed')
      toast.error(message)
    } finally {
      setIsProcessing(false)
    }
  }

  const getBankName = (bankId) => BANKS.find((bank) => bank.id === bankId)?.name || 'Bank'

  // =======================================================
  // CLEAR
  // =======================================================

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl('')
  }

  const clearFile = () => {
    setSelectedFile(null)

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl('')
    }

    setExtractedText('')
    setExtractedPages([])
    setTransactions([])
    setPageCount(0)
    setPipelineStep(1)
    setCompletedSteps([])
    setExportConfirmed(false)
    setError('')
    setStatus('Waiting for PDF')

    // Transactions are stored in Firestore and will be cleared there
    if (fileInputRef.current) fileInputRef.current.value = ''

    toast.info('File cleared.')
  }

  const formatMoney = (amount) =>
    `R ${Number(amount || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  // =======================================================
  // EXPORT CSV
  // =======================================================

  const generateCSV = () => {
    if (!transactions || transactions.length === 0) {
      setError('There are no transactions available to export.')
      toast.warn('There are no transactions available to export.')
      return
    }

    try {
      setError('')
      setStatus('Creating CSV file...')

      const escapeCSV = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`

      const csvContent = [EXPORT_HEADERS, ...toExportRows(transactions)]
        .map((row) => row.map(escapeCSV).join(','))
        .join('\r\n')

      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })

      const originalFileName = selectedFile?.name?.replace(/\.pdf$/i, '') || 'bank_statement'
      const fileName = `${originalFileName}_transactions.csv`
      saveAs(blob, fileName)

      setPipelineStep(5)
      setCompletedSteps((previous) => (previous.includes(5) ? previous : [...previous, 5]))
      setStatus(`CSV successfully generated - ${transactions.length} transactions exported`)
      toast.success(`CSV file "${fileName}" downloaded.`)
    } catch (csvError) {
      const message = csvError?.message || 'Could not generate the CSV file.'
      setError(message)
      setStatus('CSV generation failed')
      toast.error(message)
    }
  }

  // =======================================================
  // EXPORT EXCEL
  // =======================================================

  const generateExcel = async () => {
    if (!transactions || transactions.length === 0) {
      setError('There are no transactions available to export.')
      toast.warn('There are no transactions available to export.')
      return
    }

    try {
      setError('')
      setStatus('Loading Excel engine...')
      const ExcelJS = await getExcelJS()

      setStatus('Creating Excel table...')

      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'PDF Reader + Transaction Analyzer'
      workbook.created = new Date()
      workbook.modified = new Date()

      const worksheet = workbook.addWorksheet('Transactions', { views: [{ state: 'frozen', ySplit: 1 }] })

      worksheet.addTable({
        name: 'TransactionsTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: false,
        style: { theme: 'TableStyleMedium2', showRowStripes: true, showFirstColumn: false, showLastColumn: false },
        columns: EXPORT_HEADERS.map((name) => ({ name, filterButton: true })),
        rows: toExportRows(transactions),
      })

      worksheet.columns.forEach((column, index) => {
        column.width = index === 1 ? 65 : 18
      })
      worksheet.getColumn(3).numFmt = '"R" #,##0.00'
      worksheet.getColumn(4).numFmt = '"R" #,##0.00'
      worksheet.getColumn(5).numFmt = '"R" #,##0.00'
      worksheet.getColumn(2).alignment = { vertical: 'middle', wrapText: true }

      const headerRow = worksheet.getRow(1)
      headerRow.height = 25
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 11 }
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      })

      for (let row = 2; row <= transactions.length + 1; row++) {
        worksheet.getRow(row).height = 30
      }

      const originalFileName = selectedFile?.name?.replace(/\.pdf$/i, '') || 'bank_statement'
      const fileName = `${originalFileName}_transactions.xlsx`

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      saveAs(blob, fileName)

      setPipelineStep(5)
      setCompletedSteps((previous) => (previous.includes(5) ? previous : [...previous, 5]))
      setStatus(`Excel successfully generated - ${transactions.length} transactions exported`)
      toast.success(`Excel file "${fileName}" downloaded.`)
    } catch (excelError) {
      const message = excelError?.message || 'Could not generate the Excel file.'
      setError(message)
      setStatus('Excel generation failed')
      toast.error(message)
    }
  }

  // =======================================================
  // PIPELINE CLICK
  // =======================================================

  const handlePipelineClick = (step) => {
    if (!completedSteps.includes(step) && pipelineStep !== step) return

    setPipelineStep(step)

    if (step === 1) setStatus(extractedText ? 'PDF text extracted' : 'Waiting for PDF')

    if (step === 2) {
      setStatus(transactions.length ? `${transactions.length} transactions analyzed` : 'Transactions not analyzed yet')
    }

    if (step === 3) {
      const validation = validateTransactionData(transactions)
      setStatus(validation.valid ? 'All transactions passed validation' : validation.message)
    }

    if (step === 4) {
      setStatus(completedSteps.includes(4) ? 'Transactions saved to Firestore' : 'Transactions have not been stored')
    }

    if (step === 5) {
      setStatus(completedSteps.includes(5) ? 'Excel or CSV export completed' : 'Ready to generate CSV or Excel')
    }
  }

  const fileSize = selectedFile ? (selectedFile.size / 1024 / 1024).toFixed(2) : '0.00'
  const hasCompletedFullExport = completedSteps.includes(5)

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <div className="mb-6">
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Bank Statement Reader</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-500">
            Read, analyse, validate, store and export bank statement transactions from multiple
            South African banks.
          </p>
        </div>

        {/* MAIN */}
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">

          {/* LEFT */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-[#D97706] text-white">
                <Building2 size={24} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">Bank Statement</h2>
                <p className="text-xs text-slate-500">Select your bank to get started</p>
              </div>
            </div>

            {/* BANK SELECTOR */}
            <div className="mt-6">
              <label className="mb-2 block text-xs font-semibold text-slate-700">Bank</label>

              <select
                value={selectedBank}
                onChange={(event) => setSelectedBank(event.target.value)}
                disabled={isProcessing}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-[#00A896] focus:ring-2 focus:ring-[#00A896]/20"
              >
                <option value="" disabled>Select Bank</option>
                {BANKS.map((bank) => (
                  <option key={bank.id} value={bank.id}>{bank.name}</option>
                ))}
              </select>

              <p className="mt-2 text-[11px] text-slate-500">
                {selectedBank ? `You've selected ${getBankName(selectedBank)}.` : 'Please select your bank before uploading a statement.'}
              </p>
            </div>

            {/* UPLOAD */}
            <div className={`mt-5 rounded-2xl border-2 p-6 text-center ${previewUrl ? 'border-slate-200 bg-white' : 'border-dashed border-[#00A896]/30 bg-[#00A896]/5'}`}>
              {previewUrl ? (
                <div className="text-left">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <FileText size={18} className="text-[#a80084]" />
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Document preview</span>
                    </div>

                    <button
                      type="button"
                      onClick={closePreview}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm">
                    <iframe title="PDF preview" src={previewUrl} className="h-[470px] w-full border-0" />
                  </div>

                  <p className="mt-2 text-[11px] leading-5 text-slate-500">
                    Disclaimer: PDF preview and transaction extraction may not be perfect. Please verify
                    important details against your original bank statement.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-white text-[#F59E0B] shadow-sm">
                    <Upload size={26} />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-slate-800">Upload a PDF bank statement</h3>
                  <p className="mt-1 text-xs text-slate-500">FNB, Capitec, Standard Bank, Absa or Nedbank</p>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={handleFileSelect}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#00A896] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#A01A7D]"
              >
                <Upload size={16} />
                {previewUrl ? 'Choose another PDF' : 'Choose PDF'}
              </button>
            </div>

            {/* SELECTED FILE */}
            {selectedFile && (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#00A896]/10 text-[#00A896]">
                    <FileText size={20} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{selectedFile.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{fileSize} MB</p>
                  </div>

                  <button
                    type="button"
                    onClick={clearFile}
                    className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-red-500"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <StatusIcon isProcessing={isProcessing} isComplete={hasCompletedFullExport} hasError={Boolean(error)} />
                  <span className="text-sm text-slate-600">{status}</span>
                </div>

                <button
                  type="button"
                  onClick={handleReadPdf}
                  disabled={isProcessing}
                  className="mt-4 w-full rounded-xl bg-[#00A896] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A01A7D] disabled:cursor-not-allowed disabled:bg-[#00A896]/30"
                >
                  {isProcessing ? 'Processing...' : 'Read & Analyse PDF'}
                </button>

                {extractedPages.length > 0 && (
                  <button
                    type="button"
                    onClick={reanalyzeWithBank}
                    disabled={isProcessing}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw size={15} />
                    Re-analyse With Selected Bank
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="mt-5 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
                <div>
                  <p className="text-sm font-semibold text-red-700">Processing Error</p>
                  <p className="mt-1 text-xs leading-5 text-red-600">{error}</p>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Extracted PDF Text</h2>
                <p className="mt-1 text-xs text-slate-500">PDF.js text extraction with preserved statement rows.</p>
              </div>

              <div className="flex gap-2">
                {pageCount > 0 && (
                  <span className="rounded-full bg-[#00A896]/10 px-3 py-1 text-xs font-semibold text-[#00A896]">
                    {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                  </span>
                )}
                {extractedText && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">Extracted</span>
                )}
              </div>
            </div>

            <div className="p-5">
              {isProcessing ? (
                <div className="flex min-h-125 flex-col items-center justify-center text-center">
                  <Loader2 size={40} className="animate-spin text-[#A01A7D]" />
                  <p className="mt-4 text-sm font-semibold text-slate-800">Processing your PDF...</p>
                  <p className="mt-1 text-xs text-slate-500">{status}</p>
                </div>
              ) : extractedText ? (
                <div className="min-h-125 max-h-162.5 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-5">
                  <pre className="whitespace-pre-wrap wrap-break-word font-mono text-xs leading-6 text-slate-200">
                    {extractedText}
                  </pre>
                </div>
              ) : (
                <div className="flex min-h-125 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center">
                  <div className="flex size-14 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm">
                    <FileText size={26} />
                  </div>
                  <p className="mt-4 text-sm font-semibold text-[#A01A7D]">No PDF text yet</p>
                  <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
                    Select a bank and PDF, then click "Read &amp; Analyse PDF".
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* TRANSACTIONS */}
        {transactions.length > 0 && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#00A896]">Step 2</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">Analyzed Transactions</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {getBankName(selectedBank)} analyzer found {transactions.length} transactions.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                  {transactions.length} transactions
                </span>

                <label className="flex basis-full items-start gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={exportConfirmed}
                    onChange={(event) => setExportConfirmed(event.target.checked)}
                    className="mt-0.5 size-4 accent-indigo-600"
                  />
                  <span>
                    I have checked the dates, descriptions, debit, credit and balance values against
                    the original statement.
                  </span>
                </label>

                <button
                  type="button"
                  onClick={generateCSV}
                  disabled={pipelineStep < 5 || !exportConfirmed}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00A896] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A01A7D] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Download size={15} />
                  Generate CSV File
                </button>

                <button
                  type="button"
                  onClick={generateExcel}
                  disabled={pipelineStep < 5 || !exportConfirmed}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00A896] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A01A7D] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Download size={15} />
                  Generate Excel
                </button>
              </div>
            </div>

            <div className="overflow-x-auto p-5">
              <table className="w-full min-w-237.5 border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Description</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Debit</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Credit</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Balance</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th>
                  </tr>
                </thead>

                <tbody>
                  {transactions.map((transaction, index) => (
                    <tr key={`${transaction.date}-${index}`} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-700">{transaction.date}</td>
                      <td className="max-w-md px-4 py-3 text-sm text-slate-800">{transaction.description}</td>
                      <td className="px-4 py-3 text-right text-sm text-red-600">
                        {transaction.debit > 0 ? formatMoney(transaction.debit) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-emerald-600">
                        {transaction.credit > 0 ? formatMoney(transaction.credit) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-medium text-slate-800">
                        {formatMoney(transaction.balance)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            transaction.type === 'Credit'
                              ? 'bg-emerald-100 text-emerald-700'
                              : transaction.type === 'Debit'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {transaction.type}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PIPELINE */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#00A896]">Processing Pipeline</p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">PDF to CSV / Excel Processing</h2>
            <p className="mt-1 text-xs text-slate-500">Each stage is connected to the actual processing engine.</p>
          </div>

          <div className="grid gap-3 md:grid-cols-5">
            <PipelineStep number="1" title="Read PDF" description="Extract text" currentStep={pipelineStep} completed={completedSteps.includes(1)} onClick={() => handlePipelineClick(1)} />
            <PipelineStep number="2" title="Analyze" description="Find transactions" currentStep={pipelineStep} completed={completedSteps.includes(2)} onClick={() => handlePipelineClick(2)} />
            <PipelineStep number="3" title="Validate" description="Check data" currentStep={pipelineStep} completed={completedSteps.includes(3)} onClick={() => handlePipelineClick(3)} />
            <PipelineStep number="4" title="Store" description="Save locally" currentStep={pipelineStep} completed={completedSteps.includes(4)} onClick={() => handlePipelineClick(4)} />
            <PipelineStep number="5" title="Export" description="Generate CSV / Excel" currentStep={pipelineStep} completed={completedSteps.includes(5)} onClick={() => handlePipelineClick(5)} />
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <StatusIcon isProcessing={isProcessing} isComplete={hasCompletedFullExport} hasError={Boolean(error)} />
            <div>
              <p className="text-xs font-semibold text-slate-700">Pipeline Status</p>
              <p className="text-xs text-slate-500">{status}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// =========================================================
// PIPELINE STEP
// =========================================================

function PipelineStep({ number, title, description, currentStep, completed, onClick }) {
  const isCurrent = currentStep === Number(number)
  const isAvailable = completed || isCurrent

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!isAvailable}
      className={`w-full rounded-xl border p-4 text-left transition ${
        isCurrent
          ? 'border-[#00A896]/40 bg-[#00A896]/10 shadow-sm'
          : completed
            ? 'border-emerald-200 bg-emerald-50 hover:border-emerald-300'
            : 'border-slate-200 bg-slate-50 opacity-70'
      } ${isAvailable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
    >
      <div
        className={`flex size-8 items-center justify-center rounded-lg text-xs font-bold ${
          isCurrent ? 'bg-[#00A896] text-white' : completed ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
        }`}
      >
        {completed ? <CheckCircle2 size={17} /> : number}
      </div>

      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500">{description}</p>

      {isCurrent && (
        <span className="mt-3 inline-flex rounded-full bg-[#00A896]/10 px-2 py-1 text-[10px] font-semibold text-[#00A896]">
          Current Step
        </span>
      )}

      {completed && !isCurrent && (
        <span className="mt-3 inline-flex rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold text-emerald-700">
          Completed
        </span>
      )}
    </button>
  )
}

export default Reader