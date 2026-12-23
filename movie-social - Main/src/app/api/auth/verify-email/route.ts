import {
  findUserIdByEmail,
  verifyCodeForUser,
} from "@/lib/auth/emailVerification";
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
  const code = String(body.code || "").trim();

  if (!email || !/^\d{6}$/.test(code)) {
    return Response.json({ error: "Enter your email and the 6-digit code." }, { status: 400 });
  }

  const userId = await findUserIdByEmail(admin, email);
  if (!userId) {
    return Response.json({ error: "No account found for that email." }, { status: 404 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("email_verified_at")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.email_verified_at) {
    return Response.json({ ok: true, alreadyVerified: true });
  }

  const result = await verifyCodeForUser(admin, userId, code);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  return Response.json({ ok: true });
}