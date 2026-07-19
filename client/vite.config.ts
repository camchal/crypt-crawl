import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Expose on the LAN so phones/other devices can join by the host's IP.
    // The server's Origin allow-list (EXTRA_ALLOWED_ORIGINS) still gates access.
    host: true,
    port: 5373,
    // Fail loudly instead of drifting to 5374 — a moved port would break the
    // Origin the server expects.
    strictPort: true,
  },
});
