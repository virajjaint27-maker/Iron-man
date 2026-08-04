/**
   * ========================================================
   * STARK INDUSTRIES - MULTI-INPUT FLIGHT CONTROLLER
   * ========================================================
   * Handles Keyboard, Mouse, and Mobile Touch Virtual Joystick
   * + Action Buttons for Repulsors, Boost, and Barrel Roll.
   */
class StarkControls {
  constructor() {
    this.moveX = 0; // -1 (left) to 1 (right)
    this.moveY = 0; // -1 (down) to 1 (up)
    this.isBoosting = false;
    this.firePressed = false;
    this.rollRequested = false;

    this.keys = {};
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.joystickCenter = { x: 0, y: 0 };

    this.initKeyboard();
    this.initMouse();
    this.initMobileControls();
  }

  initKeyboard() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        this.firePressed = true;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyB') {
        this.isBoosting = true;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyR') {
        this.rollRequested = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Space') {
        this.firePressed = false;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyB') {
        this.isBoosting = false;
      }
    });
  }

  initMouse() {
    window.addEventListener('mousedown', (e) => {
      if (e.button === 0 && e.target && e.target.id === 'three-canvas') {
        this.firePressed = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.firePressed = false;
      }
    });
  }

  initMobileControls() {
    const area = document.getElementById('joystick-area');
    const knob = document.getElementById('joystick-knob');
    const btnFire = document.getElementById('btn-fire');
    const btnBoost = document.getElementById('btn-boost');
    const btnRoll = document.getElementById('btn-roll');

    if (!area || !knob) return;

    // Joystick touch start
    area.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const rect = area.getBoundingClientRect();
      this.joystickCenter = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      };
      const touch = e.changedTouches[0];
      this.joystickTouchId = touch.identifier;
      this.joystickActive = true;
      this.updateJoystickPosition(touch.clientX, touch.clientY, rect.width / 2);
    }, { passive: false });

    // Joystick touch move
    area.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!this.joystickActive) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.joystickTouchId) {
          const rect = area.getBoundingClientRect();
          this.updateJoystickPosition(touch.clientX, touch.clientY, rect.width / 2);
          break;
        }
      }
    }, { passive: false });

    // Joystick touch end / cancel
    const resetJoystick = (e) => {
      e.preventDefault();
      this.joystickActive = false;
      this.joystickTouchId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      this.moveX = 0;
      this.moveY = 0;
    };
    area.addEventListener('touchend', resetJoystick, { passive: false });
    area.addEventListener('touchcancel', resetJoystick, { passive: false });

    // Action Buttons: FIRE
    if (btnFire) {
      btnFire.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.firePressed = true;
        btnFire.classList.add('pressed');
      }, { passive: false });
      btnFire.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.firePressed = false;
        btnFire.classList.remove('pressed');
      }, { passive: false });
    }

    // Action Buttons: BOOST
    if (btnBoost) {
      btnBoost.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.isBoosting = true;
        btnBoost.classList.add('pressed');
      }, { passive: false });
      btnBoost.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.isBoosting = false;
        btnBoost.classList.remove('pressed');
      }, { passive: false });
    }

    // Action Buttons: ROLL
    if (btnRoll) {
      btnRoll.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.rollRequested = true;
        btnRoll.classList.add('pressed');
      }, { passive: false });
      btnRoll.addEventListener('touchend', (e) => {
        e.preventDefault();
        btnRoll.classList.remove('pressed');
      }, { passive: false });
    }
  }

  updateJoystickPosition(clientX, clientY, maxRadius) {
    const knob = document.getElementById('joystick-knob');
    let dx = clientX - this.joystickCenter.x;
    let dy = clientY - this.joystickCenter.y;

    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    if (knob) {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }

    // Normalized coordinates (-1 to 1)
    // Note: Up is negative Y on screen, so invert dy for flight up
    this.moveX = dx / maxRadius;
    this.moveY = -(dy / maxRadius);
  }

  update() {
    // Merge keyboard input if joystick not active
    if (!this.joystickActive) {
      let x = 0;
      let y = 0;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) y += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) y -= 1;

      // Smooth dampening
      this.moveX = x;
      this.moveY = y;
    }
  }

  consumeRollRequest() {
    if (this.rollRequested) {
      this.rollRequested = false;
      return true;
    }
    return false;
  }
}

window.StarkControls = StarkControls;
