import * as THREE from "three";
import "./style.css";

const TRACKS = [
  {
    id: "bakke",
    name: "Bakkedalen",
    level: "BEGYNDER",
    details: "En bred, rolig tur med bløde sving.",
    length: 125,
    turns: 1.45,
    curve: 7,
    laneHalfWidth: 19,
    treeSpacing: 14,
    hazardSpacing: 30,
    flagSpacing: 21,
    maxSpeed: 14,
    snowflakes: 12,
    drop: 8,
    rolling: 0.45,
    steering: 1.5,
    acceleration: 0.65,
    braking: 8,
  },
  {
    id: "skov",
    name: "Skovslalomet",
    level: "ØVET",
    details: "Snoede passager mellem tætte grantræer.",
    length: 170,
    turns: 2.15,
    curve: 10,
    laneHalfWidth: 15,
    treeSpacing: 10,
    hazardSpacing: 22,
    flagSpacing: 24,
    maxSpeed: 18,
    snowflakes: 15,
    drop: 10.5,
    rolling: 0.9,
    steering: 1.35,
    acceleration: 0.8,
    braking: 8.4,
  },
  {
    id: "fjeld",
    name: "Fjeldfaldet",
    level: "EKSPERT",
    details: "Den lange, hurtige rute med skarpe sving.",
    length: 215,
    turns: 3,
    curve: 13,
    laneHalfWidth: 12.5,
    treeSpacing: 7.5,
    hazardSpacing: 15,
    flagSpacing: 26,
    maxSpeed: 21,
    snowflakes: 18,
    drop: 13,
    rolling: 1.5,
    steering: 1.1,
    acceleration: 1,
    braking: 8.8,
  },
];
const requestedTrack = new URLSearchParams(window.location.search).get("track");
const activeTrack = TRACKS.find((track) => track.id === requestedTrack) ?? TRACKS[0];

