const DB_NAME = "nova_bookkeeping_ghana_db";
const DB_VERSION = 1;
const STORE_NAME = "transactions";
const AUDIT_STORE = "audit_trail";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject("Failed to open IndexedDB");
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id"
        });

        store.createIndex("type", "type", { unique: false });
        store.createIndex("date", "date", { unique: false });
        store.createIndex("synced", "synced", { unique: false });
        store.createIndex("created_at", "created_at", { unique: false });
      }

      if (!db.objectStoreNames.contains(AUDIT_STORE)) {
        const auditStore = db.createObjectStore(AUDIT_STORE, {
          keyPath: "id",
          autoIncrement: true
        });

        auditStore.createIndex("action", "action", { unique: false });
        auditStore.createIndex("timestamp", "timestamp", { unique: false });
      }
    };
  });
}

async function addTransaction(transaction) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const txn = db.transaction(STORE_NAME, "readwrite");
    const store = txn.objectStore(STORE_NAME);

    const request = store.add(transaction);

    request.onsuccess = () => {
      resolve(transaction);
    };

    request.onerror = () => {
      reject("Failed to save transaction");
    };
  });
}

async function getAllTransactions() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);

    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject("Failed to fetch transactions");
    };
  });
}

async function getTransactionsByDate(date) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index("date");

    const request = index.getAll(date);

    request.onsuccess = () => {
      const activeTransactions = request.result.filter((t) => !t.deleted);
      resolve(activeTransactions);
    };

    request.onerror = () => {
      reject("Failed to fetch transactions by date");
    };
  });
}

async function updateTransaction(transaction) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const txn = db.transaction(STORE_NAME, "readwrite");
    const store = txn.objectStore(STORE_NAME);

    const request = store.put(transaction);

    request.onsuccess = () => {
      resolve(transaction);
    };

    request.onerror = () => {
      reject("Failed to update transaction");
    };
  });
}

async function deleteTransaction(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);

    const getRequest = store.get(id);

    getRequest.onsuccess = () => {
      const tx = getRequest.result;

      if (!tx) {
        reject("Transaction not found");
        return;
      }

      tx.deleted = true;
      tx.synced = false;
      tx.updated_at = new Date().toISOString();

      const updateRequest = store.put(tx);

      updateRequest.onsuccess = () => {
        resolve(tx);
      };

      updateRequest.onerror = () => {
        reject("Failed to delete transaction");
      };
    };

    getRequest.onerror = () => {
      reject("Failed to fetch transaction");
    };
  });
}

async function clearTransactionsByDate(date) {
  const transactions = await getTransactionsByDate(date);

  for (const tx of transactions) {
    await deleteTransaction(tx.id);
  }

  return true;
}

async function getTransactionsByMonth(yearMonth) {
  const allTransactions = await getAllTransactions();

  return allTransactions.filter((tx) => {
    return !tx.deleted && tx.date.startsWith(yearMonth);
  });
}

async function getUnsyncedTransactions() {
  const allTransactions = await getAllTransactions();

  return allTransactions.filter((tx) => {
    return tx.synced === false;
  });
}

async function markTransactionsAsSynced(ids) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);

    let processed = 0;

    if (ids.length === 0) {
      resolve(true);
      return;
    }

    ids.forEach((id) => {
      const getRequest = store.get(id);

      getRequest.onsuccess = () => {
        const tx = getRequest.result;

        if (tx) {
          tx.synced = true;
          tx.updated_at = tx.updated_at || new Date().toISOString();

          const updateRequest = store.put(tx);

          updateRequest.onsuccess = () => {
            processed += 1;

            if (processed === ids.length) {
              resolve(true);
            }
          };

          updateRequest.onerror = () => {
            reject("Failed to update sync status");
          };
        } else {
          processed += 1;

          if (processed === ids.length) {
            resolve(true);
          }
        }
      };

      getRequest.onerror = () => {
        reject("Failed to fetch transaction for sync");
      };
    });
  });
}

async function getTransactionById(id) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);

    const request = store.get(id);

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject("Failed to fetch transaction details");
    };
  });
}

async function updateTransactionById(id, updatedData) {
  const existingTransaction = await getTransactionById(id);

  if (!existingTransaction) {
    throw new Error("Transaction not found");
  }

  const updatedTransaction = {
    ...existingTransaction,
    ...updatedData,
    synced: false,
    updated_at: new Date().toISOString()
  };

  return updateTransaction(updatedTransaction);
}

async function logAudit(action, details) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(AUDIT_STORE, "readwrite");
    const store = transaction.objectStore(AUDIT_STORE);

    const auditEntry = {
      action,
      details: details || {},
      timestamp: new Date().toISOString()
    };

    const request = store.add(auditEntry);

    request.onsuccess = () => {
      resolve(auditEntry);
    };

    request.onerror = () => {
      reject("Failed to log audit entry");
    };
  });
}

async function getAuditTrail() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(AUDIT_STORE, "readonly");
    const store = transaction.objectStore(AUDIT_STORE);

    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject("Failed to fetch audit trail");
    };
  });
}