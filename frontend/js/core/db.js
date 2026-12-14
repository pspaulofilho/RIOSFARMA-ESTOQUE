/* RIOSFARMA — Persistência em IndexedDB.
 * Banco: "riosfarma-gestao" (o banco antigo "riosfarma-pulmao-local-v1" nunca é apagado; ver migrate.js).
 * Stores:
 *   kv       → chave/valor (users, settings, fixed, positions, blocked, controlledCodes, lastImport, schema, legacy...)
 *   stock    → chave "current": lista completa do estoque atual (substituída atomicamente a cada importação)
 *   imports  → histórico de importações (keyPath "id", autoincremento), com snapshot do estoque aplicado */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});

  const DB_NAME_DEFAULT = 'riosfarma-gestao';
  // Se uma execução anterior precisou usar o banco próprio (ver open), continua nele.
  let dbName = (() => { try { return (g.localStorage && g.localStorage.getItem('rf_db_name')) || DB_NAME_DEFAULT; } catch (_) { return DB_NAME_DEFAULT; } })();
  let dbp = null;

  function idb() {
    const f = g.indexedDB;
    if (!f) throw new Error('Este navegador não oferece IndexedDB. Use Chrome ou Edge atualizados.');
    return f;
  }

  /** Stores exigidas pelo sistema (nome → opções). */
  const STORES = { kv: undefined, stock: undefined, imports: { keyPath: 'id', autoIncrement: true } };
  const missingStores = (d) => Object.keys(STORES).filter((n) => !d.objectStoreNames.contains(n));

  /** Abre o banco na versão atual (sem versão fixa, para aceitar bancos criados com versão maior).
   *  Se faltar alguma store (banco criado por outra versão do sistema), reabre com versão +1 e cria
   *  somente as que faltam. Nada existente é apagado. */
  function openOnce(version) {
    return new Promise((res, rej) => {
      const q = version ? idb().open(dbName, version) : idb().open(dbName);
      q.onupgradeneeded = () => {
        const d = q.result;
        for (const n of missingStores(d)) {
          if (STORES[n]) d.createObjectStore(n, STORES[n]);
          else d.createObjectStore(n);
        }
      };
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
      q.onblocked = () => rej(new Error('Banco de dados bloqueado por outra aba. Feche as outras abas do sistema e recarregue.'));
    });
  }

  const DB_NAME_FALLBACK = 'riosfarma-gestao-v8';

  function open() {
    if (dbp) return dbp;
    dbp = (async () => {
      try {
        return await openChecked();
      } catch (e) {
        // Banco com o mesmo nome criado por outro sistema em formato incompatível:
        // usa um banco próprio e deixa o outro intacto.
        if (e && e.incompatible && dbName === DB_NAME_DEFAULT) {
          dbName = DB_NAME_FALLBACK;
          try { g.localStorage && g.localStorage.setItem('rf_db_name', dbName); } catch (_) {}
          return openChecked();
        }
        throw e;
      }
    })();
    dbp.catch(() => { dbp = null; });
    return dbp;
  }

  async function openChecked() {
    {
      let d = await openOnce(0);
      if (missingStores(d).length) {
        const v = d.version + 1;
        d.close();
        d = await openOnce(v);
      }
      const miss = missingStores(d);
      if (miss.length) throw new Error('Estrutura do banco local incompleta: ' + miss.join(', '));
      const t = d.transaction(Object.keys(STORES));
      const bad = [];
      if (t.objectStore('kv').keyPath !== null) bad.push('kv');
      if (t.objectStore('stock').keyPath !== null) bad.push('stock');
      if (t.objectStore('imports').keyPath !== 'id') bad.push('imports');
      if (bad.length) {
        d.close();
        const err = new Error(`O banco local "${dbName}" foi criado por outro sistema com formato diferente (${bad.join(', ')}). Os dados dele não foram alterados.`);
        err.incompatible = true;
        throw err;
      }
      d.onversionchange = () => { d.close(); dbp = null; };
      return d;
    }
  }

  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  async function get(store, key) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).get(key));
  }

  async function getAll(store) {
    const d = await open();
    return reqP(d.transaction(store).objectStore(store).getAll());
  }

  async function getAllKv() {
    const d = await open();
    const st = d.transaction('kv').objectStore('kv');
    const [keys, vals] = await Promise.all([reqP(st.getAllKeys()), reqP(st.getAll())]);
    const o = {};
    keys.forEach((k, i) => (o[k] = vals[i]));
    return o;
  }

  /** Executa várias operações numa única transação (atômica: tudo ou nada). */
  async function tx(stores, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, 'readwrite');
      let out;
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Transação cancelada'));
      try {
        const api = {
          put: (store, value, key) => (key === undefined ? t.objectStore(store).put(value) : t.objectStore(store).put(value, key)),
          add: (store, value) => t.objectStore(store).add(value),
          del: (store, key) => t.objectStore(store).delete(key),
          clear: (store) => t.objectStore(store).clear(),
          get: (store, key) => reqP(t.objectStore(store).get(key)),
          getAll: (store) => reqP(t.objectStore(store).getAll()),
          setResult: (v) => (out = v),
          abort: () => t.abort(),
        };
        const r = fn(api);
        if (r && typeof r.then === 'function') r.catch((e) => { try { t.abort(); } catch (_) {} rej(e); });
      } catch (e) {
        try { t.abort(); } catch (_) {}
        rej(e);
      }
    });
  }

  const putKv = (key, value) => tx(['kv'], (t) => t.put('kv', value, key));

  /** Lê o banco legado sem alterá-lo. Retorna null se não existir. */
  function readLegacy(name) {
    name = name || 'riosfarma-pulmao-local-v1';
    return new Promise((res) => {
      let created = false;
      let q;
      try { q = idb().open(name); } catch (_) { return res(null); }
      q.onupgradeneeded = (ev) => {
        // O banco não existia: abortar para não criá-lo
        created = ev.oldVersion === 0;
        try { q.transaction.abort(); } catch (_) {}
      };
      q.onsuccess = () => {
        const d = q.result;
        if (created || !d.objectStoreNames.contains('data')) { d.close(); return res(null); }
        const r = d.transaction('data').objectStore('data').get('main');
        r.onsuccess = () => { d.close(); res(r.result || null); };
        r.onerror = () => { d.close(); res(null); };
      };
      q.onerror = () => res(null);
    });
  }

  function useDatabase(name) {
    if (dbp) dbp.then((d) => d.close()).catch(() => {});
    dbp = null;
    dbName = name || DB_NAME_DEFAULT;
  }

  RF.db = { open, get, getAll, getAllKv, tx, putKv, readLegacy, useDatabase, get name() { return dbName; }, DB_NAME_DEFAULT };
})(typeof window !== 'undefined' ? window : globalThis);
