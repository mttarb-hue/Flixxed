import { findUserIdByEmail, issueAndSendVerificationCode } from "@/lib/auth/emailVerification";
import { verifyRecaptchaToken } from "@/lib/auth/verifyRecaptcha";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return Response.json({ error: "Verification is not configured." }, { status: 500 });
  }

  const body = await request.json().catch(() => ({}));
  const captcha = await verifyRecaptchaToken(String(body.captchaToken || ""));
  if (!captcha.ok) {
    return Response.json({ error: captcha.error }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!email) {
    return Response.json({ error: "Enter your email." }, { status: 400 });
  }

  const userId = await findUserIdByEmail(admin, email);
  if (!userId) {
    return Response.json({ ok: true });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("email_verified_at")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.email_verified_at) {
    return Response.json({ ok: true, alreadyVerified: true });
  }

  const send = await issueAndSendVerificationCode(admin, userId, email, { isResend: true });
  if (!send.ok) {
    return Response.json({ error: send.error }, { status: send.status });
  }

  return Response.json({ ok: true });
}