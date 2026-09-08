# 🏦 Statemently

### Your bank statement. Read, understood, analyzed.

Ever opened a bank statement and thought:

**“I'm not going through all of this.”** 😭

That's basically why I built **Statemently**.

Statemently takes South African bank statements, reads them, analyzes the transactions, checks the numbers, and turns all that boring financial data into something you can actually understand.

No manually scanning through 20 pages.

Just **upload → analyze → understand.**

---

## 👀 See what Statemently does

```text
📄 Upload your statement
          ↓
🔍 Statemently reads it
          ↓
🏦 Identifies the bank
          ↓
🧠 Analyzes the transactions
          ↓
✅ Validates the information
          ↓
📊 Gives you the results
```

And yes, it works with different statement formats because apparently every bank decided their PDF needed to look different. 😂

### Currently supported

🇿🇦 **Absa**
🇿🇦 **Capitec**
🇿🇦 **FNB**
🇿🇦 **Nedbank**
🇿🇦 **Standard Bank**

---

# ✨ What can you actually do with it?

### 📤 Upload a statement

Drop in your bank statement and choose the bank.

Statemently takes care of the rest.

### 🔎 Analyze transactions

Instead of showing you a giant block of extracted PDF text, Statemently breaks the statement into useful information such as:

* Transaction dates
* Descriptions
* Debits
* Credits
* Balances
* Transaction amounts

### 🧮 Check the numbers

The analyzer doesn't just grab random numbers from the PDF.

It uses the transaction data and balances to help determine whether the extracted information makes sense.

### 📊 Understand your statements

The dashboard gives you a quick look at your statement activity instead of making you dig through everything yourself.

### 🗂️ Keep track of your statements

Your previous statements are available in History, where you can search, filter, preview, and delete them.

---

# 🎮 The Statemently experience

The goal wasn't to build another boring admin dashboard.

I wanted the application to feel like a workspace where you can actually **do something**.

### Dashboard

You immediately see what's happening.

📄 Recent statements
📈 Analytics
🏦 Banks processed
📊 Processing statistics
📤 Upload new statements

### Reader

This is where the interesting stuff happens.

Upload a statement and watch it go from:

**PDF → extracted text → transactions → analysis**

### History

Everything you've previously processed in one place.

Search it.

Filter it.

Preview it.

Delete it.

Simple.

---

# 🧠 Behind the scenes

This is probably my favourite part of the project.

Different banks don't structure their statements the same way.

So instead of trying to force every statement through one giant parser, Statemently uses **bank-specific analyzers**.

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

That means improving the FNB analyzer doesn't mean I have to rewrite the entire system.

---

# 🛠️ Built with

### Frontend

⚛️ React
⚡ Vite
🎨 Tailwind CSS
🧭 React Router
✨ Lucide React
🔔 React Toastify

### Backend / Services

🔥 Firebase Authentication
🗄️ Firestore
☁️ Firebase Storage

### Other

JavaScript
ESLint
npm

---

# 🔐 Security matters

Statemently deals with financial documents, so security isn't something I wanted to add at the end.

The project includes:

* Firebase Authentication
* Protected application routes
* Firestore security rules
* Storage security rules
* User-based statement access
* Persistent authentication sessions
* Environment-based Firebase configuration

Financial documents shouldn't just be sitting around where anyone can access them.

---

# 🚀 Getting started

Clone the project:

```bash
git clone <repository-url>
cd react-project
```

Install dependencies:

```bash
npm install
```

Create `.env.local`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

Start the app:

```bash
npm run dev
```

Then open:

```text
http://localhost:5173
```

---

# 🗺️ Where I'm taking it next

Statemently isn't finished.

Some things I'm working towards:

**🏦 More banks**

Support more South African financial institutions.

**📊 Better analytics**

More useful insights from transaction data.

**📥 More exports**

CSV, Excel and PDF reports.

**🧠 Better OCR**

Improve extraction from difficult or poorly formatted statements.

**🔍 Smarter validation**

Catch inconsistencies and suspicious statement data more effectively.

**📱 Better mobile experience**

Because nobody wants to pinch-zoom around a dashboard on their phone. 😂

---

# 👨🏽‍💻 Why this project?

Statemently is one of those projects where the UI is only part of the challenge.

The interesting problems are underneath it.

How do you reliably extract transactions from a PDF?

How do you know whether a number is a balance or a transaction?

What happens when the PDF separates columns?

What happens when two banks format the same information completely differently?

Those are the problems I've been working through while building Statemently.

And honestly, that's what makes the project fun.

---

# 📌 Project status

**Statemently v1.0.0**

🟢 Active development

Built for **AV Thomas & Associates**.

