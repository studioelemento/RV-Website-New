const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || "a2d9fcc7-79b2-4612-a15f-7be398f7032f";
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
export default {
  name: "RV Brothers Admin",
  slug: "rv-brothers-admin",
  owner: "rv-group",
  version: "1.0.0",
  scheme: "rvbrothers-admin",
  orientation: "portrait",
  userInterfaceStyle: "light",
  android: {
    package: "com.rvbrothers.admin",
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
  plugins: ["expo-secure-store", ["expo-notifications", { defaultChannel: "admin-activity", color: "#126b5e" }]],
  extra: { ...(projectId ? { eas: { projectId } } : {}) },
};
