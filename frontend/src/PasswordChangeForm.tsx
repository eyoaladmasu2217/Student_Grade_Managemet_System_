import { FormEvent, useState } from "react";
import { apiRequest, jsonBody } from "./api";
import PasswordInput from "./PasswordInput";
import PasswordStrengthMeter from "./PasswordStrengthMeter";

interface PasswordChangeFormProps {
  onComplete: () => void;
  onCancel: () => void;
}

export default function PasswordChangeForm({
  onComplete,
  onCancel,
}: PasswordChangeFormProps) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const mismatch =
    confirmation.length > 0 && newPassword !== confirmation;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("current_password") ?? "");
    if (newPassword !== confirmation) {
      setError("New password and confirmation do not match.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await apiRequest("/api/auth/change-password", {
        method: "POST",
        body: jsonBody({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      onComplete();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update the password.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel password-panel" aria-labelledby="password-title">
      <div className="panel-title-row">
        <h2 id="password-title">Change password</h2>
        <button
          className="text-button"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
      <form className="password-form" onSubmit={submit}>
        <label>
          Current password
          <PasswordInput name="current_password" autoComplete="current-password" required />
        </label>
        <label>
          New password
          <PasswordInput
            name="new_password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
          <span className="field-hint">Use at least 12 characters.</span>
        </label>
        <label>
          Confirm new password
          <PasswordInput
            name="confirmation"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            required
          />
        </label>
        <PasswordStrengthMeter password={newPassword} />
        {mismatch && (
          <p className="field-hint password-mismatch" role="status">
            New password and confirmation do not match.
          </p>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="button-row">
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Updating..." : "Update password"}
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
