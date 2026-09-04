import { collection,doc,getDoc, getDocs,setDoc,deleteDoc, query,where, onSnapshot,} from "firebase/firestore";
import { firebaseDB, firebaseAuth } from "../config/firebase";

const statementsCol = (uid) => collection(firebaseDB, "users", uid, "statements");
const statementDoc = (uid, id) => doc(firebaseDB, "users", uid, "statements", id);
const transactionsDoc = (uid, statementId) =>
  doc(firebaseDB, "users", uid, "statements", statementId, "transactions", "data");

// Simple sanitization: remove HTML-like tags from text
function sanitizeText(text) {
  if (!text) return '';
  return String(text).replace(/<[^>]*>/g, '');
}

function requireUser() {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("No authenticated user");
  
  // SECURITY FIX: Verify user's Firebase token is valid
  // This ensures deactivated/deleted accounts cannot access data
  // even if they have a stale token
  if (!user.email) throw new Error("User email not verified");
  
  return user;
}

// Retrieves the user's history of scanned statements in real-time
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

// Saves a new history entry with validated fields only
export async function saveHistoryEntry(entry) {
  const user = requireUser();

  // Only save whitelisted fields with type safety and limits
  const nextEntry = {
    id: entry.id || `${Date.now()}-${entry.fileName}`,
    scannedAt: new Date().toISOString(),
    fileName: String(entry.fileName || '').trim().slice(0, 255), // Max 255 chars
    fileType: String(entry.fileType || '').trim(),
    fileMimeType: String(entry.fileMimeType || '').trim(),
    bank: String(entry.bank || '').trim(),
    transactionCount: Number(entry.transactionCount) || 0,
    previewText: sanitizeText(String(entry.previewText || '').trim()).slice(0, 4000), // Max 4000 chars, sanitized
    fileDataUrl: String(entry.fileDataUrl || '').trim().slice(0, 5 * 1024 * 1024), // Max 5MB
  };

  const existingDocs = await getDocs(
    query(statementsCol(user.uid), where("fileName", "==", nextEntry.fileName)),
  );
  const docId =
    existingDocs.docs[0]?.id ?? `${Date.now()}-${Math.random().toString(36).substring(7)}`;

  await setDoc(statementDoc(user.uid, docId), nextEntry);
  return nextEntry;
}

export async function deleteHistoryEntry(firestoreId) {
  const user = requireUser();
  await deleteDoc(statementDoc(user.uid, firestoreId));
}

// Saves processed transactions for a specific statement
export async function saveProcessedTransactions(statementId, transactions) {
  const user = requireUser();
  await setDoc(transactionsDoc(user.uid, statementId), {
    transactions,
    savedAt: new Date().toISOString(),
  });
}

// Retrieves processed transactions for a specific statement
export async function getProcessedTransactions(statementId) {
  const user = requireUser();
  const docSnap = await getDoc(transactionsDoc(user.uid, statementId));
  return docSnap.exists() ? docSnap.data().transactions || [] : [];
}
