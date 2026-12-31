import { isAtLeastAge, normalizeBirthdayInput } from "@/lib/age";
import { issueAndSendVerificationCode } from "@/lib/auth/emailVerification";
import { validatePassword } from "@/lib/auth/password";
import { verifyRecaptchaToken } from "@/lib/auth/verifyRecaptcha";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return Response.json(
      { error: "Signup is not configured. Add SUPABASE_SERVICE_ROLE_KEY to .env.local (server only)." },
      { status: 500 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const captcha = await verifyRecaptchaToken(String(body.captchaToken || ""));
  if (!captcha.ok) {
    return Response.json({ error: captcha.error }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const displayName = String(body.displayName || "").trim();
  const username = String(body.username || "").trim().toLowerCase();
  const birthdayRaw = String(body.birthday || "").trim();
  const birthday = normalizeBirthdayInput(birthdayRaw);

  if (!email || !password || !displayName || !username || !birthdayRaw) {
    return Response.json({ error: "Missing required fields." }, { status: 400 });
  }
  if (!birthday) {
    return Response.json({ error: "Enter a valid birthday in the format dd/mm/yyyy." }, { status: 400 });
  }
  if (username.length < 3 || username.length > 20 || !/^[a-z0-9._]+$/.test(username)) {
    return Response.json({ error: "Invalid username." }, { status: 400 });
  }
  if (!isAtLeastAge(birthday, 13)) {
    return Response.json({ error: "You must be at least 13 years old to use Flixxed." }, { status: 400 });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return Response.json({ error: passwordError }, { status: 400 });
  }

  const { data: taken } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) {
    return Response.json({ error: "Username is taken." }, { status: 400 });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: displayName,
      username,
    },
  });

  if (createError || !created.user) {
    const msg = createError?.message || "Could not create account.";
    return Response.json({ error: msg }, { status: 400 });
  }

  const userId = created.user.id;

  const { error: profileError } = await admin.from("profiles").upsert({
    id: userId,
    username,
    display_name: displayName,
    birthday,
    email_verified_at: null,
  });

  if (profileError?.message?.includes("birthday")) {
    await admin.from("profiles").upsert({
      id: userId,
      username,
      display_name: displayName,
      email_verified_at: null,
    });
  } else if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return Response.json({ error: profileError.message }, { status: 400 });
  }

  const send = await issueAndSendVerificationCode(admin, userId, email);
  if (!send.ok) {
    return Response.json(
      {
        error: send.error,
        userCreated: true,
        email,
      },
      { status: send.status }
    );
  }

  return Response.json({ ok: true, email });
}