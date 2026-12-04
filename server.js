const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(3).toString('hex');
const TOTAL_BLOCKS = 5;
const PENALTY_MS = 5000;
const COUNTDOWN_MS = 4000;
const MIN_FINISH_MS = 12000;
const MAX_PLAYERS = 300;
const FINISH_X = 4000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon',
};

const game = {
  phase: 'lobby', // 'lobby' | 'countdown' | 'running' | 'ended'
  round: 1,
  startAt: 0,
};

const players = new Map();
const clients = new Set();
let dirty = false;
let countdownTimer = null;
let autoEndTimer = null;

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const net of addrs) {
      if (net.family === 'IPv4' && !net.internal) {
        list.push({ name, address: net.address });
      }
    }
  }
  list.sort((a, b) => (a.name === 'en0' ? -1 : b.name === 'en0' ? 1 : 0));
  return list.map((x) => x.address);
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return 'Jogador';
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>&"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned || 'Jogador';
}

function isHost(req) {
  const key = req.headers['x-host-key'];
  if (key && key === HOST_KEY) return true;
  const addr = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return addr === '127.0.0.1' || addr === '::1';
}

function buildSnapshot() {
  const list = [];
  for (const p of players.values()) {
    list.push({
      id: p.id,
      name: p.name,
      x: p.x,
      blocks: p.blocks,
      finished: p.finished,
      time: p.time,
      wrong: p.wrong,
    });
  }
  return JSON.stringify({
    now: Date.now(),
    phase: game.phase,
    round: game.round,
    startAt: game.startAt,
    total: TOTAL_BLOCKS,
    finishX: FINISH_X,
    penaltyMs: PENALTY_MS,
    players: list,
  });
}

function broadcastNow() {
  dirty = false;
  if (clients.size === 0) return;
  const payload = `data: ${buildSnapshot()}\n\n`;
  for (const c of clients) {
    try {
      c.res.write(payload);
    } catch (_) {}
  }
}

function touch(immediate = false) {
  if (immediate) {
    broadcastNow();
  } else {
    dirty = true;
  }
}

setInterval(() => {
  if (dirty) broadcastNow();
}, 250);

setInterval(() => {
  for (const c of clients) {
    try {
      c.res.write(': ping\n\n');
    } catch (_) {}
  }
}, 15000);

