import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LoaderCircle,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  X
} from 'lucide-react';
import { API_URL } from './api.js';

const PAGE_SIZE = 20;
const EMPTY_DETAILS = {
  fullName: '',
  email: '',
  mobile: '',
  organisation: ''
};

async function adminRequest(path, options = {}) {
  const response = await fetch(`${API_URL}/api/admin${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    const error = new Error(data?.message || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }

  return data;
}

function LoginPage({ onLogin }) {
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      await onLogin(credentials);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-auth-page">
      <section className="admin-auth-card">
        <a className="admin-back-link" href="/">
          <ArrowLeft size={16} /> Back to registration
        </a>
        <div className="admin-auth-icon"><ShieldCheck size={27} /></div>
        <span className="admin-eyebrow">UTSAV’27 • ADMINISTRATION</span>
        <h1>Admin sign in</h1>
        <p>Sign in to view and manage event registrations.</p>

        <form className="admin-login-form" onSubmit={submit}>
          <label>
            Username
            <input
              autoComplete="username"
              value={credentials.username}
              onChange={event => setCredentials({ ...credentials, username: event.target.value })}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={credentials.password}
              onChange={event => setCredentials({ ...credentials, password: event.target.value })}
              required
            />
          </label>
          {error && <div className="admin-alert error" role="alert">{error}</div>}
          <button className="admin-primary-button" type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : <ShieldCheck size={18} />}
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}

function StatusBadge({ kind, value }) {
  return <span className={`admin-status ${kind}-${value}`}>{value}</span>;
}

export default function AdminPanel() {
  const [admin, setAdmin] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [pageError, setPageError] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [qrStatus, setQrStatus] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editDetails, setEditDetails] = useState(EMPTY_DETAILS);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    adminRequest('/me')
      .then(data => {
        if (active) setAdmin(data);
      })
      .catch(error => {
        if (!active) return;
        if (error.status !== 401) setPageError(error.message);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!admin) return undefined;
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE)
    });
    if (search) params.set('search', search);
    if (emailStatus) params.set('emailStatus', emailStatus);
    if (qrStatus) params.set('qrStatus', qrStatus);

    setLoading(true);
    setPageError('');
    adminRequest(`/registrations?${params}`)
      .then(data => {
        if (!active) return;
        setRegistrations(data.registrations);
        setPagination(data.pagination);
      })
      .catch(error => {
        if (!active) return;
        if (error.status === 401) {
          setAdmin(null);
          return;
        }
        setPageError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [admin, page, search, emailStatus, qrStatus, refreshKey]);

  async function login(credentials) {
    await adminRequest('/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    });
    const data = await adminRequest('/me');
    setAdmin(data);
    setPageError('');
  }

  async function logout() {
    try {
      await adminRequest('/logout', { method: 'POST' });
    } catch (error) {
      setPageError(error.message);
    } finally {
      setAdmin(null);
      setRegistrations([]);
    }
  }

  function startEditing(registration) {
    setEditing(registration);
    setEditDetails({
      fullName: registration.fullName || '',
      email: registration.email || '',
      mobile: registration.mobile || '',
      organisation: registration.organisation || ''
    });
    setEditError('');
  }

  async function saveRegistration(event) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setEditError('');

    try {
      const data = await adminRequest(
        `/registrations/${encodeURIComponent(editing.registrationId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(editDetails)
        }
      );

      setNotice({
        type: data.email?.status === 'failed' ? 'warning' : 'success',
        message: data.email?.message || data.message
      });
      setEditing(null);
      setRefreshKey(value => value + 1);
    } catch (error) {
      setEditError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function runSearch(event) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  if (checkingSession) {
    return (
      <main className="admin-auth-page">
        <div className="admin-loading"><LoaderCircle className="spin" size={24} /> Checking admin session...</div>
      </main>
    );
  }

  if (!admin) {
    return (
      <>
        {pageError && (
          <div className="admin-global-error" role="alert">
            {pageError}
          </div>
        )}
        <LoginPage onLogin={login} />
      </>
    );
  }

  return (
    <main className="admin-page">
      <div className="admin-shell">
        <header className="admin-topbar">
          <div className="admin-brand">
            <span className="admin-brand-icon"><ShieldCheck size={23} /></span>
            <span>
              <strong>UTSAV’27</strong>
              <small>REGISTRATION ADMIN</small>
            </span>
          </div>
          <div className="admin-topbar-actions">
            <span className="admin-signed-in">Signed in as <strong>{admin.username}</strong></span>
            <a className="admin-secondary-button" href="/">
              <ArrowLeft size={16} /> Registration page
            </a>
            <button className="admin-secondary-button" onClick={logout} type="button">
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>

        <section className="admin-heading">
          <div>
            <span className="admin-eyebrow">EVENT MANAGEMENT</span>
            <h1>Registrations</h1>
            <p>Search, review, and update attendee details.</p>
          </div>
          <div className="admin-total">
            <strong>{pagination.total}</strong>
            <span>total registrations</span>
          </div>
        </section>

        {notice && (
          <div className={`admin-alert ${notice.type}`} role="status">
            <span>{notice.message}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>
              <X size={17} />
            </button>
          </div>
        )}
        {pageError && <div className="admin-alert error" role="alert">{pageError}</div>}

        <section className="admin-list-panel" aria-label="Registration list">
          <div className="admin-list-toolbar">
            <form className="admin-search-form" onSubmit={runSearch}>
              <label className="admin-search-input">
                <Search size={18} />
                <input
                  value={searchInput}
                  onChange={event => setSearchInput(event.target.value)}
                  placeholder="Search name, email, mobile or ID"
                  aria-label="Search registrations"
                />
              </label>
              <button className="admin-primary-button compact" type="submit">Search</button>
            </form>
            <div className="admin-filters">
              <label>
                Email
                <select
                  value={emailStatus}
                  onChange={event => { setEmailStatus(event.target.value); setPage(1); }}
                >
                  <option value="">All statuses</option>
                  <option value="sent">Sent</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </label>
              <label>
                QR code
                <select
                  value={qrStatus}
                  onChange={event => { setQrStatus(event.target.value); setPage(1); }}
                >
                  <option value="">All statuses</option>
                  <option value="generated">Generated</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </label>
              <button
                className="admin-icon-button"
                type="button"
                title="Refresh registrations"
                aria-label="Refresh registrations"
                onClick={() => setRefreshKey(value => value + 1)}
              >
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="admin-empty"><LoaderCircle className="spin" size={23} /> Loading registrations...</div>
          ) : registrations.length === 0 ? (
            <div className="admin-empty">No registrations match these filters.</div>
          ) : (
            <div className="admin-registration-list">
              {registrations.map(registration => (
                <article className="admin-registration-card" key={registration.registrationId}>
                  <div className="admin-registration-card-heading">
                    <div>
                      <span className="admin-card-label">REGISTRATION ID</span>
                      <strong>{registration.registrationId}</strong>
                    </div>
                    <button
                      type="button"
                      className="admin-edit-button"
                      onClick={() => startEditing(registration)}
                    >
                      <Edit3 size={16} /> Edit details
                    </button>
                  </div>
                  <div className="admin-registration-details">
                    <div><span>Name</span><strong>{registration.fullName}</strong></div>
                    <div><span>Email</span><strong className="admin-break-word">{registration.email}</strong></div>
                    <div><span>Mobile</span><strong>{registration.mobile}</strong></div>
                    <div><span>Company / organisation</span><strong>{registration.organisation || '—'}</strong></div>
                    <div><span>Registered</span><strong>{new Date(registration.registeredAt).toLocaleString()}</strong></div>
                  </div>
                  <div className="admin-registration-statuses">
                    <span>Email <StatusBadge kind="email" value={registration.emailStatus} /></span>
                    <span>QR <StatusBadge kind="qr" value={registration.qrStatus} /></span>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="admin-pagination">
            <span>
              Showing {pagination.total === 0 ? 0 : ((page - 1) * PAGE_SIZE) + 1}
              –{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}
            </span>
            <div>
              <button
                className="admin-secondary-button"
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage(value => Math.max(1, value - 1))}
              >
                <ChevronLeft size={17} /> Previous
              </button>
              <span>Page {page} of {Math.max(pagination.pages, 1)}</span>
              <button
                className="admin-secondary-button"
                type="button"
                disabled={page >= pagination.pages || loading}
                onClick={() => setPage(value => value + 1)}
              >
                Next <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {editing && (
        <div className="admin-modal-backdrop">
          <section
            className="admin-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-registration-title"
          >
            <div className="admin-modal-heading">
              <div>
                <span className="admin-eyebrow">ID {editing.registrationId}</span>
                <h2 id="edit-registration-title">Edit registration</h2>
              </div>
              <button
                className="admin-icon-button"
                type="button"
                aria-label="Close edit form"
                disabled={saving}
                onClick={() => setEditing(null)}
              >
                <X size={19} />
              </button>
            </div>

            <form className="admin-edit-form" onSubmit={saveRegistration}>
              <label>
                Full name
                <input
                  value={editDetails.fullName}
                  onChange={event => setEditDetails({ ...editDetails, fullName: event.target.value })}
                  maxLength="80"
                  required
                />
              </label>
              <label>
                Email address
                <input
                  type="email"
                  value={editDetails.email}
                  onChange={event => setEditDetails({ ...editDetails, email: event.target.value })}
                  maxLength="254"
                  required
                />
              </label>
              {editDetails.email.trim().toLowerCase() !== editing.email && (
                <p className="admin-email-hint">
                  A confirmation email with the QR pass will be sent to the updated address when you save.
                </p>
              )}
              <label>
                Mobile number
                <input
                  type="tel"
                  value={editDetails.mobile}
                  onChange={event => setEditDetails({ ...editDetails, mobile: event.target.value })}
                  required
                />
              </label>
              <label>
                Company / organisation
                <input
                  value={editDetails.organisation}
                  onChange={event => setEditDetails({ ...editDetails, organisation: event.target.value })}
                  maxLength="120"
                />
              </label>
              {editError && <div className="admin-alert error" role="alert">{editError}</div>}
              <div className="admin-modal-actions">
                <button
                  className="admin-secondary-button"
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button className="admin-primary-button" type="submit" disabled={saving}>
                  {saving && <LoaderCircle className="spin" size={18} />}
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
