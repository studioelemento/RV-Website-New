import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { parseMobileTarget } from "../../shared/mobile-admin";
import { api, demoMode } from "./platform";
export type Target = NonNullable<ReturnType<typeof parseMobileTarget>>;
const pushConfigured = import.meta.env.VITE_PUSH_CONFIGURED === "true";
export async function listenForPush(
  open: (target: Target) => void,
  notice: (message: string) => void,
) {
  if (!Capacitor.isNativePlatform() || demoMode || !pushConfigured) return () => {};
  const listeners: PluginListenerHandle[] = [];
  listeners.push(
    await PushNotifications.addListener(
      "pushNotificationActionPerformed",
      (event) => {
        const target = parseMobileTarget(event.notification.data ?? {});
        if (target) open(target);
      },
    ),
  );
  listeners.push(
    await PushNotifications.addListener("pushNotificationReceived", () =>
      notice("New activity received. Open Activity to review it."),
    ),
  );
  return () => {
    listeners.forEach((handle) => {
      void handle.remove();
    });
  };
}
let registrationCleanup: (() => void) | undefined;
export function stopPushRegistration() {
  registrationCleanup?.();
  registrationCleanup = undefined;
}
export async function enablePush(status: (message: string) => void) {
  if (demoMode) {
    status(
      "Demonstration only. No notifications are sent or devices registered.",
    );
    return;
  }
  if (!Capacitor.isNativePlatform())
    throw new Error("Push notifications require the installed Android app.");
  if (!pushConfigured) {
    status("Push notifications are disabled in this build (Firebase not configured).");
    return;
  }
  stopPushRegistration();
  await PushNotifications.createChannel({
    id: "admin-activity",
    name: "Business activity",
    description: "New orders, reviews and enquiries",
    importance: 4,
    sound: "default",
  });
  let permission = await PushNotifications.checkPermissions();
  if (
    permission.receive === "prompt" ||
    permission.receive === "prompt-with-rationale"
  )
    permission = await PushNotifications.requestPermissions();
  if (permission.receive !== "granted")
    throw new Error(
      "Notifications are disabled. Enable them in Android app settings, then retry.",
    );
  const handles: PluginListenerHandle[] = [];
  let active = true;
  handles.push(
    await PushNotifications.addListener("registration", (registration) => {
      if (!active) return;
      void api("devices", { provider: "FCM", pushToken: registration.value })
        .then(() => {
          if (active)
            status(
              "Notifications enabled for your permitted orders, reviews and enquiries.",
            );
        })
        .catch(() => {
          if (active)
            status(
              "Device registration failed. Check backend notification setup and retry.",
            );
        });
    }),
  );
  handles.push(
    await PushNotifications.addListener("registrationError", () => {
      if (active)
        status(
          "Unable to register notifications. Check Firebase configuration and retry.",
        );
    }),
  );
  registrationCleanup = () => {
    active = false;
    handles.forEach((handle) => {
      void handle.remove();
    });
  };
  status("Registering this device…");
  await PushNotifications.register();
}
