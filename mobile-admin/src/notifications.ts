import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { api } from "./api";

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

export async function registerNotifications() {
  await Notifications.setNotificationChannelAsync("admin-activity", { name: "Orders, reviews and enquiries", importance: Notifications.AndroidImportance.HIGH });
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId || !/^[0-9a-f-]{36}$/i.test(projectId)) throw new Error("Push notifications need an EAS project and Firebase configuration in this build.");
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== "granted") permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Notifications are disabled. You can enable them in Android app settings.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api("devices", { pushToken: token });
}
