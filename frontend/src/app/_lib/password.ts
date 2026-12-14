// Password rules, the same as the backend's (auth.validation.ts), so problems show before submitting.
export const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 8, label: "8+ characters" },
  { test: (v: string) => /[A-Z]/.test(v), label: "Uppercase letter" },
  { test: (v: string) => /[a-z]/.test(v), label: "Small letter" },
  { test: (v: string) => /[0-9]/.test(v), label: "Number" },
  { test: (v: string) => /[^A-Za-z0-9]/.test(v), label: "Special character" },
];

// The first rule a password breaks, as a message ("Password needs: number"), or null when it's fine.
export function passwordProblem(password: string) {
  const failed = PASSWORD_RULES.find((r) => !r.test(password));
  return failed ? `Password needs: ${failed.label.toLowerCase()}` : null;
}
