# ColorLab Printers — cPanel Node.js Configuration

Compatible with CloudLinux Node.js Selector, cPanel Application Manager, and Passenger-based Node.js hosting managers.

| Setting | Value |
|---|---|
| **Node.js Version** | **Node.js 22 LTS** recommended (minimum `>=20.0.0`; tested on `v22.24.0`) |
| **Application Mode** | `Production` (`NODE_ENV=production`) |
| **Application Root** | `colorlab-printers` (e.g., `/home/CPANEL_USERNAME/colorlab-printers`) |
| **Application URL** | `https://colorlabprinters.com` |
| **Startup File** | `dist/server.js` |
| **Production Dependencies** | Run panel NPM Install button or `npm ci --omit=dev` (11 pure-JS runtime deps) |
| **Native Addons / Bun Required** | None — standard Node.js only |

## Restart & Log Inspection
- **Restart:** Use the **Restart** button in your Node.js app manager (or `touch tmp/restart.txt` if your Passenger host uses it).
- **Logs:** Inspect application stderr/stdout logs inside your host's Node.js application manager or `~/logs/` (exact path varies by provider). Application logs redact secrets and never sit inside `dist/public/`.
- **Health Check:** `GET /api/v1/health` (process alive, `200 OK`). `GET /api/v1/ready` (`200` when MySQL schema is ready, honest `503` otherwise).
