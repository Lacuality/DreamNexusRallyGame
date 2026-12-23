// Builds the Android app: node scripts/android.mjs [release]
// Default: a test app (.apk). "release": the signed file for Google Play (.aab), and the same app to try on a phone (.apk).
import { execSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const release = process.argv[2] === "release";
if (existsSync(".env.android")) process.loadEnvFile(".env.android");
if (!process.env.VITE_SUPABASE_URL || !process.env.VITE_SUPABASE_ANON_KEY) throw new Error("No online play without .env.android. See docs/ANDROID.md");
if (release && !existsSync(join(homedir(), "Documents/Dream Nexus Rally - secret key/key.properties"))) throw new Error("The secret key folder is missing. See docs/ANDROID.md");
process.env.VITE_STATIC = "1"; // no game server behind the app

const jdks = join(homedir(), ".jdks");
const jdk = existsSync(jdks) && readdirSync(jdks).find((d) => d.startsWith("jdk-21"));
const env = { ...process.env };
if (jdk) env.JAVA_HOME = join(jdks, jdk);
env.ANDROID_HOME ??= join(homedir(), "AppData/Local/Android/Sdk");
const run = (cmd, cwd) => execSync(cmd, { stdio: "inherit", env, cwd });

run("npx vite build --outDir ../dist/android --emptyOutDir");
// never loaded by the game, and nobody knows their licence
for (const f of ["models/rally-wheel.glb", "pixel-bunny-3d.glb", "pixel-bunny.png", "textures", "geometries", "fonts"]) rmSync(join("dist/android", f), { recursive: true, force: true });
run("npx cap sync android");
run(`${process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew"} ${release ? "bundleRelease assembleRelease" : "assembleDebug"} --console=plain -q`, "android");
console.log("Done:", release ? "android/app/build/outputs/bundle/release/app-release.aab" : "android/app/build/outputs/apk/debug/app-debug.apk");
