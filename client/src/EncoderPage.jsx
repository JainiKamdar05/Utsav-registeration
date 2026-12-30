import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Flower2,
  LoaderCircle,
  RefreshCw,
  ScanLine,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';
import { API_URL, formatFetchError, readApiResponse } from './api.js';

const OPERATOR_STORAGE_KEY = 'utsav_encoder_operator';

function loadSavedOperator() {
  try {
    return window.localStorage.getItem(OPERATOR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export default function EncoderPage() {
  const [stats, setStats] = useState({ attendanceTotal: 0, registrationTotal: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [operator, setOperator] = useState(loadSavedOperator);
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [pendingCheckIn, setPendingCheckIn] = useState(null);
  const [marking, setMarking] = useState(false);
  const [result, setResult] = useState(null);
  const [recentScans, setRecentScans] = useState([]);
  const [registrationIdInput, setRegistrationIdInput] = useState('');
  const [qrInput, setQrInput] = useState('');

  const videoRef = useRef(null);
  const scannerControlsRef = useRef(null);
  const scanLockRef = useRef(false);
  const operatorRef = useRef(operator);

  useEffect(() => {
    operatorRef.current = operator;
    try {
      if (operator.trim()) {
        window.localStorage.setItem(OPERATOR_STORAGE_KEY, operator.trim());
      } else {
        window.localStorage.removeItem(OPERATOR_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  }, [operator]);

  const stopScanner = useCallback(() => {
    if (scannerControlsRef.current) {
      try {
        scannerControlsRef.current.stop();
      } catch {
        // Ignore stop errors if track already ended.
      }
      scannerControlsRef.current = null;
    }
    setScannerActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => () => {
    stopScanner();
  }, [stopScanner]);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/attendance/stats`, {
        cache: 'no-store'
      });
      const data = await readApiResponse(response);
      if (response.ok) {
        setStats({
          attendanceTotal: data.attendanceTotal ?? 0,
          registrationTotal: data.registrationTotal ?? 0
        });
      }
    } catch {
      // Non-blocking: stats refresh again after the next check-in.
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const lookupAttendee = useCallback(async (payload) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;
    setLookingUp(true);
    setPendingCheckIn(null);
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/api/attendance/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await readApiResponse(response);

      if (!response.ok) {
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        setResult({
          type: 'error',
          title: 'Pass not found',
          message: data.message || 'Could not find a registration for this pass.'
        });
        return;
      }

      if (data.alreadyCheckedIn) {
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
        const attendee = data.registration || {};
        const existing = data.existingAttendance || {};
        const markedAtText = existing.markedAt
          ? new Date(existing.markedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
          : '';
        setResult({
          type: 'warning',
          title: 'Already checked in',
          message: `${attendee.fullName} (${attendee.registrationId}) was already checked in${markedAtText ? ` at ${markedAtText}` : ''}${existing.scannedBy ? ` by ${existing.scannedBy}` : ''}.`,
          attendeeName: attendee.fullName,
          registrationId: attendee.registrationId,
          organisation: attendee.organisation,
          markedAt: existing.markedAt,
          scannedBy: existing.scannedBy
        });
        if (payload.registrationId) setRegistrationIdInput('');
        if (payload.qrData) setQrInput('');
        return;
      }

      if (navigator.vibrate) navigator.vibrate(50);
      setPendingCheckIn({
        payload,
        registration: data.registration
      });
    } catch (error) {
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      setResult({
        type: 'error',
        title: 'Connection error',
        message: formatFetchError(error)
      });
    } finally {
      setLookingUp(false);
      scanLockRef.current = false;
    }
  }, []);

  const confirmAttendance = useCallback(async () => {
    if (!pendingCheckIn || scanLockRef.current) return;
    const { payload } = pendingCheckIn;
    scanLockRef.current = true;
    setMarking(true);
    setResult(null);

    try {
      const scannedBy = operatorRef.current.trim() || 'mobile-encoder';
      const response = await fetch(`${API_URL}/api/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, scannedBy })
      });

      const data = await readApiResponse(response);

      if (response.ok) {
        if (navigator.vibrate) navigator.vibrate(100);
        const attendee = data.attendance?.registration || pendingCheckIn.registration || {};
        setPendingCheckIn(null);
        setResult({
          type: 'success',
          title: 'Attendance confirmed!',
          message: data.message,
          attendeeName: attendee.fullName,
          registrationId: data.attendance?.registrationId || attendee.registrationId,
          organisation: attendee.organisation,
          markedAt: data.attendance?.markedAt,
          scannedBy: data.attendance?.scannedBy
        });
        setRecentScans(prev => [
          {
            id: `${data.attendance?.registrationId}-${Date.now()}`,
            fullName: attendee.fullName || 'Attendee',
            registrationId: data.attendance?.registrationId || attendee.registrationId,
            markedAt: data.attendance?.markedAt || new Date().toISOString()
          },
          ...prev
        ].slice(0, 8));
        if (payload.registrationId) setRegistrationIdInput('');
        if (payload.qrData) setQrInput('');
        fetchStats();
        return;
      }

      if (response.status === 409) {
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
        const attendee = data.attendance?.registration || pendingCheckIn.registration || {};
        setPendingCheckIn(null);
        setResult({
          type: 'warning',
          title: 'Already checked in',
          message: data.message,
          attendeeName: attendee.fullName,
          registrationId: data.attendance?.registrationId || attendee.registrationId,
          organisation: attendee.organisation,
          markedAt: data.attendance?.markedAt,
          scannedBy: data.attendance?.scannedBy
        });
        if (payload.registrationId) setRegistrationIdInput('');
        if (payload.qrData) setQrInput('');
        return;
      }

      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      setResult({
        type: 'error',
        title: 'Check-in failed',
        message: data.message || 'Could not mark attendance. Please try again.'
      });
    } catch (error) {
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      setResult({
        type: 'error',
        title: 'Connection error',
        message: formatFetchError(error)
      });
    } finally {
      setMarking(false);
      scanLockRef.current = false;
    }
  }, [fetchStats, pendingCheckIn]);

  const startScanner = useCallback(async () => {
    const videoElement = videoRef.current;
    if (!videoElement || scannerActive || cameraStarting) return;

    setCameraError('');
    setPendingCheckIn(null);
    setResult(null);

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera scanning requires HTTPS. Make sure you opened the https:// link, or enter the registration ID below.'
      );
      return;
    }

    setCameraStarting(true);

    try {
      videoElement.muted = true;
      videoElement.setAttribute('playsinline', 'true');
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (!videoElement.isConnected) {
        setCameraStarting(false);
        return;
      }

      const reader = new BrowserQRCodeReader();
      let decoded = false;
      const onDecode = (decodeResult, _error, activeControls) => {
        if (!decodeResult || decoded || scanLockRef.current) return;
        decoded = true;
        try {
          activeControls.stop();
        } catch {
          // Ignore stop errors.
        }
        scannerControlsRef.current = null;
        setScannerActive(false);
        lookupAttendee({ qrData: decodeResult.getText() });
      };

      let controls;
      try {
        // Prefer rear camera on mobile phones.
        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
            audio: false
          },
          videoElement,
          onDecode
        );
      } catch {
        // Fallback for devices that reject ideal environment constraints.
        controls = await reader.decodeFromVideoDevice(undefined, videoElement, onDecode);
      }

      if (!videoElement.isConnected || decoded) {
        try {
          controls.stop();
        } catch {
          // Ignore stop errors.
        }
        setCameraStarting(false);
        return;
      }

      scannerControlsRef.current = controls;
      setScannerActive(true);
    } catch (error) {
      setScannerActive(false);
      const messages = {
        NotAllowedError: 'Camera permission was denied. Allow camera access in your phone browser settings and tap Open Camera again.',
        NotFoundError: 'No camera was found on this device. Use manual registration ID entry below.',
        NotReadableError: 'Camera is busy in another app. Close it and try again.',
        OverconstrainedError: 'Could not start the rear camera. Please try again or use manual entry.'
      };
      setCameraError(
        messages[error.name] ||
        error.message ||
        'Camera could not be started. Check permissions or use manual registration ID entry.'
      );
    } finally {
      setCameraStarting(false);
    }
  }, [cameraStarting, lookupAttendee, scannerActive]);

  const cancelPendingCheckIn = () => {
    setPendingCheckIn(null);
    setResult(null);
  };

  const handleManualIdSubmit = (event) => {
    event.preventDefault();
    const cleaned = registrationIdInput.trim();
    if (!cleaned || marking || lookingUp) return;
    lookupAttendee({ registrationId: cleaned });
  };

  const handleQrInputSubmit = (event) => {
    event.preventDefault();
    const cleaned = qrInput.trim();
    if (!cleaned || marking || lookingUp) return;
    lookupAttendee({ qrData: cleaned });
  };

  return (
    <main className="encoder-page">
      <div className="encoder-shell">
        <header className="encoder-topbar">
          <a href="/" className="encoder-brand">
            <span className="encoder-brand-symbol">
              <Flower2 size={21} />
            </span>
            <span>
              <strong>UTSAV’27</strong>
              <small>CHECK-IN ENCODER</small>
            </span>
          </a>
          <div className="encoder-topbar-actions">
            <button
              type="button"
              className="encoder-icon-btn"
              onClick={fetchStats}
              aria-label="Refresh attendance count"
              title="Refresh count"
            >
              <RefreshCw size={16} className={statsLoading ? 'spin' : ''} />
            </button>
            <a href="/" className="encoder-home-link">
              <ArrowLeft size={15} /> Home
            </a>
          </div>
        </header>

        <section className="encoder-stats-row" aria-label="Live attendance totals">
          <div className="encoder-stat-card accent">
            <ClipboardCheck size={18} />
            <div>
              <strong>{stats.attendanceTotal}</strong>
              <span>Checked in</span>
            </div>
          </div>
          <div className="encoder-stat-card">
            <Users size={18} />
            <div>
              <strong>{stats.registrationTotal}</strong>
              <span>Registered</span>
            </div>
          </div>
        </section>

        <section className="encoder-card" aria-label="QR pass scanner">
          <div className="encoder-card-head">
            <span className="admin-eyebrow">ATTENDEE CHECK-IN</span>
            <h1>Scan QR Pass</h1>
            <p>Point your phone camera at an attendee’s QR code. Each pass can only be checked in once.</p>
          </div>

          <div className={`encoder-camera-frame${scannerActive ? ' active' : ''}`}>
            <video
              ref={videoRef}
              className="encoder-camera-video"
              autoPlay
              playsInline
              muted
            />
            {scannerActive && (
              <>
                <div className="encoder-scan-reticle" aria-hidden="true" />
                <span className="encoder-camera-hint">Align the QR code inside the frame</span>
              </>
            )}
            {!scannerActive && (
              <div className="encoder-camera-placeholder">
                {cameraStarting ? (
                  <>
                    <LoaderCircle className="spin" size={34} />
                    <span>Starting camera...</span>
                  </>
                ) : (
                  <>
                    <ScanLine size={42} />
                    <span>Tap “Open Camera” to scan a pass</span>
                  </>
                )}
              </div>
            )}
          </div>

          {cameraError && (
            <div className="encoder-result error" role="alert">
              <XCircle size={20} />
              <div>
                <strong>Camera unavailable</strong>
                <p>{cameraError}</p>
              </div>
            </div>
          )}

          <div className="encoder-camera-controls">
            {!scannerActive ? (
              <button
                type="button"
                className="encoder-primary-btn"
                onClick={startScanner}
                disabled={cameraStarting || marking || lookingUp}
              >
                {cameraStarting ? (
                  <>
                    <LoaderCircle className="spin" size={19} /> Starting camera...
                  </>
                ) : (
                  <>
                    <Camera size={19} /> Open Camera
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                className="encoder-stop-btn"
                onClick={stopScanner}
              >
                <CameraOff size={19} /> Stop Camera
              </button>
            )}
          </div>

          {(lookingUp || marking) && (
            <div className="encoder-marking" role="status">
              <LoaderCircle className="spin" size={18} />
              {lookingUp ? 'Verifying QR pass...' : 'Confirming attendance...'}
            </div>
          )}

          {pendingCheckIn && (
            <div className="encoder-result pending" role="region" aria-label="Confirm attendee attendance">
              <CheckCircle2 size={24} />
              <div className="encoder-result-body">
                <strong>QR pass verified — confirm check-in</strong>
                <div className="encoder-attendee-name">{pendingCheckIn.registration.fullName}</div>
                <div className="encoder-attendee-id">{pendingCheckIn.registration.registrationId}</div>
                {pendingCheckIn.registration.organisation && (
                  <div className="encoder-attendee-meta">{pendingCheckIn.registration.organisation}</div>
                )}
                <p>Tap below to mark this attendee’s attendance in the database.</p>
                <div className="encoder-confirm-actions">
                  <button
                    type="button"
                    className="encoder-confirm-btn"
                    onClick={confirmAttendance}
                    disabled={marking}
                  >
                    {marking ? (
                      <>
                        <LoaderCircle className="spin" size={18} /> Confirming...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={18} /> Confirm attendance
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="encoder-cancel-btn"
                    onClick={cancelPendingCheckIn}
                    disabled={marking}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {result && (
            <div className={`encoder-result ${result.type}`} role="status">
              {result.type === 'success' && <CheckCircle2 size={24} />}
              {result.type === 'warning' && <AlertTriangle size={24} />}
              {result.type === 'error' && <XCircle size={24} />}
              <div className="encoder-result-body">
                <strong>{result.title}</strong>
                {result.attendeeName && (
                  <div className="encoder-attendee-name">{result.attendeeName}</div>
                )}
                {result.registrationId && (
                  <div className="encoder-attendee-id">{result.registrationId}</div>
                )}
                {result.organisation && (
                  <div className="encoder-attendee-meta">{result.organisation}</div>
                )}
                <p>{result.message}</p>
                {!scannerActive && (
                  <button
                    type="button"
                    className="encoder-scan-next-btn"
                    onClick={startScanner}
                    disabled={cameraStarting || marking}
                  >
                    <Camera size={16} /> Scan next pass
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="encoder-card encoder-manual-card" aria-label="Manual check-in">
          <div className="encoder-operator-field">
            <label htmlFor="encoder-operator">
              <UserCheck size={15} /> Gate / volunteer name <span>(optional)</span>
            </label>
            <input
              id="encoder-operator"
              type="text"
              maxLength="60"
              placeholder="e.g. Gate 1 or your name"
              value={operator}
              onChange={(event) => setOperator(event.target.value)}
            />
          </div>

          <form className="encoder-manual-form" onSubmit={handleManualIdSubmit}>
            <label htmlFor="encoder-reg-id">Check in by registration ID</label>
            <div className="encoder-input-row">
              <input
                id="encoder-reg-id"
                type="text"
                placeholder="UTSAV-27-000001"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={registrationIdInput}
                onChange={(event) => setRegistrationIdInput(event.target.value)}
                disabled={marking || lookingUp}
                required
              />
              <button
                type="submit"
                className="encoder-secondary-btn"
                disabled={marking || lookingUp || !registrationIdInput.trim()}
              >
                Look up
              </button>
            </div>
          </form>

          <form className="encoder-manual-form" onSubmit={handleQrInputSubmit}>
            <label htmlFor="encoder-qr-value">Paste QR link or use USB scanner</label>
            <div className="encoder-input-row">
              <input
                id="encoder-qr-value"
                type="text"
                placeholder="Paste QR pass URL or token"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={qrInput}
                onChange={(event) => setQrInput(event.target.value)}
                disabled={marking || lookingUp}
                required
              />
              <button
                type="submit"
                className="encoder-secondary-btn"
                disabled={marking || lookingUp || !qrInput.trim()}
              >
                Look up
              </button>
            </div>
          </form>
        </section>

        {recentScans.length > 0 && (
          <section className="encoder-card encoder-recent-card" aria-label="Recent check-ins">
            <h2>Recent check-ins (this device)</h2>
            <ul>
              {recentScans.map((scan) => (
                <li key={scan.id}>
                  <div>
                    <strong>{scan.fullName}</strong>
                    <span>{scan.registrationId}</span>
                  </div>
                  <time>{new Date(scan.markedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