const scene = new THREE.Scene();
scene.background = new THREE.Color("#b7dff5");
scene.fog = new THREE.Fog("#c9e8f7", 65, activeTrack.length + 45);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 320);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.querySelector("#game").prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight("#edf8ff", "#879aa7", 2.25));
const sun = new THREE.DirectionalLight("#fff5df", 3);
sun.position.set(-14, 28, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 60;
sun.shadow.camera.bottom = -205;
sun.shadow.bias = -0.00025;
scene.add(sun);

const mat = {
  snow: new THREE.MeshStandardMaterial({ color: "#f7fbff", roughness: 0.94 }),
  snowShade: new THREE.MeshStandardMaterial({ color: "#d8edf8", roughness: 0.95 }),
  runner: new THREE.MeshStandardMaterial({ color: "#e54f5d", roughness: 0.42, metalness: 0.16 }),
  wood: new THREE.MeshStandardMaterial({ color: "#a86643", roughness: 0.7 }),
  coat: new THREE.MeshStandardMaterial({ color: "#ed6f5c", roughness: 0.54 }),
  trim: new THREE.MeshStandardMaterial({ color: "#fff4df", roughness: 0.5 }),
  pine: new THREE.MeshStandardMaterial({ color: "#356d65", roughness: 0.9 }),
  pineLight: new THREE.MeshStandardMaterial({ color: "#4b8c7d", roughness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({
    color: "#ffd166",
    emissive: "#aa7300",
    emissiveIntensity: 0.38,
    metalness: 0.3,
    roughness: 0.36,
  }),
};

const clamp = THREE.MathUtils.clamp;
const smooth = (t) => t * t * (3 - 2 * t);
const COURSE_END_Z = -12 - activeTrack.length;
const COURSE_LENGTH = activeTrack.length;

function courseProgress(z) {
  return clamp((-z - 12) / COURSE_LENGTH, 0, 1);
}

function courseCenter(z) {
  const progress = courseProgress(z);
  return Math.sin(progress * Math.PI * 2 * activeTrack.turns) * activeTrack.curve
    + Math.sin(progress * Math.PI * 4.4 * activeTrack.turns) * activeTrack.curve * 0.24;
}

function groundHeight(z) {
  const progress = courseProgress(z);
  const rollingHills = Math.sin(progress * Math.PI * activeTrack.turns * 4)
    * activeTrack.rolling * Math.sin(progress * Math.PI);
  return activeTrack.drop * (1 - smooth(progress)) + rollingHills;
}

function surfaceHeight(x, z) {
  const distanceFromTrack = Math.abs(x - courseCenter(z));
  const ridgeAmount = smooth(clamp(
    (distanceFromTrack - activeTrack.laneHalfWidth) / 42,
    0,
    1,
  ));
  const mountainRidge = ridgeAmount * (2.1 + 4 * Math.sin(z * 0.04 + x * 0.025) ** 2);
  const snowDrift = Math.sin(x * 0.09 + z * 0.035) * 0.22
    + Math.sin(x * 0.17 - z * 0.025) * 0.12;
  return groundHeight(z) + mountainRidge + snowDrift;
}

function createTerrain() {
  const columns = 96;
  const rows = Math.ceil((activeTrack.length + 52) * 1.35);
  const width = 160;
  const depth = activeTrack.length + 52;
  const positions = [];
  const indices = [];
  const colors = [];

  for (let row = 0; row <= rows; row += 1) {
    const z = 16 - (row / rows) * depth;
    for (let column = 0; column <= columns; column += 1) {
      const x = -width / 2 + (column / columns) * width;
      const ripple = Math.sin(x * 0.34 + z * 0.12) * 0.08
        + Math.sin(x * 0.17 - z * 0.08) * 0.07;
      const y = surfaceHeight(x, z) + ripple;
      positions.push(x, y, z);
      const shade = 0.94 + Math.sin(x * 0.14 + z * 0.06) * 0.035;
      colors.push(shade, shade + 0.015, shade + 0.025);

      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98,
    side: THREE.DoubleSide,
  });
  const terrain = new THREE.Mesh(geometry, terrainMaterial);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

createTerrain();

const sled = new THREE.Group();
const sledDeck = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.13, 1.75), mat.runner);
sledDeck.position.y = 0.31;
sledDeck.castShadow = true;
sled.add(sledDeck);

const seat = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.77), mat.wood);
seat.position.set(0, 0.43, 0.18);
seat.castShadow = true;
sled.add(seat);

for (const x of [-0.39, 0.39]) {
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 1.95), mat.wood);
  runner.position.set(x, 0.15, 0);
  runner.castShadow = true;
  sled.add(runner);

  const curl = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.045, 8, 14, Math.PI),
    mat.runner,
  );
  curl.rotation.z = Math.PI;
  curl.position.set(x, 0.18, -0.94);
  sled.add(curl);
}

const handle = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.08, 0.09), mat.wood);
handle.position.set(0, 0.55, 0.63);
sled.add(handle);
sled.position.set(courseCenter(-10), surfaceHeight(courseCenter(-10), -10) + 0.03, -10);
scene.add(sled);

function makePerson() {
  const person = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.62, 4, 8), mat.coat);
  body.position.y = 0.78;
  body.castShadow = true;
  person.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 16, 12),
    new THREE.MeshStandardMaterial({ color: "#efc49e", roughness: 0.65 }),
  );
  head.position.y = 1.38;
  head.castShadow = true;
  person.add(head);

  const hat = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#ffd166", roughness: 0.6 }),
  );
  hat.position.y = 1.55;
  hat.castShadow = true;
  person.add(hat);

  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.13, 0.48),
    new THREE.MeshStandardMaterial({ color: "#fff1d2", roughness: 0.7 }),
  );
  scarf.position.y = 1.1;
  person.add(scarf);
  return person;
}

const player = makePerson();
player.position.set(-4.5, surfaceHeight(-4.5, -8), -8);
scene.add(player);

