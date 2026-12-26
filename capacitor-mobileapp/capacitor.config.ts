import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "com.rvbrothers.admin.capacitor",
  appName: "RV Brothers Workspace",
  webDir: "dist",
  loggingBehavior: "none",
  plugins: {
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
};
export default config;
