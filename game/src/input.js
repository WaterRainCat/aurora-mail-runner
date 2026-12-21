// Keyboard and mouse controls. Keys are tracked as a set the flight model
// polls each frame; one-shot actions (drop, pause, camera…) go through a
// callback. Holding the mouse and dragging also steers, like a yoke.

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.mouseSteer = null; // {x, y} offset from drag start, in pixels
    this.mouse = { x: 0, y: 0, down: false };

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === ' ') this.onAction('drop');
        else if (k === 'p' || k === 'escape') this.onAction('pause');
        else if (k === 'c') this.onAction('camera');
        else if (k === 'm') this.onAction('mute');
        else if (k === 'r') this.onAction('restart');
        else if (k === 'h') this.onAction('help');
        else if (k === 'enter') this.onAction('confirm');
        else if (k >= '1' && k <= '5') this.onAction('mission' + k);
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseSteer = null; });

    canvas.addEventListener('pointerdown', (e) => {
      this.mouse.down = true;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      this.onAction('pointer', e);
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.mouse.down) return;
      this.mouseSteer = {
        x: (e.clientX - this.mouse.x) / 160,
        y: (e.clientY - this.mouse.y) / 160,
      };
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.mouseSteer = null;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.onAction('wheel', e.deltaY);
    }, { passive: false });
  }

  // Current stick position for the flight model: pitch is a trim rate in
  // -1..1 (hold ↑/↓ to wind the nose, release to hold the attitude), roll
  // is a bank target in -1..1, throttleDelta -1 (close) .. 1 (open).
  read() {
    const k = this.keys;
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (k.has('arrowup')) pitch += 1;
    if (k.has('arrowdown')) pitch -= 1;
    if (k.has('arrowleft') || k.has('a')) roll -= 1;
    if (k.has('arrowright') || k.has('d')) roll += 1;
    if (k.has('w') || k.has('shift')) throttleDelta += 1;
    if (k.has('s') || k.has('control')) throttleDelta -= 1;
    if (this.mouseSteer) {
      roll += clampUnit(this.mouseSteer.x);
      pitch += clampUnit(-this.mouseSteer.y);
    }
    return {
      pitch: clampUnit(pitch),
      roll: clampUnit(roll),
      throttleDelta,
    };
  }
}

function clampUnit(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
