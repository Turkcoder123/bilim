/* Başlatma */
let sessionRetryTimer = null;
let sessionRetryCount = 0;
let serverProbeTimer = null;
let serverProbeCount = 0;

/* Sessiýa hakyky gutaryldy (401/403) — token, keş we ulanyjy pozulýar */
function dropSession() {
  apiState.token = '';
  remote.user = null;
  remote.data = null;
  localStorage.removeItem(K_TOKEN);
  storeUser(null);
  pendingView = '';
}

/* `/api/me` tor ýalňyşlygy bilen şowsuz bolsa — yzyna synanyşyk (sessiýa saklanýar) */
function scheduleSessionRetry() {
  if (sessionRetryTimer || sessionRetryCount >= 4) return;
  const delays = [2000, 5000, 10000, 20000];
  const delay = delays[Math.min(sessionRetryCount, delays.length - 1)];
  sessionRetryCount++;
  sessionRetryTimer = setTimeout(async () => {
    sessionRetryTimer = null;
    if (apiState.mode !== 'server' || !apiState.token) return;
    try {
      const me = await api('/api/me');
      remote.user = me.user;
      remote.data = me.data;
      storeUser(me.user);
      localStorage.setItem(K_SESSION, me.user.email);
      sessionRetryCount = 0;
      if (typeof renderAll === 'function') renderAll();
      /* Sessiýa yzyna gelse-de welcome-da galan bolsa — esasy ekrana geç */
      const cur = $$('.view').find(v => v.classList && v.classList.contains('active'));
      const curName = cur ? String(cur.id || '').replace(/^view-/, '') : '';
      if (curName === 'welcome' && isLoggedIn()) {
        const target = pendingView || 'home';
        pendingView = '';
        showView(target);
      }
    } catch (e) {
      if (e && (e.status === 401 || e.status === 403)) {
        dropSession();
        if (typeof renderAll === 'function') renderAll();
        showView('welcome');
        return;
      }
      if (e && e.status === 404) { apiState.mode = 'local'; return; }
      scheduleSessionRetry();
    }
  }, delay);
}

/* Local režime düşen bolsak-da, token bar bolsa — serweriň yzyna gelmegini garaýarys */
function scheduleServerRecovery() {
  if (serverProbeTimer || serverProbeCount >= 4 || !apiState.token || !canServer()) return;
  const delays = [2000, 5000, 10000, 20000];
  const delay = delays[Math.min(serverProbeCount, delays.length - 1)];
  serverProbeCount++;
  serverProbeTimer = setTimeout(async () => {
    serverProbeTimer = null;
    if (apiState.mode === 'server') return;
    try {
      await api('/api/health', { timeout: 6000 });
    } catch (e) { scheduleServerRecovery(); return; }
    apiState.mode = 'server';
    serverProbeCount = 0;
    await syncFromServer();
    if (typeof loadPermCatalog === 'function') await loadPermCatalog();
    const cur = $$('.view').find(v => v.classList && v.classList.contains('active'));
    const curName = cur ? String(cur.id || '').replace(/^view-/, '') : '';
    const hv = pageViewAndCode();
    if (typeof renderAll === 'function') renderAll();
    if (curName === 'welcome' && isLoggedIn()) {
      showView(hv.view && VIEW_TITLES[hv.view] && hv.view !== 'welcome' ? hv.view : 'home');
    }
  }, delay);
}

async function syncFromServer() {
  try { remote.courses = (await api('/api/courses')).courses || []; } catch (e) { /* yok */ }
  try { remote.events = (await api('/api/events')).events || []; } catch (e) { /* yok */ }
  try { remote.rooms = (await api('/api/rooms')).rooms || []; } catch (e) { /* yok */ }
  if (apiState.token) {
    /* Keşdäki ulanyjy — tor gijä galanda hem UI sessiýada galýar */
    if (!remote.user) { const cu = cachedUser(); if (cu) remote.user = cu; }
    try {
      const me = await api('/api/me');
      remote.user = me.user;
      remote.data = me.data;
      storeUser(me.user);
      localStorage.setItem(K_SESSION, me.user.email);
      sessionRetryCount = 0;
    } catch (e) {
      if (e && (e.status === 401 || e.status === 403)) dropSession();
      else if (e && e.status === 404) { apiState.mode = 'local'; remote.user = null; remote.data = null; }
      else scheduleSessionRetry();   // tor ýalňyşlygy: token we keş saklanýar
    }
  }
  if (remote.user) {
    try { remote.summary = await api('/api/users/summary'); } catch (e) { /* yok */ }
    try { remote.ranking = await api('/api/ranking'); } catch (e) { /* yok */ }
  }
}