function makePine(x, z, size = 1) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13 * size, 0.2 * size, 1.15 * size, 7),
    mat.wood,
  );
  trunk.position.y = 0.58 * size;
  trunk.castShadow = true;
  tree.add(trunk);

  for (let layer = 0; layer < 3; layer += 1) {
    const foliage = new THREE.Mesh(
      new THREE.ConeGeometry((1.05 - layer * 0.2) * size, 1.45 * size, 8),
      layer === 1 ? mat.pineLight : mat.pine,
    );
    foliage.position.y = (1.22 + layer * 0.66) * size;
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    tree.add(foliage);
  }
  tree.position.set(x, surfaceHeight(x, z), z);
  scene.add(tree);
  obstacles.push({ x, z, radius: 0.72 * size });
}

const obstacles = [];
for (
  let index = 0, z = -19;
  z > COURSE_END_Z + 7;
  index += 1, z -= activeTrack.treeSpacing
) {
  const center = courseCenter(z);
  const offset = Math.sin(index * 1.7) * 1.3;
  const treeLine = activeTrack.laneHalfWidth + 1.7;
  makePine(center - treeLine + offset, z, 0.86 + (index % 3) * 0.12);
  makePine(center + treeLine - offset, z - 3.5, 0.9 + (index % 2) * 0.18);
}

for (
  let index = 0, z = -30;
  z > COURSE_END_Z + 12;
  index += 1, z -= activeTrack.hazardSpacing
) {
  const side = index % 2 === 0 ? -1 : 1;
  const x = courseCenter(z) + side * (6 + (index % 3) * 1.4);
  makePine(x, z, 0.78);
}

for (let index = 0, z = -24; z > COURSE_END_Z - 12; index += 1, z -= 17) {
  for (const side of [-1, 1]) {
    const x = courseCenter(z) + side * (
      activeTrack.laneHalfWidth + 19 + Math.sin(index * 1.4) * 5
    );
    makePine(x, z, 1.2 + (index % 3) * 0.2);
  }
}

function makeSnowflake(x, z) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.31, 0),
    mat.gold,
  );
  core.castShadow = true;
  group.add(core);
  group.position.set(x, surfaceHeight(x, z) + 1.05, z);
  scene.add(group);
  snowflakes.push({ group, x, z, collected: false, phase: Math.random() * Math.PI * 2 });
}

const snowflakes = [];
for (let index = 0; index < activeTrack.snowflakes; index += 1) {
  const z = -20 - index * ((activeTrack.length - 40) / (activeTrack.snowflakes - 1));
  const x = courseCenter(z) + Math.sin(index * 1.8) * activeTrack.laneHalfWidth * 0.34;
  makeSnowflake(x, z);
}

const flags = [];
for (let z = -28; z > COURSE_END_Z + 8; z -= activeTrack.flagSpacing) {
  for (const side of [-1, 1]) {
    const x = courseCenter(z) + side * (activeTrack.laneHalfWidth + 2.5);
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.07, 2.1, 7),
      mat.trim,
    );
    pole.position.y = 1.05;
    pole.castShadow = true;
    flag.add(pole);
    const fabric = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.43, 0.055),
      new THREE.MeshStandardMaterial({ color: side < 0 ? "#f48770" : "#71c8b3", roughness: 0.65 }),
    );
    fabric.position.set(0.4, 1.74, 0);
    fabric.castShadow = true;
    flag.add(fabric);
    flag.position.set(x, surfaceHeight(x, z), z);
    scene.add(flag);
    flags.push(flag);
  }
}

function addFinishGate() {
  const z = COURSE_END_Z + 5;
  const center = courseCenter(z);
  const gate = new THREE.Group();
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.32, 5.2, 10),
      mat.trim,
    );
    post.position.set(side * 5, 2.6, 0);
    post.castShadow = true;
    gate.add(post);
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.65, 0.42),
      mat.runner,
    );
    marker.position.set(side * 5, 4.55, 0);
    gate.add(marker);
  }
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.72, 0.55),
    mat.runner,
  );
  beam.position.y = 5.1;
  beam.castShadow = true;
  gate.add(beam);
  gate.position.set(center, surfaceHeight(center, z), z);
  scene.add(gate);
}

addFinishGate();

