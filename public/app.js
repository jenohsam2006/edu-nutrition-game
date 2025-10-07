
// Handles login / register and UI toggles
document.addEventListener('DOMContentLoaded', () => {
  const loginUser = document.getElementById('loginUser');
  const loginPass = document.getElementById('loginPass');
  const btnLogin = document.getElementById('btnLogin');
  const regUser = document.getElementById('regUser');
  const regPass = document.getElementById('regPass');
  const btnRegister = document.getElementById('btnRegister');
  const links = document.getElementById('links');
  const authDiv = document.getElementById('auth');
  const meSpan = document.getElementById('me');
  const logout = document.getElementById('logout');
  const hostLink = document.getElementById('hostLink');

  function showLoggedIn(user, token) {
    localStorage.setItem('token', token);
    authDiv.style.display = 'none';
    links.style.display = 'block';
    meSpan.textContent = user.username;
    if (user.is_host) hostLink.style.display = 'inline';
  }

  btnLogin.onclick = async () => {
    const username = loginUser.value.trim();
    const password = loginPass.value.trim();
    if (!username || !password) return alert('enter username & password');
    const res = await fetch('/api/auth/login', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ username, password })});
    const data = await res.json();
    if (data.error) return alert(data.error);
    showLoggedIn(data.user, data.token);
  };

  btnRegister.onclick = async () => {
    const username = regUser.value.trim();
    const password = regPass.value.trim();
    if (!username || !password) return alert('enter username & password');
    const res = await fetch('/api/auth/register', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ username, password })});
    const data = await res.json();
    if (data.error) return alert(data.error);
    showLoggedIn(data.user, data.token);
  };

  logout.onclick = () => {
    localStorage.removeItem('token');
    authDiv.style.display = 'block';
    links.style.display = 'none';
  };

  // restore if already logged in
  const token = localStorage.getItem('token');
  if (token) {
    // optionally decode token to get username (lightweight)
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      showLoggedIn({ username: payload.username, is_host: payload.is_host }, token);
    } catch(e) {
      // ignore
    }
  }
});
