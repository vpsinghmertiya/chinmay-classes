import { login } from "./actions";

export default function LoginPage({ searchParams }) {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-5)' }}>
      <div className="card" style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-8)' }}>
          <img
            src="/icons/chinmay-mark.svg"
            alt="Chinmay Classes logo"
            width="88"
            height="88"
            style={{ display: "block", margin: "0 auto var(--space-4)", filter: "drop-shadow(0 5px 12px rgba(20,43,73,.16))" }}
          />
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--navy)', marginBottom: 'var(--space-1)', letterSpacing: '-0.02em' }}>CHINMAY CLASSES</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem' }}>Sign in to your teacher account</p>
        </div>

        {searchParams?.error && (
          <div className="alert alert--danger" role="alert">
            <svg className="alert-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="15" y1="9" x2="9" y2="15"/>
              <line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
            <div className="alert-content">
              <div className="alert-message">{searchParams.error}</div>
            </div>
          </div>
        )}

        <form action={login}>
          <div className="form-group">
            <label htmlFor="email" className="form-label">Email address</label>
            <input
              type="email"
              id="email"
              name="email"
              autoComplete="email"
              required
              className="form-input"
              placeholder="teacher@chinmayclasses.com"
              style={{ paddingTop: '14px', paddingBottom: '14px' }}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password" className="form-label">Password</label>
            <input
              type="password"
              id="password"
              name="password"
              autoComplete="current-password"
              required
              className="form-input"
              placeholder="••••••••"
              style={{ paddingTop: '14px', paddingBottom: '14px' }}
            />
          </div>

          <button type="submit" className="btn btn--primary btn--full btn--lg" style={{ marginTop: 'var(--space-6)' }}>
            Sign in
          </button>
        </form>

        <p className="text-muted" style={{ textAlign: 'center', marginTop: 'var(--space-6)', fontSize: '0.8125rem' }}>
          CHINMAY CLASSES — Teacher Learning Management
        </p>
      </div>
    </main>
  );
}