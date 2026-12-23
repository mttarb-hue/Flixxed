"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import RecaptchaCheckbox from "@/components/RecaptchaCheckbox";
import { writeBrowserRememberMe } from "@/lib/rememberMe";
import { isAtLeastAge, maxBirthdayForMinimumAge } from "@/lib/age";
import { userHasEmailPasswordIdentity } from "@/lib/auth/identity";
import { validatePassword } from "@/lib/auth/password";
import FlixxedLogo from "@/components/FlixxedLogo";

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup" | "verify">("login");
  const [verificationCode, setVerificationCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTaken, setUsernameTaken] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [birthday, setBirthday] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const handleCaptchaChange = useCallback((token: string) => {
    setCaptchaToken(token);
  }, []);
  const router = useRouter();
  const supabase = createClient();

  // Validate + live uniqueness check
  useEffect(() => {
    if (mode !== "signup") {
      setUsernameTaken(false);
      setUsernameError("");
      return;
    }

    if (!username) {
      setUsernameError("");
      setUsernameTaken(false);
      return;
    }

    if (username.length < 3) {
      setUsernameError("Username must be at least 3 characters");
      setUsernameTaken(false);
      return;
    }
    if (username.length > 20) {
      setUsernameError("Username must be 20 characters or less");
      setUsernameTaken(false);
      return;
    }
    if (!/^[a-zA-Z0-9._]+$/.test(username)) {
      setUsernameError("Only letters, numbers, . and _ allowed");
      setUsernameTaken(false);
      return;
    }

    setUsernameError("");
    const t = setTimeout(async () => {
      setCheckingUsername(true);
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username.toLowerCase())
        .maybeSingle();
      setUsernameTaken(!!data);
      setCheckingUsername(false);
    }, 400);
    return () => clearTimeout(t);
  }, [username, mode]);

  async function verifyCaptcha() {
    if (!captchaToken) {
      setError("Please complete the CAPTCHA.");
      return false;
    }
    const res = await fetch("/api/recaptcha", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: captchaToken }),
    });
    const data = await res.json().catch(() => ({ ok: false }));
    if (!res.ok || !data.ok) {
      setError(data.error || "CAPTCHA verification failed. Please try again.");
      setCaptchaReset((value) => value + 1);
      return false;
    }
    return true;
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    if (!(await verifyCaptcha())) {
      setLoading(false);
      return;
    }
    writeBrowserRememberMe(mode === "login" ? rememberMe : true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    if (!(await verifyCaptcha())) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: verificationCode.trim(),
          captchaToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Verification failed.");
        setCaptchaReset((value) => value + 1);
        setLoading(false);
        return;
      }

      writeBrowserRememberMe(true);
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) {
        setMode("login");
        setMessage("Email verified! Log in with your password.");
        setError(null);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setLoading(true);
    setError(null);
    if (!(await verifyCaptcha())) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          captchaToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not resend code.");
      } else {
        setMessage("A new code was sent if that account still needs verification.");
      }
      setCaptchaReset((value) => value + 1);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    if (mode === "signup") {
      if (!displayName.trim()) {
        setError("Please enter your name");
        setLoading(false);
        return;
      }
      if (usernameError || usernameTaken || username.length < 3 || username.length > 20) {
        setError(usernameError || "Username is taken or invalid");
        setLoading(false);
        return;
      }
      if (!acceptedLegal) {
        setError("Please confirm you have read the Privacy Policy and Terms & Conditions");
        setLoading(false);
        return;
      }
      if (!birthday) {
        setError("Please enter your birthday");
        setLoading(false);
        return;
      }
      if (!isAtLeastAge(birthday, 13)) {
        setError("You must be at least 13 years old to use Flixxed");
        setLoading(false);
        return;
      }
      const passwordError = validatePassword(password);
      if (passwordError) {
        setError(passwordError);
        setLoading(false);
        return;
      }
    }

    if (!(await verifyCaptcha())) {
      setLoading(false);
      return;
    }

    try {
      if (mode === "signup") {
        writeBrowserRememberMe(true);
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            displayName: displayName.trim(),
            username: username.toLowerCase().trim(),
            birthday,
            captchaToken,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "Sign up failed.");
          if (data.userCreated && data.email) {
            setMode("verify");
            setEmail(String(data.email));
            setMessage("Account created, but the email could not be sent. Use Resend code below.");
          }
          setCaptchaReset((value) => value + 1);
        } else {
          setMode("verify");
          setVerificationCode("");
          setMessage(`We sent a 6-digit code to ${email.trim().toLowerCase()}. Enter it below to finish.`);
        }
      } else {
        const identifier = email.trim().replace(/^@/, "");
        let loginEmail = identifier;
        if (!identifier.includes("@")) {
          const { data: foundEmail, error: lookupError } = await supabase.rpc("email_for_login", {
            p_identifier: identifier,
          });
          if (lookupError) {
            setError("Username login needs supabase-updates-8.sql run in Supabase.");
            setLoading(false);
            return;
          }
          if (!foundEmail) {
            setError("Could not find an account with that username or email.");
            setLoading(false);
            return;
          }
          loginEmail = foundEmail;
        }
        writeBrowserRememberMe(rememberMe);
        const { data: signInData, error } = await supabase.auth.signInWithPassword({
          email: loginEmail,
          password,
        });
        if (error) {
          setError(error.message);
          setCaptchaReset((value) => value + 1);
        } else if (signInData.user) {
          const needsVerify =
            userHasEmailPasswordIdentity(signInData.user.identities) &&
            (
              await supabase
                .from("profiles")
                .select("email_verified_at")
                .eq("id", signInData.user.id)
                .maybeSingle()
            ).data?.email_verified_at == null;

          if (needsVerify) {
            await supabase.auth.signOut();
            setEmail(loginEmail);
            setMode("verify");
            setError("Verify your email with the code we sent you.");
            setCaptchaReset((value) => value + 1);
          } else {
            router.push("/");
            router.refresh();
          }
        }
      }
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (hasError: boolean) =>
    `w-full bg-[var(--bg-elevated)] border ${
      hasError ? "border-red-500 focus:border-red-500" : "border-[var(--border)] focus:border-[var(--gold)]"
    } text-[var(--text-primary)] rounded-lg py-2.5 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-[var(--gold-glow)] placeholder:text-[var(--text-muted)]`;

  return (
    <div className="relative min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md relative z-10">
        <div className="film-strip film-strip-top rounded-t-lg mb-0" />
        <div className="cinema-card rounded-none border-t-0 p-6 sm:p-8 relative overflow-hidden">
          <div className="flex justify-center mb-6">
            <FlixxedLogo variant="md" priority />
          </div>
          <div>
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold mb-2">
              {mode === "login"
                ? "Login to Flixxed"
                : mode === "signup"
                  ? "Sign up for Flixxed"
                  : "Verify your email"}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {mode === "login"
                ? "Welcome back"
                : mode === "signup"
                  ? "Create your free account"
                  : "Enter the 6-digit code we emailed you"}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">{error}</div>
          )}
          {message && (
            <div className="mb-4 p-3 rounded-lg bg-green-900/30 border border-green-700 text-green-200 text-sm">{message}</div>
          )}

          {mode !== "verify" && (
          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white text-black font-medium py-3 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-60 mb-4"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </button>
          )}

          {mode !== "verify" && (
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border)]"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[var(--bg-card)] px-3 text-[var(--text-muted)]">or</span>
            </div>
          </div>
          )}

          {mode === "verify" ? (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass(false) + " pl-4"}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Verification code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className={inputClass(false) + " pl-4 tracking-widest"}
                  placeholder="123456"
                />
              </div>
              {!password && (
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass(false) + " pl-4"}
                    placeholder="Your account password"
                  />
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Needed once to sign you in after verification.
                  </p>
                </div>
              )}
              <RecaptchaCheckbox onChange={handleCaptchaChange} resetKey={captchaReset} />
              <button type="submit" disabled={loading} className="w-full btn-gold py-3 disabled:opacity-60">
                {loading ? "Please wait..." : "Verify and continue"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleResendVerification}
                className="w-full text-sm text-gold hover:underline disabled:opacity-60"
              >
                Resend code
              </button>
            </form>
          ) : (
          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === "signup" && (
              <>
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Display name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className={inputClass(false) + " pl-4"}
                    placeholder="How others will see you"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Username</label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-[var(--text-muted)] select-none pointer-events-none z-10">
                      @
                    </span>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) =>
                        setUsername(
                          e.target.value
                            .replace(/[^a-zA-Z0-9._]/g, "")
                            .toLowerCase()
                            .slice(0, 20)
                        )
                      }
                      className={inputClass(usernameTaken || !!usernameError) + " pl-9"}
                      placeholder="username"
                      minLength={3}
                      maxLength={20}
                    />
                  </div>
                  {usernameTaken && (
                    <p className="text-red-400 text-sm mt-1">Username is taken</p>
                  )}
                  {usernameError && !usernameTaken && (
                    <p className="text-red-400 text-sm mt-1">{usernameError}</p>
                  )}
                  {checkingUsername && !usernameTaken && !usernameError && username.length >= 3 && (
                    <p className="text-[var(--text-muted)] text-sm mt-1">Checking...</p>
                  )}
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    3–20 characters · letters, numbers, . and _
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Birthday</label>
                  <input
                    type="date"
                    required
                    value={birthday}
                    max={maxBirthdayForMinimumAge(13)}
                    onChange={(e) => setBirthday(e.target.value)}
                    className={inputClass(false) + " pl-4"}
                  />
                  <p className="text-xs text-[var(--text-muted)] mt-1">You must be at least 13 to sign up.</p>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1.5">
                {mode === "login" ? "Email or username" : "Email"}
              </label>
              <input
                type={mode === "login" ? "text" : "email"}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass(false) + " pl-4"}
                placeholder={mode === "login" ? "Email or username" : "you@example.com"}
              />
            </div>
            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass(false) + " pl-4"}
                placeholder="••••••••"
              />
              {mode === "signup" && (
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  At least 7 characters, 1 capital, 1 number, 1 symbol
                </p>
              )}
            </div>
            {mode === "signup" && (
              <label className="flex items-start gap-3 text-sm text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={acceptedLegal}
                  onChange={(e) => setAcceptedLegal(e.target.checked)}
                />
                <span>
                  I have read and agree to the{" "}
                  <Link href="/privacy" target="_blank" className="text-gold">
                    Privacy Policy
                  </Link>{" "}
                  and{" "}
                  <Link href="/terms" target="_blank" className="text-gold">
                    Terms &amp; Conditions
                  </Link>
                  .
                </span>
              </label>
            )}
            {mode === "login" && (
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                Remember me
              </label>
            )}
            <RecaptchaCheckbox onChange={handleCaptchaChange} resetKey={captchaReset} />
            <button
              type="submit"
              disabled={
                loading ||
                (mode === "signup" && (usernameTaken || !!usernameError || !acceptedLegal))
              }
              className="w-full btn-gold py-3 disabled:opacity-60"
            >
              {loading ? "Please wait..." : mode === "login" ? "Login" : "Sign up"}
            </button>
          </form>
          )}

          <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
            {mode === "verify" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setMessage(null);
                    setVerificationCode("");
                  }}
                  className="text-gold hover:underline"
                >
                  Back to login
                </button>
              </>
            ) : mode === "login" ? (
              <>
                Don&apos;t have an account?{" "}
                <button
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setMessage(null);
                    setBirthday("");
                    setAcceptedLegal(false);
                  }}
                  className="text-gold hover:underline"
                >
                  Sign up
                </button>
                {" · "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("verify");
                    setError(null);
                    setMessage(null);
                  }}
                  className="text-gold hover:underline"
                >
                  Enter verification code
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setMessage(null);
                    setBirthday("");
                    setAcceptedLegal(false);
                  }}
                  className="text-gold hover:underline"
                >
                  Login
                </button>
              </>
            )}
          </p>
          </div>
        </div>
        <div className="film-strip film-strip-bottom rounded-b-lg" />
      </div>
    </div>
  );
}
