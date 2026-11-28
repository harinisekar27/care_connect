# CARE CONNECT

A small local demo that connects a public care request form to an NGO style case desk using a Node.js API.

## Requirements

- Node.js 18 or newer
- No npm packages or database setup required

## Run in VS Code

1. Open this project folder in VS Code.
2. Open **Terminal → New Terminal**.
3. Run `npm start` (or `node backend/server.js`).
4. Visit **http://localhost:3000** in your browser.

Keep the terminal open while using the site. Do not open `frontend/index.html` directly or use Live Server: the browser page needs to be served by the Node backend for its `/api` requests to work.

## How the connection works

- The frontend calls `GET /api/health` (available for a quick server check), `GET /api/reports`, `POST /api/reports`, and `PATCH /api/reports/:id/status`.
- Reports are persisted in `data/reports.json`.
- Optional JPG, PNG, and WEBP photos (up to 5 MB) are stored in `uploads/`.
- The case desk refreshes from the API and lets a coordinator change status to Reported, Verified, Assistance in Progress, or Resolved.

## Notes

This is a local demonstration, not a production case management system. It has no accounts or access control, so the case desk and local report data should only be used with fictional/sample information on your own computer. Do not deploy it with real people's sensitive information without adding authentication, authorization, secure storage, and an organizational response process. Location permission is optional; the reporter may enter a nearby landmark instead.
