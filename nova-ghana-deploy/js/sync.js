const API_BASE_URL = window.API_BASE_URL || (
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000'
    : window.location.origin // Use same origin in production
);

let isSyncing = false;

function setSyncStatus(message, type = 'idle') {
  const syncStatus = document.getElementById('syncStatus');
  if (!syncStatus) return;

  syncStatus.textContent = message;
  syncStatus.classList.remove('sync-idle', 'sync-running', 'sync-success', 'sync-error');
  syncStatus.classList.add(`sync-${type}`);
}

function updateConnectionStatus() {
  const connectionStatus = document.getElementById('connectionStatus');
  if (!connectionStatus) return;

  if (navigator.onLine) {
    connectionStatus.textContent = 'Online';
    connectionStatus.classList.remove('offline');
    connectionStatus.classList.add('online');
  } else {
    connectionStatus.textContent = 'Offline';
    connectionStatus.classList.remove('online');
    connectionStatus.classList.add('offline');
    setSyncStatus('Offline', 'idle');
  }
}

async function checkBackendHealth() {
  if (!navigator.onLine) {
    return { online: false, backend: false };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${API_BASE_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return { online: true, backend: true };
    } else {
      return { online: true, backend: false };
    }
  } catch (error) {
    if (!navigator.onLine || error.name === 'AbortError') {
      return { online: false, backend: false };
    }
    return { online: true, backend: false };
  }
}

async function syncTransactions() {
  updateConnectionStatus();

  if (isSyncing) return { skipped: true, reason: 'Sync in progress' };
  if (!navigator.onLine) {
    setSyncStatus('Offline', 'idle');
    return { skipped: true, reason: 'Browser offline' };
  }

  isSyncing = true;
  setSyncStatus('Syncing...', 'running');

  try {
    const health = await checkBackendHealth();
    if (!health.online) {
      updateConnectionStatus();
      setSyncStatus('Offline', 'idle');
      return { success: false, error: 'Browser offline' };
    }

    if (!health.backend) {
      setSyncStatus('Backend off', 'error');
      return { success: false, error: 'Backend unavailable' };
    }

    const unsynced = await getUnsyncedTransactions();
    if (unsynced.length === 0) {
      setSyncStatus('All synced', 'success');
      return { success: true, syncedCount: 0 };
    }

    const response = await fetch(`${API_BASE_URL}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactions: unsynced }),
    });

    if (!response.ok) {
      throw new Error(`Sync failed. Status: ${response.status}`);
    }

    const result = await response.json();
    if (!Array.isArray(result.synced_ids)) {
      throw new Error('Invalid backend response');
    }

    await markTransactionsAsSynced(result.synced_ids);
    setSyncStatus(`${result.synced_ids.length} synced`, 'success');

    return { success: true, syncedCount: result.synced_ids.length, failedItems: result.failed_items || [] };
  } catch (error) {
    console.error('Sync error:', error);
    setSyncStatus('Sync failed', 'error');
    return { success: false, error: error.message };
  } finally {
    isSyncing = false;
  }
}

function scheduleSync() {
  if (!navigator.onLine) {
    setSyncStatus('Offline', 'idle');
    return;
  }
  syncTransactions();
}