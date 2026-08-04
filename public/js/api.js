/**
   * ========================================================
   * STARK INDUSTRIES - BACKEND API & SOCKET.IO CLIENT
   * ========================================================
   * Communicates with Express server & Socket.IO real-time engine
   * for Leaderboards, Online Pilots Count, and Space Events.
   */
class StarkAPIClient {
  constructor() {
    this.socket = null;
    this.onlinePlayers = 1;
    this.initSocket();
  }

  initSocket() {
    if (typeof io !== 'undefined') {
      try {
        this.socket = io();

        this.socket.on('playerCountUpdated', (data) => {
          this.onlinePlayers = data.onlinePlayers;
          const el = document.getElementById('val-pilots');
          if (el) el.textContent = this.onlinePlayers;
        });

        this.socket.on('newHighScore', (entry) => {
          this.showToast(`🏆 NEW HIGH SCORE: ${entry.name} (${entry.score.toLocaleString()} PTS)`);
        });

        this.socket.on('leaderboardUpdated', (topScores) => {
          this.renderLeaderboardTable(topScores, 'modal-leaderboard-tbody');
          this.renderLeaderboardTable(topScores, 'gameover-leaderboard-tbody');
        });

        this.socket.on('spaceEvent', (event) => {
          if (window.starkHUD) {
            window.starkHUD.showEventBanner(event.title, event.message, event.duration || 6000);
          }
        });
      } catch (e) {
        console.warn('Socket.IO connection warning:', e);
      }
    }
  }

  async fetchLeaderboard() {
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      if (data && data.success) {
        this.renderLeaderboardTable(data.scores, 'modal-leaderboard-tbody');
        this.renderLeaderboardTable(data.scores, 'gameover-leaderboard-tbody');
      }
    } catch (err) {
      console.error('Error fetching leaderboard:', err);
    }
  }

  async submitScore({ name, score, distance, asteroidsDestroyed, combo, mode }) {
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name || 'Stark Pilot',
          score,
          distance,
          asteroidsDestroyed,
          combo,
          mode: mode || 'Endless Space'
        })
      });
      const data = await res.json();
      if (data && data.success) {
        this.renderLeaderboardTable(data.leaderboard, 'gameover-leaderboard-tbody');
        return data;
      }
    } catch (err) {
      console.error('Error submitting score:', err);
    }
    return null;
  }

  async fetchAchievements() {
    try {
      const res = await fetch('/api/achievements');
      const data = await res.json();
      if (data && data.success) {
        this.renderAchievements(data.achievements);
      }
    } catch (err) {
      console.error('Error fetching achievements:', err);
    }
  }

  renderLeaderboardTable(scores, tbodyId) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    tbody.innerHTML = '';
    scores.slice(0, 10).forEach((entry, idx) => {
      const tr = document.createElement('tr');
      const rankClass = idx < 3 ? 'rank-pill top-3' : 'rank-pill';
      tr.innerHTML = `
        <td><span class="${rankClass}">${idx + 1}</span></td>
        <td style="font-weight: 700; color: #fff;">${entry.name}</td>
        <td style="color: #00f3ff; font-weight: 800;">${entry.score.toLocaleString()}</td>
        <td>${entry.distance ? entry.distance + ' km' : '0 km'}</td>
        <td>${entry.combo ? entry.combo + 'x' : '1x'}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  renderAchievements(achievements) {
    const cont = document.getElementById('achievements-list');
    if (!cont) return;
    cont.innerHTML = '';
    achievements.forEach((ach) => {
      const div = document.createElement('div');
      div.className = 'control-item';
      div.style.marginBottom = '10px';
      div.innerHTML = `
        <span style="font-size: 1.6rem;">${ach.icon}</span>
        <div>
          <div style="font-family: Orbitron; font-weight: 700; color: #00f3ff; font-size: 0.95rem;">
            ${ach.title}
          </div>
          <div style="font-size: 0.82rem; color: #ccc;">
            ${ach.description}
          </div>
        </div>
      `;
      cont.appendChild(div);
    });
  }

  showToast(message) {
    const banner = document.getElementById('event-banner');
    const textEl = document.getElementById('event-banner-text');
    if (!banner || !textEl) return;

    textEl.textContent = message;
    banner.style.display = 'flex';
    setTimeout(() => {
      banner.style.display = 'none';
    }, 5000);
  }
}

window.starkAPI = new StarkAPIClient();
