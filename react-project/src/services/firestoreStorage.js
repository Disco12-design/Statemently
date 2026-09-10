import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch, query, where, onSnapshot, serverTimestamp } from "firebase/firestore";
import { firebaseDB, firebaseAuth } from "../config/firebase";


// Firestore collection and document references for statements and transactions
const statementsCol = (uid) => collection(firebaseDB, "users", uid, "statements");
const statementDoc = (uid, firestoreId) => doc(firebaseDB, "users", uid, "statements", firestoreId);
const transactionsDoc = (uid, firestoreId) =>
  doc(firebaseDB, "users", uid, "statements", firestoreId, "transactions", "data");


// Utility functions for sanitizing text and requiring an authenticated user
function sanitizeText(text) {
  if (!text) return '';
  return String(text).replace(/<[^>]*>/g, '');
}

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


export async function saveHistoryEntry(entry) {
  const user = requireUser();

 
  const fields = {
    scannedAt: serverTimestamp(), // firestore.rules requires `timestamp`, not a string
    fileName: String(entry.fileName || '').trim().slice(0, 255), // Max 255 chars
    fileType: String(entry.fileType || '').trim(),
    fileMimeType: String(entry.fileMimeType || '').trim(),
    bank: String(entry.bank || '').trim(),
    transactionCount: Number(entry.transactionCount) || 0,
    previewText: sanitizeText(String(entry.previewText || '').trim()).slice(0, 4000), // Max 4000 chars, sanitized
    fileDataUrl: String(entry.fileDataUrl || '').trim().slice(0, 5 * 1024 * 1024), // Max 5MB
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

  const batch = writeBatch(firebaseDB);
  batch.delete(statementDoc(user.uid, firestoreId));
  batch.delete(transactionsDoc(user.uid, firestoreId));

  await batch.commit();
}

export async function saveProcessedTransactions(firestoreId, transactions) {
  const user = requireUser();

  if (!firestoreId) {
    throw new Error("saveProcessedTransactions: no firestoreId provided.");
  }

  await setDoc(transactionsDoc(user.uid, firestoreId), {
    transactions,
    savedAt: serverTimestamp(), // firestore.rules requires `timestamp`, not a string
  });
}

// Retrieves processed transactions for a specific statement
export async function getProcessedTransactions(firestoreId) {
  const user = requireUser();
  const docSnap = await getDoc(transactionsDoc(user.uid, firestoreId));
  return docSnap.exists() ? docSnap.data().transactions || [] : [];
}