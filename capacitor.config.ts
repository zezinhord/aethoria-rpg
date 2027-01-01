import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.aethoria.rpg",
  appName: "Aethoria",
  webDir: "dist",
  bundledWebRuntime: false,
  plugins: {
    // Cloud AI providers must use the WebView's normal fetch transport.
    // Open Historia reserves Capacitor's native HTTP transport for LAN models.
    // Keep the plugin available for explicit native requests, but do not patch
    // global fetch: that changes the route used by Gemini/OpenAI-compatible APIs.
    CapacitorHttp: {
      enabled: false
    }
  }
};

export default config;
