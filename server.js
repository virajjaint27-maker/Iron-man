const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;
const DB_DIR = path.join(__dirname, 'database');
const SCORES_FILE = path.join(DB_DIR, 'scores.json');
const STATS_FILE = path.join(DB_DIR, 'stats.json');

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));
// Also serve root directory so /iron_man%20(1).glb and /iron_man.glb can be loaded directly
app.use(express.static(__dirname));

// Helper: load scores
function loadScores() {
  try {
    if (!fs.existsSync(SCORES_FILE)) return [];
    const data = fs.readFileSync(SCORES_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading scores.json:', err);
    return [];
  }
}

// Helper: save scores
function saveScores(scores) {
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing scores.json:', err);
  }
}

// Helper: load stats
function loadStats() {
  try {
    if (!fs.existsSync(STATS_FILE)) {
      return {
        globalStats: {
          totalGamesPlayed: 0,
          totalAsteroidsDestroyed: 0,
          totalDistanceFlown: 0,
          totalStarkCellsCollected: 0,
          highestComboRecord: 0,
          highestScoreRecord: 0
        },
        achievements: []
      };
    }
    const data = fs.readFileSync(STATS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading stats.json:', err);
    return { globalStats: {}, achievements: [] };
  }
}

// Helper: save stats
function saveStats(statsObj) {
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(STATS_FILE, JSON.stringify(statsObj, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing stats.json:', err);
  }
}

// API Routes
app.get('/api/leaderboard', (req, res) => {
  const scores = loadScores();
  const sorted = scores.sort((a, b) => b.score - a.score).slice(0, 50);
  res.json({ success: true, scores: sorted });
});

app.post('/api/leaderboard', (req, res) => {
  const { name, score, distance, asteroidsDestroyed, combo, mode } = req.body;
  if (typeof score !== 'number' || score < 0) {
    return res.status(400).json({ success: false, error: 'Invalid score value' });
  }

  const cleanName = (name && name.trim().length > 0) ? name.trim().slice(0, 32) : 'Stark Pilot';
  const newEntry = {
    id: `pilot-${Date.now()}-${Math.floor(Math.random()*1000)}`,
    name: cleanName,
    score: Math.round(score),
    distance: Math.round(distance || 0),
    asteroidsDestroyed: Math.round(asteroidsDestroyed || 0),
    combo: Math.round(combo || 0),
    mode: mode || 'Endless Space',
    date: new Date().toISOString()
  };

  const scores = loadScores();
  scores.push(newEntry);
  scores.sort((a, b) => b.score - a.score);
  const topScores = scores.slice(0, 100); // keep top 100
  saveScores(topScores);

  // Update stats
  const statsObj = loadStats();
  if (statsObj && statsObj.globalStats) {
    statsObj.globalStats.totalGamesPlayed = (statsObj.globalStats.totalGamesPlayed || 0) + 1;
    statsObj.globalStats.totalAsteroidsDestroyed = (statsObj.globalStats.totalAsteroidsDestroyed || 0) + (asteroidsDestroyed || 0);
    statsObj.globalStats.totalDistanceFlown = (statsObj.globalStats.totalDistanceFlown || 0) + (distance || 0);
    if ((combo || 0) > (statsObj.globalStats.highestComboRecord || 0)) {
      statsObj.globalStats.highestComboRecord = combo;
    }
    if (score > (statsObj.globalStats.highestScoreRecord || 0)) {
      statsObj.globalStats.highestScoreRecord = score;
    }
    saveStats(statsObj);
  }

  // Broadcast real-time update
  io.emit('newHighScore', newEntry);
  io.emit('leaderboardUpdated', topScores.slice(0, 20));
  if (statsObj) io.emit('statsUpdated', statsObj.globalStats);

  res.json({ success: true, entry: newEntry, leaderboard: topScores.slice(0, 20) });
});

app.get('/api/stats', (req, res) => {
  const stats = loadStats();
  res.json({ success: true, ...stats });
});

app.post('/api/stats', (req, res) => {
  const { asteroidsDestroyed, distanceFlown, starkCellsCollected, combo, score } = req.body;
  const statsObj = loadStats();
  const gs = statsObj.globalStats || {};

  gs.totalGamesPlayed = (gs.totalGamesPlayed || 0) + 1;
  gs.totalAsteroidsDestroyed = (gs.totalAsteroidsDestroyed || 0) + (asteroidsDestroyed || 0);
  gs.totalDistanceFlown = (gs.totalDistanceFlown || 0) + (distanceFlown || 0);
  gs.totalStarkCellsCollected = (gs.totalStarkCellsCollected || 0) + (starkCellsCollected || 0);
  if ((combo || 0) > (gs.highestComboRecord || 0)) gs.highestComboRecord = combo;
  if ((score || 0) > (gs.highestScoreRecord || 0)) gs.highestScoreRecord = score;

  statsObj.globalStats = gs;
  saveStats(statsObj);

  io.emit('statsUpdated', gs);
  res.json({ success: true, globalStats: gs });
});

app.get('/api/achievements', (req, res) => {
  const stats = loadStats();
  res.json({ success: true, achievements: stats.achievements || [] });
});

app.get('/api/status', (req, res) => {
  res.json({
    status: 'ONLINE',
    system: 'STARK INDUSTRIES SPACE FLIGHT COMMAND',
    version: '1.0.0',
    onlinePlayers: io.engine.clientsCount
  });
});

// Socket.IO real-time multiplayer / telemetry
let onlinePlayers = 0;
const spaceEvents = [
  { type: 'METEOR_STORM', title: '⚠️ ASTEROID FIELD DETECTED', message: 'Dense asteroid cluster approaching! Watch your radar!', duration: 15000 },
  { type: 'STARK_SUPPLY_DROP', title: '🔋 STARK TECH POWER CELLS', message: 'Arc Reactor energy pods detected in this sector!', duration: 15000 },
  { type: 'NEBULA_FIELD', title: '🌌 IONIZED NEBULA ZONE', message: 'Entering high-energy nebula. Repulsor weapons boosted!', duration: 15000 },
  { type: 'CLEAR_SPACE', title: '✨ CLEAR SPACE SECTOR', message: 'Space sector stabilized. Optimal flight conditions.', duration: 15000 }
];

io.on('connection', (socket) => {
  onlinePlayers++;
  io.emit('playerCountUpdated', { onlinePlayers });

  // Send initial leaderboard and stats
  const scores = loadScores();
  socket.emit('leaderboardUpdated', scores.slice(0, 20));
  const statsObj = loadStats();
  if (statsObj) socket.emit('statsUpdated', statsObj.globalStats);

  socket.on('pilotTelemetry', (data) => {
    // Broadcast live pilot position / status to other connected pilots
    socket.broadcast.emit('pilotTelemetryUpdate', {
      id: socket.id,
      ...data
    });
  });

  socket.on('disconnect', () => {
    onlinePlayers = Math.max(0, onlinePlayers - 1);
    io.emit('playerCountUpdated', { onlinePlayers });
    socket.broadcast.emit('pilotDisconnected', { id: socket.id });
  });
});

// Periodic Space Events broadcast
setInterval(() => {
  const randomEvent = spaceEvents[Math.floor(Math.random() * spaceEvents.length)];
  io.emit('spaceEvent', randomEvent);
}, 35000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`[STARK INDUSTRIES] Iron Man Space Game Server ONLINE`);
  console.log(`[SERVER] Listening on http://0.0.0.0:${PORT}`);
  console.log(`=======================================================`);
});
