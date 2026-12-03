import React, { useEffect, useMemo, useRef, useState } from 'react';
import './Promos.css';
import api, { errorMessage } from '../../api';
import { toast } from 'react-toastify';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { CloseIcon, PencilIcon, PlusIcon, SearchIcon, TagIcon, TrashIcon } from '../../components/Icons';

const EMPTY = { code: '', description: '', type: 'percent', value: '', minAmount: '', minNights: '', maxUses: '', startsAt: '', expiresAt: '', active: true };

const rand = (n) => `R${Number(n).toLocaleString('en-ZA')}`;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const dayInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

const statusOf = (p) => {
  const now = Date.now();
  if (!p.active) return { key: 'off', label: 'Off' };
  if (p.expiresAt && new Date(p.expiresAt) < now) return { key: 'ended', label: 'Expired' };
  if (p.startsAt && new Date(p.startsAt) > now) return { key: 'soon', label: 'Scheduled' };
  if (p.maxUses > 0 && p.usedCount >= p.maxUses) return { key: 'ended', label: 'Used up' };
  return { key: 'on', label: 'Active' };
};

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'on', label: 'Active', test: (p) => statusOf(p).key === 'on' },
  { key: 'off', label: 'Off', test: (p) => statusOf(p).key === 'off' },
  { key: 'ended', label: 'Ended', test: (p) => statusOf(p).key === 'ended' },
];

// a sentence describing what the guest gets, shown live while the form is filled in
const describe = (f) => {
  const value = Number(f.value);
  if (!value) return 'Fill in the discount to see what guests will get.';
  const what = f.type === 'percent' ? `${value}% off` : `${rand(value)} off`;
  const rules = [];
  if (Number(f.minNights) > 0) rules.push(`stays of ${f.minNights}+ nights`);
  if (Number(f.minAmount) > 0) rules.push(`bookings of ${rand(f.minAmount)} or more`);
  let text = `Guests get ${what}${rules.length ? ` on ${rules.join(' and ')}` : ' any booking'}.`;
  if (Number(f.maxUses) > 0) text += ` Works ${f.maxUses} ${Number(f.maxUses) === 1 ? 'time' : 'times'} in total.`;
  if (f.expiresAt) text += ` Valid until ${day(f.expiresAt)}.`;
  return text;
};