---

### Made with React, Firebase and a lot of debugging. 😅


# 🏦 Statemently

### Your bank statement. Read, understood, analyzed.

Ever opened a bank statement and thought:

**“I'm not going through all of this.”** 😭

That's basically why I built **Statemently**.

Statemently takes South African bank statements, reads them, analyzes the transactions, checks the numbers, and turns all that boring financial data into something you can actually understand.

No manually scanning through 20 pages.

Just **upload → analyze → understand.**

---

## 👀 See what Statemently does

```text
📄 Upload your statement
          ↓
🔍 Statemently reads it
          ↓
🏦 Identifies the bank
          ↓
🧠 Analyzes the transactions
          ↓
✅ Validates the information
          ↓
📊 Gives you the results
```

And yes, it works with different statement formats because apparently every bank decided their PDF needed to look different. 😂

### Currently supported

🇿🇦 **Absa**
🇿🇦 **Capitec**
🇿🇦 **FNB**
🇿🇦 **Nedbank**
🇿🇦 **Standard Bank**

---

# ✨ What can you actually do with it?

### 📤 Upload a statement

Drop in your bank statement and choose the bank.

Statemently takes care of the rest.

### 🔎 Analyze transactions

Instead of showing you a giant block of extracted PDF text, Statemently breaks the statement into useful information such as:

* Transaction dates
* Descriptions
* Debits
* Credits
* Balances
* Transaction amounts

### 🧮 Check the numbers

The analyzer doesn't just grab random numbers from the PDF.

It uses the transaction data and balances to help determine whether the extracted information makes sense.

### 📊 Understand your statements

The dashboard gives you a quick look at your statement activity instead of making you dig through everything yourself.

### 🗂️ Keep track of your statements

Your previous statements are available in History, where you can search, filter, preview, and delete them.

---

# 🎮 The Statemently experience

The goal wasn't to build another boring admin dashboard.

I wanted the application to feel like a workspace where you can actually **do something**.

### Dashboard

You immediately see what's happening.

📄 Recent statements
📈 Analytics
🏦 Banks processed
📊 Processing statistics
📤 Upload new statements

### Reader

This is where the interesting stuff happens.

Upload a statement and watch it go from:

**PDF → extracted text → transactions → analysis**

### History

Everything you've previously processed in one place.

Search it.

Filter it.

Preview it.

Delete it.

Simple.

---

# 🧠 Behind the scenes

This is probably my favourite part of the project.

Different banks don't structure their statements the same way.

So instead of trying to force every statement through one giant parser, Statemently uses **bank-specific analyzers**.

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

That means improving the FNB analyzer doesn't mean I have to rewrite the entire system.

---

# 🛠️ Built with

### Frontend

⚛️ React
⚡ Vite
🎨 Tailwind CSS
🧭 React Router
✨ Lucide React
🔔 React Toastify

### Backend / Services

🔥 Firebase Authentication
🗄️ Firestore
☁️ Firebase Storage

### Other

JavaScript
ESLint
npm

---

# 🔐 Security matters

Statemently deals with financial documents, so security isn't something I wanted to add at the end.

The project includes:

* Firebase Authentication
* Protected application routes
* Firestore security rules
* Storage security rules
* User-based statement access
* Persistent authentication sessions
* Environment-based Firebase configuration

Financial documents shouldn't just be sitting around where anyone can access them.

---

# 🚀 Getting started

Clone the project:

```bash
git clone <repository-url>
cd react-project
```

Install dependencies:

```bash
npm install
```

Create `.env.local`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

Start the app:

```bash
npm run dev
```

Then open:

```text
http://localhost:5173
```

---

# 🗺️ Where I'm taking it next

Statemently isn't finished.

Some things I'm working towards:

**🏦 More banks**

Support more South African financial institutions.

**📊 Better analytics**

More useful insights from transaction data.

**📥 More exports**

CSV, Excel and PDF reports.

**🧠 Better OCR**

Improve extraction from difficult or poorly formatted statements.

**🔍 Smarter validation**

Catch inconsistencies and suspicious statement data more effectively.

**📱 Better mobile experience**

Because nobody wants to pinch-zoom around a dashboard on their phone. 😂

---

# 👨🏽‍💻 Why this project?

Statemently is one of those projects where the UI is only part of the challenge.

The interesting problems are underneath it.

How do you reliably extract transactions from a PDF?

How do you know whether a number is a balance or a transaction?

What happens when the PDF separates columns?

What happens when two banks format the same information completely differently?

Those are the problems I've been working through while building Statemently.

And honestly, that's what makes the project fun.

---

# 📌 Project status

