// Nova Book Keeping - Cloned & Adapted from si-kaya
// Features: Income/Expense tracking, Categories, Audit Trail, Budget, Reports, CSV Export

let isCategoryManuallySelected = false;

const transactionForm = document.getElementById('transactionForm');
const dateInput = document.getElementById('date');
const typeInput = document.getElementById('type');
const amountInput = document.getElementById('amount');
const categoryInput = document.getElementById('category');
const noteInput = document.getElementById('note');
const transactionList = document.getElementById('transactionList');
const todayTotal = document.getElementById('todayTotal');
const connectionStatus = document.getElementById('connectionStatus');
const clearTodayButton = document.getElementById('clearTodayButton');

const editingTransactionIdInput = document.getElementById('editingTransactionId');
const submitButton = document.getElementById('submitButton');
const cancelEditButton = document.getElementById('cancelEditButton');

const categorySuggestion = document.getElementById('categorySuggestion');
const auditTrail = document.getElementById('auditTrail');

function generateId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getTodayDateString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const date = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
}

function getCurrentMonthString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    maximumFractionDigits: 2,
  }).format(value);
}

function updateConnectionStatus() {
  const connElem = document.getElementById('connectionStatus');
  if (!connElem) return;

  if (navigator.onLine) {
    connElem.textContent = 'Online';
    connElem.classList.remove('offline');
    connElem.classList.add('online');
  } else {
    connElem.textContent = 'Offline';
    connElem.classList.remove('online');
    connElem.classList.add('offline');
  }
}

function renderTransactionCard(tx) {
  const typeClass = tx.type === 'income' ? 'income' : 'expense';
  const typeLabel = tx.type.charAt(0).toUpperCase() + tx.type.slice(1);
  const amountClass = tx.type === 'income' ? 'text-green-400' : 'text-red-400';
  const sign = tx.type === 'income' ? '+' : '-';

  return `
    <article class="transaction-item">
      <div class="transaction-main">
        <div class="transaction-type ${typeClass}">${typeLabel}</div>
        <p class="transaction-note">${escapeHtml(tx.note || 'No note')}</p>
        <div class="transaction-meta">
          ${escapeHtml(tx.date)} · ${escapeHtml(tx.category)}
        </div>
        <div class="transaction-actions">
          <button class="action-button edit-button" data-action="edit" data-id="${tx.id}">
            Edit
          </button>
          <button class="action-button delete-button" data-action="delete" data-id="${tx.id}">
            Delete
          </button>
        </div>
      </div>
      <div class="transaction-amount ${amountClass}">
        ${sign}${formatCurrency(tx.amount)}
      </div>
    </article>
  `;
}

