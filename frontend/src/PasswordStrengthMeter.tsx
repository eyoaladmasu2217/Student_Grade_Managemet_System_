import { assessPassword } from "./passwordStrength";

interface PasswordStrengthMeterProps {
  password: string;
}

export default function PasswordStrengthMeter({
  password,
}: PasswordStrengthMeterProps) {
  if (!password) {
    return null;
  }

  const assessment = assessPassword(password);
  const percent = `${(assessment.score / 4) * 100}%`;

  return (
    <div
      className={`password-strength password-strength--${assessment.tone}`}
      role="status"
      aria-live="polite"
    >
      <div className="password-strength__head">
        <span className="password-strength__label">
          Password strength
        </span>
        <strong>{assessment.label}</strong>
      </div>
      <div
        className="password-strength__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={assessment.score}
        aria-label="Estimated password strength"
      >
        <span style={{ width: percent }} />
      </div>
      <ul className="password-strength__checks">
        {assessment.checks.map((check) => (
          <li key={check.id} className={check.met ? "is-met" : ""}>
            <span className="password-strength__marker" aria-hidden="true" />
            <span>
              {check.met ? "Met: " : "To do: "}
              {check.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
