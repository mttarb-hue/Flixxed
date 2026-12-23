export async function verifyRecaptchaToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    return { ok: false, error: "CAPTCHA is not configured." };
  }
  if (!token.trim()) {
    return { ok: false, error: "Please complete the CAPTCHA." };
  }

  const params = new URLSearchParams();
  params.set("secret", secret);
  params.set("response", token);

  const verifyResponse = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const result = await verifyResponse.json().catch(() => ({ success: false }));

  if (!result.success) {
    return { ok: false, error: "CAPTCHA verification failed. Please try again." };
  }
  return { ok: true };
}