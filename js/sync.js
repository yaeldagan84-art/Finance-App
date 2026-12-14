/* sync.js — cloud sync between devices via Supabase (one JSON document per user, merged per record) */
(function (global) {
  'use strict';

  const CFG_KEY = 'million-sb-config';
  const COLLECTIONS = ['incomes', 'deposits', 'expenses'];
  const TOMBSTONE_TTL = 1000 * 60 * 60 * 24 * 180; // keep deletion markers for 180 days

  const clone = (x) => JSON.parse(JSON.stringify(x));

  /**
   * Merge two copies of the app state.
   * - incomes / deposits / expenses: union by id (newer record stamp `u` wins), minus tombstones,
   *   and imported expenses are de-duplicated by their statement key.
   * - memory / snapshots: union (newer document wins on conflicts).
   * - everything else (settings, balances, roadmap, calculator): the most recently changed document wins.
   */
  function merge(local, remote) {
    if (!remote) return local;
    if (!local) return remote;
    const lNew = (local.updatedAt || 0) >= (remote.updatedAt || 0);
    const newer = lNew ? local : remote, older = lNew ? remote : local;
    const out = clone(newer);

    const deleted = {};
    const now = Date.now();
    [older.deleted || {}, newer.deleted || {}].forEach((d) => {
      for (const id in d) if (now - d[id] < TOMBSTONE_TTL) deleted[id] = Math.max(deleted[id] || 0, d[id]);
    });

    COLLECTIONS.forEach((k) => {
      const map = new Map();
      (older[k] || []).forEach((r) => map.set(r.id, r));
      (newer[k] || []).forEach((r) => { const o = map.get(r.id); map.set(r.id, !o || (r.u || 0) >= (o.u || 0) ? r : o); });
      let list = [...map.values()].filter((r) => !deleted[r.id]);
      if (k === 'expenses') {
        const seen = new Set();
        list = list.filter((r) => { if (!r.key) return true; if (seen.has(r.key)) return false; seen.add(r.key); return true; });
      }
      out[k] = clone(list);
    });
    out.memory = Object.assign({}, older.memory, newer.memory);
    out.snapshots = Object.assign({}, older.snapshots, newer.snapshots);
    out.deleted = deleted;
    out.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
    return out;
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const Sync = {
    client: null,
    user: null,
    rev: null,
    status: 'off',          // off | signedout | syncing | synced | offline | error
    error: '',
    lastSync: null,
    channel: null,
    onRemoteChange: null,   // set by the app: re-render after a merge
    onStatus: null,         // set by the app: update the indicator
    _queue: Promise.resolve(),
    _timer: null,
    _dirty: false,

    config() {
      try {
        const saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
        if (saved && saved.url && saved.anonKey) return saved;
      } catch (e) { /* ignore */ }
      const c = global.SUPABASE_CONFIG;
      return c && c.url && c.anonKey ? { url: c.url, anonKey: c.anonKey, fromFile: true } : null;
    },
    setConfig(url, anonKey) {
      url = String(url || '').trim().replace(/\/+$/, '');
      anonKey = String(anonKey || '').trim();
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && !/^https?:\/\//i.test(url)) throw new Error('כתובת הפרויקט לא תקינה');
      if (anonKey.length < 20) throw new Error('המפתח קצר מדי');
      localStorage.setItem(CFG_KEY, JSON.stringify({ url, anonKey }));
      this.teardown();
      this.init();
    },
    clearConfig() { localStorage.removeItem(CFG_KEY); this.teardown(); this.init(); },

    setStatus(st, err = '') {
      this.status = st; this.error = err;
      if (this.onStatus) this.onStatus(st);
    },

    init() {
      const cfg = this.config();
      if (!cfg || !global.supabase) { this.setStatus('off'); return; }
      try {
        this.client = global.supabase.createClient(cfg.url, cfg.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'million-sb-auth' }
        });
      } catch (e) { console.error(e); this.setStatus('error', 'פרטי החיבור לא תקינים'); return; }
      this.setStatus('signedout');
      this.client.auth.onAuthStateChange((event, session) => {
        const u = session ? session.user : null;
        const changed = (u && u.id) !== (this.user && this.user.id);
        this.user = u;
        if (!u) { this.stopRealtime(); this.rev = null; this.setStatus('signedout'); return; }
        if (changed) setTimeout(() => this.start(), 0); // run outside the auth callback (supabase-js recommendation)
      });
      if (!this._wired) {
        this._wired = true;
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.user) this.pull(); });
        global.addEventListener('online', () => { if (this.user) this.pull(); });
        global.addEventListener('offline', () => { if (this.user) this.setStatus('offline'); });
      }
    },
    teardown() {
      this.stopRealtime();
      this.client = null; this.user = null; this.rev = null;
    },

    // ---------- auth ----------
    async signUp(email, password) {
      const { data, error } = await this.client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      return { needsConfirm: !data.session };
    },
    async signIn(email, password) {
      const { error } = await this.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() { if (this.client) await this.client.auth.signOut(); },

    // ---------- realtime ----------
    startRealtime() {
      this.stopRealtime();
      this.channel = this.client.channel('app_state_' + this.user.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_state', filter: 'user_id=eq.' + this.user.id }, (p) => {
          const r = p.new && p.new.rev;
          if (!r || r !== this.rev) this.pull();
        })
        .subscribe();
    },
    stopRealtime() { if (this.channel && this.client) this.client.removeChannel(this.channel); this.channel = null; },

    start() { this.pull(); this.startRealtime(); },

    // ---------- data ----------
    /** serialize operations so push / pull never overlap */
    enqueue(fn) { this._queue = this._queue.then(fn, fn).catch((e) => console.error(e)); return this._queue; },

    schedulePush() {
      this._dirty = true;
      if (!this.user) return;
      clearTimeout(this._timer);
      this._timer = setTimeout(() => this.push(), 1200);
    },
    syncNow() { return this.pull(); },

    async fetchRow() {
      const { data, error } = await this.client.from('app_state').select('data, rev').eq('user_id', this.user.id).maybeSingle();
      if (error) throw error;
      return data;
    },

    /** merge the cloud copy into the local one, then push if the cloud is behind */
    pull() {
      return this.enqueue(async () => {
        if (!this.user) return;
        this.setStatus('syncing');
        try {
          const row = await this.fetchRow();
          if (!row) { await this._write(null); return this.done(); }
          this.rev = row.rev;
          const local = Store.state;
          const merged = merge(local, row.data);
          if (!same(merged, local)) { Store.replace(merged); if (this.onRemoteChange) this.onRemoteChange(); }
          if (!same(merged, row.data) || this._dirty) await this._write(row);
          this.done();
        } catch (e) { this.fail(e); }
      });
    },

    push() {
      return this.enqueue(async () => {
        if (!this.user) return;
        this.setStatus('syncing');
        try {
          await this._write(this.rev == null ? await this.fetchRow() : { rev: this.rev });
          this.done();
        } catch (e) { this.fail(e); }
      });
    },

    /** optimistic write: update only if nobody else wrote since `rev`; on conflict, re-merge and retry */
    async _write(row) {
      for (let attempt = 0; attempt < 4; attempt++) {
        this._dirty = false;
        if (!row) {
          const ins = await this.client.from('app_state').insert({ user_id: this.user.id, data: Store.state, rev: 1 }).select('rev').maybeSingle();
          if (!ins.error) { this.rev = 1; return; }
          if (ins.error.code !== '23505') throw ins.error; // 23505 = row already exists → fall through to merge
        } else {
          const next = (row.rev || 0) + 1;
          const up = await this.client.from('app_state')
            .update({ data: Store.state, rev: next, updated_at: new Date().toISOString() })
            .eq('user_id', this.user.id).eq('rev', row.rev).select('rev');
          if (up.error) throw up.error;
          if (up.data && up.data.length) { this.rev = next; return; }
        }
        // someone else wrote first: merge their copy and try again
        row = await this.fetchRow();
        if (row) {
          this.rev = row.rev;
          const merged = merge(Store.state, row.data);
          if (!same(merged, Store.state)) { Store.replace(merged); if (this.onRemoteChange) this.onRemoteChange(); }
        }
      }
      throw new Error('sync conflict — retry later');
    },

    done() { this.lastSync = new Date(); this.setStatus(this._dirty ? 'syncing' : 'synced'); if (this._dirty) this.schedulePush(); },
    fail(e) {
      console.error('sync', e);
      this._dirty = true;
      const offline = !navigator.onLine || /fetch|network|Failed/i.test(String(e && (e.message || e)));
      this.setStatus(offline ? 'offline' : 'error', offline ? '' : String(e.message || e));
    }
  };

  global.Sync = Sync;
  global.SyncMerge = merge;
})(window);
