import {
  expensesCollection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "./firebase.js";
import { formDataToObject, normalizeExpenseInput } from "./finance-core.js";

export function normalizeExpense(formData) {
  return {
    ...normalizeExpenseInput(formDataToObject(formData, ["title", "amount", "category", "date"])),
    updatedAt: serverTimestamp()
  };
}

export async function createExpense(uid, formData) {
  return addDoc(expensesCollection(uid), {
    ...normalizeExpense(formData),
    createdAt: serverTimestamp()
  });
}

export async function editExpense(uid, expenseId, formData) {
  return updateDoc(doc(expensesCollection(uid), expenseId), normalizeExpense(formData));
}

export async function removeExpense(uid, expenseId) {
  return deleteDoc(doc(expensesCollection(uid), expenseId));
}
