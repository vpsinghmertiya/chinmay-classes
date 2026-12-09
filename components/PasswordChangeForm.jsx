"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function PasswordChangeForm({ email }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setError(false);
    if (newPassword.length < 8) {
      setError(true);
      setMessage("Use at least 8 characters for the new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(true);
      setMessage("The new password and confirmation do not match.");
      return;
    }
    if (currentPassword === newPassword) {
      setError(true);
      setMessage("Choose a password different from your current password.");
      return;
    }

    setBusy(true);
    const supabase = createClient();
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const accountEmail = userData?.user?.email || email;
      if (userError || !accountEmail) throw new Error("Your signed-in account could not be verified. Please sign in again.");

      // Re-authenticate with the current password before changing credentials.
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: accountEmail,
        password: currentPassword,
      });
      if (verifyError) throw new Error("Current password is incorrect.");

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password changed successfully. Use your new password next time you sign in.");
    } catch (err) {
      setError(true);
      setMessage(err?.message || "Could not change password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 520 }}>
      {message && (
        <div className={`alert ${error ? "alert--danger" : "alert--success"}`} role="status">
          {message}
        </div>
      )}
      <div className="form-group">
        <label className="form-label" htmlFor="current-password">Current password</label>
        <input id="current-password" className="form-input" type="password" autoComplete="current-password"
          value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="new-password">New password</label>
        <input id="new-password" className="form-input" type="password" autoComplete="new-password"
          minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
        <p className="form-hint">At least 8 characters. Avoid reusing a password from another website.</p>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" className="form-input" type="password" autoComplete="new-password"
          minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
      </div>
      <button className="btn btn--primary" type="submit" disabled={busy}>
        {busy ? "Updating password…" : "Change password"}
      </button>
    </form>
  );
}
