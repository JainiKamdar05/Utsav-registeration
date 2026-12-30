
import { useState } from 'react';
import AdminPanel from './AdminPanel.jsx';
import EncoderPage from './EncoderPage.jsx';
import { API_URL, formatFetchError, readApiResponse } from './api.js';
import { normalizeMobile } from './mobile.js';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Flower2,
  LoaderCircle,
  MapPin,
  Music2,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  Globe2,
  Mail
} from 'lucide-react';

const initialForm = {
  fullName: '',
  email: '',
  countryCode: '+91',
  mobile: '',
  organisation: ''
};

const COUNTRY_CODES = [
  { code: '+91', name: 'India' },
  { code: '+1', name: 'US / Canada' },
  { code: '+44', name: 'United Kingdom' },
  { code: '+971', name: 'UAE' },
  { code: '+65', name: 'Singapore' },
  { code: '+61', name: 'Australia' }
];

function FestivalDecor() {
  return (
    <>
      <div className="decor decor-left">✺</div>
      <div className="decor decor-right">✺</div>
      <div className="decor decor-bottom-left">✧</div>
      <div className="decor decor-bottom-right">✺</div>
      <div className="floating-flower flower-one">✿</div>
      <div className="floating-flower flower-two">✿</div>
      <div className="floating-flower flower-three">✿</div>
    </>
  );
}


