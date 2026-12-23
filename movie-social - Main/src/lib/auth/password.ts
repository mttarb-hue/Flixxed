export function validatePassword(pass: string): string | null {
  if (pass.length < 7) return "Password must be at least 7 characters";
  if (!/[A-Z]/.test(pass)) return "Password must contain at least 1 capital letter";
  if (!/[0-9]/.test(pass)) return "Password must contain at least 1 number";
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(pass)) {
    return "Password must contain at least 1 symbol";
  }
  return null;
}