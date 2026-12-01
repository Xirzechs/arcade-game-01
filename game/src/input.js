// Keyboard + mouse state, in canvas coordinates.
// WASD or arrows steer the harvester; the mouse aims the turret;
// hold the mouse button (or Space) to fire. P pauses, M mutes, R restarts.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    // Edge-triggered presses, consumed once per frame by the game loop.
    pressed: new Set(),
  };

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.key.toLowerCase());
    keys.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.mouseDown = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.mouseDown = true;
    input.pressed.add('mouse');
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

export function keyHeld(input, ...names) {
  return names.some((name) => input.keys.has(name));
}

export function wasPressed(input, ...names) {
  return names.some((name) => input.pressed.has(name));
}

export function clearPressed(input) {
  input.pressed.clear();
}

export function steerVector(input) {
  let x = 0;
  let y = 0;
  if (keyHeld(input, 'a', 'arrowleft')) x -= 1;
  if (keyHeld(input, 'd', 'arrowright')) x += 1;
  if (keyHeld(input, 'w', 'arrowup')) y -= 1;
  if (keyHeld(input, 's', 'arrowdown')) y += 1;
  if (x !== 0 && y !== 0) {
    const len = Math.hypot(x, y);
    x /= len;
    y /= len;
  }
  return { x, y };
}

export function firing(input) {
  return input.mouseDown || keyHeld(input, ' ');
}
