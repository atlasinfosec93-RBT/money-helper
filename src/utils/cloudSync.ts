import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppLanguage,
  AppSettings,
  Budget,
  RecurringBill,
  SavingsGoal,
  SlefRecord,
  Transaction,
} from '../types/finance';
import { toISODate, toYearMonth } from './formatters';

export interface CloudSnapshotData {
  transactions?: Transaction[];
  budgets?: Budget[];
  goals?: SavingsGoal[];
  bills?: RecurringBill[];
  slef?: SlefRecord[];
  settingsPatch?: Partial<AppSettings>;
}

const KNOWN_CLOUD_DOC_PATHS = new Set<string>();

export function toSafeFirestoreId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function ensureIsoDate(val: string | undefined, fallback: string): string {
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  return fallback;
}

function ensureMonth(val: string | undefined, fallback: string): string {
  if (val && /^\d{4}-\d{2}$/.test(val)) return val;
  return fallback;
}

function clampInt(val: number, min: number, max = 2_000_000_000): number {
  const n = Math.round(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromCloud(): Promise<void> {
  KNOWN_CLOUD_DOC_PATHS.clear();
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName ?? '').trim().slice(0, 100);
  const email = (user.email ?? 'user@example.com').trim().slice(0, 160);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAtTs: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildTransactionCreateDoc(uid: string, tx: Transaction, todayIso: string) {
  const id = toSafeFirestoreId(tx.id);
  return {
    id,
    ownerId: uid,
    title: (tx.title.trim() || 'Transaction').slice(0, 120),
    amount: clampInt(tx.amount, 1),
    type: tx.type === 'income' ? 'income' : 'expense',
    category: (tx.category.trim() || 'Other Expense').slice(0, 60),
    date: ensureIsoDate(tx.date, todayIso),
    description: (tx.description ?? '').trim().slice(0, 300),
    createdAt: (tx.createdAt || new Date().toISOString()).slice(0, 40),
    createdAtTs: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildBudgetCreateDoc(uid: string, budget: Budget, currentMonth: string) {
  const id = toSafeFirestoreId(budget.id);
  return {
    id,
    ownerId: uid,
    category: (budget.category.trim() || 'Other Expense').slice(0, 60),
    limit: clampInt(budget.limit, 0),
    month: ensureMonth(budget.month, currentMonth),
    createdAtTs: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildGoalCreateDoc(uid: string, goal: SavingsGoal, todayIso: string) {
  const id = toSafeFirestoreId(goal.id);
  return {
    id,
    ownerId: uid,
    name: (goal.name.trim() || 'Goal').slice(0, 100),
    targetAmount: clampInt(goal.targetAmount, 1),
    currentAmount: clampInt(goal.currentAmount, 0),
    targetDate: ensureIsoDate(goal.targetDate, todayIso),
    accent: 'emerald',
    createdAtTs: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildBillCreateDoc(uid: string, bill: RecurringBill, todayIso: string) {
  const id = toSafeFirestoreId(bill.id);
  const totalInstallments = clampInt(bill.totalInstallments, 0, 360);
  const remainingInstallments =
    totalInstallments === 0
      ? 0
      : clampInt(bill.remainingInstallments, 0, totalInstallments);
  return {
    id,
    ownerId: uid,
    name: (bill.name.trim() || 'Bill').slice(0, 120),
    amount: clampInt(bill.amount, 1),
    category: (bill.category.trim() || 'Utilities & Telecom').slice(0, 60),
    dueDate: ensureIsoDate(bill.dueDate, todayIso),
    cadence: bill.cadence,
    totalInstallments,
    remainingInstallments,
    lastPaidDate: bill.lastPaidDate && /^\d{4}-\d{2}-\d{2}$/.test(bill.lastPaidDate) ? bill.lastPaidDate : '',
    notes: (bill.notes ?? '').trim().slice(0, 300),
    status: bill.status === 'completed' ? 'completed' : 'active',
    createdAtTs: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildSlefCreateDoc(uid: string, slef: SlefRecord, todayIso: string) {
  const id = toSafeFirestoreId(slef.id);
  const amount = clampInt(slef.amount, 1);
  const paidAmount = clampInt(slef.paidAmount, 0, amount);
  const status = paidAmount >= amount ? 'settled' : 'open';
  return {
    id,
    ownerId: uid,
    person: (slef.person.trim() || 'Person').slice(0, 100),
    direction: slef.direction === 'borrowed' ? 'borrowed' : 'lent',
    amount,
    paidAmount,
    date: ensureIsoDate(slef.date, todayIso),
    dueDate: slef.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(slef.dueDate) ? slef.dueDate : '',
    note: (slef.note ?? '').trim().slice(0, 300),
    status,
    settledDate:
      status === 'settled'
        ? ensureIsoDate(slef.settledDate, todayIso)
        : '',
    createdAtTs: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function pushLocalStateToCloud(
  user: User,
  local: {
    transactions: Transaction[];
    budgets: Budget[];
    goals: SavingsGoal[];
    bills: RecurringBill[];
    slef: SlefRecord[];
    settings: AppSettings;
  }
): Promise<void> {
  await ensureUserProfile(user);
  const uid = user.uid;
  const todayIso = toISODate(new Date());
  const currentMonth = toYearMonth(new Date());

  const checkExistingIds = async (subcollection: string): Promise<Set<string>> => {
    const colPath = `users/${uid}/${subcollection}`;
    try {
      const q = query(
        collection(db, 'users', uid, subcollection),
        where('ownerId', '==', uid),
        limit(500)
      );
      const snap = await getDocs(q);
      const ids = new Set<string>();
      snap.forEach((d) => {
        ids.add(d.id);
        KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/${subcollection}/${d.id}`);
      });
      return ids;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [existingTx, existingBudgets, existingGoals, existingBills, existingSlef] =
    await Promise.all([
      checkExistingIds('transactions'),
      checkExistingIds('budgets'),
      checkExistingIds('goals'),
      checkExistingIds('bills'),
      checkExistingIds('slef'),
    ]);

  // Write missing settings doc cleanly if absent
  const settingsPath = `users/${uid}/settings/preferences`;
  try {
    const settingsRef = doc(db, 'users', uid, 'settings', 'preferences');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ownerId: uid,
        language: local.settings.language,
        theme: local.settings.theme,
        currency: 'DZD',
        createdAtTs: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    KNOWN_CLOUD_DOC_PATHS.add(settingsPath);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }

  // Batch-upload local-only records that don't yet exist on Firestore
  const ops: Array<() => Promise<void>> = [];
  let batch = writeBatch(db);
  let batchCount = 0;

  const queueSet = (pathSegments: [string, string, string, string], payload: Record<string, unknown>) => {
    const ref = doc(db, ...pathSegments);
    batch.set(ref, payload);
    KNOWN_CLOUD_DOC_PATHS.add(pathSegments.join('/'));
    batchCount += 1;
    if (batchCount >= 400) {
      const committedBatch = batch;
      ops.push(() => committedBatch.commit());
      batch = writeBatch(db);
      batchCount = 0;
    }
  };

  for (const tx of local.transactions) {
    const safeId = toSafeFirestoreId(tx.id);
    if (!existingTx.has(safeId)) {
      queueSet(['users', uid, 'transactions', safeId], buildTransactionCreateDoc(uid, tx, todayIso));
    }
  }
  for (const b of local.budgets) {
    const safeId = toSafeFirestoreId(b.id);
    if (!existingBudgets.has(safeId)) {
      queueSet(['users', uid, 'budgets', safeId], buildBudgetCreateDoc(uid, b, currentMonth));
    }
  }
  for (const g of local.goals) {
    const safeId = toSafeFirestoreId(g.id);
    if (!existingGoals.has(safeId)) {
      queueSet(['users', uid, 'goals', safeId], buildGoalCreateDoc(uid, g, todayIso));
    }
  }
  for (const bill of local.bills) {
    const safeId = toSafeFirestoreId(bill.id);
    if (!existingBills.has(safeId)) {
      queueSet(['users', uid, 'bills', safeId], buildBillCreateDoc(uid, bill, todayIso));
    }
  }
  for (const item of local.slef) {
    const safeId = toSafeFirestoreId(item.id);
    if (!existingSlef.has(safeId)) {
      queueSet(['users', uid, 'slef', safeId], buildSlefCreateDoc(uid, item, todayIso));
    }
  }

  if (batchCount > 0) {
    const finalBatch = batch;
    ops.push(() => finalBatch.commit());
  }

  try {
    for (const run of ops) {
      await run();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveSettingsCloud(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  const ref = doc(db, 'users', uid, 'settings', 'preferences');
  try {
    if (KNOWN_CLOUD_DOC_PATHS.has(path)) {
      await updateDoc(ref, {
        language: settings.language,
        theme: settings.theme,
        currency: 'DZD',
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          language: settings.language,
          theme: settings.theme,
          currency: 'DZD',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: uid,
          language: settings.language,
          theme: settings.theme,
          currency: 'DZD',
          createdAtTs: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      KNOWN_CLOUD_DOC_PATHS.add(path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertTransactionCloud(uid: string, tx: Transaction): Promise<void> {
  const id = toSafeFirestoreId(tx.id);
  const path = `users/${uid}/transactions/${id}`;
  const ref = doc(db, 'users', uid, 'transactions', id);
  const todayIso = toISODate(new Date());

  try {
    const exists = KNOWN_CLOUD_DOC_PATHS.has(path) || (await getDoc(ref)).exists();
    if (exists) {
      await updateDoc(ref, {
        title: (tx.title.trim() || 'Transaction').slice(0, 120),
        amount: clampInt(tx.amount, 1),
        type: tx.type === 'income' ? 'income' : 'expense',
        category: (tx.category.trim() || 'Other Expense').slice(0, 60),
        date: ensureIsoDate(tx.date, todayIso),
        description: (tx.description ?? '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, buildTransactionCreateDoc(uid, tx, todayIso));
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransactionCloud(uid: string, idRaw: string): Promise<void> {
  const id = toSafeFirestoreId(idRaw);
  const path = `users/${uid}/transactions/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', id));
    KNOWN_CLOUD_DOC_PATHS.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertBudgetCloud(uid: string, budget: Budget): Promise<void> {
  const id = toSafeFirestoreId(budget.id);
  const path = `users/${uid}/budgets/${id}`;
  const ref = doc(db, 'users', uid, 'budgets', id);
  const currentMonth = toYearMonth(new Date());

  try {
    const exists = KNOWN_CLOUD_DOC_PATHS.has(path) || (await getDoc(ref)).exists();
    if (exists) {
      await updateDoc(ref, {
        category: (budget.category.trim() || 'Other Expense').slice(0, 60),
        limit: clampInt(budget.limit, 0),
        month: ensureMonth(budget.month, currentMonth),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, buildBudgetCreateDoc(uid, budget, currentMonth));
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBudgetCloud(uid: string, idRaw: string): Promise<void> {
  const id = toSafeFirestoreId(idRaw);
  const path = `users/${uid}/budgets/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', id));
    KNOWN_CLOUD_DOC_PATHS.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertGoalCloud(uid: string, goal: SavingsGoal): Promise<void> {
  const id = toSafeFirestoreId(goal.id);
  const path = `users/${uid}/goals/${id}`;
  const ref = doc(db, 'users', uid, 'goals', id);
  const todayIso = toISODate(new Date());

  try {
    const exists = KNOWN_CLOUD_DOC_PATHS.has(path) || (await getDoc(ref)).exists();
    if (exists) {
      await updateDoc(ref, {
        name: (goal.name.trim() || 'Goal').slice(0, 100),
        targetAmount: clampInt(goal.targetAmount, 1),
        currentAmount: clampInt(goal.currentAmount, 0),
        targetDate: ensureIsoDate(goal.targetDate, todayIso),
        accent: 'emerald',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, buildGoalCreateDoc(uid, goal, todayIso));
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGoalCloud(uid: string, idRaw: string): Promise<void> {
  const id = toSafeFirestoreId(idRaw);
  const path = `users/${uid}/goals/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'goals', id));
    KNOWN_CLOUD_DOC_PATHS.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertBillCloud(
  uid: string,
  bill: RecurringBill,
  mode: 'create_or_edit' | 'pay' = 'create_or_edit'
): Promise<void> {
  const id = toSafeFirestoreId(bill.id);
  const path = `users/${uid}/bills/${id}`;
  const ref = doc(db, 'users', uid, 'bills', id);
  const todayIso = toISODate(new Date());

  try {
    const exists = KNOWN_CLOUD_DOC_PATHS.has(path) || (await getDoc(ref)).exists();
    if (exists) {
      if (mode === 'pay') {
        await updateDoc(ref, {
          dueDate: ensureIsoDate(bill.dueDate, todayIso),
          remainingInstallments:
            bill.totalInstallments === 0
              ? 0
              : clampInt(bill.remainingInstallments, 0, bill.totalInstallments),
          lastPaidDate: bill.lastPaidDate && /^\d{4}-\d{2}-\d{2}$/.test(bill.lastPaidDate) ? bill.lastPaidDate : todayIso,
          status: bill.status === 'completed' ? 'completed' : 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        const totalInstallments = clampInt(bill.totalInstallments, 0, 360);
        await updateDoc(ref, {
          name: (bill.name.trim() || 'Bill').slice(0, 120),
          amount: clampInt(bill.amount, 1),
          category: (bill.category.trim() || 'Utilities & Telecom').slice(0, 60),
          dueDate: ensureIsoDate(bill.dueDate, todayIso),
          cadence: bill.cadence,
          totalInstallments,
          remainingInstallments:
            totalInstallments === 0
              ? 0
              : clampInt(bill.remainingInstallments, 0, totalInstallments),
          notes: (bill.notes ?? '').trim().slice(0, 300),
          status: bill.status === 'completed' ? 'completed' : 'active',
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, buildBillCreateDoc(uid, bill, todayIso));
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBillCloud(uid: string, idRaw: string): Promise<void> {
  const id = toSafeFirestoreId(idRaw);
  const path = `users/${uid}/bills/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bills', id));
    KNOWN_CLOUD_DOC_PATHS.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSlefCloud(
  uid: string,
  slef: SlefRecord,
  mode: 'create_or_edit' | 'repay' = 'create_or_edit'
): Promise<void> {
  const id = toSafeFirestoreId(slef.id);
  const path = `users/${uid}/slef/${id}`;
  const ref = doc(db, 'users', uid, 'slef', id);
  const todayIso = toISODate(new Date());

  try {
    const exists = KNOWN_CLOUD_DOC_PATHS.has(path) || (await getDoc(ref)).exists();
    if (exists) {
      const amount = clampInt(slef.amount, 1);
      const paidAmount = clampInt(slef.paidAmount, 0, amount);
      const status = paidAmount >= amount ? 'settled' : 'open';
      if (mode === 'repay') {
        await updateDoc(ref, {
          paidAmount,
          status,
          settledDate: status === 'settled' ? ensureIsoDate(slef.settledDate, todayIso) : '',
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          person: (slef.person.trim() || 'Person').slice(0, 100),
          direction: slef.direction === 'borrowed' ? 'borrowed' : 'lent',
          amount,
          paidAmount,
          date: ensureIsoDate(slef.date, todayIso),
          dueDate: slef.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(slef.dueDate) ? slef.dueDate : '',
          note: (slef.note ?? '').trim().slice(0, 300),
          status,
          settledDate: status === 'settled' ? ensureIsoDate(slef.settledDate, todayIso) : '',
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, buildSlefCreateDoc(uid, slef, todayIso));
    }
    KNOWN_CLOUD_DOC_PATHS.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSlefCloud(uid: string, idRaw: string): Promise<void> {
  const id = toSafeFirestoreId(idRaw);
  const path = `users/${uid}/slef/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'slef', id));
    KNOWN_CLOUD_DOC_PATHS.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllCloudData(uid: string): Promise<void> {
  const subcollections = ['transactions', 'budgets', 'goals', 'bills', 'slef'] as const;
  try {
    for (const sub of subcollections) {
      const q = query(
        collection(db, 'users', uid, sub),
        where('ownerId', '==', uid),
        limit(500)
      );
      const snap = await getDocs(q);
      if (snap.empty) continue;
      let batch = writeBatch(db);
      let count = 0;
      for (const d of snap.docs) {
        batch.delete(d.ref);
        KNOWN_CLOUD_DOC_PATHS.delete(`users/${uid}/${sub}/${d.id}`);
        count += 1;
        if (count >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
      if (count > 0) await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export function subscribeUserCloudState(
  uid: string,
  onPatch: (patch: CloudSnapshotData) => void,
  onSyncError: (message: string) => void
): () => void {
  const unsubs: Unsubscribe[] = [];

  const handleListenerError = (path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      onSyncError(wrapped instanceof Error ? wrapped.message : String(wrapped));
    }
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((docSnap) => {
          KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/transactions/${docSnap.id}`);
          const d = docSnap.data();
          list.push({
            id: String(d.id || docSnap.id),
            title: String(d.title || ''),
            amount: Number(d.amount || 0),
            type: d.type === 'income' ? 'income' : 'expense',
            category: String(d.category || 'Other Expense'),
            date: String(d.date || ''),
            description: typeof d.description === 'string' && d.description ? d.description : undefined,
            createdAt: String(d.createdAt || new Date().toISOString()),
          });
        });
        onPatch({ transactions: list });
      },
      handleListenerError(`users/${uid}/transactions`)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'budgets'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const list: Budget[] = [];
        snap.forEach((docSnap) => {
          KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/budgets/${docSnap.id}`);
          const d = docSnap.data();
          list.push({
            id: String(d.id || docSnap.id),
            category: String(d.category || 'Other Expense'),
            limit: Number(d.limit || 0),
            month: String(d.month || ''),
          });
        });
        onPatch({ budgets: list });
      },
      handleListenerError(`users/${uid}/budgets`)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'goals'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list: SavingsGoal[] = [];
        snap.forEach((docSnap) => {
          KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/goals/${docSnap.id}`);
          const d = docSnap.data();
          list.push({
            id: String(d.id || docSnap.id),
            name: String(d.name || ''),
            targetAmount: Number(d.targetAmount || 0),
            currentAmount: Number(d.currentAmount || 0),
            targetDate: String(d.targetDate || ''),
          });
        });
        onPatch({ goals: list });
      },
      handleListenerError(`users/${uid}/goals`)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'bills'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const list: RecurringBill[] = [];
        snap.forEach((docSnap) => {
          KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/bills/${docSnap.id}`);
          const d = docSnap.data();
          list.push({
            id: String(d.id || docSnap.id),
            name: String(d.name || ''),
            amount: Number(d.amount || 0),
            category: String(d.category || 'Utilities & Telecom'),
            dueDate: String(d.dueDate || ''),
            cadence:
              d.cadence === 'bimonthly' || d.cadence === 'quarterly' || d.cadence === 'once'
                ? d.cadence
                : 'monthly',
            totalInstallments: Number(d.totalInstallments || 0),
            remainingInstallments: Number(d.remainingInstallments || 0),
            lastPaidDate: typeof d.lastPaidDate === 'string' && d.lastPaidDate ? d.lastPaidDate : undefined,
            notes: typeof d.notes === 'string' && d.notes ? d.notes : undefined,
            status: d.status === 'completed' ? 'completed' : 'active',
          });
        });
        onPatch({ bills: list });
      },
      handleListenerError(`users/${uid}/bills`)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'slef'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const list: SlefRecord[] = [];
        snap.forEach((docSnap) => {
          KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/slef/${docSnap.id}`);
          const d = docSnap.data();
          list.push({
            id: String(d.id || docSnap.id),
            person: String(d.person || ''),
            direction: d.direction === 'borrowed' ? 'borrowed' : 'lent',
            amount: Number(d.amount || 0),
            paidAmount: Number(d.paidAmount || 0),
            date: String(d.date || ''),
            dueDate: typeof d.dueDate === 'string' && d.dueDate ? d.dueDate : undefined,
            note: typeof d.note === 'string' && d.note ? d.note : undefined,
            status: d.status === 'settled' ? 'settled' : 'open',
            settledDate: typeof d.settledDate === 'string' && d.settledDate ? d.settledDate : undefined,
          });
        });
        onPatch({ slef: list });
      },
      handleListenerError(`users/${uid}/slef`)
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'preferences'),
      (snap) => {
        if (!snap.exists()) return;
        KNOWN_CLOUD_DOC_PATHS.add(`users/${uid}/settings/preferences`);
        const d = snap.data();
        const lang: AppLanguage =
          d.language === 'fr' || d.language === 'ar' ? d.language : 'en';
        const theme = d.theme === 'light' ? 'light' : 'dark';
        onPatch({ settingsPatch: { language: lang, theme } });
      },
      handleListenerError(`users/${uid}/settings/preferences`)
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
