import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  ChevronRight,
  LogOut,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import type { AdminSessionStateDto } from "../../shared/admin";
import {
  mobileReadPermissions,
  mobileSections,
  type MobileSection,
} from "../../shared/mobile-admin";
import {
  api,
  demoMode,
  emulatorMode,
  onExpired,
  openDesktop,
  restoreToken,
  storeToken,
} from "./platform";
import {
  enablePush,
  listenForPush,
  stopPushRegistration,
  type Target,
} from "./notifications";
import {
  ActivityScreen,
  DetailScreen,
  ListScreen,
  sectionIcons,
} from "./screens";
import {
  ConfirmDialog,
  Field,
  Loading,
  Notice,
  titleCase,
  type Confirmation,
} from "./ui";
type AuthResult = {
  step: "AUTHENTICATED" | "MFA_VERIFICATION_REQUIRED";
  state?: AdminSessionStateDto;
  sessionToken?: string;
  challengeToken?: string;
};
function Login({
  authenticated,
}: {
  authenticated: (state: AdminSessionStateDto) => void;
}) {
  const [challenge, setChallenge] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const result = await api<AuthResult>(
        challenge ? "verify" : "login",
        challenge
          ? {
              challengeToken: challenge,
              code: String(data.get("code") ?? ""),
              useRecoveryCode: recovery,
            }
          : {
              email: demoMode
                ? "demo@example.invalid"
                : String(data.get("email") ?? "").trim(),
              password: demoMode
                ? "demo-only"
                : String(data.get("password") ?? ""),
            },
      );
      form.reset();
      if (
        result.step === "AUTHENTICATED" &&
        result.state &&
        result.sessionToken
      ) {
        await storeToken(result.sessionToken);
        authenticated(result.state);
      } else if (result.challengeToken) setChallenge(result.challengeToken);
      else throw new Error("Unexpected sign-in response. Please try again.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="login-layout">
      <div className="login-brand">
        <span className="brand-mark">
          RV<span>↗</span>
        </span>
        <span>
          RV BROTHERS<small>BUSINESS WORKSPACE</small>
        </span>
      </div>
      <section className="login-story">
        <span className="eyebrow">A LITTLE CLOSER TO YOUR BUSINESS</span>
        <h1>
          Good business.
          <br />
          <em>Always within reach.</em>
        </h1>
        <p>
          Your orders, products and conversations.
          <br />
          One considered workspace.
        </p>
        <div className="login-motif" aria-hidden="true">
          <BriefcaseBusiness size={52} strokeWidth={1} />
          <span className="motif-orbit" />
          <span className="motif-dot" />
        </div>
        <span className="login-footnote">
          RV Brothers / Administrator companion
        </span>
      </section>
      <section className="login-form-panel">
        <span className="eyebrow">
          {demoMode ? "CLIENT DEMONSTRATION" : "YOUR SECURE WORKSPACE"}
        </span>
        <h2>{challenge ? "One more step." : "Welcome back."}</h2>
        <p>
          {challenge
            ? "Verify with your authenticator or a recovery code."
            : demoMode
              ? "Explore the complete workflow with fictional sample records."
              : "Sign in with your existing administrator account."}
        </p>
        {error && <Notice>{error}</Notice>}
        <form
          onSubmit={(event) => {
            void login(event);
          }}
        >
          {!demoMode && !challenge && (
            <>
              <Field
                label="Administrator email"
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
              />
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </>
          )}
          {challenge && (
            <>
              <Field
                key={recovery ? "recovery" : "totp"}
                label={
                  recovery ? "Single-use recovery code" : "Authenticator code"
                }
                name="code"
                autoComplete="one-time-code"
                inputMode={recovery ? "text" : "numeric"}
                required
                maxLength={80}
              />
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => setRecovery((value) => !value)}
              >
                {recovery ? "Use an authenticator code" : "Use a recovery code"}
              </button>
            </>
          )}
          <button type="submit" className="button" disabled={busy}>
            {busy
              ? "Verifying…"
              : challenge
                ? "Verify & sign in"
                : demoMode
                  ? "Explore demo workspace"
                  : "Sign in"}
            <ArrowUpRight size={19} />
          </button>
          {challenge && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => {
                setChallenge("");
                setError("");
              }}
            >
              Back to sign in
            </button>
          )}
          {!demoMode && !challenge && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                void openDesktop("/forgot-password").catch((error) =>
                  setError(error.message),
                );
              }}
            >
              Forgot your password?
            </button>
          )}
        </form>
        <div className="login-security">
          <ShieldCheck size={18} />
          <span>
            {demoMode
              ? "Demo only. No real data, emails or notifications."
              : "Protected by your account permissions and MFA preference."}
          </span>
        </div>
      </section>
    </main>
  );
}
export function App() {
  const [session, setSession] = useState<AdminSessionStateDto | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState<MobileSection | "activity">("orders");
  const [detail, setDetail] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [pushStatus, setPushStatus] = useState(
    "Receive timely alerts for new orders, reviews and enquiries.",
  );
  const [online, setOnline] = useState(navigator.onLine);
  const currentSession = useRef(session);
  const pending = useRef<Target | null>(null);
  useEffect(() => {
    currentSession.current = session;
  }, [session]);
  const open = useCallback((kind: MobileSection, id: string) => {
    setSection(kind);
    setDetail(id);
    setConfirmation(null);
  }, []);
  const authenticated = useCallback(
    (next: AdminSessionStateDto) => {
      currentSession.current = next;
      setSession(next);
      setError("");
      const target = pending.current;
      pending.current = null;
      if (
        target &&
        next.admin.permissions.includes(mobileReadPermissions[target.section])
      )
        open(target.section, target.id);
      else {
        setSection(
          mobileSections.find((key) =>
            next.admin.permissions.includes(mobileReadPermissions[key]),
          ) ?? "activity",
        );
        setDetail(null);
      }
    },
    [open],
  );
  const restore = useCallback(
    async (savedToken?: string | null) => {
      try {
        const saved =
          savedToken === undefined ? await restoreToken() : savedToken;
        setChecking(true);
        setError("");
        if (saved) {
          const next = await api<AdminSessionStateDto>("session");
          if (currentSession.current?.admin.id === next.admin.id) {
            // Foreground validation must preserve a notification's record route.
            currentSession.current = next;
            setSession(next);
          } else authenticated(next);
        }
      } catch (error) {
        setSession(null);
        setError(
          error instanceof Error
            ? error.message
            : "Unable to restore your session.",
        );
      } finally {
        setChecking(false);
      }
    },
    [authenticated],
  );
  useEffect(() => {
    void restoreToken()
      .then(restore)
      .catch(() => {
        setError("Unable to read your protected session. Please retry.");
        setChecking(false);
      });
    return onExpired(() => {
      stopPushRegistration();
      currentSession.current = null;
      setSession(null);
      setDetail(null);
      setConfirmation(null);
      pending.current = null;
    });
  }, [restore]);
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void listenForPush((target) => {
      const state = currentSession.current;
      if (
        state &&
        state.admin.permissions.includes(mobileReadPermissions[target.section])
      )
        open(target.section, target.id);
      else pending.current = target;
    }, setPushStatus)
      .then((remove) => {
        if (disposed) remove();
        else cleanup = remove;
      })
      .catch(() =>
        setPushStatus(
          "Notification listeners are unavailable. Check Android configuration.",
        ),
      );
    return () => {
      disposed = true;
      cleanup?.();
      stopPushRegistration();
    };
  }, [open]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const register = async () => {
      const active = await NativeApp.addListener("appStateChange", (event) => {
        if (event.isActive && currentSession.current) void restore();
      });
      const back = await NativeApp.addListener("backButton", () => {
        if (confirmation) {
          if (document.querySelector("dialog[open]")?.getAttribute("aria-busy") !== "true") setConfirmation(null);
        }
        else if (detail) setDetail(null);
        else if (section === "activity") setSection("orders");
        else void NativeApp.minimizeApp();
      });
      if (disposed) {
        void active.remove();
        void back.remove();
      } else
        cleanups.push(() => {
          void active.remove();
          void back.remove();
        });
    };
    void register().catch(() => {});
    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [detail, section, confirmation, restore]);
  async function logout() {
    await api("logout", {});
    stopPushRegistration();
    await storeToken(null);
    currentSession.current = null;
    setSession(null);
    setDetail(null);
    pending.current = null;
    setPushStatus("Enable notifications after signing in again.");
  }
  const enable = () => {
    void enablePush(setPushStatus).catch((error) =>
      setPushStatus(error.message),
    );
  };
  const sessionId = session?.session.id;
  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    void enablePush((message) => {
      if (active) setPushStatus(message);
    }).catch((error) => {
      if (active) setPushStatus(error.message);
    });
    return () => {
      active = false;
      stopPushRegistration();
    };
  }, [sessionId]);
  const available = session
    ? mobileSections.filter((key) =>
        session.admin.permissions.includes(mobileReadPermissions[key]),
      )
    : [];
  return (
    <>
      {demoMode && (
        <div className="demo-banner">
          <span className="demo-dot" />
          DEMO WORKSPACE<span>Fictional data · no live actions</span>
        </div>
      )}
      {emulatorMode && <div className="demo-banner">LOCAL TEST BUILD<span>Connected to this computer · genuine admin access</span></div>}
      {!online && (
        <div className="offline">
          <WifiOff size={16} />
          You’re offline. Updates are not queued.
        </div>
      )}
      {checking ? (
        <main className="session-check">
          <span className="brand-mark">
            RV<span>↗</span>
          </span>
          <Loading />
        </main>
      ) : !session ? (
        <>
          {error && (
            <div className="restore-error">
              <Notice>{error}</Notice>
              <button
                className="text-button"
                onClick={() => {
                  void restore();
                }}
              >
                Retry session check
              </button>
            </div>
          )}
          <Login authenticated={authenticated} />
        </>
      ) : (
        <div className="workspace">
          <aside className="desktop-rail">
            <span className="brand-mark">
              RV<span>↗</span>
            </span>
            <span className="eyebrow">WORKSPACE</span>
            {available.map((key) => {
              const Icon = sectionIcons[key];
              return (
                <button
                  key={key}
                  className={section === key ? "active" : ""}
                  onClick={() => {
                    setSection(key);
                    setDetail(null);
                    setConfirmation(null);
                  }}
                >
                  <Icon size={21} />
                  {titleCase(key)}
                  <ChevronRight size={15} />
                </button>
              );
            })}
            <div className="rail-foot">
              <ShieldCheck size={18} />
              <span>
                Administrator access
                <br />
                <small>RV Brothers</small>
              </span>
            </div>
          </aside>
          <div className="workspace-main">
            <header className="app-header">
              <div className="header-identity">
                {detail ? (
                  <button
                    className="icon-button"
                    aria-label="Back to list"
                    onClick={() => setDetail(null)}
                  >
                    <ArrowLeft size={20} />
                  </button>
                ) : (
                  <span className="mini-mark">
                    RV<span>↗</span>
                  </span>
                )}
                <div>
                  <strong>RV Brothers</strong>
                  <small>
                    {detail ? "Record details" : "Business workspace"}
                  </small>
                </div>
              </div>
              <div className="header-actions">
                <button
                  className={`icon-button ${section === "activity" ? "active" : ""}`}
                  aria-label="Activity and notifications"
                  onClick={() => {
                    setSection("activity");
                    setDetail(null);
                    setConfirmation(null);
                  }}
                >
                  <Bell size={21} />
                </button>
                <button
                  className="avatar"
                  aria-label="Sign out"
                  onClick={() =>
                    setConfirmation({
                      title: "Sign out of your workspace?",
                      message: `Signed in as ${session.admin.email}. This session's notifications will be disabled.`,
                      action: logout,
                    })
                  }
                >
                  {session.admin.fullName?.charAt(0) || <LogOut size={18} />}
                </button>
              </div>
            </header>
            <main className="screen" key={`${section}:${detail ?? "list"}`}>
              {section === "activity" ? (
                <ActivityScreen
                  open={open}
                  pushStatus={pushStatus}
                  enable={enable}
                />
              ) : !available.includes(section) ? (
                <Notice>Your role does not have access to this section.</Notice>
              ) : detail ? (
                <DetailScreen
                  section={section}
                  id={detail}
                  session={session}
                  ask={setConfirmation}
                />
              ) : (
                <ListScreen
                  section={section}
                  open={(id) => open(section, id)}
                />
              )}
              <footer className="screen-footer">
                <span>RV BROTHERS</span>
                <span>Business, thoughtfully connected.</span>
              </footer>
            </main>
          </div>
          <nav className="bottom-nav" aria-label="Main navigation">
            {available.map((key) => {
              const Icon = sectionIcons[key];
              return (
                <button
                  key={key}
                  aria-current={section === key ? "page" : undefined}
                  className={section === key ? "active" : ""}
                  onClick={() => {
                    setSection(key);
                    setDetail(null);
                    setConfirmation(null);
                  }}
                >
                  <span className="tab-icon">
                    <Icon size={23} strokeWidth={1.7} />
                  </span>
                  <span>{titleCase(key)}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
      <ConfirmDialog
        confirmation={confirmation}
        close={() => setConfirmation(null)}
      />
    </>
  );
}