const clouds = [];
const cloudMaterial = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  roughness: 1,
  transparent: true,
  opacity: 0.83,
});
for (let i = 0; i < 13; i += 1) {
  const cloud = new THREE.Group();
  for (let puff = 0; puff < 4; puff += 1) {
    const blob = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), cloudMaterial);
    blob.scale.set(1.6, 0.55, 0.95);
    blob.position.set(puff * 1.3 - 2, Math.random() * 0.22, Math.random() * 0.4);
    cloud.add(blob);
  }
  cloud.position.set((Math.random() - 0.5) * 130, 20 + Math.random() * 28, -20 - Math.random() * 180);
  cloud.userData.speed = 0.12 + Math.random() * 0.18;
  scene.add(cloud);
  clouds.push(cloud);
}

const keys = new Set();
const state = {
  riding: false,
  started: false,
  won: false,
  score: 0,
  x: -4.5,
  z: -8,
  speed: 0,
  steering: 0,
  messageTimer: 0,
};
const cameraTarget = new THREE.Vector3();
const cameraPosition = new THREE.Vector3();
const clock = new THREE.Clock();
let elapsed = 0;

const messageElement = document.querySelector("#message");
const scoreElement = document.querySelector("#score");
const scoreTotalElement = document.querySelector("#score-total");
const finalScoreTotalElement = document.querySelector("#final-score-total");
const modeElement = document.querySelector("#mode");
const progressElement = document.querySelector("#progress");
const rideButton = document.querySelector("#ride-button");
const winScreen = document.querySelector("#win-screen");
const menuScreen = document.querySelector("#menu-screen");
document.querySelector("#selected-track-name").textContent = activeTrack.name;
scoreTotalElement.textContent = String(activeTrack.snowflakes);
finalScoreTotalElement.textContent = String(activeTrack.snowflakes);
document.querySelectorAll(".track-card").forEach((card) => {
  const selected = card.dataset.track === activeTrack.id;
  card.classList.toggle("selected", selected);
  card.setAttribute("aria-pressed", String(selected));
  card.addEventListener("click", () => {
    if (card.dataset.track !== activeTrack.id) {
      window.location.search = `?track=${card.dataset.track}`;
    }
  });
});

document.querySelector("#start-game").addEventListener("click", () => {
  state.started = true;
  menuScreen.classList.add("hidden");
  setMessage(`${activeTrack.name} · Gå hen til kælkens, og tryk E.`);
});

function showMainMenu() {
  restartGame();
  state.started = false;
  menuScreen.classList.remove("hidden");
}

function setMessage(text, seconds = 2.4) {
  messageElement.textContent = text;
  state.messageTimer = seconds;
}

function canBoard() {
  return !state.riding && Math.hypot(state.x - sled.position.x, state.z - sled.position.z) < 2.2;
}

function toggleRide() {
  if (!state.started || state.won) return;
  if (state.riding) {
    state.riding = false;
    state.x = sled.position.x;
    state.z = sled.position.z + 1.1;
    player.visible = true;
    modeElement.textContent = "TIL FODS";
    rideButton.textContent = "Sæt dig på kælk · E";
    rideButton.classList.remove("ready");
    setMessage("Du steg af kælkens. Gå hen til den for at køre videre.");
  } else if (canBoard()) {
    state.riding = true;
    state.speed = 0;
    player.visible = false;
    rideButton.textContent = "Stå af kælk · E";
    rideButton.classList.add("ready");
    setMessage("Så er det af sted! Styr med A og D.");
  } else {
    setMessage("Gå tættere på kælkens for at hoppe på.");
  }
}

function restartGame() {
  state.riding = false;
  state.started = true;
  state.won = false;
  state.score = 0;
  state.speed = 0;
  state.steering = 0;
  state.x = -4.5;
  state.z = -8;
  player.position.set(state.x, surfaceHeight(state.x, state.z), state.z);
  player.visible = true;
  sled.position.set(courseCenter(-10), surfaceHeight(courseCenter(-10), -10) + 0.03, -10);
  sled.rotation.set(0, 0, 0);
  snowflakes.forEach((flake) => {
    flake.collected = false;
    flake.group.visible = true;
  });
  scoreElement.textContent = "0";
  progressElement.style.width = "0%";
  modeElement.textContent = "TIL FODS";
  rideButton.textContent = "Sæt dig på kælk · E";
  rideButton.classList.remove("ready");
  winScreen.classList.add("hidden");
  menuScreen.classList.add("hidden");
  setMessage("Gå hen til kælkens, og tryk E for at kælke.");
}

