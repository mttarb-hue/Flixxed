export async function POST(request: Request) {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    return Response.json({ ok: false, error: "CAPTCHA is not configured." }, { status: 500 });
  }

  const body = await request.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  if (!token) {
    return Response.json({ ok: false, error: "Please complete the CAPTCHA." }, { status: 400 });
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
    return Response.json({ ok: false, error: "CAPTCHA verification failed. Please try again." }, { status: 400 });
  }

  return Response.json({ ok: true });
}
