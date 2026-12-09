import type { UserRole } from "./api";

const ROLE_TITLES: Record<UserRole, string> = {
  admin: "Academic administrator",
  instructor: "Instructor",
  student: "Student",
};

export function titleForRole(role: UserRole | null | undefined): string {
  if (!role) {
    return "Sign in · BITS College gradebook";
  }
  return `${ROLE_TITLES[role]} · BITS College gradebook`;
}
