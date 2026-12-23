"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    grecaptcha?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: "light" | "dark";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
        }
      ) => number;
      reset: (widgetId?: number) => void;
    };
    flixxedRecaptchaOnLoad?: () => void;
  }
}

interface Props {
  onChange: (token: string) => void;
  resetKey?: number;
}

export default function RecaptchaCheckbox({ onChange, resetKey = 0 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;

    function renderWidget() {
      if (!containerRef.current || !window.grecaptcha || widgetIdRef.current !== null) return;
      widgetIdRef.current = window.grecaptcha.render(containerRef.current, {
        sitekey: siteKey,
        theme: "dark",
        callback: (token: string) => onChange(token),
        "expired-callback": () => onChange(""),
      });
    }

    if (window.grecaptcha) {
      renderWidget();
      return;
    }

    window.flixxedRecaptchaOnLoad = renderWidget;
    const existing = document.querySelector<HTMLScriptElement>("script[data-flixxed-recaptcha]");
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.google.com/recaptcha/api.js?onload=flixxedRecaptchaOnLoad&render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.flixxedRecaptcha = "true";
      document.body.appendChild(script);
    }
  }, [onChange, siteKey]);

  useEffect(() => {
    if (widgetIdRef.current !== null && window.grecaptcha) {
      window.grecaptcha.reset(widgetIdRef.current);
      onChange("");
    }
  }, [resetKey, onChange]);

  if (!siteKey) {
    return <p className="text-sm text-red-400">CAPTCHA is not configured.</p>;
  }

  return <div ref={containerRef} className="flex justify-center" />;
}
