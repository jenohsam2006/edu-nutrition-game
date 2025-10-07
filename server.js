
/**
 * edu-nutrition-game : simple Express + SQLite + Socket.IO demo
 * Features:
 * - Register / Login (JWT)
 * - One host user (is_host) can add/delete questions
 * - Questions, users, scores stored in SQLite (data.db)
 * - Simple Socket.IO presence + invites for head-to-head demo
 *
 * NOTE: For production set JWT_SECRET env var and change HOST_USERNAME/HOST_PASS.
 */
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const DB_PATH = './data.db';
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const HOST_USERNAME = process.env.HOST_USERNAME || 'host';
const HOST_PASSWORD = process.env.HOST_PASSWORD || 'hostpass';

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(DB_PATH);

// Promisified helpers
function runAsync(sql, params=[]) {
  return new Promise((res, rej) => {
    db.run(sql, params, function(err) {
      if (err) return rej(err);
      res(this);
    });
  });
}
function getAsync(sql, params=[]) {
  return new Promise((res, rej) => {
    db.get(sql, params, (err, row) => {
      if (err) return rej(err);
      res(row);
    });
  });
}
function allAsync(sql, params=[]) {
  return new Promise((res, rej) => {
    db.all(sql, params, (err, rows) => {
      if (err) return rej(err);
      res(rows);
    });
  });
}

// Initialize DB
db.serialize(async () => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    is_host INTEGER DEFAULT 0,
    xp INTEGER DEFAULT 0,
    coins INTEGER DEFAULT 0,
    streak INTEGER DEFAULT 0,
    badges TEXT DEFAULT '[]',
    friends TEXT DEFAULT '[]',
    online INTEGER DEFAULT 0
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prompt TEXT,
    choices TEXT,
    correct_index INTEGER,
    category TEXT,
    difficulty TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    score INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);
  // ensure host user exists
  try {
    const host = await getAsync('SELECT * FROM users WHERE username = ?', [HOST_USERNAME]);
    if (!host) {
      const hash = await new Promise((res, rej) => {
        bcrypt.hash(HOST_PASSWORD, 10, (err, hash) => err ? rej(err) : res(hash));
      });
      await runAsync(`INSERT INTO users (username, password, is_host, xp, coins, streak, badges, friends, online)
        VALUES (?,?,?,?,?,?,?,?,?)`, [HOST_USERNAME, hash, 1, 0, 0, 0, '[]', '[]', 0]);
      console.log('Seeded host user:', HOST_USERNAME);
    }
  } catch (e) {
    console.error('Error ensuring host user', e);
  }

  // seed sample questions if table empty
  try {
    const qcount = await getAsync('SELECT COUNT(*) as c FROM questions');
    if (qcount && qcount.c === 0) {
      const sample = [
        {
          prompt: "Which food belongs to the 'Fruits' food group?",
          choices: ["Carrot","Apple","Chicken","Bread"],
          correct_index: 1,
          category: "Food Group Frenzy",
          difficulty: "easy"
        },
        {
          prompt: "Choose the best option to make a balanced plate (protein, carbs, veg):",
          choices: ["Rice + Tofu + Salad","Ice cream","Soda + Chips","Candy bar"],
          correct_index: 0,
          category: "Balanced Plate Builder",
          difficulty: "medium"
        },
        {
          prompt: "Which action helps sustainability the most?",
          choices: ["Buying local produce","Importing exotic fruits by air","Using single-use plastic","Throwing food away"],
          correct_index: 0,
          category: "Sustainability Sprint",
          difficulty: "medium"
        }
      ];
      for (const s of sample) {
        await runAsync(`INSERT INTO questions (prompt, choices, correct_index, category, difficulty)
          VALUES (?,?,?,?,?)`, [s.prompt, JSON.stringify(s.choices), s.correct_index, s.category, s.difficulty]);
      }
      console.log('Seeded sample questions');
    }
  } catch (e) {
    console.error('Error seeding questions', e);
  }
});

// Auth helpers
function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username, is_host: user.is_host }, JWT_SECRET, { expiresIn: '7d' });
}
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Missing Authorization header' });
  const parts = auth.split(' ');
  if (parts.length !== 2) return res.status(401).json({ error: 'Bad Authorization header' });
  const token = parts[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
}
function hostMiddleware(req, res, next) {
  if (req.user && req.user.is_host) return next();
  return res.status(403).json({ error: 'Host only endpoint' });
}

