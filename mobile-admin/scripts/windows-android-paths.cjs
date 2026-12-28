const fs = require("node:fs");
const path = require("node:path");
if (process.platform !== "win32") process.exit(0);
const file = path.resolve(__dirname, "../android/app/build.gradle");
if (!fs.existsSync(file)) throw new Error("Run Expo Android prebuild first.");
let source = fs.readFileSync(file, "utf8");
// A new staging location avoids retaining absolute dependency paths from the old Gradle cache.
source = source.replaceAll("../../.npm-cache/cxx", "../../.g/cxx");
source = source.replace(/-DCMAKE_OBJECT_PATH_MAX=\d+/g, "-DCMAKE_OBJECT_PATH_MAX=250");
if (!source.includes("CMAKE_OBJECT_PATH_MAX")) {
  source = source.replace("    defaultConfig {", "    defaultConfig {\n        externalNativeBuild { cmake { arguments '-DCMAKE_OBJECT_PATH_MAX=250' } }");
}
if (!source.includes("RV_WINDOWS_CMAKE_PATHS")) {
  source += "\n// RV_WINDOWS_CMAKE_PATHS: keep generated native object paths below Windows limits.\nandroid { externalNativeBuild { cmake { buildStagingDirectory rootProject.file('../../.g/cxx') } } }\n";
}
fs.writeFileSync(file, source);
console.log("Applied local Windows native path limits; no system settings changed.");
