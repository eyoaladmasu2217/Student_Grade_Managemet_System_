export type PasswordTone = "risk" | "fair" | "good" | "excellent";

export interface PasswordCheck {
  id: string;
  label: string;
  met: boolean;
}

export interface PasswordAssessment {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  tone: PasswordTone;
  checks: PasswordCheck[];
}

const SIMPLE_SEQUENCES = ["0123", "1234", "2345", "3456", "4567", "5678", "6789", "abcd", "qwer"];
const COMMON_PASSWORDS = new Set([
  "password123456",
  "password12345",
  "qwerty123456",
  "letmein12345",
  "adminadmin123",
  "welcome123456",
  "iloveyou12345",
]);

export function assessPassword(password: string): PasswordAssessment {
  const lowered = password.toLowerCase();
  const checks: PasswordCheck[] = [
    { id: "length", label: "At least 12 characters", met: password.length >= 12 },
    {
      id: "case",
      label: "Upper and lowercase letters",
      met: /[a-z]/.test(password) && /[A-Z]/.test(password),
    },
    { id: "number", label: "At least one number", met: /\d/.test(password) },
    {
      id: "symbol",
      label: "At least one symbol",
      met: /[^A-Za-z0-9]/.test(password),
    },
    {
      id: "sequence",
      label: "No simple sequences or repeats",
      met:
        password.length > 0 &&
        !SIMPLE_SEQUENCES.some((sequence) => lowered.includes(sequence)) &&
        new Set(password).size >= 4,
    },
    {
      id: "common",
      label: "Not a commonly used password",
      met: password.length > 0 && !COMMON_PASSWORDS.has(lowered),
    },
  ];

  const satisfied = checks.filter((check) => check.met).length;
  const bonus = password.length >= 16 ? 1 : 0;
  let score: PasswordAssessment["score"];

  if (password.length === 0) {
    score = 0;
  } else if (password.length < 12) {
    score = 1;
  } else if (satisfied + bonus >= 6) {
    score = 4;
  } else if (satisfied + bonus >= 4) {
    score = 3;
  } else if (satisfied + bonus >= 2) {
    score = 2;
  } else {
    score = 1;
  }

  const meta: Record<PasswordAssessment["score"], { label: string; tone: PasswordTone }> = {
    0: { label: "Too short", tone: "risk" },
    1: { label: "Weak", tone: "risk" },
    2: { label: "Fair", tone: "fair" },
    3: { label: "Good", tone: "good" },
    4: { label: "Strong", tone: "excellent" },
  };

  return { score, ...meta[score], checks };
}
