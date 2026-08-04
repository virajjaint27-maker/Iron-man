/**
   * ========================================================
   * STARK INDUSTRIES - IRON MAN 3D SPACE FLIGHT GAME ENGINE
   * ========================================================
   * Core game engine: Three.js rendering, Iron Man model loading,
   * procedural starfield/nebulas, asteroid & drone obstacles,
   * repulsor laser combat, collisions, and mission lifecycle.
   */
class StarkGameEngine {
  constructor() {
    this.container = document.getElementById('game-container');
    this.canvas = document.getElementById('three-canvas');

    // State
    this.state = 'MENU'; // 'MENU', 'PLAYING', 'GAMEOVER'
    this.score = 0;
    this.distance = 0;
    this.shield = 100;
    this.boost = 100;
    this.combo = 1;
    this.asteroidsDestroyed = 0;
    this.baseSpeed = 45; // World units / sec
    this.currentSpeed = 45;
    this.mobileHUDForced = false;

    // Three.js Core
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();

    // Game Entities
    this.ironManGroup = new THREE.Group();
    this.animator = null;
    this.controls = null;
    this.hud = null;

    this.obstacles = [];
    this.powerups = [];
    this.lasers = [];
    this.particles = [];
    this.stars = null;
    this.starsGeo = null;

    // Camera follow offsets
    this.cameraOffsetNormal = new THREE.Vector3(0, 3.2, 11);
    this.cameraOffsetBoost = new THREE.Vector3(0, 2.5, 9.2);

    this.init();
  }

  init() {
    this.initThree();
    this.initEnvironment();
    this.loadIronManModel();
    this.initUIListeners();

    this.controls = new StarkControls();
    this.hud = new StarkHUD();

    window.addEventListener('resize', () => this.onWindowResize());
    this.animate();
  }