window.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === "KeyE" && !event.repeat) toggleRide();
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

document.querySelectorAll("[data-key]").forEach((button) => {
  const code = button.dataset.key;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys.add(code);
  });
  button.addEventListener("pointerup", () => keys.delete(code));
  button.addEventListener("pointercancel", () => keys.delete(code));
  button.addEventListener("lostpointercapture", () => keys.delete(code));
});
rideButton.addEventListener("click", toggleRide);
document.querySelector("#restart").addEventListener("click", restartGame);
document.querySelector("#menu-from-win").addEventListener("click", showMainMenu);
document.querySelector("#main-menu-button").addEventListener("click", showMainMenu);

function collectSnowflakes() {
  for (const flake of snowflakes) {
    if (flake.collected) continue;
    if (Math.hypot(state.x - flake.x, state.z - flake.z) < 1.35) {
      flake.collected = true;
      flake.group.visible = false;
      state.score += 1;
      scoreElement.textContent = String(state.score);
      setMessage("Snefnug samlet! Pas på træerne foran dig.");
    }
  }
}

function updateWalking(delta) {
  const forward = keys.has("KeyW") || keys.has("ArrowUp");
  const backward = keys.has("KeyS") || keys.has("ArrowDown");
  const left = keys.has("KeyA") || keys.has("ArrowLeft");
  const right = keys.has("KeyD") || keys.has("ArrowRight");
  const direction = new THREE.Vector3(
    Number(right) - Number(left),
    0,
    Number(backward) - Number(forward),
  );

  if (direction.lengthSq() > 0) {
    direction.normalize();
    const nextX = clamp(state.x + direction.x * 4.3 * delta, -70, 70);
    const nextZ = clamp(state.z + direction.z * 4.3 * delta, COURSE_END_Z + 5, 12);
    const nearSled = Math.hypot(nextX - sled.position.x, nextZ - sled.position.z) < 1.05;
    if (!nearSled) {
      state.x = nextX;
      state.z = nextZ;
    }
    player.rotation.y = Math.atan2(direction.x, direction.z);
  }

  player.position.set(state.x, surfaceHeight(state.x, state.z), state.z);
  player.position.y += Math.sin(elapsed * 8) * (direction.lengthSq() > 0 ? 0.045 : 0);
  collectSnowflakes();

  if (canBoard()) {
    messageElement.textContent = "Tryk E eller brug knappen for at hoppe på kælkens.";
    rideButton.textContent = "Sæt dig på kælk · E";
    rideButton.classList.add("ready");
  } else {
    rideButton.classList.remove("ready");
  }
}

