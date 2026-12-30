import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Edit3,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { API_URL, formatFetchError, readApiResponse } from './api.js';
import { normalizeMobile } from './mobile.js';

const PAGE_SIZE = 20;
const EMPTY_DETAILS = {
  fullName: '',
  email: '',
  countryCode: '+91',
  mobile: '',
  organisation: ''
};

async function adminRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/admin${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
  } catch (networkError) {
    const error = new Error(formatFetchError(networkError));
    error.status = 0;
    error.data = null;
    throw error;
  }
  let data;
  try {
    data = await readApiResponse(response);
  } catch (responseError) {
    const error = new Error(responseError.message);
    error.status = response.status;
    error.data = null;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(data?.message || 'The request could not be completed.');
    error.status = response.status;
    error.data = data;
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
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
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
  const [registrationTotal, setRegistrationTotal] = useState(0);
  const [attendanceTotal, setAttendanceTotal] = useState(0);
  const [attendance, setAttendance] = useState([]);
  const [attendancePagination, setAttendancePagination] = useState({ page: 1, pages: 1, total: 0 });
  const [attendancePage, setAttendancePage] = useState(1);
  const [attendanceSearchInput, setAttendanceSearchInput] = useState('');
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [activeView, setActiveView] = useState('registrations');
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [registrationIdInput, setRegistrationIdInput] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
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
  const videoRef = useRef(null);
  const scannerControlsRef = useRef(null);
  const scanLockRef = useRef(false);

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

  useEffect(() => {
    if (!admin) return undefined;
    let active = true;
    adminRequest('/stats')
      .then(data => {
        if (active) {
          setRegistrationTotal(data.stats.total);
          setAttendanceTotal(data.stats.attendanceTotal);
        }
      })
      .catch(error => {
        if (!active) return;
        if (error.status === 401) {
          setAdmin(null);
          return;
        }
        setPageError(error.message);
      });
    return () => { active = false; };
  }, [admin, refreshKey]);

  useEffect(() => {
    if (!admin || activeView !== 'attendance') return undefined;
    let active = true;
    const params = new URLSearchParams({
      page: String(attendancePage),
      limit: String(PAGE_SIZE)
    });
    if (attendanceSearch) params.set('search', attendanceSearch);

    setAttendanceLoading(true);
    adminRequest(`/attendance?${params}`)
      .then(data => {
        if (!active) return;
        setAttendance(data.attendance);
        setAttendancePagination(data.pagination);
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
        if (active) setAttendanceLoading(false);
      });
    return () => { active = false; };
  }, [admin, activeView, attendancePage, attendanceSearch, refreshKey]);

  useEffect(() => () => {
    scannerControlsRef.current?.stop();
  }, []);

  useEffect(() => {
    if (activeView !== 'encoder' && scannerControlsRef.current) {
      scannerControlsRef.current.stop();
      scannerControlsRef.current = null;
      setScannerActive(false);
    }
  }, [activeView]);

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
      countryCode: registration.countryCode || '+91',
      mobile: registration.mobile || '',
      organisation: registration.organisation || ''
    });
    setEditError('');
  }

  async function saveRegistration(event) {
    event.preventDefault();
    if (!editing || saving) return;

    const mobile = normalizeMobile(editDetails.mobile, editDetails.countryCode);
    if (!mobile) {
      setEditError('Please enter a valid mobile number for the selected region.');
      return;
    }

    setSaving(true);
    setEditError('');

    try {
      const data = await adminRequest(
        `/registrations/${encodeURIComponent(editing.registrationId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ ...editDetails, mobile })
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

  function runAttendanceSearch(event) {
    event.preventDefault();
    setAttendancePage(1);
    setAttendanceSearch(attendanceSearchInput.trim());
  }

  async function submitAttendance(attendeePass) {
    if (markingAttendance) return;
    setMarkingAttendance(true);

    try {
      const data = await adminRequest('/attendance', {
        method: 'POST',
        body: JSON.stringify(attendeePass)
      });
      setNotice({
        type: 'success',
        message: `${data.attendance.registration.fullName} checked in successfully.`
      });
      if (attendeePass.registrationId) {
        setRegistrationIdInput('');
      } else {
        setScanInput('');
      }
      setRefreshKey(value => value + 1);
    } catch (error) {
      setNotice({
        type: error.status === 409 ? 'warning' : 'error',
        message: error.message
      });
    } finally {
      setMarkingAttendance(false);
    }
  }

  async function startScanner() {
    const videoElement = videoRef.current;
    if (!videoElement || scannerActive) return;
    setCameraError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access on a phone requires an HTTPS page. Open the secure site URL, or use the registration ID or a connected QR scanner below.');
      return;
    }
    setScannerActive(true);

    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (!videoElement.isConnected) {
        setScannerActive(false);
        return;
      }
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoElement,
        (result, _error, activeControls) => {
          if (!result || scanLockRef.current) return;
          scanLockRef.current = true;
          activeControls.stop();
          scannerControlsRef.current = null;
          setScannerActive(false);
          submitAttendance({ qrData: result.getText() }).finally(() => {
            scanLockRef.current = false;
          });
        }
      );
      if (!videoElement.isConnected) {
        controls.stop();
        setScannerActive(false);
        return;
      }
      scannerControlsRef.current = controls;
    } catch (error) {
      setScannerActive(false);
      const messages = {
        NotAllowedError: 'Camera permission is blocked. Allow camera access for this site in your browser settings, then try again.',
        NotFoundError: 'No camera was found on this device.',
        NotReadableError: 'The camera is in use by another app. Close it and try again.'
      };
      setCameraError(
        messages[error.name] ||
        error.message ||
        'Camera could not be started. Check camera permissions and use HTTPS.'
      );
    }
  }

  function stopScanner() {
    scannerControlsRef.current?.stop();
    scannerControlsRef.current = null;
    setScannerActive(false);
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
            <h1>Attendee dashboard</h1>
            <p>Manage registrations and record event check-ins.</p>
          </div>
          <div className="admin-summary-cards">
            <div className="admin-total">
              <Users size={17} />
              <strong>{registrationTotal}</strong>
              <span>total registrations</span>
            </div>
            <div className="admin-total attendance-total">
              <ClipboardCheck size={17} />
              <strong>{attendanceTotal}</strong>
              <span>marked attendance</span>
            </div>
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

        <nav className="admin-tabs" aria-label="Admin sections">
          <button
            type="button"
            className={activeView === 'registrations' ? 'active' : ''}
            onClick={() => setActiveView('registrations')}
          >
            <Users size={16} /> Registrations <span>{registrationTotal}</span>
          </button>
          <button
            type="button"
            className={activeView === 'attendance' ? 'active' : ''}
            onClick={() => setActiveView('attendance')}
          >
            <ClipboardCheck size={16} /> Attendance <span>{attendanceTotal}</span>
          </button>
          <button
            type="button"
            className={activeView === 'encoder' ? 'active' : ''}
            onClick={() => setActiveView('encoder')}
          >
            <ScanLine size={16} /> Check-in encoder
          </button>
        </nav>

        {activeView === 'registrations' && <section className="admin-list-panel" aria-label="Registration list">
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
            <div className="admin-registration-list-view">
              <div className="admin-table-scroll">
                <table className="admin-data-table">
                  <thead>
                    <tr>
                      <th>Registration ID</th>
                      <th>Attendee</th>
                      <th>Email</th>
                      <th>Mobile</th>
                      <th>Organisation</th>
                      <th>Registered</th>
                      <th>Status</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map(registration => (
                      <tr key={registration.registrationId}>
                        <td data-label="Registration ID" className="admin-table-id">{registration.registrationId}</td>
                        <td data-label="Attendee" className="admin-table-name">{registration.fullName}</td>
                        <td data-label="Email" className="admin-table-email">{registration.email}</td>
                        <td data-label="Mobile" className="admin-table-mobile">{registration.countryCode || '+91'} {registration.mobile}</td>
                        <td data-label="Organisation">{registration.organisation || '—'}</td>
                        <td data-label="Registered">{new Date(registration.registeredAt).toLocaleDateString()}</td>
                        <td data-label="Status" className="admin-table-statuses">
                          <StatusBadge kind="email" value={registration.emailStatus} />
                          <StatusBadge kind="qr" value={registration.qrStatus} />
                        </td>
                        <td data-label="Actions">
                          <button
                            type="button"
                            className="admin-edit-button"
                            onClick={() => startEditing(registration)}
                            aria-label={`Edit ${registration.fullName}`}
                          >
                            <Edit3 size={15} /> Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-registration-mobile-list">
                {registrations.map(registration => (
                  <article className="admin-attendee-card" key={registration.registrationId}>
                    <header className="admin-attendee-card-header">
                      <div>
                        <span>Attendee</span>
                        <h3>{registration.fullName}</h3>
                      </div>
                      <button
                        type="button"
                        className="admin-edit-button"
                        onClick={() => startEditing(registration)}
                        aria-label={`Edit ${registration.fullName}`}
                      >
                        <Edit3 size={15} /> Edit
                      </button>
                    </header>
                    <div className="admin-attendee-card-id">{registration.registrationId}</div>
                    <dl className="admin-attendee-details">
                      <div><dt>Email</dt><dd>{registration.email}</dd></div>
                      <div><dt>Mobile</dt><dd>{registration.countryCode || '+91'} {registration.mobile}</dd></div>
                      <div><dt>Organisation</dt><dd>{registration.organisation || 'Not provided'}</dd></div>
                      <div><dt>Registered</dt><dd>{new Date(registration.registeredAt).toLocaleDateString()}</dd></div>
                    </dl>
                    <footer className="admin-attendee-card-status">
                      <StatusBadge kind="email" value={registration.emailStatus} />
                      <StatusBadge kind="qr" value={registration.qrStatus} />
                    </footer>
                  </article>
                ))}
              </div>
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
        </section>}

        {activeView === 'attendance' && <section className="admin-list-panel" aria-label="Attendance list">
          <div className="admin-list-toolbar">
            <form className="admin-search-form" onSubmit={runAttendanceSearch}>
              <label className="admin-search-input">
                <Search size={18} />
                <input
                  value={attendanceSearchInput}
                  onChange={event => setAttendanceSearchInput(event.target.value)}
                  placeholder="Search attendee, email or registration ID"
                  aria-label="Search attendance"
                />
              </label>
              <button className="admin-primary-button compact" type="submit">Search</button>
            </form>
            <button
              className="admin-icon-button"
              type="button"
              title="Refresh attendance"
              aria-label="Refresh attendance"
              onClick={() => setRefreshKey(value => value + 1)}
            >
              <RefreshCw size={17} />
            </button>
          </div>
          {attendanceLoading ? (
            <div className="admin-empty"><LoaderCircle className="spin" size={23} /> Loading attendance...</div>
          ) : attendance.length === 0 ? (
            <div className="admin-empty">No attendance records match this search.</div>
          ) : (
            <div className="admin-table-scroll">
              <table className="admin-data-table attendance-table">
                <thead>
                  <tr>
                    <th>Attendee</th>
                    <th>Registration ID</th>
                    <th>Email</th>
                    <th>Organisation</th>
                    <th>Entry time</th>
                    <th>Scanned by</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map(record => (
                    <tr key={record._id}>
                      <td className="admin-table-name">{record.registration?.fullName || 'Registration unavailable'}</td>
                      <td className="admin-table-id">{record.registrationId}</td>
                      <td className="admin-table-email">{record.registration?.email || '—'}</td>
                      <td>{record.registration?.organisation || '—'}</td>
                      <td>{new Date(record.markedAt).toLocaleString()}</td>
                      <td>{record.scannedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="admin-pagination">
            <span>
              Showing {attendancePagination.total === 0 ? 0 : ((attendancePage - 1) * PAGE_SIZE) + 1}
              –{Math.min(attendancePage * PAGE_SIZE, attendancePagination.total)} of {attendancePagination.total}
            </span>
            <div>
              <button
                className="admin-secondary-button"
                type="button"
                disabled={attendancePage <= 1 || attendanceLoading}
                onClick={() => setAttendancePage(value => Math.max(1, value - 1))}
              >
                <ChevronLeft size={17} /> Previous
              </button>
              <span>Page {attendancePage} of {Math.max(attendancePagination.pages, 1)}</span>
              <button
                className="admin-secondary-button"
                type="button"
                disabled={attendancePage >= attendancePagination.pages || attendanceLoading}
                onClick={() => setAttendancePage(value => value + 1)}
              >
                Next <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>}

        {activeView === 'encoder' && <section className="admin-encoder-panel">
          <div className="admin-encoder-copy">
            <span className="admin-eyebrow">ATTENDEE CHECK-IN</span>
            <h2>Scan a UTSAV pass</h2>
            <p>Scan a pass with your camera or enter the attendee’s registration ID. A pass can only be checked in once.</p>
            <div className="admin-encoder-actions">
              {!scannerActive ? (
                <button className="admin-primary-button" type="button" onClick={startScanner} disabled={markingAttendance}>
                  <Camera size={17} /> Open camera
                </button>
              ) : (
                <button className="admin-secondary-button" type="button" onClick={stopScanner}>
                  <CameraOff size={17} /> Stop camera
                </button>
              )}
              {markingAttendance && <span className="admin-scan-progress"><LoaderCircle className="spin" size={17} /> Recording entry...</span>}
            </div>
            <p className="admin-camera-help">
              {window.isSecureContext
                ? 'Allow camera permission when your browser asks.'
                : 'Phone camera access requires HTTPS. Use the secure site URL, or check in by registration ID below.'}
            </p>
            {cameraError && <div className="admin-alert error" role="alert">{cameraError}</div>}
          </div>
          <div className={`admin-camera-frame${scannerActive ? ' active' : ''}`}>
            <video ref={videoRef} className="admin-camera-preview" autoPlay playsInline muted />
            {!scannerActive && <div className="admin-camera-placeholder"><ScanLine size={38} /><span>Camera preview appears here</span></div>}
            {scannerActive && <span className="admin-camera-hint">Point the camera at the attendee’s QR pass</span>}
          </div>
          <div className="admin-encoder-tools">
            <form
              className="admin-manual-scan"
              onSubmit={event => {
                event.preventDefault();
                submitAttendance({ qrData: scanInput.trim() });
              }}
            >
              <label htmlFor="scan-input">Use a connected QR scanner</label>
              <div>
                <input
                  id="scan-input"
                  value={scanInput}
                  onChange={event => setScanInput(event.target.value)}
                  placeholder="Scan or paste QR pass value"
                  disabled={markingAttendance}
                  required
                />
                <button className="admin-secondary-button" type="submit" disabled={markingAttendance || !scanInput.trim()}>
                  <ScanLine size={16} /> Check in
                </button>
              </div>
            </form>
            <form
              className="admin-manual-scan"
              onSubmit={event => {
                event.preventDefault();
                submitAttendance({ registrationId: registrationIdInput.trim() });
              }}
            >
              <label htmlFor="registration-id-input">Enter registration ID instead</label>
              <div>
                <input
                  id="registration-id-input"
                  value={registrationIdInput}
                  onChange={event => setRegistrationIdInput(event.target.value)}
                  placeholder="UTSAV-27-000001"
                  autoCapitalize="characters"
                  disabled={markingAttendance}
                  required
                />
                <button className="admin-secondary-button" type="submit" disabled={markingAttendance || !registrationIdInput.trim()}>
                  <ClipboardCheck size={16} /> Check in
                </button>
              </div>
            </form>
          </div>
          <p className="admin-encoder-footnote">Every check-in records the attendee, entry time, and signed-in admin: <strong>{admin.username}</strong>.</p>
        </section>}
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
                Region code
                <div className="mobile-field-row">
                  <select
                    value={editDetails.countryCode}
                    onChange={event => setEditDetails({ ...editDetails, countryCode: event.target.value })}
                    aria-label="Region code"
                  >
                    <option value="+91">+91 India</option>
                    <option value="+1">+1 US / Canada</option>
                    <option value="+44">+44 United Kingdom</option>
                    <option value="+971">+971 UAE</option>
                    <option value="+65">+65 Singapore</option>
                    <option value="+61">+61 Australia</option>
                  </select>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength="16"
                    value={editDetails.mobile}
                    onChange={event => setEditDetails({ ...editDetails, mobile: event.target.value })}
                    required
                  />
                </div>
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