  initThree() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x03060c, 0.0035);

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 3.5, 12);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputEncoding = THREE.sRGBEncoding;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x1e3a5f, 1.2);
    this.scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffeedd, 2.0);
    sunLight.position.set(20, 40, 20);
    this.scene.add(sunLight);

    const cyanRimLight = new THREE.DirectionalLight(0x00f3ff, 1.5);
    cyanRimLight.position.set(-20, -10, -10);
    this.scene.add(cyanRimLight);

    const goldRimLight = new THREE.DirectionalLight(0xffb700, 1.2);
    goldRimLight.position.set(20, -10, 10);
    this.scene.add(goldRimLight);

    // Add Iron Man group to scene
    this.scene.add(this.ironManGroup);
    this.ironManGroup.position.set(0, 0, 0);
  }

  initEnvironment() {
    // 1. STARFIELD (2500 dynamic speed stars)
    const starCount = 2500;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 400;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 200;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 600 - 100;

      // Tint some stars cyan/gold
      const r = Math.random();
      if (r > 0.85) {
        colors[i * 3] = 0.0; colors[i * 3 + 1] = 0.95; colors[i * 3 + 2] = 1.0;
      } else if (r > 0.7) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.8; colors[i * 3 + 2] = 0.2;
      } else {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 1.0; colors[i * 3 + 2] = 1.0;
      }
    }

    this.starsGeo = new THREE.BufferGeometry();
    this.starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 1.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    });

    this.stars = new THREE.Points(this.starsGeo, starMat);
    this.scene.add(this.stars);

    // 2. STARK ENERGY GATE RINGS in background corridor
    const ringGeo = new THREE.TorusGeometry(22, 0.25, 12, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.18
    });
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, 0, -i * 65);
      this.scene.add(ring);
    }
  }

  loadIronManModel() {
    const loader = new THREE.GLTFLoader();
    // Load the model from the repository root
    const modelPath = '/iron_man (1).glb';

    loader.load(
      modelPath,
      (gltf) => {
        console.log('[STARK ENGINE] Successfully loaded iron_man (1).glb');
        const model = gltf.scene;

        // Compute Bounding Box & Center
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        console.log('[STARK ENGINE] Original Model Size:', size);
        console.log('[STARK ENGINE] Animations Embedded:', gltf.animations.length);

        // Center the mesh inside a root wrapper
        model.position.x = -center.x;
        model.position.y = -center.y;
        model.position.z = -center.z;

        const maxDim = Math.max(size.x, size.y, size.z);
        const targetSize = 4.2; // World units
        const scale = maxDim > 0 ? targetSize / maxDim : 1;
        model.scale.setScalar(scale);

        // Adjust rotation so Iron Man flies forward majestically along -Z
        // Depending on original orientation: rotate X so he is horizontal/flying forward
        model.rotation.x = -Math.PI / 2.2;
        model.rotation.y = Math.PI;

        this.ironManGroup.add(model);

        // Initialize Animator with both GLTF clips & Procedural Thrusters/Arc Reactor
        this.animator = new IronManAnimator(model, gltf.animations, this.scene);
      },
      (xhr) => {
        // Loading progress
        const percent = xhr.total > 0 ? Math.round((xhr.loaded / xhr.total) * 100) : 50;
        const el = document.getElementById('loading-text');
        if (el) el.textContent = `LOADING STARK MARK LXXXV SYSTEM (${percent}%)...`;
      },
      (err) => {
        console.error('[STARK ENGINE] Error loading model:', err);
        const el = document.getElementById('loading-text');
        if (el) el.textContent = `MODEL LOAD EXCEPTION - USING EMBEDDED FALLBACK`;
      }
    );
  }

  initUIListeners() {
    // Start Mission Button
    const btnStart = document.getElementById('btn-start-mission');
    if (btnStart) {
      btnStart.addEventListener('click', () => {
        this.startMission();
      });
    }

    // Replay Mission Button
    const btnReplay = document.getElementById('btn-replay-mission');
    if (btnReplay) {
      btnReplay.addEventListener('click', () => {
        this.startMission();
      });
    }

    // Leaderboard Modal Open/Close
    const btnLeaderboard = document.getElementById('btn-show-leaderboard');
    const modalLeaderboard = document.getElementById('modal-leaderboard');
    const btnCloseLeaderboard = document.getElementById('btn-close-leaderboard');

    if (btnLeaderboard && modalLeaderboard) {
      btnLeaderboard.addEventListener('click', () => {
        modalLeaderboard.style.display = 'flex';
        window.starkAPI.fetchLeaderboard();
      });
    }
    if (btnCloseLeaderboard && modalLeaderboard) {
      btnCloseLeaderboard.addEventListener('click', () => {
        modalLeaderboard.style.display = 'none';
      });
    }

    // Achievements Modal Open/Close
    const btnAchievements = document.getElementById('btn-show-achievements');
    const modalAchievements = document.getElementById('modal-achievements');
    const btnCloseAchievements = document.getElementById('btn-close-achievements');

    if (btnAchievements && modalAchievements) {
      btnAchievements.addEventListener('click', () => {
        modalAchievements.style.display = 'flex';
        window.starkAPI.fetchAchievements();
      });
    }
    if (btnCloseAchievements && modalAchievements) {
      btnCloseAchievements.addEventListener('click', () => {
        modalAchievements.style.display = 'none';
      });
    }

    // Submit High Score Button
    const btnSubmit = document.getElementById('btn-submit-score');
    const inpName = document.getElementById('input-pilot-name');
    if (btnSubmit && inpName) {
      btnSubmit.addEventListener('click', async () => {
        const name = inpName.value.trim() || 'Tony Stark';
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'SUBMITTING...';
        await window.starkAPI.submitScore({
          name,
          score: this.score,
          distance: this.distance,
          asteroidsDestroyed: this.asteroidsDestroyed,
          combo: this.combo,
          mode: 'Endless Space'
        });
        btnSubmit.textContent = 'SCORE SAVED!';
        setTimeout(() => {
          btnSubmit.disabled = false;
          btnSubmit.textContent = 'SUBMIT TO COMM LINK';
        }, 3000);
      });
    }

    // Mobile HUD Toggle Switch
    const btnToggleMobile = document.getElementById('btn-toggle-mobile-hud');
    const mobileContainer = document.getElementById('mobile-controls');
    if (btnToggleMobile && mobileContainer) {
      // Auto enable if touch device
      const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      if (isTouchDevice) {
        this.mobileHUDForced = true;
        mobileContainer.classList.add('active');
        btnToggleMobile.classList.add('active');
        btnToggleMobile.textContent = '📱 TOUCH HUD: ON';
      }

      btnToggleMobile.addEventListener('click', () => {
        this.mobileHUDForced = !this.mobileHUDForced;
        if (this.mobileHUDForced) {
          mobileContainer.classList.add('active');
          btnToggleMobile.classList.add('active');
          btnToggleMobile.textContent = '📱 TOUCH HUD: ON';
        } else {
          mobileContainer.classList.remove('active');
          btnToggleMobile.classList.remove('active');
          btnToggleMobile.textContent = '📱 TOUCH HUD: OFF';
        }
      });
    }
  }

  startMission() {
    this.state = 'PLAYING';
    this.score = 0;
    this.distance = 0;
    this.shield = 100;
    this.boost = 100;
    this.combo = 1;
    this.asteroidsDestroyed = 0;

    // Clear old obstacles
    this.clearEntities();

    // Hide modals, show HUD
    document.getElementById('screen-start').style.display = 'none';
    document.getElementById('screen-gameover').style.display = 'none';
    document.getElementById('hud-layer').style.display = 'flex';
    document.getElementById('reticle-overlay').style.display = 'block';

    // Start sci-fi background ambient synth music
    if (window.audioEngine) {
      window.audioEngine.startMusic();
    }

    // Show mission start banner
    if (this.hud) {
      this.hud.showEventBanner('🚀 MISSION STARTED', 'CLEAR ASTEROID FIELD AND DEFEND THE SECTOR', 4500);
    }
  }

  gameOver() {
    this.state = 'GAMEOVER';

    // Show Game Over Screen
    document.getElementById('screen-gameover').style.display = 'flex';
    document.getElementById('hud-layer').style.display = 'none';
    document.getElementById('reticle-overlay').style.display = 'none';

    // Update debrief stats
    document.getElementById('end-score').textContent = Math.round(this.score).toLocaleString();
    document.getElementById('end-distance').textContent = `${Math.round(this.distance)} km`;
    document.getElementById('end-asteroids').textContent = this.asteroidsDestroyed;
    document.getElementById('end-combo').textContent = `${this.combo}x`;

    if (window.audioEngine) {
      window.audioEngine.playHitDamage();
    }
    // Fetch latest leaderboard
    if (window.starkAPI) {
      window.starkAPI.fetchLeaderboard();
    }
  }

  clearEntities() {
    this.obstacles.forEach((o) => this.scene.remove(o));
    this.obstacles = [];
    this.powerups.forEach((p) => this.scene.remove(p));
    this.powerups = [];
    this.lasers.forEach((l) => this.scene.remove(l));
    this.lasers = [];
    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.particles = [];
  }

  // Spawn Space Asteroids & Enemy Drones
  spawnObstacle() {
    const isDrone = Math.random() < 0.25;

    if (isDrone) {
      // Enemy space drone
      const geom = new THREE.OctahedronGeometry(1.4, 1);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x240046,
        roughness: 0.3,
        metalness: 0.8,
        emissive: 0xd90429,
        emissiveIntensity: 0.6
      });
      const drone = new THREE.Mesh(geom, mat);
      drone.position.set(
        (Math.random() - 0.5) * 44,
        (Math.random() - 0.5) * 28,
        this.ironManGroup.position.z - 220
      );
      drone.userData = {
        type: 'drone',
        health: 2,
        points: 350,
        radius: 1.6,
        rotSpeed: new THREE.Vector3(Math.random()*0.05, Math.random()*0.05, Math.random()*0.05)
      };
      this.obstacles.push(drone);
      this.scene.add(drone);
    } else {
      // Rugged Space Asteroid
      const radius = 1.6 + Math.random() * 2.2;
      const geom = new THREE.DodecahedronGeometry(radius, 1);
      
      // Deform vertices for rugged asteroid shape
      const posAttr = geom.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const noise = 1 + (Math.random() - 0.5) * 0.35;
        posAttr.setXYZ(i, vx * noise, vy * noise, vz * noise);
      }
      geom.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: 0x4a5568,
        roughness: 0.85,
        metalness: 0.2
      });
      const ast = new THREE.Mesh(geom, mat);
      ast.position.set(
        (Math.random() - 0.5) * 48,
        (Math.random() - 0.5) * 32,
        this.ironManGroup.position.z - 240
      );
      ast.userData = {
        type: 'asteroid',
        health: Math.ceil(radius / 1.5),
        points: Math.round(radius * 80),
        radius: radius,
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 0.04,
          (Math.random() - 0.5) * 0.04,
          (Math.random() - 0.5) * 0.04
        )
      };
      this.obstacles.push(ast);
      this.scene.add(ast);
    }
  }

  // Spawn Stark Tech Energy Rings
  spawnPowerup() {
    const geom = new THREE.TorusGeometry(1.6, 0.28, 12, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffb700,
      transparent: true,
      opacity: 0.9
    });
    const ring = new THREE.Mesh(geom, mat);
    ring.position.set(
      (Math.random() - 0.5) * 38,
      (Math.random() - 0.5) * 22,
      this.ironManGroup.position.z - 200
    );
    ring.userData = {
      type: 'stark_cell',
      radius: 2.2
    };
    this.powerups.push(ring);
    this.scene.add(ring);
  }

  // Fire Repulsor Blasts
  fireRepulsors() {
    if (this.state !== 'PLAYING') return;

    // Left and Right repulsor bolt
    const geom = new THREE.CylinderGeometry(0.12, 0.12, 3.5, 8);
    geom.rotateX(Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xff2a5f,
      transparent: true,
      opacity: 0.95
    });

    const leftBolt = new THREE.Mesh(geom, mat.clone());
    leftBolt.position.copy(this.ironManGroup.position);
    leftBolt.position.x -= 0.8;
    leftBolt.position.y -= 0.2;
    leftBolt.position.z -= 1.5;
    leftBolt.userData = { speed: 180 };

    const rightBolt = new THREE.Mesh(geom, mat.clone());
    rightBolt.position.copy(this.ironManGroup.position);
    rightBolt.position.x += 0.8;
    rightBolt.position.y -= 0.2;
    rightBolt.position.z -= 1.5;
    rightBolt.userData = { speed: 180 };

    this.lasers.push(leftBolt, rightBolt);
    this.scene.add(leftBolt);
    this.scene.add(rightBolt);

    if (window.audioEngine) {
      window.audioEngine.playRepulsorShoot();
    }
  }

  // Create Explosion Particle Burst
  spawnExplosion(pos, colorHex = 0xff8000, count = 18) {
    for (let i = 0; i < count; i++) {
      const geom = new THREE.SphereGeometry(0.18 + Math.random() * 0.25, 6, 6);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending
      });
      const p = new THREE.Mesh(geom, mat);
      p.position.copy(pos);

      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 22,
        (Math.random() - 0.5) * 22,
        (Math.random() - 0.5) * 22
      );

      this.particles.push({
        mesh: p,
        velocity: velocity,
        life: 0.6
      });
      this.scene.add(p);
    }
  }

  update(delta) {
    if (this.state !== 'PLAYING') {
      // Still animate starfield in menu
      this.updateStarfield(delta, 10);
      return;
    }

    // 1. Controls & Flight Speed
    this.controls.update();

    // Check barrel roll request
    if (this.controls.consumeRollRequest() && this.animator) {
      this.animator.triggerBarrelRoll();
      this.score += 150; // Bonus for dodging!
    }

    const isBoosting = this.controls.isBoosting && this.boost > 0;
    this.currentSpeed = isBoosting ? this.baseSpeed * 2.2 : this.baseSpeed;

    if (isBoosting) {
      this.boost = Math.max(0, this.boost - delta * 18);
    } else {
      this.boost = Math.min(100, this.boost + delta * 9);
    }

    // Check firing
    if (this.controls.firePressed && !this.lastFireTime || (performance.now() - (this.lastFireTime || 0) > 180)) {
      this.fireRepulsors();
      this.lastFireTime = performance.now();
    }

    // 2. Move Iron Man smoothly within corridor bounds
    const speedX = 28;
    const speedY = 22;
    this.ironManGroup.position.x += this.controls.moveX * speedX * delta;
    this.ironManGroup.position.y += this.controls.moveY * speedY * delta;

    // Clamp coordinates
    this.ironManGroup.position.x = Math.max(-25, Math.min(25, this.ironManGroup.position.x));
    this.ironManGroup.position.y = Math.max(-15, Math.min(15, this.ironManGroup.position.y));

    // Update Distance & Score
    const distStep = (this.currentSpeed * delta) / 50;
    this.distance += distStep;
    this.score += distStep * 15 * this.combo;

    // 3. Update Animator (GLTF clips & Procedural Thrusters / Arc Reactor)
    if (this.animator) {
      this.animator.update(delta, {
        moveX: this.controls.moveX,
        moveY: this.controls.moveY,
        isBoosting: isBoosting,
        bankLeft: this.controls.moveX < -0.3,
        bankRight: this.controls.moveX > 0.3
      });
    }

    // 4. Update Camera Follow & Dynamic FOV
    const targetOffset = isBoosting ? this.cameraOffsetBoost : this.cameraOffsetNormal;
    const destPos = new THREE.Vector3(
      this.ironManGroup.position.x * 0.5,
      this.ironManGroup.position.y * 0.4 + targetOffset.y,
      this.ironManGroup.position.z + targetOffset.z
    );
    this.camera.position.lerp(destPos, 8 * delta);
    this.camera.lookAt(this.ironManGroup.position.x * 0.3, this.ironManGroup.position.y * 0.3, this.ironManGroup.position.z - 25);

    const targetFOV = isBoosting ? 78 : 65;
    this.camera.fov += (targetFOV - this.camera.fov) * 6 * delta;
    this.camera.updateProjectionMatrix();

    // 5. Update Starfield
    this.updateStarfield(delta, this.currentSpeed);

    // 6. Spawn Obstacles & Powerups
    if (Math.random() < 0.055) {
      this.spawnObstacle();
    }
    if (Math.random() < 0.015) {
      this.spawnPowerup();
    }

    // 7. Update Lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.position.z -= l.userData.speed * delta;
      if (l.position.z < -300) {
        this.scene.remove(l);
        this.lasers.splice(i, 1);
      }
    }

    // 8. Update Obstacles & Collisions
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.position.z += this.currentSpeed * delta;

      // Rotate
      obs.rotation.x += obs.userData.rotSpeed.x;
      obs.rotation.y += obs.userData.rotSpeed.y;
      obs.rotation.z += obs.userData.rotSpeed.z;

      // Check collision with Lasers
      for (let j = this.lasers.length - 1; j >= 0; j--) {
        const l = this.lasers[j];
        if (l.position.distanceTo(obs.position) < obs.userData.radius + 1.2) {
          obs.userData.health--;
          this.scene.remove(l);
          this.lasers.splice(j, 1);

          // Small spark
          this.spawnExplosion(l.position, 0xff2a5f, 5);

          if (obs.userData.health <= 0) {
            this.spawnExplosion(obs.position, obs.userData.type === 'drone' ? 0xff2a5f : 0xffb700, 22);
            this.scene.remove(obs);
            this.obstacles.splice(i, 1);
            this.score += obs.userData.points * this.combo;
            this.combo = Math.min(30, this.combo + 1);
            this.asteroidsDestroyed++;
            if (window.audioEngine) window.audioEngine.playExplosion();
            break;
          }
        }
      }

      // Check collision with Iron Man
      if (obs && obs.position.distanceTo(this.ironManGroup.position) < obs.userData.radius + 1.8) {
        this.spawnExplosion(obs.position, 0xff0044, 25);
        this.scene.remove(obs);
        this.obstacles.splice(i, 1);

        this.shield = Math.max(0, this.shield - 22);
        this.combo = 1; // Reset combo on hit
        if (this.animator) this.animator.triggerHitShake();
        if (window.audioEngine) window.audioEngine.playHitDamage();

        if (this.shield <= 0) {
          this.gameOver();
          return;
        }
      } else if (obs && obs.position.z > 20) {
        this.scene.remove(obs);
        this.obstacles.splice(i, 1);
      }
    }

    // 9. Update Powerups (Stark Cells)
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.position.z += this.currentSpeed * delta;
      p.rotation.z += delta * 3;

      if (p.position.distanceTo(this.ironManGroup.position) < p.userData.radius + 2.0) {
        this.shield = Math.min(100, this.shield + 25);
        this.boost = Math.min(100, this.boost + 40);
        this.score += 500 * this.combo;
        this.spawnExplosion(p.position, 0x00f3ff, 14);
        if (window.audioEngine) window.audioEngine.playCollectPowerup();
        this.scene.remove(p);
        this.powerups.splice(i, 1);
      } else if (p.position.z > 20) {
        this.scene.remove(p);
        this.powerups.splice(i, 1);
      }
    }

    // 10. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;
      p.mesh.position.addScaledVector(p.velocity, delta);
      p.mesh.material.opacity = p.life / 0.6;

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // 11. Update HUD & Radar
    if (this.hud) {
      this.hud.updateStats({
        score: this.score,
        shield: this.shield,
        boost: this.boost,
        speed: this.currentSpeed,
        combo: this.combo,
        distance: this.distance,
        onlineCount: window.starkAPI ? window.starkAPI.onlinePlayers : 1
      });
      this.hud.drawRadar(this.ironManGroup.position, this.obstacles, this.powerups);
    }
  }

  updateStarfield(delta, speed) {
    if (!this.starsGeo) return;
    const posAttr = this.starsGeo.attributes.position;
    const count = posAttr.count;

    for (let i = 0; i < count; i++) {
      let z = posAttr.getZ(i);
      z += speed * delta * 1.8;
      if (z > 40) {
        z = -400 - Math.random() * 100;
      }
      posAttr.setZ(i, z);
    }
    posAttr.needsUpdate = true;
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const delta = Math.min(this.clock.getDelta(), 0.1);

    this.update(delta);
    this.renderer.render(this.scene, this.camera);
  }
}

// Start game engine when window loads
window.addEventListener('load', () => {
  window.starkGame = new StarkGameEngine();
  // Fetch initial leaderboard
  if (window.starkAPI) {
    window.starkAPI.fetchLeaderboard();
  }
});
