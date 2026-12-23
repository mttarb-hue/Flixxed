import { createHash, randomInt } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

const CODE_TTL_MS = 15 * 60 * 1000;
const MIN_RESEND_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR = 8;

export function generateVerificationCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashVerificationCode(code: string): string {
  const secret =
    process.env.EMAIL_VERIFICATION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "flixxed-dev-verification";
  return createHash("sha256").update(`${secret}:${code.trim()}`).digest("hex");
}

export async function sendVerificationEmail(to: string, code: string): Promise<boolean> {
  const mail = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(to)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      _subject: "Your Flixxed verification code",
      _template: "box",
      message: `Your Flixxed verification code is ${code}.\n\nIt expires in 15 minutes. If you did not sign up, you can ignore this email.`,
    }),
  });
  return mail.ok;
}

type CodeRow = {
  sends_in_window: number;
  window_started_at: string;
  last_sent_at: string;
};

function nextSendWindow(row: CodeRow | null): { sends: number; windowStart: Date } {
  const now = new Date();
  if (!row) {
    return { sends: 1, windowStart: now };
  }
  const windowStart = new Date(row.window_started_at);
  const hourElapsed = now.getTime() - windowStart.getTime() >= 60 * 60 * 1000;
  if (hourElapsed) {
    return { sends: 1, windowStart: now };
  }
  return { sends: row.sends_in_window + 1, windowStart };
}

export async function issueAndSendVerificationCode(
  admin: SupabaseClient,
  userId: string,
  email: string,
  options?: { isResend?: boolean }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { data: existing } = await admin
    .from("email_verification_codes")
    .select("sends_in_window, window_started_at, last_sent_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (options?.isResend && existing) {
    const sinceLast = Date.now() - new Date(existing.last_sent_at).getTime();
    if (sinceLast < MIN_RESEND_MS) {
      const waitSec = Math.ceil((MIN_RESEND_MS - sinceLast) / 1000);
      return { ok: false, status: 429, error: `Please wait ${waitSec}s before requesting another code.` };
    }
    const { sends, windowStart } = nextSendWindow(existing);
    if (sends > MAX_SENDS_PER_HOUR) {
      return {
        ok: false,
        status: 429,
        error: "Too many codes sent. Try again in about an hour.",
      };
    }
  }

  const { sends, windowStart } = nextSendWindow(options?.isResend ? existing : null);
  if (options?.isResend && sends > MAX_SENDS_PER_HOUR) {
    return {
      ok: false,
      status: 429,
      error: "Too many codes sent. Try again in about an hour.",
    };
  }

  const code = generateVerificationCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  const nowIso = new Date().toISOString();

  const { error: upsertError } = await admin.from("email_verification_codes").upsert(
    {
      user_id: userId,
      code_hash: hashVerificationCode(code),
      expires_at: expiresAt.toISOString(),
      last_sent_at: nowIso,
      sends_in_window: sends,
      window_started_at: windowStart.toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (upsertError) {
    return {
      ok: false,
      status: 500,
      error: "Verification needs supabase-updates-19.sql run in Supabase.",
    };
  }

  const sent = await sendVerificationEmail(email, code);
  if (!sent) {
    return {
      ok: false,
      status: 502,
      error: "Could not send the verification email. Try again in a minute or use Resend code.",
    };
  }

  return { ok: true };
}

export async function findUserIdByEmail(
  admin: SupabaseClient,
  email: string
): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  let page = 1;
  const perPage = 200;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data.users.length) break;
    const match = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (match) return match.id;
    if (data.users.length < perPage) break;
    page += 1;
  }
  return null;
}

export async function markEmailVerified(userId: string): Promise<void> {
  const admin = createAdminClient();
  await admin.from("profiles").update({ email_verified_at: new Date().toISOString() }).eq("id", userId);
  await admin.from("email_verification_codes").delete().eq("user_id", userId);
}

export async function verifyCodeForUser(
  admin: SupabaseClient,
  userId: string,
  code: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: row, error } = await admin
    .from("email_verification_codes")
    .select("code_hash, expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, error: "No verification code found. Request a new code." };
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "That code expired. Request a new code." };
  }
  if (row.code_hash !== hashVerificationCode(code)) {
    return { ok: false, error: "Incorrect code. Please try again." };
  }

  await markEmailVerified(userId);
  return { ok: true };
}
