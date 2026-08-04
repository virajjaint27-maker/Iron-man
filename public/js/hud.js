/**
   * ========================================================
   * STARK INDUSTRIES - HUD & RADAR DISPLAY SYSTEM
   * ========================================================
   * Handles shields, boost meter, score display, radar sweep,
   * combo multiplier, and live space event banner.
   */
class StarkHUD {
  constructor() {
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext('2d') : null;
    this.initRadar();
  }

  initRadar() {
    if (this.radarCanvas) {
      this.radarCanvas.width = 140;
      this.radarCanvas.height = 140;
    }
  }

  updateStats({ score, shield, boost, speed, combo, distance, onlineCount }) {
    const shieldEl = document.getElementById('shield-fill');
    const boostEl = document.getElementById('boost-fill');
    const scoreEl = document.getElementById('val-score');
    const speedEl = document.getElementById('val-speed');
    const comboEl = document.getElementById('val-combo');
    const distanceEl = document.getElementById('val-distance');
    const pilotsEl = document.getElementById('val-pilots');

    if (shieldEl) {
      const sh = Math.max(0, Math.min(100, shield));
      shieldEl.style.width = `${sh}%`;
      if (sh <= 25) {
        shieldEl.classList.add('danger');
      } else {
        shieldEl.classList.remove('danger');
      }
    }

    if (boostEl) {
      const bs = Math.max(0, Math.min(100, boost));
      boostEl.style.width = `${bs}%`;
    }

    if (scoreEl) scoreEl.textContent = Math.round(score).toLocaleString();
    if (speedEl) speedEl.textContent = speed.toFixed(1);
    if (comboEl) comboEl.textContent = `${combo}x`;
    if (distanceEl) distanceEl.textContent = `${Math.round(distance)} km`;
    if (pilotsEl && onlineCount !== undefined) pilotsEl.textContent = onlineCount;
  }

  drawRadar(playerPos, obstacles, powerups) {
    if (!this.radarCtx || !this.radarCanvas) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxRange = 160; // World Z distance

    ctx.clearRect(0, 0, w, h);

    // 1. Draw Iron Man icon in center
    ctx.fillStyle = '#00f3ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    // 2. Draw Obstacles (Asteroids & Drones)
    ctx.fillStyle = '#ff2a5f';
    obstacles.forEach((obs) => {
      // Relative distance
      const dx = (obs.position.x - playerPos.x) * 2.2;
      const dz = (playerPos.z - obs.position.z); // Ahead is positive dz

      if (dz > 0 && dz < maxRange) {
        const rx = cx + dx;
        const ry = cy - (dz / maxRange) * (cy - 10);
        if (rx >= 5 && rx <= w - 5 && ry >= 5 && ry <= h - 5) {
          ctx.beginPath();
          ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // 3. Draw Powerups (Stark Cells)
    ctx.fillStyle = '#ffb700';
    powerups.forEach((p) => {
      const dx = (p.position.x - playerPos.x) * 2.2;
      const dz = (playerPos.z - p.position.z);
      if (dz > 0 && dz < maxRange) {
        const rx = cx + dx;
        const ry = cy - (dz / maxRange) * (cy - 10);
        if (rx >= 5 && rx <= w - 5 && ry >= 5 && ry <= h - 5) {
          ctx.beginPath();
          ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }

  showEventBanner(title, message, durationMs = 6000) {
    const banner = document.getElementById('event-banner');
    const textEl = document.getElementById('event-banner-text');
    if (!banner || !textEl) return;

    textEl.textContent = `${title}: ${message}`;
    banner.style.display = 'flex';

    setTimeout(() => {
      banner.style.display = 'none';
    }, durationMs);
  }
}

window.StarkHUD = StarkHUD;
