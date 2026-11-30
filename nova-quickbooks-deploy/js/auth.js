// QuickBooks Auth System

// Check if user is logged in
function isLoggedIn() {
  return !!localStorage.getItem('qb_user');
}

// Get current user
function getCurrentUser() {
  const user = localStorage.getItem('qb_user');
  return user ? JSON.parse(user) : null;
}

// Login
function login(email, password) {
  // Simple demo auth (in production, use real API)
  const user = {
    id: '1',
    name: email.split('@')[0],
    email: email,
    company: 'Nova Book Keeping',
  };
  localStorage.setItem('qb_user', JSON.stringify(user));
  return user;
}

// Logout
function logout() {
  localStorage.removeItem('qb_user');
  window.location.href = './login.html';
}

// Handle login form
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      
      if (email && password) {
        login(email, password);
        window.location.href = './dashboard.html';
      }
    });
  }

  // Update user name in header
  const userName = document.getElementById('userName');
  const userAvatar = document.querySelector('.user-avatar');
  const user = getCurrentUser();
  if (user && userName) {
    userName.textContent = user.name;
    if (userAvatar) {
      userAvatar.textContent = user.name.charAt(0).toUpperCase();
    }
  }
});

// Logout button handler
document.addEventListener('click', (e) => {
  if (e.target.id === 'logoutBtn' || e.target.closest('#logoutBtn')) {
    logout();
  }
});