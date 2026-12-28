import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, BackHandler, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StatusBar, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import type { AdminSessionStateDto } from "../shared/admin";
import { mobileReadPermissions, mobileSections, parseMobileTarget, type MobileSection } from "../shared/mobile-admin";
import { api, onSessionExpired, restoreToken, storeToken } from "./src/api";
import { registerNotifications } from "./src/notifications";
import { ActivityScreen, DesktopLink, DetailScreen, ListScreen } from "./src/screens";
import { Button, Card, Field, Message, ScreenMotion, colors, s } from "./src/ui";

type AuthResult = { step: "AUTHENTICATED" | "MFA_VERIFICATION_REQUIRED"; sessionToken?: string; state?: AdminSessionStateDto; challengeToken?: string };
const tabIcons = {
  orders: require("./assets/navigation/orders.png"),
  products: require("./assets/navigation/products.png"),
  reviews: require("./assets/navigation/reviews.png"),
  enquiries: require("./assets/navigation/enquiries.png"),
} satisfies Record<MobileSection, number>;
function Login({ authenticated }: { authenticated: (state: AdminSessionStateDto) => void }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [challenge, setChallenge] = useState(""); const [code, setCode] = useState(""); const [recovery, setRecovery] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit() {
    setBusy(true); setError("");
    try {
      const result = challenge ? await api<AuthResult>("verify", { challengeToken: challenge, code, useRecoveryCode: recovery }) : await api<AuthResult>("login", { email: email.trim(), password });
      setPassword("");
      if (result.step === "AUTHENTICATED" && result.sessionToken && result.state) { await storeToken(result.sessionToken); authenticated(result.state); }
      else if (result.challengeToken) { setChallenge(result.challengeToken); setCode(""); }
      else setError("Unexpected sign-in response. Please try again.");
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingTop: 56 }]}>
    <Tagline /><Text style={[s.heading, { fontSize: 38 }]}>{challenge ? "Verify it’s you." : "Business,\nwithin reach."}</Text><Text style={s.muted}>RV Brothers · Administrator app</Text>
    <Card><Text style={s.subheading}>{challenge ? "Two-factor verification" : "Welcome back"}</Text>{error && <Message>{error}</Message>}
      {!challenge ? <><Field label="Administrator email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" /><Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" /></> : <><Field label={recovery ? "Single-use recovery code" : "Authenticator code"} value={code} onChangeText={setCode} keyboardType={recovery ? "default" : "number-pad"} autoCapitalize="none" autoComplete="one-time-code" /><Button secondary disabled={busy} onPress={() => { setRecovery(value => !value); setCode(""); }}>{recovery ? "Use authenticator" : "Use a recovery code"}</Button></>}
      <Button disabled={busy || (!challenge && (!email || !password)) || (!!challenge && !code)} onPress={() => { void submit(); }}>{busy ? "Verifying…" : challenge ? "Verify and sign in" : "Sign in"}</Button>
      {challenge && <Button secondary disabled={busy} onPress={() => { setChallenge(""); setCode(""); setError(""); }}>Back to sign in</Button>}
    </Card><Text style={s.muted}>Your account’s MFA setting applies here too. Product changes other than stock quantity are handled in the desktop dashboard.</Text><DesktopLink path="/forgot-password" />
  </ScrollView></KeyboardAvoidingView>;
}
function Tagline() { return <Text style={{ color: colors.green, letterSpacing: 3, fontWeight: "800", fontSize: 12 }}>RV BROTHERS / ADMIN</Text>; }

