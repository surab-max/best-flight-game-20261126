// Keyboard and mouse input for Kestrel Air Mail. Arrows or WASD fly the plane,
// W/S (or Shift/Ctrl) work the throttle, P pauses, R restarts, M mutes, and
// the mouse steers gently and clicks the on-screen buttons.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let mouseDown = false;
  let clicked = false;
  let clickX = 0;
  let clickY = 0;

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width;
    mouseY = (event.clientY - rect.top) / rect.height;
    mouseActive = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    mouseDown = true;
    const rect = canvas.getBoundingClientRect();
    clickX = (event.clientX - rect.left) / rect.width;
    clickY = (event.clientY - rect.top) / rect.height;
    clicked = true;
  });
  window.addEventListener('mouseup', () => { mouseDown = false; });

  /** True once for the frame after the key went down. */
  function wasPressed(code) {
    return pressed.has(code);
  }

  /** Read the flight controls for this frame. */
  function flightControls(throttle) {
    let pitch = 0;
    let bank = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
    let nextThrottle = throttle;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight')) nextThrottle = Math.min(1, throttle + 0.012);
    if (keys.has('ControlLeft') || keys.has('ControlRight')) nextThrottle = Math.max(0, throttle - 0.012);
    // The mouse steers: hold the button and the plane banks toward the cursor.
    if (mouseDown && mouseActive) {
      bank += (mouseX - 0.5) * 2.4;
      pitch += (0.5 - mouseY) * 1.2;
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      bank: Math.max(-1, Math.min(1, bank)),
      throttle: nextThrottle,
    };
  }

  /** Take the click that happened this frame, in logical 0..1 coordinates. */
  function takeClick() {
    if (!clicked) return null;
    clicked = false;
    return { x: clickX, y: clickY };
  }

  /** Clear the one-frame pressed set; call once per frame. */
  function endFrame() {
    pressed.clear();
  }

  return { wasPressed, flightControls, takeClick, endFrame, keys };
}