function checkAutoEnd() {
  if (game.phase !== 'running') return;
  let connectedCount = 0;
  let allFinished = true;
  for (const p of players.values()) {
    if (p.conns > 0) {
      connectedCount++;
      if (!p.finished) {
        allFinished = false;
        break;
      }
    }
  }
  if (connectedCount > 0 && allFinished && !autoEndTimer) {
    const currentRound = game.round;
    autoEndTimer = setTimeout(() => {
      autoEndTimer = null;
      if (game.round === currentRound && game.phase === 'running') {
        game.phase = 'ended';
        touch(true);
      }
    }, 3000);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4096) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_) {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/events') {
    const id = parsedUrl.searchParams.get('id') || '';
    const token = parsedUrl.searchParams.get('token') || '';
    let player = null;
    if (id && token && players.has(id)) {
      const candidate = players.get(id);
      if (candidate.token === token) {
        player = candidate;
        player.conns += 1;
      }
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 1500\n\n');
    res.write(`data: ${buildSnapshot()}\n\n`);

    const client = { res, id: player ? player.id : null };
    clients.add(client);

    req.on('close', () => {
      clients.delete(client);
      if (player) {
        player.conns = Math.max(0, player.conns - 1);
        if (player.conns === 0) {
          if (game.phase === 'lobby') {
            setTimeout(() => {
              const current = players.get(player.id);
              if (current && current.conns === 0 && game.phase === 'lobby') {
                players.delete(player.id);
                touch(false);
              }
            }, 10000);
          } else {
            checkAutoEnd();
          }
        }
      }
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/info') {
    return sendJson(res, 200, { port: PORT, ips: getLocalIPs() });
  }

  if (req.method === 'POST' && pathname.startsWith('/api/')) {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, 413, { error: 'payload-too-large' });
    }

    if (pathname === '/api/join') {
      if (game.phase !== 'lobby') {
        return sendJson(res, 409, { error: 'running' });
      }
      if (players.size >= MAX_PLAYERS) {
        return sendJson(res, 409, { error: 'full' });
      }
      const id = crypto.randomBytes(4).toString('hex');
      const token = crypto.randomBytes(8).toString('hex');
      const name = sanitizeName(body.name);
      players.set(id, {
        id,
        token,
        name,
        conns: 0,
        joinedAt: Date.now(),
        x: 0,
        blocks: 0,
        finished: false,
        time: null,
        wrong: 0,
      });
      touch(false);
      return sendJson(res, 200, { id, token, name });
    }

    if (pathname === '/api/progress') {
      const p = players.get(body.id);
      if (!p || p.token !== body.token) {
        return sendJson(res, 401, { error: 'unauthorized' });
      }
      if (game.phase === 'running' && body.round === game.round && !p.finished) {
        const nextX = Math.min(FINISH_X, Math.max(0, Number(body.x) || 0));
        const nextBlocks = Math.min(TOTAL_BLOCKS, Math.max(0, Math.floor(Number(body.blocks) || 0)));
        if (nextX > p.x) p.x = nextX;
        if (nextBlocks > p.blocks) p.blocks = nextBlocks;
        touch(false);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/finish') {
      const p = players.get(body.id);
      if (!p || p.token !== body.token) {
        return sendJson(res, 401, { error: 'unauthorized' });
      }
      if (game.phase !== 'running' || body.round !== game.round || p.finished) {
        return sendJson(res, 409, { error: 'closed' });
      }
      const elapsed = Date.now() - game.startAt;
      if (elapsed < MIN_FINISH_MS) {
        return sendJson(res, 400, { error: 'too-fast' });
      }
      const wrong = Math.min(TOTAL_BLOCKS, Math.max(0, Math.floor(Number(body.wrong) || 0)));
      const finalTime = elapsed + wrong * PENALTY_MS;
      p.x = FINISH_X;
      p.blocks = TOTAL_BLOCKS;
      p.wrong = wrong;
      p.finished = true;
      p.time = finalTime;
      touch(true);
      checkAutoEnd();
      return sendJson(res, 200, { time: finalTime });
    }

    if (pathname.startsWith('/api/host/')) {
      if (!isHost(req)) {
        return sendJson(res, 403, { error: 'forbidden' });
      }

      if (pathname === '/api/host/start') {
        if (game.phase !== 'lobby' || players.size < 1) {
          return sendJson(res, 409, { error: 'invalid-state' });
        }
        clearTimeout(countdownTimer);
        clearTimeout(autoEndTimer);
        autoEndTimer = null;
        game.phase = 'countdown';
        game.startAt = Date.now() + COUNTDOWN_MS;
        const currentRound = game.round;
        countdownTimer = setTimeout(() => {
          if (game.round === currentRound && game.phase === 'countdown') {
            game.phase = 'running';
            touch(true);
          }
        }, COUNTDOWN_MS);
        touch(true);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/host/end') {
        if (game.phase === 'running' || game.phase === 'countdown') {
          clearTimeout(countdownTimer);
          clearTimeout(autoEndTimer);
          autoEndTimer = null;
          game.phase = 'ended';
          touch(true);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/host/reset') {
        clearTimeout(countdownTimer);
        clearTimeout(autoEndTimer);
        autoEndTimer = null;
        game.round += 1;
        game.phase = 'lobby';
        game.startAt = 0;
        for (const [id, p] of players.entries()) {
          if (p.conns === 0) {
            players.delete(id);
          } else {
            p.x = 0;
            p.blocks = 0;
            p.finished = false;
            p.time = null;
            p.wrong = 0;
          }
        }
        touch(true);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/host/kick') {
        if (body.id && players.has(body.id)) {
          players.delete(body.id);
          touch(true);
          checkAutoEnd();
        }
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: 'not-found' });
  }

  let relPath = pathname === '/' ? 'index.html' : pathname === '/host' ? 'host.html' : pathname.replace(/^\/+/, '');
  const fullPath = path.normalize(path.join(PUBLIC_DIR, relPath));
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Arquivo não encontrado');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPorta ${PORT} já está em uso. Tente rodar com: PORT=3001 node server.js\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log('');
  console.log('Corrida do Novo App Porto');
  console.log('-------------------------');
  console.log(`Telão (abra neste computador):  http://localhost:${PORT}/host`);
  if (ips.length === 0) {
    console.log(`Jogadores (celular, mesma rede): http://127.0.0.1:${PORT}/`);
  } else {
    for (const ip of ips) {
      console.log(`Jogadores (celular, mesma rede): http://${ip}:${PORT}/`);
    }
  }
  console.log(`Chave do telão (se abrir de outro computador): ?key=${HOST_KEY}`);
  console.log('');
});
