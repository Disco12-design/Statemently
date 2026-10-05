import { UserPlus, Upload, FileText, TrendingUp, Download } from 'lucide-react'
import absaLogo from '../assets/images/absa.png'
import capitecLogo from '../assets/images/capitic.png'
import fnbLogo from '../assets/images/fnb.png'
import nedbankLogo from '../assets/images/netbank.png'
import standardBankLogo from '../assets/images/standard-bank.png'

export const recentStatements = [
  { file: 'June_2026_Statement.pdf', bank: 'Standard Bank', logo: standardBankLogo, uploaded: '13 Aug 2026', transactions: 124, status: 'Processed' },
  { file: 'May_2026_Statement.pdf', bank: 'Nedbank', logo: nedbankLogo, uploaded: '12 Aug 2026', transactions: 98, status: 'Processed' },
  { file: 'July_2026_Statement.pdf', bank: 'Absa', logo: absaLogo, uploaded: '12 Aug 2026', transactions: 0, status: 'Failed' },
  { file: 'April_2026_Statement.pdf', bank: 'FNB', logo: fnbLogo, uploaded: '11 Aug 2026', transactions: 135, status: 'Processed' },
  { file: 'March_2026_Statement.pdf', bank: 'Capitec', logo: capitecLogo, uploaded: '10 Aug 2026', transactions: 75, status: 'Processed' },
]

export const processingStats = [
  { label: 'Processed', value: 432, color: '#10b981', lightColor: '#d1fae5' },
  { label: 'Pending', value: 12, color: '#f59e0b', lightColor: '#fef3c7' },
  { label: 'Failed', value: 5, color: '#ef4444', lightColor: '#fee2e2' },
]

export const bankDistribution = [
  { name: 'Standard Bank', value: 28, logo: standardBankLogo },
  { name: 'Nedbank', value: 24, logo: nedbankLogo },
  { name: 'FNB', value: 21, logo: fnbLogo },
  { name: 'Absa', value: 18, logo: absaLogo },
  { name: 'Capitec', value: 9, logo: capitecLogo },
]

export const transactionTrend = [
  { date: 'Aug 6', transactions: 120, statements: 4 },
  { date: 'Aug 7', transactions: 145, statements: 5 },
  { date: 'Aug 8', transactions: 98, statements: 3 },
  { date: 'Aug 9', transactions: 176, statements: 6 },
  { date: 'Aug 10', transactions: 134, statements: 4 },
  { date: 'Aug 11', transactions: 198, statements: 7 },
  { date: 'Aug 12', transactions: 167, statements: 5 },
  { date: 'Aug 13', transactions: 124, statements: 4 },
]

export const steps = [
  {
    icon: UserPlus,
    title: 'Create Your Account',
    description: 'Verify your email address. Your login details (employee ID and access key) are emailed to you, so check your inbox.',
    number: '1',
  },
  {
    icon: Upload,
    title: 'Upload Statement',
    description: 'Go to the statements page and upload a PDF from FNB, Capitec, Standard Bank, Absa, or Nedbank.',
    number: '2',
  },
  {
    icon: FileText,
    title: 'Extract Transactions',
    description: 'The system automatically reads your PDF and extracts every transaction, with no manual entry.',
    number: '3',
  },
  {
    icon: TrendingUp,
    title: 'Review & Validate',
    description: 'Check the extracted dates, amounts, and balances against your statement before exporting.',
    number: '4',
  },
  {
    icon: Download,
    title: 'Export Your Data',
    description: 'Download everything as a CSV or Excel file, ready for your records or further analysis.',
    number: '5',
  },
]
