import { login } from "./actions";
export default function LoginPage({ searchParams }) {
  return (
    <main style={{ maxWidth: 420, marginTop: 60 }}>
      <div className="card">
        <h1 style={{ textAlign: "center", letterSpacing: ".08em" }}>CHINMAY CLASSES</h1>
        <p className="muted" style={{ textAlign: "center" }}>Teacher login</p>
        {searchParams?.error && <div className="err">{searchParams.error}</div>}
        <form action={login}>
          <label>Email</label><input name="email" type="email" required autoComplete="email" />
          <label>Password</label><input name="password" type="password" required autoComplete="current-password" />
          <div style={{ marginTop: 16 }}><button className="btn" style={{ width: "100%" }}>Sign in</button></div>
        </form>
      </div>
    </main>
  );
}
