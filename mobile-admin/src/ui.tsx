import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

export const colors = { ink: "#192c29", green: "#126b5e", paper: "#f2f6f3", muted: "#63736d", line: "#dce6df", lime: "#d6ef8c", red: "#a63131" };
export function Button({ children, onPress, disabled, secondary = false }: { children: ReactNode; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, disabled && { opacity: .4 }, pressed && { opacity: .8, transform: [{ scale: .98 }] }]}><Text style={[s.buttonText, secondary && { color: colors.ink }]}>{children}</Text></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={{ gap: 7 }}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} {...props} style={[s.input, props.multiline && { minHeight: 100, textAlignVertical: "top" }, props.style]} /></View>;
}
export function Card({ children }: { children: ReactNode }) { return <View style={s.card}>{children}</View>; }
export function Tag({ children }: { children: ReactNode }) { return <Text style={s.tag}>{children}</Text>; }
export function Message({ children }: { children: ReactNode }) { return <Text accessibilityLiveRegion="polite" style={s.message}>{children}</Text>; }
export function ScreenMotion({ identity, children }: { identity: string; children: ReactNode }) {
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let alive = true;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!alive || reduced) return;
      progress.setValue(0);
      animation = Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }); animation.start();
    });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", reduced => { if (reduced) { animation?.stop(); progress.setValue(1); } });
    return () => { alive = false; animation?.stop(); progress.setValue(1); listener.remove(); };
  }, [identity, progress]);
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}
export const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  heading: { fontSize: 29, fontWeight: "800", color: colors.ink, letterSpacing: -1 },
  subheading: { fontSize: 19, fontWeight: "700", color: colors.ink },
  body: { fontSize: 15, color: colors.ink, lineHeight: 23 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 20 },
  card: { backgroundColor: "#fff", borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  label: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: "#fff", color: colors.ink, padding: 14, fontSize: 16 },
  button: { backgroundColor: colors.green, borderRadius: 13, minHeight: 48, paddingHorizontal: 17, paddingVertical: 13, justifyContent: "center", alignItems: "center" },
  secondary: { backgroundColor: "#e9efea", borderWidth: 1, borderColor: colors.line },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 14, textAlign: "center" },
  tag: { color: colors.green, backgroundColor: "#e6f1e9", borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5, alignSelf: "flex-start", fontSize: 11, fontWeight: "700" },
  message: { color: colors.red, padding: 12, backgroundColor: "#fff0ea", borderRadius: 12, fontSize: 14, lineHeight: 21 },
});
