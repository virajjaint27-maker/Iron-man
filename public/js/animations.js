/**
   * ========================================================
   * STARK INDUSTRIES - IRON MAN 3D ANIMATION & VFX CONTROLLER
   * ========================================================
   * Handles GLTF embedded animation clips + procedural repulsor
   * thruster flames, pulsing Arc Reactor, and flight banking.
   */
class IronManAnimator {
  constructor(modelRoot, gltfAnimations, scene) {
    this.modelRoot = modelRoot;
    this.scene = scene;
    this.mixer = null;
    this.actions = {};
    this.currentActionName = null;

    // Flight animation state
    this.isRolling = false;
    this.rollAngle = 0;
    this.rollSpeed = Math.PI * 2; // 1 second for 360 spin
    this.shakeIntensity = 0;

    // Thruster VFX groups
    this.thrustersGroup = new THREE.Group();
    this.arcReactorLight = null;
    this.thrusterParticles = null;

    this.initAnimations(gltfAnimations);
    this.initThrusterVFX();
  }

  initAnimations(animations) {
    if (animations && animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(this.modelRoot);
      animations.forEach((clip) => {
        const action = this.mixer.clipAction(clip);
        action.clampWhenFinished = false;
        action.loop = THREE.LoopRepeat;
        this.actions[clip.name] = action;
      });
      // Start with Hover if available
      if (this.actions['Hover']) {
        this.playClip('Hover', 0.5);
      }
    }
  }

  playClip(name, duration = 0.3) {
    if (!this.mixer || !this.actions[name]) return;
    if (this.currentActionName === name) return;

    const nextAction = this.actions[name];
    const prevAction = this.currentActionName ? this.actions[this.currentActionName] : null;

    nextAction.reset().fadeIn(duration).play();
    if (prevAction) {
      prevAction.fadeOut(duration);
    }
    this.currentActionName = name;
  }

  initThrusterVFX() {
    // 1. CHEST ARC REACTOR GLOW
    this.arcReactorLight = new THREE.PointLight(0x00f3ff, 2.5, 12);
    this.arcReactorLight.position.set(0, 0.4, 0.8); // Chest center
    this.modelRoot.add(this.arcReactorLight);

    const arcGeom = new THREE.SphereGeometry(0.12, 16, 16);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.9
    });
    this.arcMesh = new THREE.Mesh(arcGeom, arcMat);
    this.arcMesh.position.copy(this.arcReactorLight.position);
    this.modelRoot.add(this.arcMesh);

    // 2. BOOT & HAND THRUSTER CONES
    const bootGeom = new THREE.ConeGeometry(0.15, 0.9, 12);
    // Rotate cone so apex points away from boots
    bootGeom.rotateX(Math.PI);
    bootGeom.translate(0, 0, -0.45);

    const thrusterMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending
    });

    this.leftBootCone = new THREE.Mesh(bootGeom, thrusterMat.clone());
    this.leftBootCone.position.set(-0.35, -1.8, -0.2);
    this.modelRoot.add(this.leftBootCone);

    this.rightBootCone = new THREE.Mesh(bootGeom, thrusterMat.clone());
    this.rightBootCone.position.set(0.35, -1.8, -0.2);
    this.modelRoot.add(this.rightBootCone);

    // Hand repulsor glow particles
    const handGeom = new THREE.SphereGeometry(0.08, 8, 8);
    const handMat = new THREE.MeshBasicMaterial({
      color: 0xffb700,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending
    });

    this.leftHandGlow = new THREE.Mesh(handGeom, handMat.clone());
    this.leftHandGlow.position.set(-0.95, -0.2, 0.3);
    this.modelRoot.add(this.leftHandGlow);

    this.rightHandGlow = new THREE.Mesh(handGeom, handMat.clone());
    this.rightHandGlow.position.set(0.95, -0.2, 0.3);
    this.modelRoot.add(this.rightHandGlow);
  }

  triggerBarrelRoll() {
    if (this.isRolling) return;
    this.isRolling = true;
    this.rollAngle = 0;
    if (this.actions['BarrelRoll']) {
      this.playClip('BarrelRoll', 0.2);
    }
    if (window.audioEngine) {
      window.audioEngine.playBarrelRoll();
    }
  }

  triggerHitShake() {
    this.shakeIntensity = 1.0;
    // Flash Arc Reactor red briefly
    if (this.arcReactorLight) {
      this.arcReactorLight.color.setHex(0xff2a5f);
      setTimeout(() => {
        if (this.arcReactorLight) this.arcReactorLight.color.setHex(0x00f3ff);
      }, 400);
    }
  }

  update(delta, flightState) {
    // 1. Update GLTF Animation Mixer
    if (this.mixer) {
      this.mixer.update(delta);
    }

    // 2. Choose GLTF clip based on movement if not doing barrel roll
    if (!this.isRolling && this.actions) {
      if (flightState.isBoosting) {
        this.playClip('Boost', 0.25);
      } else if (flightState.bankLeft) {
        this.playClip('BankLeft', 0.25);
      } else if (flightState.bankRight) {
        this.playClip('BankRight', 0.25);
      } else {
        this.playClip('Hover', 0.4);
      }
    }

    // 3. Procedural Arc Reactor pulse
    const time = performance.now() * 0.005;
    if (this.arcReactorLight && this.arcMesh) {
      const pulse = 2.0 + Math.sin(time * 3) * 0.5;
      this.arcReactorLight.intensity = flightState.isBoosting ? 4.5 : pulse;
      this.arcMesh.scale.setScalar(flightState.isBoosting ? 1.25 : 1.0 + Math.sin(time * 4) * 0.1);
    }

    // 4. Procedural Thruster Flames Animation
    const boostMult = flightState.isBoosting ? 2.5 : 1.0;
    const flameLength = (1.0 + Math.sin(time * 12) * 0.2) * boostMult;
    if (this.leftBootCone && this.rightBootCone) {
      this.leftBootCone.scale.set(1.0, flameLength, 1.0);
      this.rightBootCone.scale.set(1.0, flameLength, 1.0);
      const colorHex = flightState.isBoosting ? 0xffb700 : 0x00f3ff;
      this.leftBootCone.material.color.setHex(colorHex);
      this.rightBootCone.material.color.setHex(colorHex);
    }

    // 5. Procedural Barrel Roll Physics
    if (this.isRolling) {
      this.rollAngle += this.rollSpeed * delta;
      this.modelRoot.rotation.z = -this.rollAngle;
      if (this.rollAngle >= Math.PI * 2) {
        this.isRolling = false;
        this.rollAngle = 0;
        this.modelRoot.rotation.z = 0;
      }
    } else {
      // Smooth dynamic banking roll & pitch based on movement
      const targetRoll = -flightState.moveX * 0.55;
      const targetPitch = flightState.moveY * 0.35 + (flightState.isBoosting ? 0.35 : 0.0);
      this.modelRoot.rotation.z += (targetRoll - this.modelRoot.rotation.z) * 10 * delta;
      this.modelRoot.rotation.x += (targetPitch - this.modelRoot.rotation.x) * 8 * delta;
    }

    // 6. Hit Shake
    if (this.shakeIntensity > 0) {
      this.modelRoot.position.x += (Math.random() - 0.5) * 0.3 * this.shakeIntensity;
      this.modelRoot.position.y += (Math.random() - 0.5) * 0.3 * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - delta * 3);
    }
  }
}

window.IronManAnimator = IronManAnimator;