/* ---------- create / edit dialog ---------- */
const PromoDialog = ({ promo, onClose, onSaved }) => {
  const editing = !!promo;
  const [form, setForm] = useState(() => editing ? {
    code: promo.code, description: promo.description || '', type: promo.type, value: String(promo.value),
    minAmount: promo.minAmount ? String(promo.minAmount) : '', minNights: promo.minNights ? String(promo.minNights) : '',
    maxUses: promo.maxUses ? String(promo.maxUses) : '', startsAt: dayInput(promo.startsAt), expiresAt: dayInput(promo.expiresAt), active: promo.active,
  } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const first = useRef(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!editing && form.code.trim().length < 3) return setError('The code must be at least 3 letters or numbers');
    if (!(Number(form.value) > 0)) return setError('Enter a discount greater than zero');
    if (form.type === 'percent' && Number(form.value) > 100) return setError('A percentage cannot be more than 100');
    setBusy(true);
    try {
      const response = await api.post(editing ? '/api/promo/update' : '/api/promo/add', { ...form, ...(editing ? { id: promo._id } : {}) });
      if (response.data.success) { toast.success(response.data.message); onSaved(); }
      else setError(response.data.message);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the promo code'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="pm-dialog" role="dialog" aria-modal="true" aria-labelledby="pm-title" onSubmit={submit} noValidate>
        <header className="pm-dhead">
          <h2 id="pm-title">{editing ? `Edit ${promo.code}` : 'New promo code'}</h2>
          <button type="button" className="pm-x" onClick={onClose} aria-label="Close"><CloseIcon size={20} /></button>
        </header>

        <div className="pm-grid">
          <label className="pm-field">Code
            <input ref={first} name="code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') }))} placeholder="e.g. SUMMER20" maxLength={20} disabled={editing} className="control" />
            <small>{editing ? 'A code cannot be renamed. Create a new one instead.' : 'Letters and numbers, 3 to 20 characters.'}</small>
          </label>

          <label className="pm-field">Message guests see
            <input name="description" value={form.description} onChange={set} placeholder="e.g. 20% off your summer stay" maxLength={80} className="control" />
            <small>Optional. Shown next to the code at checkout.</small>
          </label>

          <div className="pm-field">
            <span>Discount type</span>
            <div className="pm-seg" role="group" aria-label="Discount type">
              <button type="button" className={form.type === 'percent' ? 'on' : ''} aria-pressed={form.type === 'percent'} onClick={() => setForm((f) => ({ ...f, type: 'percent' }))}>Percentage</button>
              <button type="button" className={form.type === 'amount' ? 'on' : ''} aria-pressed={form.type === 'amount'} onClick={() => setForm((f) => ({ ...f, type: 'amount' }))}>Fixed rand</button>
            </div>
          </div>

          <label className="pm-field">{form.type === 'percent' ? 'Percentage off' : 'Rand off'}
            <div className="pm-affix">
              <input name="value" type="number" inputMode="decimal" min="0" step="any" value={form.value} onChange={set} placeholder={form.type === 'percent' ? '10' : '200'} className="control" />
              <i>{form.type === 'percent' ? '%' : 'R'}</i>
            </div>
          </label>

          <label className="pm-field">Minimum booking total
            <input name="minAmount" type="number" inputMode="decimal" min="0" step="any" value={form.minAmount} onChange={set} placeholder="No minimum" className="control" />
          </label>

          <label className="pm-field">Minimum nights
            <input name="minNights" type="number" inputMode="numeric" min="0" step="1" value={form.minNights} onChange={set} placeholder="No minimum" className="control" />
          </label>

          <label className="pm-field">Total uses allowed
            <input name="maxUses" type="number" inputMode="numeric" min="0" step="1" value={form.maxUses} onChange={set} placeholder="Unlimited" className="control" />
          </label>

          <label className="pm-field">Starts on
            <input name="startsAt" type="date" value={form.startsAt} onChange={set} className="control" />
          </label>

          <label className="pm-field">Ends on
            <input name="expiresAt" type="date" value={form.expiresAt} min={form.startsAt || undefined} onChange={set} className="control" />
          </label>

          <label className="pm-check">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            <span>Active (guests can use it)</span>
          </label>
        </div>

        <p className="pm-preview" aria-live="polite"><TagIcon size={18} />{describe(form)}</p>
        {error && <p className="pm-error" role="alert">{error}</p>}

        <footer className="pm-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create code'}</button>
        </footer>
      </form>
    </div>
  );
};

/* ---------- the page ---------- */
const Promos = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);        // null | 'new' | promo
  const [target, setTarget] = useState(null);        // promo to delete
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    try {
      const response = await api.get('/api/promo/list');
      if (response.data.success) setItems(response.data.data);
      else toast.error(response.data.message);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load promo codes'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const toggle = async (p) => {
    setBusyId(p._id);
    try {
      const response = await api.post('/api/promo/toggle', { id: p._id, active: !p.active });
      if (response.data.success) { setItems((list) => list.map((x) => (x._id === p._id ? { ...x, active: !p.active } : x))); toast.success(response.data.message); }
      else toast.error(response.data.message);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!target) return;
    setDeleting(true);
    try {
      const response = await api.post('/api/promo/remove', { id: target._id });
      if (response.data.success) { setItems((list) => list.filter((x) => x._id !== target._id)); toast.success(response.data.message); }
      else toast.error(response.data.message);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeleting(false);
      setTarget(null);
    }
  };

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, items.filter(f.test).length])), [items]);
  const visible = useMemo(() => {
    const test = FILTERS.find((f) => f.key === filter).test;
    const q = query.trim().toLowerCase();
    return items.filter((p) => test(p) && (!q || p.code.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)));
  }, [items, filter, query]);

  return (
    <div className="promos-page">
      <div className="page-head">
        <div>
          <h1>Promo codes</h1>
          <p>{loading ? 'Loading promo codes...' : `${items.length} ${items.length === 1 ? 'code' : 'codes'}, ${counts.on} active`}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDialog('new')}><PlusIcon size={18} /> New promo code</button>
      </div>

      {(loading || items.length > 0) && (
        <div className="rv-toolbar">
          <div className="rv-filters" role="tablist" aria-label="Filter promo codes">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={`rv-filter${filter === f.key ? ' is-active' : ''}`} onClick={() => setFilter(f.key)}>
                {f.label}<span className="rv-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <label className="control-wrap rv-search">
            <SearchIcon size={19} />
            <input className="control-bare" type="search" placeholder="Search codes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search promo codes" />
          </label>
        </div>
      )}

      {loading && <div className="pm-list" aria-hidden="true">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="card skeleton pm-skeleton" />)}</div>}

      {!loading && items.length === 0 && (
        <div className="card"><div className="empty">
          <span className="empty-icon"><TagIcon size={32} /></span>
          <h3>No promo codes yet</h3>
          <p>Create a code and guests can enter it at checkout to get a discount.</p>
          <button type="button" className="btn btn-primary" onClick={() => setDialog('new')}><PlusIcon size={18} /> New promo code</button>
        </div></div>
      )}

      {!loading && items.length > 0 && visible.length === 0 && (
        <div className="card"><div className="empty">
          <span className="empty-icon"><SearchIcon size={30} /></span>
          <h3>Nothing here</h3>
          <p>No promo codes match this filter or search.</p>
        </div></div>
      )}

      {!loading && visible.length > 0 && (
        <div className="pm-list">
          {visible.map((p, index) => {
            const st = statusOf(p);
            const pct = p.maxUses > 0 ? Math.min(100, (p.usedCount / p.maxUses) * 100) : 0;
            return (
              <article key={p._id} className={`card pm-card rise is-${st.key}`} style={{ '--i': Math.min(index, 10) }}>
                <div className="pm-stub">
                  <span className="pm-code">{p.code}</span>
                  <strong className="pm-off">{p.summary}</strong>
                </div>
                <div className="pm-body">
                  <div className="pm-top">
                    <h3>{p.description || 'No message'}</h3>
                    <span className={`pm-status s-${st.key}`}>{st.label}</span>
                  </div>
                  <p className="pm-rules">{p.conditions ? `For ${p.conditions}.` : 'Works on any booking.'}</p>
                  <div className="pm-meta">
                    <span>
                      <b>{p.usedCount}</b> {p.maxUses > 0 ? `of ${p.maxUses} used` : 'used'}
                      {p.maxUses > 0 && <i className="pm-bar"><u style={{ width: `${pct}%` }} /></i>}
                    </span>
                    <span>{p.startsAt ? `From ${day(p.startsAt)}` : 'No start date'} · {p.expiresAt ? `until ${day(p.expiresAt)}` : 'no end date'}</span>
                  </div>
                </div>
                <div className="pm-actions">
                  <button type="button" role="switch" aria-checked={p.active} aria-label={`${p.active ? 'Switch off' : 'Switch on'} ${p.code}`} className={`pm-switch${p.active ? ' on' : ''}`} onClick={() => toggle(p)} disabled={busyId === p._id}><i /></button>
                  <button type="button" className="btn btn-ghost pm-icon" onClick={() => setDialog(p)} aria-label={`Edit ${p.code}`}><PencilIcon size={18} /></button>
                  <button type="button" className="btn btn-danger pm-icon" onClick={() => setTarget(p)} aria-label={`Delete ${p.code}`}><TrashIcon size={18} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {dialog && <PromoDialog promo={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}

      <ConfirmDialog
        open={!!target}
        title="Delete this promo code?"
        message={target ? `${target.code} will stop working straight away. Past bookings keep their discount.` : ''}
        confirmLabel="Delete code"
        busy={deleting}
        onConfirm={remove}
        onCancel={() => setTarget(null)}
      />
    </div>
  );
};

export default Promos;
