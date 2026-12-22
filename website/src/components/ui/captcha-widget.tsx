"use client";

import { useEffect, useRef, useState } from "react";
import type { CaptchaClientConfig } from "@/lib/review-preview";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "light" | "dark" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

type CaptchaWidgetProps = {
  config: CaptchaClientConfig;
  action: string;
  resetSignal: number;
  disabled?: boolean;
  onTokenChange: (token: string) => void;
  onStatusError: (message: string | null) => void;
  error?: string;
};

const turnstileScriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export function CaptchaWidget({
  config,
  action,
  resetSignal,
  onTokenChange,
  onStatusError,
  error,
}: CaptchaWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onTokenChange, onStatusError });

  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onTokenChange, onStatusError };
  }, [onTokenChange, onStatusError]);

  useEffect(() => {
    if (!config.configured || !config.siteKey) return;
    let cancelled = false;

    function mountWidget() {
      if (cancelled || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: config.siteKey,
        action,
        theme: "light",
        callback: (token) => {
          callbacksRef.current.onStatusError(null);
          callbacksRef.current.onTokenChange(token);
        },
        "expired-callback": () => {
          callbacksRef.current.onTokenChange("");
          callbacksRef.current.onStatusError("Security check expired. Please verify again.");
        },
        "error-callback": () => {
          callbacksRef.current.onTokenChange("");
          callbacksRef.current.onStatusError("Security check could not be completed. Please try again.");
        },
      });
    }

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.querySelector<HTMLScriptElement>(`script[src="${turnstileScriptUrl}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = turnstileScriptUrl;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      const onLoad = () => mountWidget();
      const onScriptError = () => {
        if (!cancelled) setLoadFailed(true);
      };
      script.addEventListener("load", onLoad);
      script.addEventListener("error", onScriptError);
      return () => {
        cancelled = true;
        script?.removeEventListener("load", onLoad);
        script?.removeEventListener("error", onScriptError);
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [config.configured, config.siteKey, action]);

  useEffect(() => {
    if (resetSignal === 0) return;
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetSignal]);

  if (!config.configured) {
    return (
      <div className="pdp-captcha-block" aria-live="polite">
        <p className="rv-field-error" role="alert">
          Security verification is not configured for this environment. Review submission is unavailable.
        </p>
      </div>
    );
  }

  return (
    <div className="pdp-captcha-block">
      <p className="pdp-captcha-label">Security verification</p>
      <div ref={containerRef} className="pdp-captcha-container" />
      {loadFailed && (
        <p className="rv-field-error" role="alert">
          Security verification widget failed to load. Check your connection and reload the page.
        </p>
      )}
      {error && (
        <p className="rv-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
