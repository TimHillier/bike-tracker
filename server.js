const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const DIR = __dirname;
const DATA_DIR = process.env.DATA_DIR || DIR;
const CSV_PATH = path.join(DATA_DIR, 'rides.csv');
const CHART_JS_PATH = path.join(DIR, 'node_modules', 'chart.js', 'dist', 'chart.umd.js');
const FIELDS = ['date', 'duration', 'cadence', 'watts', 'resistance', 'speed', 'kj', 'kcal'];
const NUMERIC = FIELDS.slice(2);

const SEED = [
  { date: '2026-11-29', duration: '24:56', cadence: 91, watts: 85, resistance: 32, speed: 24.1, kj: 128, kcal: 189 },
  { date: '2026-11-30', duration: '23:48', cadence: 98, watts: 95, resistance: 32, speed: 25.2, kj: 135, kcal: 201 },
];

function toCsv(rides) {
  return [FIELDS.join(','), ...rides.map(r => FIELDS.map(k => r[k]).join(','))].join('\n') + '\n';
}

function readRides() {
  if (!fs.existsSync(CSV_PATH)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(CSV_PATH, toCsv(SEED));
  }
  const [header, ...lines] = fs.readFileSync(CSV_PATH, 'utf8').trim().split(/\r?\n/);
  const cols = header.split(',');
  return lines.filter(Boolean).map(line => {
    const vals = line.split(',');
    const r = Object.fromEntries(cols.map((c, i) => [c, vals[i]]));
    for (const k of NUMERIC) r[k] = Number(r[k]);
    return r;
  });
}

function isValidRide(r) {
  return r && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && /^\d{1,3}:\d{2}$/.test(r.duration)
    && NUMERIC.every(k => Number.isFinite(r[k]));
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function handlePut(req, res) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    let rides;
    try {
      rides = JSON.parse(body);
    } catch {
      return send(res, 400, { error: 'Invalid JSON' });
    }
    if (!Array.isArray(rides) || !rides.every(isValidRide)) return send(res, 400, { error: 'Invalid rides' });
    rides.sort((a, b) => a.date.localeCompare(b.date));
    try {
      fs.writeFileSync(CSV_PATH, toCsv(rides));
    } catch (err) {
      console.error(err);
      return send(res, 500, { error: `Could not write ${CSV_PATH}` });
    }
    send(res, 200, rides);
  });
}

const server = http.createServer((req, res) => {
  try {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      return send(res, 200, fs.readFileSync(path.join(DIR, 'index.html')), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && req.url === '/vendor/chart.js') {
      return send(res, 200, fs.readFileSync(CHART_JS_PATH), 'text/javascript; charset=utf-8');
    }
    if (req.url === '/api/rides' && req.method === 'GET') return send(res, 200, readRides());
    if (req.url === '/api/rides' && req.method === 'PUT') return handlePut(req, res);
    send(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: 'Server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Bike tracker running at http://${HOST}:${PORT}`);
  console.log(`Saving rides to ${CSV_PATH}`);
});