export default function App() {
  const [state, setState] = useState<AdminSessionStateDto | null>(null); const [loading, setLoading] = useState(true); const [section, setSection] = useState<MobileSection | "activity">("orders"); const [detail, setDetail] = useState<string | null>(null); const [pushStatus, setPushStatus] = useState("Enable notifications to receive new order, review and enquiry alerts."); const [restoreError, setRestoreError] = useState("");
  const stateRef = useRef(state); stateRef.current = state;
  const pending = useRef<ReturnType<typeof parseMobileTarget>>(null);
  const open = useCallback((kind: MobileSection, id: string) => { setSection(kind); setDetail(id); }, []);
  const receive = useCallback((data: Record<string, unknown>) => { const target = parseMobileTarget(data); if (!target) return; if (stateRef.current) open(target.section, target.id); else pending.current = target; }, [open]);
  const authenticate = useCallback((next: AdminSessionStateDto) => {
    setState(next); setRestoreError("");
    if (pending.current) { open(pending.current.section, pending.current.id); pending.current = null; }
    else { setSection(mobileSections.find(key => next.admin.permissions.includes(mobileReadPermissions[key])) ?? "activity"); setDetail(null); }
  }, [open]);
  const restore = useCallback(async () => {
    setLoading(true); setRestoreError("");
    try { if (await restoreToken()) authenticate(await api<AdminSessionStateDto>("session")); }
    catch (error) { setState(null); setRestoreError(error instanceof Error ? error.message : "Unable to restore session."); }
    finally { setLoading(false); }
  }, [authenticate]);
  useEffect(() => { void restore(); return onSessionExpired(() => { setState(null); setDetail(null); setPushStatus("Sign in and enable notifications again."); }); }, [restore]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", async status => {
      if (status !== "active" || !stateRef.current) return;
      setLoading(true);
      try { setState(await api<AdminSessionStateDto>("session")); } catch { setState(null); } finally { setLoading(false); }
    }); return () => subscription.remove();
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { if (detail) { setDetail(null); return true; } if (section === "activity") { setSection("orders"); return true; } return false; }); return () => subscription.remove();
  }, [detail, section]);
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(response => { receive(response.notification.request.content.data ?? {}); });
    Notifications.getLastNotificationResponseAsync().then(response => { if (response) { receive(response.notification.request.content.data ?? {}); void Notifications.clearLastNotificationResponseAsync(); } }).catch(() => {});
    return () => subscription.remove();
  }, [receive]);
  const enableNotifications = useCallback(async () => { setPushStatus("Registering notifications…"); try { await registerNotifications(); setPushStatus("Notifications enabled for new confirmed orders, reviews and enquiries. Android notification settings still apply."); } catch (error) { setPushStatus(error instanceof Error ? error.message : "Unable to register notifications on this device."); } }, []);
  useEffect(() => { if (state?.session.id) void enableNotifications(); }, [state?.session.id, enableNotifications]);
  async function logout() {
    try { await api("logout", {}); await storeToken(null); setState(null); setDetail(null); pending.current = null; setPushStatus("Enable notifications after signing in."); }
    catch (error) { Alert.alert("Unable to sign out", error instanceof Error ? error.message : "Please try again online."); }
  }
  const available = state ? mobileSections.filter(key => state.admin.permissions.includes(mobileReadPermissions[key])) : [];
  return <SafeAreaProvider><SafeAreaView style={s.app}><StatusBar barStyle="dark-content" />
    {loading ? <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}><ActivityIndicator size="large" color={colors.green} /><Text style={s.muted}>Checking your session…</Text></View> : !state ? <>{!!restoreError && <Message>{restoreError}</Message>}<Login authenticated={authenticate} /></> : <>
      <View style={[s.row, { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }]}>{detail ? <Pressable accessibilityRole="button" onPress={() => setDetail(null)} style={{ padding: 10 }}><Text style={s.label}>‹ Back</Text></Pressable> : <Tagline />}<View style={s.row}><Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => { setSection("activity"); setDetail(null); }} style={{ padding: 10 }}><Text style={s.label}>Activity</Text></Pressable><Pressable accessibilityRole="button" onPress={() => Alert.alert("Sign out?", `Signed in as ${state.admin.email}`, [{ text: "Cancel", style: "cancel" }, { text: "Sign out", onPress: () => { void logout(); } }])} style={{ padding: 10 }}><Text style={s.muted}>Sign out</Text></Pressable></View></View>
      <ScreenMotion identity={`${section}:${detail ?? "list"}`}>
        {section === "activity" ? <ActivityScreen open={open} notificationStatus={pushStatus} enable={() => { void enableNotifications(); }} /> : !available.includes(section) ? <View style={s.content}><Message>Your role cannot access this section.</Message></View> : detail ? <DetailScreen key={`${section}:${detail}`} section={section} id={detail} state={state} /> : <ListScreen key={section} section={section} open={id => open(section, id)} />}
      </ScreenMotion>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: "#fff", paddingVertical: 8 }}>
        {available.map(key => <Pressable key={key} accessibilityRole="tab" accessibilityLabel={key.charAt(0).toUpperCase() + key.slice(1)} accessibilityState={{ selected: section === key }} onPress={() => { setSection(key); setDetail(null); }} style={{ flex: 1, alignItems: "center", paddingVertical: 10, gap: 5 }}><Image source={tabIcons[key]} accessible={false} style={{ width: 24, height: 24, tintColor: section === key ? colors.green : colors.muted }} /><Text style={{ fontSize: 11, fontWeight: "700", color: section === key ? colors.green : colors.muted }}>{key.charAt(0).toUpperCase() + key.slice(1)}</Text></Pressable>)}
      </View>
    </>}
  </SafeAreaView></SafeAreaProvider>;
}