**Statemently v1.0.0**

🟢 Active development

Built for **AV Thomas & Associates**.

---

### Made with React, Firebase and a lot of debugging. 😅


# 🏦 Statemently

### Your bank statement. Read, understood, analyzed.

Ever opened a bank statement and thought:

**“I'm not going through all of this.”** 😭

That's basically why I built **Statemently**.

Statemently takes South African bank statements, reads them, analyzes the transactions, checks the numbers, and turns all that boring financial data into something you can actually understand.

No manually scanning through 20 pages.

Just **upload → analyze → understand.**

---

## 👀 See what Statemently does

```text
📄 Upload your statement
          ↓
🔍 Statemently reads it
          ↓
🏦 Identifies the bank
          ↓
🧠 Analyzes the transactions
          ↓
✅ Validates the information
          ↓
📊 Gives you the results
```

And yes, it works with different statement formats because apparently every bank decided their PDF needed to look different. 😂

### Currently supported

🇿🇦 **Absa**
🇿🇦 **Capitec**
🇿🇦 **FNB**
🇿🇦 **Nedbank**
🇿🇦 **Standard Bank**

---

# ✨ What can you actually do with it?

### 📤 Upload a statement

Drop in your bank statement and choose the bank.

Statemently takes care of the rest.

### 🔎 Analyze transactions

Instead of showing you a giant block of extracted PDF text, Statemently breaks the statement into useful information such as:

* Transaction dates
* Descriptions
* Debits
* Credits
* Balances
* Transaction amounts

### 🧮 Check the numbers

The analyzer doesn't just grab random numbers from the PDF.

It uses the transaction data and balances to help determine whether the extracted information makes sense.

### 📊 Understand your statements

The dashboard gives you a quick look at your statement activity instead of making you dig through everything yourself.

### 🗂️ Keep track of your statements

Your previous statements are available in History, where you can search, filter, preview, and delete them.

---

# 🎮 The Statemently experience

The goal wasn't to build another boring admin dashboard.

I wanted the application to feel like a workspace where you can actually **do something**.

### Dashboard

You immediately see what's happening.

📄 Recent statements
📈 Analytics
🏦 Banks processed
📊 Processing statistics
📤 Upload new statements

### Reader

This is where the interesting stuff happens.

Upload a statement and watch it go from:

**PDF → extracted text → transactions → analysis**

### History

Everything you've previously processed in one place.

Search it.

Filter it.

Preview it.

Delete it.

Simple.

---

# 🧠 Behind the scenes

This is probably my favourite part of the project.

Different banks don't structure their statements the same way.

So instead of trying to force every statement through one giant parser, Statemently uses **bank-specific analyzers**.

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

That means improving the FNB analyzer doesn't mean I have to rewrite the entire system.

---

# 🛠️ Built with

### Frontend

⚛️ React
⚡ Vite
🎨 Tailwind CSS
🧭 React Router
✨ Lucide React
🔔 React Toastify

### Backend / Services

🔥 Firebase Authentication
🗄️ Firestore
☁️ Firebase Storage

### Other

JavaScript
ESLint
npm

---

# 🔐 Security matters

Statemently deals with financial documents, so security isn't something I wanted to add at the end.

The project includes:

* Firebase Authentication
* Protected application routes
* Firestore security rules
* Storage security rules
* User-based statement access
* Persistent authentication sessions
* Environment-based Firebase configuration

Financial documents shouldn't just be sitting around where anyone can access them.



# 🗺️ Where I'm taking it next

Statemently isn't finished.

Some things I'm working towards:

**🏦 More banks**

Support more South African financial institutions.

**📊 Better analytics**

More useful insights from transaction data.

**📥 More exports**

CSV, Excel and PDF reports.

**🧠 Better OCR**

Improve extraction from difficult or poorly formatted statements.

**🔍 Smarter validation**

Catch inconsistencies and suspicious statement data more effectively.

**📱 Better mobile experience**

Because nobody wants to pinch-zoom around a dashboard on their phone. 😂

---

# 👨🏽‍💻 Why this project?

Statemently is one of those projects where the UI is only part of the challenge.

The interesting problems are underneath it.

How do you reliably extract transactions from a PDF?

How do you know whether a number is a balance or a transaction?

What happens when the PDF separates columns?

What happens when two banks format the same information completely differently?

Those are the problems I've been working through while building Statemently.

And honestly, that's what makes the project fun.

---

# 📌 Project status

**Statemently v1.0.0**

🟢 Active development

Built for **AV Thomas & Associates**.

---

### Made with React, Firebase and a lot of debugging. 😅


## Running Tests

To run tests, run the following command

```bash
  npm run test
```

