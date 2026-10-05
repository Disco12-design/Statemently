# 🏦 Statemently

South African bank statement reader and analyzer upload a PDF, get your transactions broken down and checked, no manual scanning required.

## Why this exists
Bank statements are a pain to go through. Every bank formats their PDF differently, so you end up scrolling through pages trying to make sense of debits, credits, and balances by hand. Statemently reads the statement, figures out which bank it's from, and turns it into something you can actually work with.

## Features

- Upload South African bank statements (PDF)
- Automatic bank detection
- Bank-specific analyzers instead of one generic parser
- Extracts transaction dates, descriptions, debits, credits, balances, and amounts
- Validates extracted numbers against transaction data to catch mistakes
- Dashboard with recent statements, analytics, and processing stats
- History view: search, filter, preview, and delete past statements
- User authentication with protected routes and per-user statement access

### Currently supported banks

- Absa
- Capitec
- FNB
- Nedbank
- Standard Bank

## Tech stack

**Frontend**
- React
- Vite
- Tailwind CSS
- React Router
- Lucide React
- React Toastify

**Backend / Services**
- Firebase Authentication
- Firestore
- Firebase Storage

**Other**
- JavaScript
- ESLint
- npm

## How it works

Every bank structures its statements differently, so instead of one big parser trying to handle all of them, each bank gets its own analyzer:

```text
                 Statement
                     │
                     ▼
              Bank Detection
                     │
       ┌─────────────┼─────────────┐
       ▼             ▼             ▼
     FNB           ABSA         Capitec
       │             │             │
       └─────────────┼─────────────┘
                     ▼
               Transaction
                  Analysis     
                     │
                     ▼
                Validation
                     │
                     ▼
                  Results
```

This means fixing or improving the FNB analyzer doesn't touch anything else in the system.



<!-- TODO: add Firebase environment variable setup (.env keys) -->

## How to use

1. Sign in
2. Go to the Reader
3. Upload a statement and select the bank
4. Watch it go from PDF → extracted text → transactions → analysis
5. Check the results in your Dashboard or History

## Security

Since this deals with financial documents, security isn't an afterthought:

- Firebase Authentication
- Protected application routes
- Firestore security rules
- Storage security rules
- User-based statement access
- Persistent authentication sessions
- Environment-based Firebase configuration

## Roadmap

- Support more South African banks
- Better analytics and insights from transaction data
- Export to CSV, Excel, and PDF
- Improve OCR for poorly formatted statements
- Smarter validation to catch suspicious or inconsistent data
- Better mobile experience

## Project status

**v1.8.0** — active development. Built for AV Thomas & Associates.

