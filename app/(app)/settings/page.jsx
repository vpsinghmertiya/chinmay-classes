import { createClient } from "@/lib/supabase/server";
import PasswordChangeForm from "@/components/PasswordChangeForm";

export default async function SettingsPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <>
      <div style={{ marginBottom: "var(--space-6)" }}>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Manage your teacher account and security.</p>
      </div>

      <section className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div className="card-header">
          <h2 className="card-title">Teacher account</h2>
        </div>
        <p className="text-muted" style={{ margin: 0 }}>Signed in as <strong>{user?.email || "Teacher account"}</strong></p>
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Change password</h2>
        </div>
        <p className="text-muted">Confirm your current password, then set a new password. You do not need to create another teacher account.</p>
        <PasswordChangeForm email={user?.email || ""} />
      </section>
    </>
  );
}
