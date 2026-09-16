import { collection, doc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from "firebase/firestore";
import { firebaseDB, firebaseAuth } from "../config/firebase";


// Firestore collection and document references for statements.
// NOTE: Transactions (dates, amounts, descriptions, balances) are never
// sent to Firestore. They stay in browser state only (see Reader.jsx) and
// are exported directly to CSV/Excel client-side.
const statementsCol = (uid) => collection(firebaseDB, "users", uid, "statements");
const statementDoc = (uid, firestoreId) => doc(firebaseDB, "users", uid, "statements", firestoreId);


// Utility function for requiring an authenticated user
function requireUser() {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("No authenticated user");
  if (!user.email) throw new Error("User email not verified");

  return user;
}


export function getHistory(callback) {
  const user = firebaseAuth.currentUser;
  if (!user) {
    callback([]);
    return () => {};
  }

  return onSnapshot(
    statementsCol(user.uid),
    (snapshot) => callback(snapshot.docs.map((d) => ({ ...d.data(), firestoreId: d.id }))),
    (error) => {
      console.error("Error reading statements from Firestore:", error);
      callback([]);
    },
  );
}


// Saves lightweight statement metadata only — no PDF content, no extracted
// text, and no transaction data. Just enough to show a history list
// (filename, bank, when it was scanned, how many transactions were found).
export async function saveHistoryEntry(entry) {
  const user = requireUser();

  const fields = {
    scannedAt: serverTimestamp(), // firestore.rules requires `timestamp`, not a string
    fileName: String(entry.fileName || '').trim().slice(0, 255), // Max 255 chars
    fileType: String(entry.fileType || '').trim(),
    fileMimeType: String(entry.fileMimeType || '').trim(),
    bank: String(entry.bank || '').trim(),
    transactionCount: Number(entry.transactionCount) || 0,
  };

  // Always generate a new unique ID to allow duplicate filenames in history
  const firestoreId = `${Date.now()}-${Math.random().toString(36).substring(7)}`;

  await setDoc(statementDoc(user.uid, firestoreId), fields);

  return { ...fields, firestoreId };
}


export async function deleteHistoryEntry(firestoreId) {
  const user = requireUser();

  if (!firestoreId) {
    throw new Error("deleteHistoryEntry: no firestoreId provided.");
  }

  await deleteDoc(statementDoc(user.uid, firestoreId));
}