/* Serwer barmy? (2 synanyşyk; HTTP jogap bolsa derrew karar) */
async function probeServer() {
  for (let i = 0; i < 2; i++) {
    try { await api('/api/health', { timeout: 6000 }); return true; }
    catch (e) {
      if (e && typeof e.status === 'number') return false;   // 404 = /api ýok (statik hosting)
      if (i === 0) await new Promise(r => setTimeout(r, 500));
    }
  }
  return false;
}

async function boot() {
  if (rescued) return;
  if (canServer()) {
    const ok = await probeServer();
    if (ok) apiState.mode = 'server';
    else if (apiState.token) apiState.mode = 'server';   // tor çökmegi bolup biler: sessiýany saklaýarys
    else apiState.mode = 'local';
  }
  if (apiState.mode === 'server') { await syncFromServer(); if (typeof loadPermCatalog === 'function') await loadPermCatalog(); }
  else scheduleServerRecovery();

  renderAll();
  /* Canly ýoklama: okuwçy üçin 20 sekuntlyk synag (bildiriş), mugallym paneli üçin 20 sekunt */
  if (typeof setInterval === 'function') {
    setInterval(() => {
      if (apiState.mode !== 'server' || !isLoggedIn()) return;
      const u = currentUser() || {};
      if (u.role === 'student') { if (typeof syncAttLive === 'function') syncAttLive(); }
      else if (typeof panelTab !== 'undefined' && panelTab === 'attendance' && $('#view-teacher') && $('#view-teacher').classList.contains('active')) {
        if (typeof loadAttSessions === 'function') loadAttSessions();
      }
    }, 20000);
  }
  setupDrawObserver();

  /* #room / #book / #course / #event boş kontekstde açylmaly däl */
  const hv0 = pageViewAndCode();
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const isWelcomePage = page === 'welcome.html';
  const isLoginPage = page === 'login.html';
  let startView = isLoginPage ? 'login' : isWelcomePage ? 'welcome' : hv0.view;
  const guarded = startView === 'room' ? 'chats'
    : startView === 'book' ? 'library'
      : startView === 'course' ? 'courses'
        : startView === 'event' ? 'events'
          : startView === 'exam' ? 'exams' : startView;
  /* Giriş sayfası dosya adıyla belirlenir; hash yönlendirmesi kullanılmaz. */
  const routeParams = new URLSearchParams(location.search);
  if (isLoginPage && routeParams.get('next') === 'attendance' && routeParams.get('attcode')) {
    pendingView = 'attendance';
    pendingAttCode = routeParams.get('attcode').toUpperCase();
  }
  const attLink = hv0.view === 'attendance' && hv0.code;
  const loginCodeLink = !!hv0.code && hv0.view === 'login';
  if (!isLoggedIn() && !isWelcomePage && !isLoginPage && !attLink && !loginCodeLink) {
    location.replace('welcome.html'); return;
  }
  if (isLoggedIn() && (isWelcomePage || isLoginPage)) {
    const next = routeParams.get('next');
    const code = routeParams.get('attcode');
    location.replace(next === 'attendance' && code
      ? 'attendance.html?code=' + encodeURIComponent(code)
      : 'home.html');
    return;
  }
  let first = isWelcomePage ? 'welcome' : isLoginPage ? 'login' :
    (VIEW_TITLES[guarded] ? guarded : (isLoggedIn() ? 'home' : 'welcome'));
  if (attLink) {
    pendingAttCode = hv0.code;
    history.replaceState(null, '', 'welcome.html?next=attendance&attcode=' + encodeURIComponent(hv0.code));
  }
  if (attLink) { first = isLoggedIn() ? 'attendance' : 'welcome'; if (!isLoggedIn()) pendingView = 'attendance'; }
  else if (loginCodeLink && !isLoggedIn()) first = 'login';
  else if (loginCodeLink && isLoggedIn()) first = 'home';
  showView(PUBLIC_VIEWS.includes(first) || isLoggedIn() ? first : 'welcome', true);
  if (attLink) { document.documentElement.setAttribute('data-boot', '1'); if (isLoggedIn()) { if (typeof renderAttLive === 'function') renderAttLive(); } return; }
  if (loginCodeLink && !isLoggedIn()) { showView('login'); if (typeof applyScannedCode === 'function') applyScannedCode(hv0.code); }
  document.documentElement.setAttribute('data-boot', '1');
}

boot();

