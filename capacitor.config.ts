import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "digital.dreamnexus.rally", // can never change once the app is on Google Play
  appName: "Dream Nexus Rally",
  webDir: "dist/android",
  backgroundColor: "#0e1b24",
  plugins: { SystemBars: { hidden: true } },
};

export default config;
