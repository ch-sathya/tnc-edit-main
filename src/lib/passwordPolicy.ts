// New credentials only. Existing accounts can still sign in with their old password.
export const passwordRules = [
  { text: 'At least 8 characters', met: (s: string) => s.length >= 8 },
  { text: 'One lowercase letter', met: (s: string) => /[a-z]/.test(s) },
  { text: 'One uppercase letter', met: (s: string) => /[A-Z]/.test(s) },
  { text: 'One number', met: (s: string) => /[0-9]/.test(s) },
];

export const passwordHint = 'Use at least 8 characters with uppercase and lowercase letters and a number.';
export const acceptsPassword = (password: string) => passwordRules.every(rule => rule.met(password));
