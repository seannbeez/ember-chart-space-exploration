// input.js — keyboard and mouse. WASD/arrows thrust, Shift boosts, Space
// brakes, E scans, F lands or docks, Q sail mode, Z chart zoom, 1-3 pick a
// refit, M mutes, click sets a course waypoint (or scans a clicked world).

export function createInput(canvas, hooks) {
  const input = {
    left: false, right: false, up: false, down: false,
    boost: false, brake: false, mouseX: 0, mouseY: 0,
  };
  const keyMap = {
    KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
    KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  };
  window.addEventListener("keydown", (e) => {
    if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.boost = true;
    if (e.code === "Space") { input.brake = true; e.preventDefault(); }
    if (e.code === "KeyE" && !e.repeat) hooks.onScan();
    if (e.code === "KeyF" && !e.repeat) hooks.onLand();
    if (e.code === "KeyM" && !e.repeat) hooks.onMute();
    if (e.code === "KeyQ" && !e.repeat && hooks.onSailMode) hooks.onSailMode();
    if (e.code === "KeyZ" && !e.repeat && hooks.onZoom) hooks.onZoom();
    if (e.code === "Enter" && !e.repeat) hooks.onConfirm();
    if (e.code === "Digit1") hooks.onPick(0);
    if (e.code === "Digit2") hooks.onPick(1);
    if (e.code === "Digit3") hooks.onPick(2);
    if (e.code === "KeyR" && !e.repeat) hooks.onRestart();
    if (e.code === "KeyT" && !e.repeat && hooks.onPage) hooks.onPage("atlas");
    if (e.code === "KeyC" && !e.repeat && hooks.onPage) hooks.onPage("codex");
    if (e.code === "Escape" && hooks.onClosePage) hooks.onClosePage();
  });
  window.addEventListener("keyup", (e) => {
    if (keyMap[e.code]) input[keyMap[e.code]] = false;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.boost = false;
    if (e.code === "Space") input.brake = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) / rect.width;
    input.mouseY = (e.clientY - rect.top) / rect.height;
  });
  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    hooks.onClick((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
  });
  return input;
}