async function renderTodayTransactions() {
  const today = getTodayDateString();
  const transactions = await getTransactionsByDate(today);

  const sortedTransactions = transactions.sort((a, b) => {
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const total = sortedTransactions.reduce((sum, tx) => {
    const amount = tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount);
    return sum + amount;
  }, 0);

  todayTotal.textContent = formatCurrency(total);

  if (sortedTransactions.length === 0) {
    transactionList.innerHTML = `<p class="empty-state">No transactions today.</p>`;
    return;
  }

  transactionList.innerHTML = sortedTransactions.map(renderTransactionCard).join('');
}

async function renderAuditTrailEntries() {
  if (!auditTrail) return;

  const entries = await getAuditTrail();

  if (entries.length === 0) {
    auditTrail.innerHTML = `<p class="empty-state">No audit entries yet.</p>`;
    return;
  }

  const sortedEntries = [...entries].sort((a, b) => {
    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  auditTrail.innerHTML = sortedEntries.map((entry) => {
    const details = JSON.stringify(entry.details).substring(0, 80);
    const time = new Date(entry.timestamp).toLocaleString();
    return `
      <div class="audit-entry">
        <span class="audit-action">[${entry.action}]</span>
        <span class="audit-details">${escapeHtml(details)}...</span>
        <span class="audit-time">${time}</span>
      </div>
    `;
  }).join('');
}

const CATEGORY_RULES_STORAGE_KEY = 'nova_bookkeeping_category_rules';

const DEFAULT_CATEGORY_RULES = [
  { keyword: 'sale', category: 'Sales' },
  { keyword: 'client', category: 'Sales' },
  { keyword: 'service', category: 'Services' },
  { keyword: 'consulting', category: 'Services' },
  { keyword: 'rent', category: 'Rent' },
  { keyword: 'lease', category: 'Rent' },
  { keyword: 'electric', category: 'Utilities' },
  { keyword: 'water', category: 'Utilities' },
  { keyword: 'internet', category: 'Utilities' },
  { keyword: 'office', category: 'Supplies' },
  { keyword: 'stationery', category: 'Supplies' },
  { keyword: 'salary', category: 'Payroll' },
  { keyword: 'wage', category: 'Payroll' },
  { keyword: 'ad', category: 'Marketing' },
  { keyword: 'campaign', category: 'Marketing' },
];

function loadCategoryRules() {
  const savedRules = localStorage.getItem(CATEGORY_RULES_STORAGE_KEY);
  if (!savedRules) {
    saveCategoryRules(DEFAULT_CATEGORY_RULES);
    return DEFAULT_CATEGORY_RULES;
  }
  try {
    return JSON.parse(savedRules);
  } catch (error) {
    saveCategoryRules(DEFAULT_CATEGORY_RULES);
    return DEFAULT_CATEGORY_RULES;
  }
}

function saveCategoryRules(rules) {
  localStorage.setItem(CATEGORY_RULES_STORAGE_KEY, JSON.stringify(rules));
}

function normalizeText(value) {
  return String(value || '').toLowerCase().trim();
}

function detectCategoryFromText(text) {
  const normalizedText = normalizeText(text);
  if (!normalizedText) return null;

  const rules = loadCategoryRules();
  const matchedRule = rules.find((rule) => {
    const keyword = normalizeText(rule.keyword);
    if (!keyword) return false;
    return normalizedText.includes(keyword);
  });

  return matchedRule ? matchedRule.category : null;
}

function applyCategorySuggestion() {
  if (!noteInput || !categorySuggestion) return;

  const note = noteInput.value.trim();
  const detectedCategory = detectCategoryFromText(note);

  if (!note) {
    categorySuggestion.textContent = 'Type a note for auto-category detection.';
    if (!isCategoryManuallySelected && categoryInput) {
      categoryInput.value = '';
    }
    return;
  }

  if (!detectedCategory) {
    categorySuggestion.textContent = 'Category not detected.';
    if (!isCategoryManuallySelected && categoryInput) {
      categoryInput.value = '';
    }
    return;
  }

  categorySuggestion.textContent = `Detected: ${detectedCategory}`;

  if (!isCategoryManuallySelected && categoryInput) {
    categoryInput.value = detectedCategory;
  }
}

async function handleTransactionSubmit(event) {
  event.preventDefault();

  const amount = Number(amountInput.value);
  if (!amount || amount <= 0) {
    alert('Amount must be greater than 0.');
    return;
  }

  const note = noteInput.value.trim();
  const detectedCategory = detectCategoryFromText(note);
  const finalCategory = categoryInput.value || detectedCategory || 'Other';

  const transactionData = {
    date: dateInput.value,
    type: typeInput.value,
    category: finalCategory,
    amount: amount,
    note: note,
  };

  if (isEditingMode()) {
    const editingId = editingTransactionIdInput.value;
    await updateTransactionById(editingId, transactionData);
    await logAudit('transaction_updated', transactionData);
    exitEditMode();
  } else {
    const now = new Date().toISOString();
    const transaction = {
      id: generateId(),
      date: transactionData.date,
      type: transactionData.type,
      category: transactionData.category,
      amount: transactionData.amount,
      note: transactionData.note,
      created_at: now,
      updated_at: now,
      synced: false,
      deleted: false,
    };
    await addTransaction(transaction);
    await logAudit('transaction_added', transactionData);

    transactionForm.reset();
    dateInput.value = getTodayDateString();
    categoryInput.value = '';
    isCategoryManuallySelected = false;
    categorySuggestion.textContent = 'Type a note for auto-category detection.';
  }

  await renderTodayTransactions();
  await renderAuditTrailEntries();

  await syncTransactions();
  await renderTodayTransactions();
  await renderAuditTrailEntries();
}

async function handleTransactionActionClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === 'edit') {
    await handleEditTransaction(id);
  }

  if (action === 'delete') {
    await handleDeleteTransaction(id);
  }
}

async function handleEditTransaction(id) {
  const tx = await getTransactionById(id);
  if (!tx || tx.deleted) {
    alert('Transaction not found.');
    return;
  }
  enterEditMode(tx);
}

async function handleDeleteTransaction(id) {
  const confirmed = confirm('Delete this transaction?');
  if (!confirmed) return;

  await deleteTransaction(id);
  await logAudit('transaction_deleted', { id });

  if (editingTransactionIdInput && editingTransactionIdInput.value === id) {
    exitEditMode();
  }

  await renderTodayTransactions();
  await renderAuditTrailEntries();

  await syncTransactions();
  await renderTodayTransactions();
  await renderAuditTrailEntries();
}

function handleCancelEdit() {
  exitEditMode();
}

async function handleClearToday() {
  const today = getTodayDateString();
  const confirmed = confirm('Clear all transactions today?');
  if (!confirmed) return;

  await clearTransactionsByDate(today);
  await logAudit('transactions_cleared', { date: today });

  await renderTodayTransactions();
  await renderAuditTrailEntries();

  await syncTransactions();
  await renderTodayTransactions();
  await renderAuditTrailEntries();
}

async function handleExportCsv() {
  const transactions = await getAllTransactions();
  const activeTransactions = transactions.filter((tx) => !tx.deleted);

  if (activeTransactions.length === 0) {
    alert('No data to export.');
    return;
  }

  const header = ['id', 'date', 'type', 'category', 'amount', 'note', 'created_at', 'updated_at', 'synced'];

  const rows = activeTransactions.map((tx) => {
    return [
      tx.id,
      tx.date,
      tx.type,
      tx.category,
      tx.amount,
      tx.note,
      tx.created_at,
      tx.updated_at,
      tx.synced,
    ];
  });

  const csvContent = [
    header.join(','),
    ...rows.map((row) => row.map(escapeCsvValue).join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `nova-bookkeeping-${getCurrentMonthString()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeCsvValue(value) {
  const stringValue = String(value ?? '');
  const escapedValue = stringValue.replaceAll('"', '""');
  return `"${escapedValue}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  try {
    const registration = await navigator.serviceWorker.register('./service-worker.js');
    console.log('SW Registered', registration);
  } catch (error) {
    console.error('SW Registration Failed', error);
  }
}

function isEditingMode() {
  return Boolean(editingTransactionIdInput.value);
}

function enterEditMode(tx) {
  if (!editingTransactionIdInput) {
    window.location.href = `index.html?edit=${tx.id}`;
    return;
  }

  editingTransactionIdInput.value = tx.id;
  if (dateInput) dateInput.value = tx.date;
  if (typeInput) typeInput.value = tx.type;
  if (amountInput) amountInput.value = tx.amount;
  if (categoryInput) categoryInput.value = tx.category;
  if (noteInput) noteInput.value = tx.note || '';

  isCategoryManuallySelected = true;

  if (submitButton) submitButton.textContent = 'Update Transaction';
  if (cancelEditButton) cancelEditButton.classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function exitEditMode() {
  if (!editingTransactionIdInput) return;

  editingTransactionIdInput.value = '';
  if (transactionForm) transactionForm.reset();
  if (dateInput) dateInput.value = getTodayDateString();

  if (submitButton) submitButton.textContent = 'Add Transaction';
  if (cancelEditButton) cancelEditButton.classList.add('hidden');
}

// Sync functions (from si-kaya)
let syncTimer = null;

function scheduleSync() {
  if (syncTimer) {
    clearTimeout(syncTimer);
  }

  syncTimer = setTimeout(() => {
    syncTransactions();
  }, 30000);
}

async function syncTransactions() {
  const syncStatus = document.getElementById('syncStatus');
  if (!navigator.onLine) {
    if (syncStatus) {
      syncStatus.textContent = 'Offline';
      syncStatus.className = 'status offline';
    }
    return;
  }

  try {
    if (syncStatus) {
      syncStatus.textContent = 'Syncing...';
      syncStatus.className = 'status sync-running';
    }

    const unsynced = await getUnsyncedTransactions();
    if (unsynced.length > 0) {
      await markTransactionsAsSynced(unsynced.map((tx) => tx.id));
    }

    if (syncStatus) {
      syncStatus.textContent = 'Synced';
      syncStatus.className = 'status sync-success';
    }
  } catch (error) {
    console.error('Sync failed:', error);
    if (syncStatus) {
      syncStatus.textContent = 'Sync error';
      syncStatus.className = 'status sync-error';
    }
  }
}

function initApp() {
  if (dateInput) {
    dateInput.value = getTodayDateString();
  }

  updateConnectionStatus();

  if (transactionList) {
    renderTodayTransactions();
    transactionList.addEventListener('click', handleTransactionActionClick);
  }

  if (auditTrail) {
    renderAuditTrailEntries();
  }

  registerServiceWorker();
  scheduleSync();

  if (transactionForm) {
    transactionForm.addEventListener('submit', handleTransactionSubmit);
  }

  if (clearTodayButton) {
    clearTodayButton.addEventListener('click', handleClearToday);
  }

  if (cancelEditButton) {
    cancelEditButton.addEventListener('click', handleCancelEdit);
  }

  if (noteInput) {
    noteInput.addEventListener('input', applyCategorySuggestion);
  }

  if (categoryInput) {
    categoryInput.addEventListener('change', () => {
      isCategoryManuallySelected = Boolean(categoryInput.value);
    });
  }

  window.addEventListener('online', async () => {
    updateConnectionStatus();
    await syncTransactions();
    await renderTodayTransactions();
    await renderAuditTrailEntries();
  });

  window.addEventListener('offline', () => {
    updateConnectionStatus();
  });

  if (editingTransactionIdInput) {
    const urlParams = new URLSearchParams(window.location.search);
    const editId = urlParams.get('edit');
    if (editId) {
      getTransactionById(editId).then((tx) => {
        if (tx && !tx.deleted) {
          enterEditMode(tx);
        }
      });
    }
  }
}

// Check if already installed (standalone mode)
if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
  // App is installed - hide install prompts
  const installBanner = document.getElementById('installBanner');
  const installBtn = document.getElementById('installButton');
  if (installBanner) installBanner.classList.add('hidden');
  if (installBtn) installBtn.style.display = 'none';
}

// PWA Install Prompt
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  
  // Show install banner
  const installBanner = document.getElementById('installBanner');
  const installBannerBtn = document.getElementById('installBannerBtn');
  const dismissBanner = document.getElementById('dismissBanner');
  
  if (installBanner) {
    installBanner.classList.remove('hidden');
  }
  
  if (installBannerBtn) {
    installBannerBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log('Install outcome:', outcome);
        deferredPrompt = null;
        if (installBanner) installBanner.classList.add('hidden');
      }
    });
  }
  
  if (dismissBanner) {
    dismissBanner.addEventListener('click', () => {
      if (installBanner) installBanner.classList.add('hidden');
    });
  }
  
  // Also show install button in header
  const installBtn = document.getElementById('installButton');
  if (installBtn) {
    installBtn.style.display = 'block';
    installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log('Install outcome:', outcome);
        deferredPrompt = null;
        installBtn.style.display = 'none';
        if (installBanner) installBanner.classList.add('hidden');
      }
    });
  }
});

window.addEventListener('appinstalled', () => {
  console.log('PWA installed successfully');
  deferredPrompt = null;
});

// Background Sync Registration
async function registerBackgroundSync() {
  if ('serviceWorker' in navigator && 'SyncManager' in window) {
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.sync.register('sync-transactions');
      console.log('Background sync registered');
    } catch (error) {
      console.log('Background sync not supported:', error);
    }
  }
}

// Listen for messages from service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SYNC_TRANSACTIONS') {
      syncTransactions();
    }
  });
}

// Register background sync on page load
registerBackgroundSync();

// Online/offline status
window.addEventListener('online', () => {
  console.log('Back online');
  syncTransactions();
});

window.addEventListener('offline', () => {
  console.log('Gone offline');
});

initApp();