function updateRiding(delta) {
  const left = keys.has("KeyA") || keys.has("ArrowLeft");
  const right = keys.has("KeyD") || keys.has("ArrowRight");
  const brake = keys.has("KeyS") || keys.has("ArrowDown");
  const push = keys.has("KeyW") || keys.has("ArrowUp");

  const slope = clamp(
    (surfaceHeight(state.x, state.z + 1) - surfaceHeight(state.x, state.z - 1)) * 3,
    -1.5,
    2.8,
  );
  state.speed = clamp(
    state.speed + (activeTrack.acceleration + slope * 0.45) * delta,
    0,
    activeTrack.maxSpeed,
  );
  if (push) state.speed = clamp(state.speed + 1.4 * delta, 0, activeTrack.maxSpeed);
  if (brake) state.speed = Math.max(0.35, state.speed - activeTrack.braking * delta);
  else state.speed = Math.max(0, state.speed - 0.08 * delta);

  const steeringInput = Number(right) - Number(left);
  state.steering = THREE.MathUtils.damp(state.steering, steeringInput, 5, delta);
  const previousCenter = courseCenter(state.z);
  state.z -= state.speed * delta;
  const nextCenter = courseCenter(state.z);
  state.x += nextCenter - previousCenter;
  state.x += state.steering * (1.8 + state.speed * 0.13) * activeTrack.steering * delta;
  if (steeringInput === 0) {
    state.x += (nextCenter - state.x) * delta * 0.12;
  }
  const laneLimit = activeTrack.laneHalfWidth + 5;
  state.x = clamp(state.x, nextCenter - laneLimit, nextCenter + laneLimit);
  sled.position.set(state.x, surfaceHeight(state.x, state.z) + 0.03, state.z);
  const courseTurn = courseCenter(state.z - 2) - courseCenter(state.z);
  sled.rotation.y = -Math.atan2(courseTurn, 2) - state.steering * 0.1;
  sled.rotation.z = -state.steering * Math.min(state.speed * 0.006, 0.14);

  for (const obstacle of obstacles) {
    const distance = Math.hypot(state.x - obstacle.x, state.z - obstacle.z);
    if (distance < obstacle.radius + 0.55) {
      state.speed *= 0.82;
      state.x = clamp(
        state.x + (state.x < obstacle.x ? -1 : 1) * 0.55,
        nextCenter - laneLimit,
        nextCenter + laneLimit,
      );
      setMessage("Pas på træerne — styr blødt udenom.", 1.2);
      break;
    }
  }

  sled.position.set(state.x, surfaceHeight(state.x, state.z) + 0.03, state.z);
  collectSnowflakes();
  player.position.set(state.x, surfaceHeight(state.x, state.z), state.z);
  modeElement.textContent = `PÅ KÆLKEN · ${Math.round(state.speed * 3.6)} km/t`;
  progressElement.style.width = `${Math.round(clamp((-state.z - 10) / (Math.abs(COURSE_END_Z) - 10), 0, 1) * 100)}%`;
  rideButton.textContent = "Stå af kælk · E";
  rideButton.classList.add("ready");

  if (state.z < COURSE_END_Z + 3) {
    state.won = true;
    document.querySelector("#final-score").textContent = String(state.score);
    winScreen.classList.remove("hidden");
  }
}

function updateCamera(delta) {
  const height = surfaceHeight(state.x, state.z);
  const forwardCurve = courseCenter(state.z - 5) - courseCenter(state.z);
  const backCurve = courseCenter(state.z + 12) - courseCenter(state.z);
  cameraTarget.set(state.x + forwardCurve * 0.35, height + 0.9, state.z - 4.2);
  cameraPosition.set(
    state.x + backCurve * 0.55 + 3.2,
    height + (state.riding ? 7.2 : 8.5),
    state.z + (state.riding ? 13 : 15),
  );
  camera.position.lerp(cameraPosition, 1 - Math.exp(-3.3 * delta));
  camera.lookAt(cameraTarget);
}

function animate() {
  const delta = Math.min(clock.getDelta(), 0.04);
  elapsed += delta;
  if (state.started && !state.won) {
    if (state.messageTimer > 0) state.messageTimer -= delta;
    if (state.riding) updateRiding(delta);
    else updateWalking(delta);
    if (!state.riding && state.messageTimer <= 0 && !canBoard()) {
      messageElement.textContent = "Gå hen til kælkens, og tryk E for at kælke.";
    }
  }

  snowflakes.forEach((flake) => {
    if (flake.collected) return;
    flake.group.rotation.y += delta * 1.3;
    flake.group.position.y = surfaceHeight(flake.x, flake.z) + 1.05 + Math.sin(elapsed * 2.2 + flake.phase) * 0.16;
  });
  clouds.forEach((cloud) => {
    cloud.position.x += cloud.userData.speed * delta;
    if (cloud.position.x > 78) cloud.position.x = -78;
  });
  updateCamera(delta);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});

document.querySelector("#loading").classList.add("hidden");
animate();