// Routes
app.post('/api/auth/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username & password required' });
  try {
    const exists = await getAsync('SELECT * FROM users WHERE username = ?', [username]);
    if (exists) return res.status(400).json({ error: 'username taken' });
    const hash = await new Promise((res2, rej) => bcrypt.hash(password, 10, (e,h) => e?rej(e):res2(h)));
    await runAsync('INSERT INTO users (username, password) VALUES (?,?)', [username, hash]);
    const user = await getAsync('SELECT id, username, is_host, xp, coins, streak, badges, friends FROM users WHERE username = ?', [username]);
    res.json({ user, token: generateToken(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await getAsync('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) return res.status(400).json({ error: 'invalid credentials' });
    const match = await new Promise((res2, rej) => bcrypt.compare(password, user.password, (e,ok) => e?rej(e):res2(ok)));
    if (!match) return res.status(400).json({ error: 'invalid credentials' });
    const payloadUser = { id: user.id, username: user.username, is_host: user.is_host, xp: user.xp, coins: user.coins };
    res.json({ user: payloadUser, token: generateToken(payloadUser) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

app.get('/api/questions', async (req, res) => {
  const n = parseInt(req.query.n) || 10;
  const category = req.query.category;
  try {
    let rows;
    if (category) {
      rows = await allAsync('SELECT * FROM questions WHERE category = ? ORDER BY RANDOM() LIMIT ?', [category, n]);
    } else {
      rows = await allAsync('SELECT * FROM questions ORDER BY RANDOM() LIMIT ?', [n]);
    }
    // parse choices
    rows = rows.map(r => ({ id: r.id, prompt: r.prompt, choices: JSON.parse(r.choices), correct_index: r.correct_index, category: r.category }));
    res.json({ questions: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

// host endpoints
app.post('/api/questions', authMiddleware, hostMiddleware, async (req, res) => {
  const { prompt, choices, correct_index, category, difficulty } = req.body;
  if (!prompt || !choices || typeof correct_index === 'undefined') return res.status(400).json({ error: 'missing fields' });
  try {
    await runAsync('INSERT INTO questions (prompt, choices, correct_index, category, difficulty) VALUES (?,?,?,?,?)',
      [prompt, JSON.stringify(choices), correct_index, category || 'General', difficulty || 'easy']);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

app.delete('/api/questions/:id', authMiddleware, hostMiddleware, async (req, res) => {
  const id = req.params.id;
  try {
    await runAsync('DELETE FROM questions WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

// score
app.post('/api/score', authMiddleware, async (req, res) => {
  const { score } = req.body;
  if (typeof score === 'undefined') return res.status(400).json({ error: 'score required' });
  try {
    await runAsync('INSERT INTO scores (user_id, score) VALUES (?,?)', [req.user.id, score]);
    // update simple gamification
    await runAsync('UPDATE users SET xp = xp + ?, coins = coins + ? WHERE id = ?', [Math.floor(score/10)+10, Math.floor(score/5)+1, req.user.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

app.get('/api/leaderboard', async (req, res) => {
  try {
    // best score per user
    const rows = await allAsync(`SELECT u.username, MAX(s.score) as best_score
      FROM users u JOIN scores s ON u.id = s.user_id
      GROUP BY u.id ORDER BY best_score DESC LIMIT 50`);
    res.json({ leaderboard: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'server error' });
  }
});

// serve index for any other path (single-page friendly)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Socket.IO: presence and simple invite
const socketsByUsername = {};
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(); // allow anonymous but won't set username
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = payload;
    next();
  } catch (e) {
    // continue but without user
    next();
  }
});

io.on('connection', (socket) => {
  if (socket.user && socket.user.username) {
    socketsByUsername[socket.user.username] = socket.id;
    // set online in DB
    db.run('UPDATE users SET online = 1 WHERE username = ?', [socket.user.username]);
    io.emit('status', { username: socket.user.username, online: true });
  }

  socket.on('invite', ({ to }) => {
    const targetId = socketsByUsername[to];
    if (targetId) {
      io.to(targetId).emit('invite', { from: socket.user ? socket.user.username : 'anonymous' });
    }
  });

  socket.on('disconnect', () => {
    if (socket.user && socket.user.username) {
      delete socketsByUsername[socket.user.username];
      db.run('UPDATE users SET online = 0 WHERE username = ?', [socket.user.username]);
      io.emit('status', { username: socket.user.username, online: false });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Server listening on', PORT));