function RegistrationPage() {
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState(null);

  const update = (event) => {
    setForm(old => ({
      ...old,
      [event.target.name]: event.target.value
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;

    const mobile = normalizeMobile(form.mobile, form.countryCode);
    if (!mobile) {
      setStatus({
        type: 'error',
        message: 'Please enter a valid mobile number for the selected region.'
      });
      return;
    }

    setBusy(true);
    setStatus({ type: '', message: '' });
    setTicket(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);

    try {
      const response = await fetch(`${API_URL}/api/registrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, mobile }),
        signal: controller.signal
      });

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(data.message || 'Registration could not be completed.');
      }

      setTicket(data.registration);
      setStatus({
        type: 'success',
        message: data.message || 'You are registered! Check your inbox for your QR pass.'
      });

      setForm(initialForm);
    } catch (error) {
      setStatus({
        type: 'error',
        message: controller.signal.aborted
          ? 'Registration is taking longer than expected. It may have been saved; please check your email before trying again.'
          : formatFetchError(error)
      });
    } finally {
      window.clearTimeout(timeoutId);
      setBusy(false);
    }
  };

  return (
    <main className="utsav-page">
      <FestivalDecor />

      <header className="utsav-header">
        <a href="/" className="utsav-brand">
          <span className="brand-symbol">
            <Flower2 size={27} />
          </span>
          <span>
            <strong>UTSAV<span>’27</span></strong>
            <small>FESTIVAL OF CULTURES</small>
          </span>
        </a>

        <div className="header-actions">
          <a href="/qr" className="header-qr-link" aria-label="Open registration QR" title="Registration QR">
            <QrCode size={17} />
            Registration QR
          </a>
          <a href="/admin" className="header-admin-link" aria-label="Open admin panel" title="Admin panel">
            <ShieldCheck size={17} />
            Admin panel
          </a>
        </div>
      </header>

      <section className="registration-stage">
        <div className="registration-card registration-card-single">

          <div className="single-card-decoration">
            <span>✿</span>
            <span>✺</span>
            <span>✿</span>
          </div>

          <div className="single-card-heading">
            <span className="form-kicker">
              ✦ UTSAV’27 • FESTIVAL OF CULTURES ✦
            </span>

            <h1>Join the <span>Celebration!</span></h1>

            <p>
              Register now and be part of two unforgettable days
              of culture, music, food and traditions.
            </p>

            <div className="single-card-date">
              <CalendarDays size={17} />
              18–19 FEBRUARY 2027
              <span>•</span>
              MUMBAI, INDIA
            </div>
          </div>

          <div className="single-card-divider">
            <span>✺</span>
            <div />
            <span>✺</span>
          </div>

          <form onSubmit={submit} aria-busy={busy}>
            <div className="single-registration-fields">

              <div className="field-group">
                <label htmlFor="fullName">Full name <span>*</span></label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  value={form.fullName}
                  onChange={update}
                  disabled={busy}
                  maxLength="80"
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="email">Email address <span>*</span></label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Enter your email address"
                  value={form.email}
                  onChange={update}
                  disabled={busy}
                  maxLength="254"
                  required
                />
              </div>

                      <div className="field-group">
                        <label htmlFor="countryCode">Region code <span>*</span></label>
                        <div className="mobile-field-row">
                          <select
                            id="countryCode"
                            name="countryCode"
                            value={form.countryCode}
                            onChange={update}
                            disabled={busy}
                            aria-label="Region code"
                          >
                            {COUNTRY_CODES.map(({ code, name }) => (
                              <option key={code} value={code}>{code} {name}</option>
                            ))}
                          </select>
                          <input
                            id="mobile"
                            name="mobile"
                            type="tel"
                            inputMode="tel"
                            maxLength="16"
                            placeholder="Mobile number"
                            value={form.mobile}
                            onChange={update}
                            disabled={busy}
                            required
                          />
                        </div>
              </div>

              <div className="field-group">
                <label htmlFor="organisation">
                  Company / organisation
                  <span className="optional-label">OPTIONAL</span>
                </label>
                <input
                  id="organisation"
                  name="organisation"
                  type="text"
                  placeholder="Enter your organisation"
                  value={form.organisation}
                  onChange={update}
                  disabled={busy}
                  maxLength="120"
                />
              </div>

            </div>

            {status.message && (
              <div className={`registration-message ${status.type}`}>
                {status.type === 'success'
                  ? <CheckCircle2 size={19} />
                  : <Sparkles size={19} />}
                <span>{status.message}</span>
              </div>
            )}

            {ticket && (
              <div className="ticket-details">
                <Ticket size={19} />
                <div>
                  <strong>Your registration ID</strong>
                  <span>{ticket.registrationId}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="register-button"
              disabled={busy}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={19} />
                  Registering...
                </>
              ) : (
                <>
                  Complete registration
                  <ArrowUpRight size={20} />
                </>
              )}
            </button>

            <div className="privacy-note">
              <Mail size={16} />
              Your unique QR pass will be sent to your email.
            </div>
          </form>

          <div className="single-card-bottom">
            ✺ &nbsp; CELEBRATE DIVERSITY &nbsp; ✺
          </div>
        </div>
      </section>

      <footer className="utsav-footer">
        <div><Music2 size={17} /> LIVE MUSIC</div>
        <div><Sparkles size={17} /> ART & CULTURE</div>
        <div><Globe2 size={17} /> FOOD & TRADITIONS</div>
        <div><MapPin size={17} /> MUMBAI, INDIA</div>
      </footer>
    </main>
  );
}


function QrPage() {
  const [qrLoadError, setQrLoadError] = useState(false);

  return (
    <main className="public-qr-page">
      <div className="public-qr-card">
        <div className="qr-flower">✿</div>
        <span className="form-kicker">UTSAV’27 • FESTIVAL OF CULTURES</span>
        <h1>Scan. Register.<br /><span>Celebrate!</span></h1>
        <p>Scan this QR code to register for UTSAV’27.</p>

        <div className="public-qr-frame">
          {qrLoadError ? (
            <p role="alert">The registration QR code could not be loaded. Please refresh the page.</p>
          ) : (
            <img
              src={`${API_URL}/api/public/registration-qr?origin=${encodeURIComponent(window.location.origin)}`}
              alt="UTSAV Registration QR Code"
              onError={() => setQrLoadError(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block'
              }}
            />
          )}
        </div>

        <div className="qr-date">
          <CalendarDays size={17} />
          18–19 FEBRUARY 2027
        </div>

        <a href="/" className="qr-register-link">
          Open registration page <ArrowUpRight size={18} />
        </a>
      </div>
    </main>
  );
}

export default function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';

  if (pathname === '/admin') {
    return <AdminPanel />;
  }

  if (pathname === '/encoder') {
    return <EncoderPage />;
  }

  if (pathname === '/qr') {
    return <QrPage />;
  }

  return <RegistrationPage />;
}
