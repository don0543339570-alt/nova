// QuickBooks Clone - App Logic

// Data storage
const DB = {
  get(key) { return JSON.parse(localStorage.getItem(key) || '[]'); },
  set(key, val) { localStorage.setItem(key, JSON.stringify(val)); },
};

// Format currency
function formatMoney(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

// Dashboard data
function getDashboardData() {
  const invoices = DB.get('qb_invoices');
  const expenses = DB.get('qb_expenses');
  const customers = DB.get('qb_customers');

  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();

  const monthlyInvoices = invoices.filter(inv => {
    const d = new Date(inv.date);
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  });

  const monthlyExpenses = expenses.filter(exp => {
    const d = new Date(exp.date);
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  });

  const income = monthlyInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
  const expenseTotal = monthlyExpenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
  const profit = income - expenseTotal;

  const outstanding = invoices
    .filter(inv => inv.status !== 'paid')
    .reduce((sum, inv) => sum + (inv.total || 0), 0);

  return { income, expenseTotal, profit, outstanding, invoices, expenses, customers };
}

// Update dashboard
function updateDashboard() {
  const data = getDashboardData();
  
  const incomeEl = document.getElementById('incomeAmount');
  const expenseEl = document.getElementById('expenseAmount');
  const profitEl = document.getElementById('profitAmount');
  const outstandingEl = document.getElementById('outstandingAmount');
  
  if (incomeEl) incomeEl.textContent = formatMoney(data.income);
  if (expenseEl) expenseEl.textContent = formatMoney(data.expenseTotal);
  if (profitEl) {
    profitEl.textContent = formatMoney(data.profit);
    profitEl.className = 'amount ' + (data.profit >= 0 ? 'positive' : 'negative');
  }
  if (outstandingEl) outstandingEl.textContent = formatMoney(data.outstanding);

  // Recent transactions
  const recentEl = document.getElementById('recentTransactions');
  if (recentEl) {
    const allTx = [...data.invoices.map(i => ({ ...i, type: 'invoice' })), ...data.expenses.map(e => ({ ...e, type: 'expense' }))]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);
    
    if (allTx.length === 0) {
      recentEl.innerHTML = '<p style="color: #6b6c72; text-align: center; padding: 20px;">No transactions yet</p>';
    } else {
      recentEl.innerHTML = allTx.map(tx => `
        <div style="display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid #e6e7ea;">
          <div>
            <div style="font-weight: 500;">${tx.type === 'invoice' ? tx.customer || 'Invoice' : tx.description || 'Expense'}</div>
            <div style="font-size: 12px; color: #6b6c72;">${tx.date}</div>
          </div>
          <div style="font-weight: 600; color: ${tx.type === 'invoice' ? '#2ca01c' : '#d32f2f'};">
            ${tx.type === 'invoice' ? '+' : '-'}${formatMoney(tx.total || tx.amount || 0)}
          </div>
        </div>
      `).join('');
    }
  }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').then(reg => {
      console.log('SW registered');
    }).catch(err => console.log('SW failed:', err));
  }

  // Update dashboard if on dashboard page
  if (document.getElementById('incomeAmount')) {
    updateDashboard();
  }
});

// Install prompt
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
});