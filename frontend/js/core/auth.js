/* RIOSFARMA — Login local e sessão.
 * Senhas guardadas como hash PBKDF2-SHA-256 (210.000 iterações, salt aleatório) — mesmo formato das versões anteriores.
 * Importante: é um controle de acesso LOCAL deste navegador, não uma autenticação de servidor. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const SESSION_KEY = 'rf_session';
  const MODE_KEY = 'rf_mode';
  const ITER = 210000;
  /* Acesso da versão mobile (coletor): mesmo usuário, senha própria. Guardado só como hash (PBKDF2), nunca a senha. */
  const MOBILE = { username: 'riosfarma', salt: 'e457ab46267ea9bd51443308a085c8b6', hash: '687cc6a404144a0b48980b092807de8d51ff51278957384767af134f062ae37a' };

  const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

  async function hashPassword(password, salt) {
    const c = g.crypto;
    if (!c || !c.subtle) throw new Error('Abra o sistema em um navegador atualizado (Chrome ou Edge).');
    salt = salt || hex(c.getRandomValues(new Uint8Array(16)));
    const k = await c.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await c.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITER }, k, 256);
    return { salt, hash: hex(bits) };
  }

  async function verify(user, password) {
    if (!user || !user.salt || !user.hash) return false;
    const r = await hashPassword(String(password), user.salt);
    return r.hash === user.hash;
  }

  function findUser(name) {
    const users = RF.store.state.users || [];
    const n = String(name || '').trim();
    return users.find((u) => u.username === n) || (() => {
      const ci = users.filter((u) => u.username.toLowerCase() === n.toLowerCase());
      return ci.length === 1 ? ci[0] : null;
    })();
  }

  async function login(username, password) {
    if (!String(username || '').trim() || !password) throw new Error('Informe usuário e senha.');
    if (String(username).trim().toLowerCase() === MOBILE.username && (await verify(MOBILE, password))) {
      try { g.sessionStorage.setItem(SESSION_KEY, MOBILE.username); g.sessionStorage.setItem(MODE_KEY, 'mobile'); } catch (_) {}
      return MOBILE.username;
    }
    const u = findUser(username);
    if (!u || !(await verify(u, password))) throw new Error('Usuário ou senha incorretos.');
    try { g.sessionStorage.setItem(SESSION_KEY, u.username); g.sessionStorage.removeItem(MODE_KEY); } catch (_) {}
    return u.username;
  }

  function isMobile() {
    try { return g.sessionStorage.getItem(MODE_KEY) === 'mobile' && g.sessionStorage.getItem(SESSION_KEY) === MOBILE.username; } catch (_) { return false; }
  }

  function current() {
    if (isMobile()) return MOBILE.username;
    let n = null;
    try { n = g.sessionStorage.getItem(SESSION_KEY); } catch (_) {}
    return n && findUser(n) ? findUser(n).username : null;
  }

  function logout() {
    try { g.sessionStorage.removeItem(SESSION_KEY); g.sessionStorage.removeItem(MODE_KEY); } catch (_) {}
  }

  async function changePassword(username, atual, nova) {
    const u = findUser(username);
    if (!u) throw new Error('Conta não encontrada.');
    if (!(await verify(u, atual))) throw new Error('Senha atual incorreta.');
    if (String(nova).length < 6) throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    const h = await hashPassword(String(nova));
    const users = RF.store.state.users.map((x) => (x.username === u.username ? { ...x, ...h, passwordChangedAt: RF.util.stamp() } : x));
    await RF.store.saveUsers(users);
  }

  RF.auth = { hashPassword, verify, login, logout, current, changePassword, findUser, isMobile };
})(typeof window !== 'undefined' ? window : globalThis);
