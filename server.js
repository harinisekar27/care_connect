const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const DATA_DIR = path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 8 * 1024 * 1024;

for (const dir of [DATA_DIR, UPLOAD_DIR]) fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(REPORTS_FILE)) fs.writeFileSync(REPORTS_FILE, '[]\n');

const readReports = () => JSON.parse(fs.readFileSync(REPORTS_FILE, 'utf8'));
const saveReports = reports => fs.writeFileSync(REPORTS_FILE, `${JSON.stringify(reports, null, 2)}\n`);
const sendJson = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY) {
        reject(Object.assign(new Error('Request is too large. Please use an image smaller than 5 MB.'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(Object.assign(new Error('Invalid JSON request.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function savePhoto(dataUrl) {
  if (!dataUrl) return null;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw Object.assign(new Error('Please upload a JPG, PNG, or WEBP image.'), { status: 400 });
  const image = Buffer.from(match[2], 'base64');
  if (image.length > 5 * 1024 * 1024) throw Object.assign(new Error('Image must be 5 MB or smaller.'), { status: 413 });
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), image, { flag: 'wx' });
  return `/uploads/${name}`;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, { ok: true, service: 'CARE CONNECT API' });

    if (url.pathname === '/api/reports' && req.method === 'GET') {
      const reports = readReports().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return sendJson(res, 200, { reports });
    }

    if (url.pathname === '/api/reports' && req.method === 'POST') {
      const body = await readBody(req);
      const category = String(body.category || '').trim();
      const location = String(body.location || '').trim();
      const details = String(body.details || '').trim();
      const urgency = body.urgency === 'Urgent' ? 'Urgent' : 'Standard';
      if (!category || !location || !details) return sendJson(res, 400, { error: 'Please provide the type of help, location, and a short description.' });
      const photo = savePhoto(body.photo);
      const report = {
        id: crypto.randomUUID(), category, location, details, urgency, photo,
        coordinates: body.coordinates && Number.isFinite(Number(body.coordinates.lat)) && Number.isFinite(Number(body.coordinates.lng))
          ? { lat: Number(body.coordinates.lat), lng: Number(body.coordinates.lng) } : null,
        status: 'Reported', createdAt: new Date().toISOString()
      };
      const reports = readReports();
      reports.push(report);
      saveReports(reports);
      return sendJson(res, 201, { report });
    }

    const statusMatch = url.pathname.match(/^\/api\/reports\/([\w-]+)\/status$/);
    if (statusMatch && req.method === 'PATCH') {
      const body = await readBody(req);
      const allowed = ['Reported', 'Verified', 'Assistance in Progress', 'Resolved'];
      if (!allowed.includes(body.status)) return sendJson(res, 400, { error: 'Choose a valid case status.' });
      const reports = readReports();
      const report = reports.find(item => item.id === statusMatch[1]);
      if (!report) return sendJson(res, 404, { error: 'Report not found.' });
      report.status = body.status;
      report.updatedAt = new Date().toISOString();
      saveReports(reports);
      return sendJson(res, 200, { report });
    }

    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'API route not found.' });

    const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(FRONTEND, `.${relative}`);
    if (!file.startsWith(FRONTEND + path.sep) && file !== path.join(FRONTEND, 'index.html')) return sendJson(res, 403, { error: 'Forbidden.' });
    const uploadMatch = url.pathname.match(/^\/uploads\/([\w.-]+)$/);
    const target = uploadMatch ? path.join(UPLOAD_DIR, uploadMatch[1]) : file;
    fs.readFile(target, (error, content) => {
      if (error) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      res.end(content);
    });
  } catch (error) {
    if (!res.headersSent) sendJson(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong on the server.' });
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`CARE CONNECT is running at http://localhost:${PORT}`));
