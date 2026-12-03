import * as THREE from "three";
import { createClient } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { translations } from "./translations.js";
import "./style.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabasePublishableKey
  ? createClient(supabaseUrl, supabasePublishableKey)
  : null;

const SETTINGS_STORAGE_KEY = "the-ride-settings";
const PLAYER_SAVE_KEY = "the-ride-player-save-v2";
const WORLD_SIZE_SCALE = 3;
const POP_CHARGE_SECONDS = 1.4;
const POP_JUMP_BONUS = 8.5;
const DEFAULT_UPGRADES = {
  speed: 0,
  acceleration: 0,
  steering: 0,
  braking: 0,
  jump: 0,
  appearance: 0,
  aerodynamics: 0,
  grip: 0,
  airControl: 0,
  trickScore: 0,
  protection: 0,
  coinBonus: 0,
};
const UPGRADE_CATALOG = [
  { id: "speed", titleKey: "upgrade.speed", descriptionKey: "upgrade.speedDescription", cost: 35, maxLevel: 5 },
  { id: "acceleration", titleKey: "upgrade.acceleration", descriptionKey: "upgrade.accelerationDescription", cost: 30, maxLevel: 5 },
  { id: "steering", titleKey: "upgrade.steering", descriptionKey: "upgrade.steeringDescription", cost: 30, maxLevel: 5 },
  { id: "braking", titleKey: "upgrade.braking", descriptionKey: "upgrade.brakingDescription", cost: 25, maxLevel: 5 },
  { id: "jump", titleKey: "upgrade.jump", descriptionKey: "upgrade.jumpDescription", cost: 35, maxLevel: 5 },
  { id: "appearance", titleKey: "upgrade.appearance", descriptionKey: "upgrade.appearanceDescription", cost: 45, maxLevel: 4 },
  { id: "aerodynamics", titleKey: "upgrade.aerodynamics", descriptionKey: "upgrade.aerodynamicsDescription", cost: 30, maxLevel: 5 },
  { id: "grip", titleKey: "upgrade.grip", descriptionKey: "upgrade.gripDescription", cost: 28, maxLevel: 5 },
  { id: "airControl", titleKey: "upgrade.airControl", descriptionKey: "upgrade.airControlDescription", cost: 40, maxLevel: 5 },
  { id: "trickScore", titleKey: "upgrade.trickScore", descriptionKey: "upgrade.trickScoreDescription", cost: 40, maxLevel: 5 },
  { id: "protection", titleKey: "upgrade.protection", descriptionKey: "upgrade.protectionDescription", cost: 32, maxLevel: 5 },
  { id: "coinBonus", titleKey: "upgrade.coinBonus", descriptionKey: "upgrade.coinBonusDescription", cost: 45, maxLevel: 5 },
];
const AI_DIFFICULTY_MULTIPLIERS = {
  easy: 0.75,
  medium: 0.9,
  hard: 1,
  expert: 1.15,
};
const QUALITY_PRESETS = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1024 },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048 },
  ultra: { pixelRatio: 2.5, shadows: true, shadowMapSize: 4096 },
};
const CAMERA_ANGLES = ["chase", "close", "high", "front", "side"];
const TRICK_ROTATION_PER_SECOND = 8.5;
const FULL_ROTATION = Math.PI * 2;

function loadGameSettings() {
  const defaults = {
    volume: 65,
    musicVolume: 30,
    graphics: "medium",
    controls: "wasd",
    touchControlSize: "medium",
    aiDifficulty: "medium",
    language: "da",
    cameraAngle: "chase",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return defaults;
    return {
      volume: Number.isFinite(saved.volume) ? THREE.MathUtils.clamp(saved.volume, 0, 100) : defaults.volume,
      musicVolume: Number.isFinite(saved.musicVolume)
        ? THREE.MathUtils.clamp(saved.musicVolume, 0, 100)
        : defaults.musicVolume,
      graphics: Object.hasOwn(QUALITY_PRESETS, saved.graphics) ? saved.graphics : defaults.graphics,
      controls: saved.controls === "arrows" ? "arrows" : defaults.controls,
      touchControlSize: ["small", "medium", "large"].includes(saved.touchControlSize)
        ? saved.touchControlSize
        : defaults.touchControlSize,
      aiDifficulty: Object.hasOwn(AI_DIFFICULTY_MULTIPLIERS, saved.aiDifficulty)
        ? saved.aiDifficulty
        : defaults.aiDifficulty,
      language: saved.language === "en" ? "en" : defaults.language,
      cameraAngle: CAMERA_ANGLES.includes(saved.cameraAngle) ? saved.cameraAngle : defaults.cameraAngle,
    };
  } catch {
    return defaults;
  }
}

const gameSettings = loadGameSettings();
document.documentElement.classList.toggle(
  "touch-device",
  navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches,
);
let audioContext = null;
let masterGain = null;
let musicGain = null;
let musicTimer = 0;

function translate(key, values = {}) {
  const phrase = translations[gameSettings.language]?.[key] ?? translations.da[key] ?? key;
  return phrase.replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ""));
}

function getControlsLabel() {
  const usesTouchControls = navigator.maxTouchPoints > 0
    || window.matchMedia("(pointer: coarse), (max-width: 700px)").matches;
  const controlKey = usesTouchControls
    ? "touch.joystick"
    : gameSettings.controls === "arrows"
    ? "settings.arrows"
    : "settings.wasd";
  return translate(controlKey);
}

function saveGameSettings() {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(gameSettings));
}

const TRACKS = [
  {
    id: "bakke",
    name: "Bakkedalen",
    level: "BEGYNDER",
    details: "En meget lang tur med bløde sving og flere forhindringer.",
    length: 2400,
    turns: 1.7,
    curve: 16,
    laneHalfWidth: 34,
    treeSpacing: 12,
    hazardSpacing: 23,
    flagSpacing: 21,
    maxSpeed: 17,
    drop: 120,
    rolling: 2.2,
    rampSpacing: 680,
    rampPower: 25,
    rampScale: 1,
    steering: 1.5,
    steeringAssist: 0.7,
    acceleration: 0.65,
    braking: 8,
  },
  {
    id: "skov",
    name: "Byslalomet",
    level: "ØVET",
    details: "En ekstra lang slalom gennem en snedækket by.",
    length: 3360,
    turns: 2.5,
    curve: 24,
    laneHalfWidth: 27,
    treeSpacing: 10,
    hazardSpacing: 17,
    flagSpacing: 20,
    maxSpeed: 21,
    drop: 180,
    rolling: 2.8,
    rampSpacing: 860,
    rampPower: 27,
    rampScale: 1.15,
    steering: 1.35,
    steeringAssist: 0.26,
    acceleration: 0.8,
    braking: 8.4,
  },
  {
    id: "fjeld",
    name: "Fjeldfaldet",
    level: "EKSPERT",
    details: "En ekstremt lang og hurtig rute med skarpe sving og tættere forhindringer.",
    length: 4440,
    turns: 3.5,
    curve: 30,
    laneHalfWidth: 22,
    treeSpacing: 6.5,
    hazardSpacing: 12,
    flagSpacing: 22,
    maxSpeed: 25,
    drop: 260,
    rolling: 3.8,
    rampSpacing: 640,
    rampPower: 48,
    rampScale: 1.65,
    steering: 1.1,
    steeringAssist: 0.1,
    acceleration: 1,
    braking: 8.8,
  },
];
const requestedTrack = new URLSearchParams(window.location.search).get("track");
const activeTrack = TRACKS.find((track) => track.id === requestedTrack) ?? TRACKS[0];
const trackCountWatchers = new Map();

const scene = new THREE.Scene();
scene.background = new THREE.Color("#b8cddd");
scene.fog = new THREE.Fog(
  "#dce8f1",
  105 * WORLD_SIZE_SCALE,
  activeTrack.length + 60 * WORLD_SIZE_SCALE,
);

const camera = new THREE.PerspectiveCamera(
  62,
  innerWidth / innerHeight,
  0.1,
  640 * WORLD_SIZE_SCALE,
);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[gameSettings.graphics].pixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.querySelector("#game").prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight("#eaf5ff", "#687987", 1.35));
scene.add(new THREE.AmbientLight("#b5c9d8", 0.18));
const sun = new THREE.DirectionalLight("#fff4e8", 3.2);
sun.position.set(-40, 68, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 96;
sun.shadow.camera.bottom = -164;
sun.shadow.camera.far = 440;
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);

function applyGraphicsSettings() {
  const quality = QUALITY_PRESETS[gameSettings.graphics];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.shadowMap.enabled = quality.shadows;
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  if (sun.shadow.map) {
    sun.shadow.map.dispose();
    sun.shadow.map = null;
  }
  sun.shadow.needsUpdate = true;
  renderer.setSize(innerWidth, innerHeight);
}

applyGraphicsSettings();

const mat = {
  snow: new THREE.MeshStandardMaterial({ color: "#f7fbff", roughness: 0.94 }),
  snowShade: new THREE.MeshStandardMaterial({ color: "#d8edf8", roughness: 0.95 }),
  runner: new THREE.MeshStandardMaterial({ color: "#e54f5d", roughness: 0.42, metalness: 0.16 }),
  metal: new THREE.MeshStandardMaterial({
    color: "#9badb5",
    metalness: 0.72,
    roughness: 0.28,
  }),
  goggleFrame: new THREE.MeshStandardMaterial({ color: "#253b45", roughness: 0.42 }),
  goggleLens: new THREE.MeshStandardMaterial({
    color: "#6ca9bd",
    metalness: 0.18,
    roughness: 0.22,
    emissive: "#173342",
    emissiveIntensity: 0.18,
  }),
  wood: new THREE.MeshStandardMaterial({ color: "#a86643", roughness: 0.7 }),
  coat: new THREE.MeshStandardMaterial({ color: "#ed6f5c", roughness: 0.54 }),
  hat: new THREE.MeshStandardMaterial({ color: "#ffd166", roughness: 0.6 }),
  trim: new THREE.MeshStandardMaterial({ color: "#fff4df", roughness: 0.5 }),
  pine: new THREE.MeshStandardMaterial({ color: "#356d65", roughness: 0.9 }),
  pineLight: new THREE.MeshStandardMaterial({ color: "#4b8c7d", roughness: 0.9 }),
  rock: new THREE.MeshStandardMaterial({ color: "#849aa4", roughness: 0.96 }),
  ramp: new THREE.MeshStandardMaterial({ color: "#e8f5fb", roughness: 0.88 }),
  gold: new THREE.MeshStandardMaterial({
    color: "#ffd166",
    emissive: "#aa7300",
    emissiveIntensity: 0.38,
    metalness: 0.3,
    roughness: 0.36,
  }),
  cityRoad: new THREE.MeshStandardMaterial({ color: "#edf6fb", roughness: 0.98 }),
  cityLine: new THREE.MeshStandardMaterial({ color: "#d9e3e7", roughness: 0.9 }),
  cityRoof: new THREE.MeshStandardMaterial({ color: "#e8f4fa", roughness: 0.96 }),
  cityWindow: new THREE.MeshStandardMaterial({
    color: "#ffd994",
    emissive: "#ffb642",
    emissiveIntensity: 1.1,
    roughness: 0.35,
  }),
  cityLamp: new THREE.MeshStandardMaterial({
    color: "#fff1c4",
    emissive: "#ffd27a",
    emissiveIntensity: 2.2,
    roughness: 0.25,
  }),
  cityFacades: [
    new THREE.MeshStandardMaterial({ color: "#b97762", roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: "#8699a5", roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: "#c5a77e", roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: "#687f87", roughness: 0.92 }),
  ],
  citySigns: [
    new THREE.MeshStandardMaterial({ color: "#d97258", emissive: "#551407", emissiveIntensity: 0.35 }),
    new THREE.MeshStandardMaterial({ color: "#4b8c83", emissive: "#092c25", emissiveIntensity: 0.35 }),
    new THREE.MeshStandardMaterial({ color: "#d4a84e", emissive: "#553500", emissiveIntensity: 0.35 }),
  ],
};

const clamp = THREE.MathUtils.clamp;
const smooth = (t) => t * t * (3 - 2 * t);
const normalizeAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const LANDING_ANGLE_TOLERANCE = Math.PI / 6;

function isStableLanding(flipRotation, heading) {
  const pitch = Math.abs(normalizeAngle(flipRotation));
  const yaw = Math.abs(normalizeAngle(heading));
  return pitch <= LANDING_ANGLE_TOLERANCE
    && (
      yaw <= LANDING_ANGLE_TOLERANCE
      || Math.PI - yaw <= LANDING_ANGLE_TOLERANCE
    );
}

function dampAngle(current, target, lambda, delta) {
  const difference = normalizeAngle(target - current);
  return current + difference * (1 - Math.exp(-lambda * delta));
}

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
    (distanceFromTrack - activeTrack.laneHalfWidth) / (42 * WORLD_SIZE_SCALE),
    0,
    1,
  ));
  const mountainRidge = ridgeAmount
    * (
      2.1
      + 4 * Math.sin(
        z * 0.04 / WORLD_SIZE_SCALE + x * 0.025 / WORLD_SIZE_SCALE,
      ) ** 2
    )
    * WORLD_SIZE_SCALE;
  const snowDrift = (
    Math.sin(x * 0.045 / WORLD_SIZE_SCALE + z * 0.035 / WORLD_SIZE_SCALE) * 0.12
    + Math.sin(x * 0.08 / WORLD_SIZE_SCALE - z * 0.02 / WORLD_SIZE_SCALE) * 0.055
  ) * WORLD_SIZE_SCALE;
  return groundHeight(z) + mountainRidge + snowDrift;
}

function createSnowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Kunne ikke oprette sneens tekstur.");
  const image = context.createImageData(canvas.width, canvas.height);
  for (let index = 0; index < image.data.length; index += 4) {
    const grain = 226 + Math.floor(Math.random() * 30);
    image.data[index] = grain - 8;
    image.data[index + 1] = grain;
    image.data[index + 2] = Math.min(255, grain + 5);
    image.data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(28 * WORLD_SIZE_SCALE, 44 * WORLD_SIZE_SCALE);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function createTerrain() {
  const columns = 128;
  const rows = Math.ceil((activeTrack.length + 52) * 1.65);
  const width = 160 * WORLD_SIZE_SCALE;
  const depth = activeTrack.length + 52;
  const positions = [];
  const indices = [];
  const colors = [];
  const uvs = [];

  for (let row = 0; row <= rows; row += 1) {
    const z = 16 - (row / rows) * depth;
    for (let column = 0; column <= columns; column += 1) {
      const x = -width / 2 + (column / columns) * width;
      const y = surfaceHeight(x, z);
      positions.push(x, y, z);
      const shade = 0.94 + Math.sin(
        x * 0.14 / WORLD_SIZE_SCALE + z * 0.06 / WORLD_SIZE_SCALE,
      ) * 0.035;
      colors.push(shade, shade + 0.015, shade + 0.025);
      uvs.push(column / columns, row / rows);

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
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const snowTexture = createSnowTexture();
  const snowBumpTexture = snowTexture.clone();
  snowBumpTexture.colorSpace = THREE.NoColorSpace;
  snowBumpTexture.needsUpdate = true;
  const terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: snowTexture,
    bumpMap: snowBumpTexture,
    bumpScale: 0.035,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const terrain = new THREE.Mesh(geometry, terrainMaterial);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

createTerrain();

function createCityRoad() {
  if (activeTrack.id !== "skov") return;
  const rows = Math.ceil((activeTrack.length + 28) / 3);
  const depth = activeTrack.length + 28;
  const roadHalfWidth = 6.2 * WORLD_SIZE_SCALE;
  const positions = [];
  const indices = [];

  for (let row = 0; row <= rows; row += 1) {
    const z = 12 - (row / rows) * depth;
    const center = courseCenter(z);
    const y = surfaceHeight(center, z) + 0.055;
    positions.push(center - roadHalfWidth, y, z, center + roadHalfWidth, y, z);
    if (row < rows) {
      const current = row * 2;
      indices.push(current, current + 2, current + 1, current + 1, current + 2, current + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mat.cityRoad.side = THREE.DoubleSide;
  const road = new THREE.Mesh(geometry, mat.cityRoad);
  road.receiveShadow = true;
  scene.add(road);

  for (let z = -18; z > COURSE_END_Z + 10; z -= 26 * WORLD_SIZE_SCALE) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.025, 4.5),
      mat.cityLine,
    );
    stripe.scale.setScalar(WORLD_SIZE_SCALE);
    stripe.position.set(
      courseCenter(z),
      surfaceHeight(courseCenter(z), z) + 0.09 * WORLD_SIZE_SCALE,
      z,
    );
    stripe.rotation.y = -Math.atan2(courseCenter(z - 2) - courseCenter(z + 2), 4);
    scene.add(stripe);
  }
}

createCityRoad();

const sled = new THREE.Group();
const sledDeck = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.48, 0.95, 4, 16),
  mat.runner,
);
sledDeck.scale.set(1, 1, 0.14);
sledDeck.rotation.x = -Math.PI / 2;
sledDeck.position.y = 0.35;
sledDeck.castShadow = true;
sled.add(sledDeck);

const seat = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.77), mat.wood);
seat.position.set(0, 0.43, 0.18);
seat.castShadow = true;
sled.add(seat);

for (const x of [-0.39, 0.39]) {
  const runnerPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0.12, 0.98),
    new THREE.Vector3(x, 0.12, 0.55),
    new THREE.Vector3(x, 0.12, -0.72),
    new THREE.Vector3(x, 0.19, -1.02),
    new THREE.Vector3(x, 0.34, -1.04),
    new THREE.Vector3(x, 0.39, -0.82),
  ]);
  const runner = new THREE.Mesh(
    new THREE.TubeGeometry(runnerPath, 28, 0.035, 8, false),
    mat.metal,
  );
  runner.castShadow = true;
  runner.receiveShadow = true;
  sled.add(runner);
}

for (const z of [-0.34, 0.42]) {
  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.74, 8),
    mat.metal,
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 0.2, z);
  crossbar.castShadow = true;
  sled.add(crossbar);
}

const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 10), mat.metal);
handle.rotation.z = Math.PI / 2;
handle.position.set(0, 0.59, -0.62);
sled.add(handle);
sled.position.set(courseCenter(-10), surfaceHeight(courseCenter(-10), -10) + 0.03, -10);
scene.add(sled);

function makeRider() {
  const rider = new THREE.Group();
  const pantsMaterial = new THREE.MeshStandardMaterial({ color: "#38566a", roughness: 0.78 });
  const skinMaterial = new THREE.MeshStandardMaterial({ color: "#efc49e", roughness: 0.65 });
  const gloveMaterial = new THREE.MeshStandardMaterial({ color: "#263840", roughness: 0.82 });

  function makeLimb(start, end, radius, material) {
    const direction = end.clone().sub(start);
    const length = direction.length();
    const limb = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 10),
      material,
    );
    limb.position.copy(start).add(end).multiplyScalar(0.5);
    limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    limb.castShadow = true;
    return limb;
  }

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.43, 4, 8), mat.coat);
  torso.position.set(0, 0.83, 0.12);
  torso.rotation.x = -0.22;
  torso.castShadow = true;
  rider.add(torso);

  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.38, 0.018), mat.trim);
  zipper.position.set(0, 0.82, -0.145);
  rider.add(zipper);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.13, 12), mat.trim);
  collar.position.set(0, 1.08, 0.06);
  rider.add(collar);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), skinMaterial);
  head.position.set(0, 1.31, -0.06);
  head.castShadow = true;
  rider.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    mat.hat,
  );
  helmet.scale.set(1.04, 0.88, 1.08);
  helmet.position.set(0, 1.47, -0.06);
  helmet.castShadow = true;
  rider.add(helmet);

  const goggleBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.018, 8, 24),
    mat.goggleFrame,
  );
  goggleBand.rotation.x = Math.PI / 2;
  goggleBand.position.set(0, 1.33, -0.06);
  rider.add(goggleBand);

  const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.055), mat.goggleFrame);
  goggleFrame.position.set(0, 1.33, -0.255);
  rider.add(goggleFrame);

  const goggleLens = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), mat.goggleLens);
  goggleLens.scale.set(1.05, 0.42, 0.2);
  goggleLens.position.set(0, 1.33, -0.287);
  rider.add(goggleLens);

  for (const x of [-0.16, 0.16]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.39, 3, 7), pantsMaterial);
    leg.rotation.x = -Math.PI / 2;
    leg.position.set(x, 0.39, -0.36);
    leg.castShadow = true;
    rider.add(leg);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.16, 0.38),
      new THREE.MeshStandardMaterial({ color: "#263e4d", roughness: 0.82 }),
    );
    boot.position.set(x, 0.22, -0.7);
    boot.castShadow = true;
    rider.add(boot);

    const shoulder = new THREE.Vector3(x * 1.55, 0.99, 0.02);
    const elbow = new THREE.Vector3(x * 1.65, 0.84, -0.25);
    const wrist = new THREE.Vector3(x * 1.28, 0.62, -0.55);
    rider.add(makeLimb(shoulder, elbow, 0.095, mat.coat));
    rider.add(makeLimb(elbow, wrist, 0.08, mat.coat));

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), gloveMaterial);
    glove.scale.set(1, 0.86, 1.2);
    glove.position.copy(wrist);
    glove.castShadow = true;
    rider.add(glove);
  }
  return rider;
}

sled.add(makeRider());

const rutPointCapacity = Math.ceil(activeTrack.length * 5) + 64;
const sledRuts = [-0.39, 0.39].map(() => {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(rutPointCapacity * 3);
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setDrawRange(0, 0);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: "#9badb8",
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.frustumCulled = false;
  line.renderOrder = 1;
  scene.add(line);
  return { geometry, positions, count: 0 };
});
let lastRutPosition = new THREE.Vector2();
let hasLastRutPosition = false;

function resetSledRuts() {
  for (const rut of sledRuts) {
    rut.count = 0;
    rut.geometry.setDrawRange(0, 0);
  }
  hasLastRutPosition = false;
}

function updateSledRuts() {
  const currentPosition = new THREE.Vector2(state.x, state.z);
  if (!state.started || state.crashed || state.airborne || state.speed < 1.5) {
    if (state.started) {
      lastRutPosition.copy(currentPosition);
      hasLastRutPosition = true;
    }
    return;
  }

  if (!hasLastRutPosition) {
    lastRutPosition.copy(currentPosition);
    hasLastRutPosition = true;
  }
  const distance = currentPosition.distanceTo(lastRutPosition);
  if (distance < 0.24) return;

  const sampleCount = Math.max(1, Math.ceil(distance / 0.3));
  for (let sample = 1; sample <= sampleCount; sample += 1) {
    const progress = sample / sampleCount;
    const centerX = THREE.MathUtils.lerp(lastRutPosition.x, currentPosition.x, progress);
    const centerZ = THREE.MathUtils.lerp(lastRutPosition.y, currentPosition.y, progress);
    for (let rutIndex = 0; rutIndex < sledRuts.length; rutIndex += 1) {
      const rut = sledRuts[rutIndex];
      if (rut.count >= rutPointCapacity) continue;
      const offset = new THREE.Vector3(rutIndex === 0 ? -0.39 : 0.39, 0, 0)
        .applyEuler(sled.rotation);
      const x = centerX + offset.x;
      const z = centerZ + offset.z;
      const index = rut.count * 3;
      rut.positions[index] = x;
      rut.positions[index + 1] = surfaceHeight(x, z) + 0.018;
      rut.positions[index + 2] = z;
      rut.count += 1;
      rut.geometry.setDrawRange(0, rut.count);
      rut.geometry.attributes.position.needsUpdate = true;
    }
  }
  lastRutPosition.copy(currentPosition);
}

const sprayTextureCanvas = document.createElement("canvas");
sprayTextureCanvas.width = 32;
sprayTextureCanvas.height = 32;
const sprayContext = sprayTextureCanvas.getContext("2d");
if (!sprayContext) throw new Error("Kunne ikke oprette snepartiklernes tekstur.");
const sprayGradient = sprayContext.createRadialGradient(16, 16, 1, 16, 16, 16);
sprayGradient.addColorStop(0, "rgba(255,255,255,0.9)");
sprayGradient.addColorStop(1, "rgba(255,255,255,0)");
sprayContext.fillStyle = sprayGradient;
sprayContext.fillRect(0, 0, 32, 32);
const sprayTexture = new THREE.CanvasTexture(sprayTextureCanvas);
sprayTexture.colorSpace = THREE.SRGBColorSpace;
const sprayCount = 64;
const sprayPositions = new Float32Array(sprayCount * 3);
const sprayColors = new Float32Array(sprayCount * 3);
const sprayGeometry = new THREE.BufferGeometry();
sprayGeometry.setAttribute("position", new THREE.BufferAttribute(sprayPositions, 3));
sprayGeometry.setAttribute("color", new THREE.BufferAttribute(sprayColors, 3));
const spray = new THREE.Points(
  sprayGeometry,
  new THREE.PointsMaterial({
    color: "#ffffff",
    size: 0.22,
    map: sprayTexture,
    transparent: true,
    opacity: 0.72,
    alphaTest: 0.02,
    vertexColors: true,
    depthWrite: false,
    sizeAttenuation: true,
  }),
);
spray.frustumCulled = false;
spray.renderOrder = 2;
scene.add(spray);
const snowParticles = Array.from({ length: sprayCount }, () => ({
  life: 0,
  maxLife: 1,
  position: new THREE.Vector3(0, -100, 0),
  velocity: new THREE.Vector3(),
}));
let sprayCursor = 0;
let sprayEmission = 0;

function emitSnowSpray() {
  const particle = snowParticles[sprayCursor];
  sprayCursor = (sprayCursor + 1) % sprayCount;
  const position = new THREE.Vector3(
    (Math.random() - 0.5) * 0.75,
    0.12,
    0.82,
  ).applyEuler(sled.rotation).add(sled.position);
  position.y = surfaceHeight(position.x, position.z) + 0.08;
  particle.position.copy(position);
  particle.velocity.set(
    (Math.random() - 0.5) * 1.4 + state.lateralVelocity * 0.08,
    0.35 + Math.random() * 1.35,
    state.speed * 0.075 + Math.random() * 1.2,
  );
  particle.life = 0.4 + Math.random() * 0.35;
  particle.maxLife = particle.life;
}

function updateSnowSpray(delta) {
  if (state.started && !state.airborne && state.speed > 5) {
    sprayEmission += Math.min(28, state.speed * 0.42 + Math.abs(state.lateralVelocity) * 2) * delta;
    while (sprayEmission >= 1) {
      emitSnowSpray();
      sprayEmission -= 1;
    }
  } else {
    sprayEmission = 0;
  }

  for (let index = 0; index < snowParticles.length; index += 1) {
    const particle = snowParticles[index];
    const vertex = index * 3;
    if (particle.life > 0) {
      particle.life = Math.max(0, particle.life - delta);
      particle.velocity.y -= 2.8 * delta;
      particle.velocity.multiplyScalar(Math.exp(-1.1 * delta));
      particle.position.addScaledVector(particle.velocity, delta);
      const fade = particle.life / particle.maxLife;
      sprayPositions[vertex] = particle.position.x;
      sprayPositions[vertex + 1] = particle.position.y;
      sprayPositions[vertex + 2] = particle.position.z;
      sprayColors[vertex] = fade * 0.78;
      sprayColors[vertex + 1] = fade * 0.9;
      sprayColors[vertex + 2] = fade;
    } else {
      sprayPositions[vertex + 1] = -100;
      sprayColors[vertex] = 0;
      sprayColors[vertex + 1] = 0;
      sprayColors[vertex + 2] = 0;
    }
  }
  sprayGeometry.attributes.position.needsUpdate = true;
  sprayGeometry.attributes.color.needsUpdate = true;
}

function makeRacerSled(sledColor, coatColor) {
  const racer = sled.clone(true);
  const runnerMaterial = new THREE.MeshStandardMaterial({
    color: sledColor,
    roughness: 0.42,
    metalness: 0.16,
  });
  const coatMaterial = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.54 });
  racer.userData.customMaterials = [runnerMaterial, coatMaterial];
  racer.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object.material === mat.runner) object.material = runnerMaterial;
    if (object.material === mat.coat) object.material = coatMaterial;
  });
  return racer;
}

function makeGhostSled(color) {
  const ghost = makeRacerSled(color, color);
  const ghostMaterials = [];
  ghost.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
    const transparentMaterials = sourceMaterials.map((material) => {
      const transparent = material.clone();
      transparent.transparent = true;
      transparent.opacity = 0.44;
      transparent.depthWrite = false;
      if (transparent instanceof THREE.MeshStandardMaterial) {
        transparent.color.lerp(new THREE.Color("#73ddf4"), 0.35);
        transparent.emissive.set("#56cdeb");
        transparent.emissiveIntensity = 0.2;
      }
      ghostMaterials.push(transparent);
      return transparent;
    });
    object.material = Array.isArray(object.material)
      ? transparentMaterials
      : transparentMaterials[0];
    object.castShadow = false;
    object.receiveShadow = false;
    object.renderOrder = 2;
  });
  ghost.userData.customMaterials?.forEach((material) => material.dispose());
  ghost.userData.customMaterials = [];
  ghost.userData.ghostMaterials = ghostMaterials;
  return ghost;
}

const aiRacers = [
  { lane: -2.6 * WORLD_SIZE_SCALE, pace: 0.84, color: "#3d78c5", coat: "#60a9e8", phase: 0 },
  { lane: 2.6 * WORLD_SIZE_SCALE, pace: 0.96, color: "#c56a32", coat: "#f08c56", phase: Math.PI },
].map((racer) => {
  const group = makeRacerSled(racer.color, racer.coat);
  group.visible = false;
  scene.add(group);
  return { ...racer, group, x: 0, z: -10, speed: 0, finished: false };
});

function makePine(x, z, size = 1) {
  pineInstances.push({ x, z, size });
  obstacles.push({
    x,
    z,
    radius: 0.72 * size * WORLD_SIZE_SCALE,
    height: 3.2 * size * WORLD_SIZE_SCALE,
  });
}

function renderPineInstances() {
  if (pineInstances.length === 0) return;
  const parts = [
    { geometry: new THREE.CylinderGeometry(0.13, 0.2, 1.15, 7), material: mat.wood, y: 0.58 },
    { geometry: new THREE.ConeGeometry(1.05, 1.45, 8), material: mat.pine, y: 1.22 },
    { geometry: new THREE.ConeGeometry(0.85, 1.45, 8), material: mat.pineLight, y: 1.88 },
    { geometry: new THREE.ConeGeometry(0.65, 1.45, 8), material: mat.pine, y: 2.54 },
  ];
  const instance = new THREE.Object3D();
  for (const part of parts) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, pineInstances.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pineInstances.forEach((pine, index) => {
      const size = pine.size * WORLD_SIZE_SCALE;
      instance.position.set(
        pine.x,
        surfaceHeight(pine.x, pine.z) + part.y * size,
        pine.z,
      );
      instance.scale.setScalar(size);
      instance.updateMatrix();
      mesh.setMatrixAt(index, instance.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

const pineInstances = [];
const obstacles = [];
const ramps = [];

function makeRock(x, z, size = 0.9) {
  size *= WORLD_SIZE_SCALE;
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), mat.rock);
  rock.scale.set(1.2, 0.82, 1);
  rock.position.set(x, surfaceHeight(x, z) + size * 0.48, z);
  rock.rotation.set(0.13, z * 0.1, 0.18);
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);
  obstacles.push({ x, z, radius: size, height: size * 0.9 });
}

function makeSnowPile(x, z, size = 1.1) {
  size *= WORLD_SIZE_SCALE;
  const pile = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), mat.snowShade);
  pile.scale.y = 0.58;
  pile.position.set(x, surfaceHeight(x, z) + size * 0.42, z);
  pile.castShadow = true;
  pile.receiveShadow = true;
  scene.add(pile);
  obstacles.push({ x, z, radius: size * 0.88, height: size * 0.8 });
}

function makeLog(x, z) {
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.22 * WORLD_SIZE_SCALE,
      0.28 * WORLD_SIZE_SCALE,
      2.8 * WORLD_SIZE_SCALE,
      8,
    ),
    mat.wood,
  );
  log.rotation.z = Math.PI / 2;
  log.position.set(x, surfaceHeight(x, z) + 0.25 * WORLD_SIZE_SCALE, z);
  log.castShadow = true;
  scene.add(log);
  obstacles.push({
    x,
    z,
    radius: 1.25 * WORLD_SIZE_SCALE,
    height: 0.5 * WORLD_SIZE_SCALE,
  });
}

function makeJumpRamp(x, z, side) {
  const width = (activeTrack.id === "skov" ? 9 : 8)
    * WORLD_SIZE_SCALE
    * activeTrack.rampScale;
  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(
      width,
      1.1 * WORLD_SIZE_SCALE * activeTrack.rampScale,
      6.5 * WORLD_SIZE_SCALE * activeTrack.rampScale,
    ),
    mat.ramp,
  );
  ramp.position.set(
    x,
    surfaceHeight(x, z) + 0.42 * WORLD_SIZE_SCALE * activeTrack.rampScale,
    z,
  );
  ramp.rotation.x = 0.31;
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  scene.add(ramp);
  ramps.push({ x, z, width, used: false });

  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(
      0.24 * WORLD_SIZE_SCALE * activeTrack.rampScale,
      0.72 * WORLD_SIZE_SCALE * activeTrack.rampScale,
      5,
    ),
    mat.gold,
  );
  marker.position.set(
    x + side * (width * 0.58),
    surfaceHeight(x, z) + 1.6 * WORLD_SIZE_SCALE * activeTrack.rampScale,
    z,
  );
  marker.castShadow = true;
  scene.add(marker);
}

function makeCityBuilding(x, z, width, depth, height, side, variant) {
  const building = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    mat.cityFacades[variant % mat.cityFacades.length],
  );
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  building.add(body);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.45, 0.42, depth + 0.45),
    mat.cityRoof,
  );
  roof.position.y = height + 0.2;
  roof.castShadow = true;
  roof.receiveShadow = true;
  building.add(roof);

  const roadSideX = -side * (width / 2 + 0.06);
  const floors = Math.max(2, Math.floor((height - 1.5) / 3));
  const windows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 1.15, 0.82),
    mat.cityWindow,
    floors * 3,
  );
  const windowTransform = new THREE.Object3D();
  let windowIndex = 0;
  for (let floor = 0; floor < floors; floor += 1) {
    for (const windowZ of [-depth * 0.28, 0, depth * 0.28]) {
      windowTransform.position.set(roadSideX, 1.55 + floor * 2.85, windowZ);
      windowTransform.updateMatrix();
      windows.setMatrixAt(windowIndex, windowTransform.matrix);
      windowIndex += 1;
    }
  }
  windows.instanceMatrix.needsUpdate = true;
  building.add(windows);

  const storefront = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.62, 2.5),
    mat.citySigns[variant % mat.citySigns.length],
  );
  storefront.position.set(roadSideX, 2.55, -depth * 0.08);
  building.add(storefront);

  building.position.set(x, surfaceHeight(x, z), z);
  building.scale.setScalar(WORLD_SIZE_SCALE);
  building.rotation.y = -Math.atan2(courseCenter(z - 2) - courseCenter(z + 2), 4) * 0.45;
  scene.add(building);
}

function makeStreetLamp(x, z, side) {
  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.11, 5, 8),
    mat.wood,
  );
  pole.position.y = 2.5;
  pole.castShadow = true;
  lamp.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1), mat.wood);
  arm.position.set(-side * 0.52, 4.65, 0);
  lamp.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.52), mat.cityLamp);
  head.position.set(-side * 0.92, 4.55, 0);
  lamp.add(head);
  lamp.position.set(x, surfaceHeight(x, z), z);
  lamp.scale.setScalar(WORLD_SIZE_SCALE);
  lamp.rotation.y = -Math.atan2(courseCenter(z - 2) - courseCenter(z + 2), 4) * 0.45;
  scene.add(lamp);
}

if (activeTrack.id === "skov") {
  for (
    let index = 0, z = -34;
    z > COURSE_END_Z + 30;
    index += 1, z -= 44 * WORLD_SIZE_SCALE
  ) {
    for (const side of [-1, 1]) {
      const width = 9 + (index % 3) * 1.5;
      const depth = 26 + (index % 3) * 3;
      const height = 9 + (index % 4) * 3.1;
      const x = courseCenter(z) + side * (
        activeTrack.laneHalfWidth + 4 * WORLD_SIZE_SCALE + width * WORLD_SIZE_SCALE / 2
      );
      makeCityBuilding(x, z, width, depth, height, side, index + (side > 0 ? 1 : 0));
      const lampZ = z + 15 * WORLD_SIZE_SCALE;
      const lampX = courseCenter(lampZ)
        + side * (activeTrack.laneHalfWidth + 2.4 * WORLD_SIZE_SCALE);
      makeStreetLamp(lampX, lampZ, side);
    }
  }
} else {
  for (
    let index = 0, z = -19;
    z > COURSE_END_Z + 7;
    index += 1, z -= activeTrack.treeSpacing
  ) {
    const center = courseCenter(z);
    const offset = Math.sin(index * 1.7) * 1.3;
    const treeLine = activeTrack.laneHalfWidth + 1.7 * WORLD_SIZE_SCALE;
    makePine(center - treeLine + offset, z, 0.86 + (index % 3) * 0.12);
    makePine(center + treeLine - offset, z - 3.5, 0.9 + (index % 2) * 0.18);
  }
}

for (
  let index = 0, z = -48;
  z > COURSE_END_Z + 15;
  index += 1, z -= activeTrack.rampSpacing
) {
  if (activeTrack.id === "fjeld" && index === 0) continue;
  const side = index % 2 === 0 ? -1 : 1;
  const x = courseCenter(z) + side * activeTrack.laneHalfWidth * 0.18;
  makeJumpRamp(x, z, side);
}

for (
  let index = 0, z = -30;
  z > COURSE_END_Z + 12;
  index += 1, z -= Math.max(10, activeTrack.hazardSpacing * 0.62) * WORLD_SIZE_SCALE
) {
  const side = index % 2 === 0 ? -1 : 1;
  const x = courseCenter(z) + side * (6 + (index % 3) * 1.4) * WORLD_SIZE_SCALE;
  const nearRamp = ramps.some((ramp) => (
    Math.abs(ramp.z - z) < 6 * WORLD_SIZE_SCALE
    && Math.abs(ramp.x - x) < ramp.width
  ));
  if (nearRamp) continue;
  if (index % 3 === 0) makeRock(x, z, 0.8 + (index % 2) * 0.18);
  else if (index % 3 === 1) makeSnowPile(x, z, 0.9 + (index % 2) * 0.2);
  else makeLog(x, z);
}

for (let index = 0, z = -24; z > COURSE_END_Z - 12; index += 1, z -= 14) {
  for (const side of [-1, 1]) {
    const x = courseCenter(z) + side * (
      activeTrack.laneHalfWidth
      + (19 + Math.sin(index * 1.4) * 5) * WORLD_SIZE_SCALE
    );
    makePine(x, z, 1.2 + (index % 3) * 0.2);
  }
}

renderPineInstances();

const flags = [];
for (
  let z = -28;
  z > COURSE_END_Z + 8;
  z -= activeTrack.flagSpacing * WORLD_SIZE_SCALE
) {
  for (const side of [-1, 1]) {
    const x = courseCenter(z)
      + side * (activeTrack.laneHalfWidth + 2.5 * WORLD_SIZE_SCALE);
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
    flag.scale.setScalar(WORLD_SIZE_SCALE);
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
  gate.scale.setScalar(WORLD_SIZE_SCALE);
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
  cloud.position.set(
    (Math.random() - 0.5) * 130 * WORLD_SIZE_SCALE,
    (20 + Math.random() * 28) * WORLD_SIZE_SCALE,
    -20 - Math.random() * 180 * WORLD_SIZE_SCALE,
  );
  cloud.scale.setScalar(WORLD_SIZE_SCALE);
  cloud.userData.speed = 0.12 + Math.random() * 0.18;
  scene.add(cloud);
  clouds.push(cloud);
}

const keys = new Set();
const state = {
  started: false,
  paused: false,
  won: false,
  crashed: false,
  respawnTimer: 0,
  respawnX: 0,
  respawnZ: 0,
  jumpRequested: false,
  popCharging: false,
  popCharge: 0,
  airborne: false,
  airHeight: 0,
  verticalVelocity: 0,
  flipRotation: 0,
  spinRotation: 0,
  flipDirection: 0,
  spinDirection: 0,
  flipProgress: 0,
  spinProgress: 0,
  completedFlips: 0,
  completedSpins: 0,
  facingYaw: 0,
  airborneTrickPoints: 0,
  trickPoints: 0,
  coinsEarned: 0,
  x: courseCenter(-10),
  z: -10,
  speed: 0,
  steering: 0,
  lateralVelocity: 0,
  messageTimer: 0,
  aiRace: false,
  onlineRace: false,
};
const playerSessionId = globalThis.crypto?.randomUUID?.()
  ?? `player-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let isGuest = false;
let playerProgress = { coins: 0, upgrades: { ...DEFAULT_UPGRADES } };
let currentProgressOwner = null;
let multiplayerChannel = null;
let multiplayerMode = null;
let lastOnlineBroadcast = 0;
const remotePlayers = new Map();
const cameraTarget = new THREE.Vector3();
const cameraPosition = new THREE.Vector3();
const clock = new THREE.Clock();
let elapsed = 0;

const messageElement = document.querySelector("#message");
const scoreElement = document.querySelector("#score");
const modeElement = document.querySelector("#mode");
const trickStatusElement = document.querySelector("#trick-status");
const popStatusElement = document.querySelector("#pop-status");
const androidDownloadLink = document.querySelector("#android-download-link");
if (Capacitor.isNativePlatform()) androidDownloadLink.remove();
else androidDownloadLink.hidden = false;
const progressElement = document.querySelector("#progress");
const winScreen = document.querySelector("#win-screen");
const menuScreen = document.querySelector("#menu-screen");
const pauseScreen = document.querySelector("#pause-screen");
const authPanel = document.querySelector("#auth-panel");
const trackSelectPanel = document.querySelector("#track-select-panel");
const settingsPanel = document.querySelector("#settings-panel");
const shopPanel = document.querySelector("#shop-panel");
const authForm = document.querySelector("#auth-form");
const authUsernameGroup = document.querySelector("#auth-username-group");
const authUsername = document.querySelector("#auth-username");
const authEmail = document.querySelector("#auth-email");
const authPassword = document.querySelector("#auth-password");
const authMessage = document.querySelector("#auth-message");
const authTitle = document.querySelector("#auth-title");
const authSubmit = document.querySelector("#auth-submit");
const authToggle = document.querySelector("#auth-toggle");
const displayNameInput = document.querySelector("#display-name-input");
const usernameMessage = document.querySelector("#username-message");
const volumeSlider = document.querySelector("#volume-slider");
const volumeValue = document.querySelector("#volume-value");
const musicSlider = document.querySelector("#music-slider");
const musicValue = document.querySelector("#music-value");
const graphicsQuality = document.querySelector("#graphics-quality");
const cameraAngleSelect = document.querySelector("#camera-angle");
const controlLayout = document.querySelector("#control-layout");
const touchControlSizeSelect = document.querySelector("#touch-control-size");
const aiDifficultySelect = document.querySelector("#ai-difficulty");
const languageSelect = document.querySelector("#language-select");
const authLanguageSelect = document.querySelector("#auth-language-select");
const accountLabel = document.querySelector("#account-label");
const accountEmail = document.querySelector("#account-email");
const onlineActions = document.querySelector("#online-actions");
const onlineLoginNote = document.querySelector("#multiplayer-login-note");
const onlineLobby = document.querySelector("#online-lobby");
const onlineStatus = document.querySelector("#multiplayer-status");
const roomCodeRow = document.querySelector("#room-code-row");
const raceResult = document.querySelector("#race-result");
let authUser = null;
let authMode = "login";
let currentMessage = { key: "hud.chooseCourse", values: {}, seconds: 2.4 };
let currentAuthMessage = null;
let currentOnlineMessage = null;
let currentShopMessage = null;
let currentLegalTab = "terms";

function setAuthMessage(key, values = {}) {
  currentAuthMessage = { key, values };
  authMessage.textContent = translate(key, values);
}

function setOnlineMessage(key, values = {}) {
  currentOnlineMessage = { key, values };
  onlineStatus.textContent = translate(key, values);
}

function setShopMessage(key, values = {}) {
  currentShopMessage = { key, values };
  document.querySelector("#shop-status").textContent = translate(key, values);
}

function getProgressOwner() {
  return isGuest ? "guest" : authUser?.id ?? null;
}

function loadPlayerProgress(owner) {
  const defaults = { coins: 0, upgrades: { ...DEFAULT_UPGRADES } };
  try {
    const saved = JSON.parse(localStorage.getItem(`${PLAYER_SAVE_KEY}:${owner}`) ?? "null");
    if (!saved || typeof saved !== "object") return defaults;
    const upgrades = { ...DEFAULT_UPGRADES };
    for (const definition of UPGRADE_CATALOG) {
      const level = saved.upgrades?.[definition.id];
      if (Number.isInteger(level)) {
        upgrades[definition.id] = THREE.MathUtils.clamp(level, 0, definition.maxLevel);
      }
    }
    return {
      coins: Number.isSafeInteger(saved.coins) && saved.coins >= 0 ? saved.coins : 0,
      upgrades,
    };
  } catch (error) {
    console.warn("Could not load saved game progress:", error);
    return defaults;
  }
}

function savePlayerProgress() {
  const owner = getProgressOwner();
  if (!owner) return false;
  try {
    localStorage.setItem(`${PLAYER_SAVE_KEY}:${owner}`, JSON.stringify(playerProgress));
    return true;
  } catch (error) {
    console.error("Could not save game progress:", error);
    return false;
  }
}

function getUpgradeLevel(id) {
  return playerProgress.upgrades[id] ?? 0;
}

function getUpgradeCost(definition) {
  return Math.round(definition.cost * 1.65 ** getUpgradeLevel(definition.id));
}

function updateWalletDisplay() {
  const balance = String(playerProgress.coins);
  document.querySelector("#wallet-balance").textContent = balance;
  document.querySelector("#hud-wallet").textContent = balance;
}

function applyPlayerAppearance() {
  const styles = [
    { coat: "#ed6f5c", sled: "#e54f5d", hat: "#ffd166" },
    { coat: "#4b79ae", sled: "#4f91cc", hat: "#f6f7ff" },
    { coat: "#378c73", sled: "#3fa080", hat: "#ffc85c" },
    { coat: "#805bad", sled: "#9068bd", hat: "#f2c8e8" },
    { coat: "#414e59", sled: "#e3a83c", hat: "#df5f68" },
  ];
  const style = styles[getUpgradeLevel("appearance")];
  mat.coat.color.set(style.coat);
  mat.runner.color.set(style.sled);
  mat.hat.color.set(style.hat);
}

function renderUpgradeShop() {
  const list = document.querySelector("#upgrade-list");
  if (!list) return;
  list.replaceChildren();
  for (const definition of UPGRADE_CATALOG) {
    const level = getUpgradeLevel(definition.id);
    const atMaximum = level >= definition.maxLevel;
    const cost = getUpgradeCost(definition);
    const card = document.createElement("article");
    card.className = "upgrade-card";
    const title = document.createElement("h4");
    title.textContent = translate(definition.titleKey);
    const description = document.createElement("p");
    description.textContent = translate(definition.descriptionKey);
    const levelLabel = document.createElement("span");
    levelLabel.className = "upgrade-level";
    levelLabel.textContent = translate("shop.level", { level, maxLevel: definition.maxLevel });
    const buyButton = document.createElement("button");
    buyButton.type = "button";
    buyButton.disabled = atMaximum || playerProgress.coins < cost;
    buyButton.textContent = translate(atMaximum ? "shop.maxLevel" : "shop.buy", { cost });
    buyButton.addEventListener("click", () => buyUpgrade(definition));
    card.append(title, description, levelLabel, buyButton);
    list.append(card);
  }
}

function loadProgressForCurrentPlayer() {
  const owner = getProgressOwner();
  if (!owner || owner === currentProgressOwner) return;
  currentProgressOwner = owner;
  playerProgress = loadPlayerProgress(owner);
  updateWalletDisplay();
  applyPlayerAppearance();
  renderUpgradeShop();
}

function buyUpgrade(definition) {
  const level = getUpgradeLevel(definition.id);
  if (level >= definition.maxLevel) return;
  const cost = getUpgradeCost(definition);
  if (playerProgress.coins < cost) {
    setShopMessage("shop.notEnoughCoins");
    return;
  }
  playerProgress.coins -= cost;
  playerProgress.upgrades[definition.id] = level + 1;
  if (!savePlayerProgress()) {
    playerProgress.coins += cost;
    playerProgress.upgrades[definition.id] = level;
    setShopMessage("shop.saveError");
    return;
  }
  updateWalletDisplay();
  applyPlayerAppearance();
  renderUpgradeShop();
  setShopMessage("shop.upgradeBought");
}

function awardRoundCoins() {
  const trickBonus = Math.floor(state.trickPoints / 100);
  const reward = Math.min(
    100,
    Math.max(
      1,
      Math.floor(
        (5 + trickBonus) * (1 + getUpgradeLevel("coinBonus") * 0.15) / 2,
      ),
    ),
  );
  playerProgress.coins += reward;
  state.coinsEarned = reward;
  if (!savePlayerProgress()) {
    playerProgress.coins -= reward;
    state.coinsEarned = 0;
    setMessage("shop.saveError");
    return;
  }
  updateWalletDisplay();
  renderUpgradeShop();
}

function getAuthErrorMessage(error) {
  const errorKeys = {
    invalid_credentials: "auth.error.invalidCredentials",
    email_not_confirmed: "auth.error.emailNotConfirmed",
    user_already_exists: "auth.error.accountExists",
    weak_password: "auth.error.weakPassword",
    over_request_rate_limit: "auth.error.rateLimit",
  };
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (typeof code === "string" && Object.hasOwn(errorKeys, code)) {
    return translate(errorKeys[code]);
  }
  return error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : translate("message.tryAgain");
}

function getPlayerName() {
  const displayName = authUser?.user_metadata?.display_name;
  return isGuest
    ? translate("account.guest")
    : typeof displayName === "string" && displayName.trim()
      ? displayName.trim().slice(0, 24)
      : authUser?.email?.split("@")[0]?.slice(0, 24) ?? translate("account.defaultName");
}

function updateRemotePlayer(payload) {
  if (!payload || typeof payload !== "object") return;
  const { playerId, trackId } = payload;
  if (
    typeof playerId !== "string"
    || playerId === playerSessionId
    || trackId !== activeTrack.id
    || !Number.isFinite(payload.x)
    || !Number.isFinite(payload.z)
  ) return;

  let remote = remotePlayers.get(playerId);
  if (!remote) {
    const palette = ["#4c86ca", "#d27a3c", "#7056b8", "#3b9b7c"];
    let hash = 0;
    for (const character of playerId) hash = (hash * 31 + character.charCodeAt(0)) | 0;
    const color = palette[(hash >>> 0) % palette.length];
    const group = makeGhostSled(color);
    scene.add(group);
    remote = {
      group,
      target: new THREE.Vector3(),
      targetRotation: new THREE.Euler(),
      initialized: false,
    };
    remotePlayers.set(playerId, remote);
  }

  remote.target.set(
    clamp(payload.x, -50, 50),
    clamp(Number.isFinite(payload.airHeight) ? payload.airHeight : 0, 0, 40),
    clamp(payload.z, COURSE_END_Z - 20, 2),
  );
  const rotationY = Number.isFinite(payload.rotationY)
    ? payload.rotationY
    : Number.isFinite(payload.rotation) ? payload.rotation : 0;
  remote.targetRotation.set(
    normalizeAngle(Number.isFinite(payload.rotationX) ? payload.rotationX : 0),
    normalizeAngle(rotationY),
    normalizeAngle(Number.isFinite(payload.rotationZ) ? payload.rotationZ : 0),
  );
  if (!remote.initialized) {
    remote.group.position.set(
      remote.target.x,
      surfaceHeight(remote.target.x, remote.target.z) + 0.03 + remote.target.y,
      remote.target.z,
    );
    remote.group.rotation.copy(remote.targetRotation);
    remote.initialized = true;
  }
}

function disposeRemoteGroup(group) {
  group.removeFromParent();
  group.userData.customMaterials?.forEach((material) => material.dispose());
  group.userData.ghostMaterials?.forEach((material) => material.dispose());
}

function clearRemotePlayers() {
  for (const { group } of remotePlayers.values()) {
    disposeRemoteGroup(group);
  }
  remotePlayers.clear();
}

function updatePresencePlayers() {
  if (!multiplayerChannel) return;
  const presence = multiplayerChannel.presenceState();
  const activeIds = new Set();
  let count = 0;
  for (const entries of Object.values(presence)) {
    for (const entry of entries) {
      count += 1;
      if (typeof entry.playerId !== "string" || entry.playerId === playerSessionId) continue;
      activeIds.add(entry.playerId);
      updateRemotePlayer(entry);
    }
  }
  for (const playerId of remotePlayers.keys()) {
    if (!activeIds.has(playerId)) {
      const { group } = remotePlayers.get(playerId);
      disposeRemoteGroup(group);
      remotePlayers.delete(playerId);
    }
  }
  if (multiplayerMode === "public") {
    setTrackPlayerCount(activeTrack.id, count);
    setOnlineMessage("online.publicReady", {
      players: Math.max(1, count),
    });
  }
}

function setTrackPlayerCount(trackId, count) {
  for (const element of document.querySelectorAll("[data-track-player-count]")) {
    if (element.dataset.trackPlayerCount === trackId) {
      element.textContent = Number.isSafeInteger(count) ? String(count) : "—";
    }
  }
}

function updateTrackPlayerCountFromChannel(trackId, channel) {
  let count = 0;
  for (const entries of Object.values(channel.presenceState())) {
    count += entries.length;
  }
  setTrackPlayerCount(trackId, count);
}

function startTrackCountWatchers() {
  if (!supabase || (!authUser && !isGuest)) return;
  for (const track of TRACKS) {
    if (
      trackCountWatchers.has(track.id)
      || (multiplayerMode === "public" && activeTrack.id === track.id && multiplayerChannel)
    ) {
      continue;
    }
    const channel = supabase.channel(`the-ride:public:${track.id}`, {
      config: {
        presence: { key: `count-viewer:${playerSessionId}:${track.id}` },
      },
    });
    trackCountWatchers.set(track.id, channel);
    channel
      .on("presence", { event: "sync" }, () => {
        if (trackCountWatchers.get(track.id) === channel) {
          updateTrackPlayerCountFromChannel(track.id, channel);
        }
      })
      .subscribe((status) => {
        if (
          status === "CHANNEL_ERROR"
          || status === "TIMED_OUT"
          || status === "CLOSED"
        ) {
          setTrackPlayerCount(track.id, null);
          console.warn(`Could not load online player count for ${track.id}:`, status);
        }
      });
  }
}

async function stopTrackCountWatcher(trackId) {
  const channel = trackCountWatchers.get(trackId);
  if (!channel || !supabase) return;
  trackCountWatchers.delete(trackId);
  setTrackPlayerCount(trackId, null);
  try {
    const result = await supabase.removeChannel(channel);
    if (result !== "ok") {
      console.warn(`Could not cleanly stop the ${trackId} player-count channel:`, result);
    }
  } catch (error) {
    console.error(`Could not stop the ${trackId} player-count channel:`, error);
  }
}

async function stopTrackCountWatchers() {
  await Promise.all(TRACKS.map((track) => stopTrackCountWatcher(track.id)));
}

function showOnlineError(error) {
  setOnlineMessage("online.error", {
    error: getAuthErrorMessage(error),
  });
  onlineActions.classList.toggle("hidden", !authUser);
  onlineLobby.classList.remove("hidden");
}

function getOnlinePayload() {
  return {
    playerId: playerSessionId,
    name: getPlayerName(),
    trackId: activeTrack.id,
    x: state.x,
    z: state.z,
    airHeight: state.airHeight,
    rotation: normalizeAngle(sled.rotation.y),
    rotationX: normalizeAngle(sled.rotation.x),
    rotationY: normalizeAngle(sled.rotation.y),
    rotationZ: normalizeAngle(sled.rotation.z),
  };
}

async function leaveOnlineGame({ restoreTrackCounts = true } = {}) {
  const channel = multiplayerChannel;
  multiplayerChannel = null;
  multiplayerMode = null;
  state.onlineRace = false;
  try {
    if (channel && supabase) {
      const result = await supabase.removeChannel(channel);
      if (result !== "ok") {
        console.warn("Could not cleanly leave the online room:", result);
        setOnlineMessage("online.error", { error: result });
      }
    }
  } catch (error) {
    console.error("Could not leave the online room:", error);
    setOnlineMessage("online.error", {
      error: getAuthErrorMessage(error),
    });
  } finally {
    clearRemotePlayers();
    onlineActions.classList.toggle("hidden", !authUser);
    onlineLobby.classList.add("hidden");
    roomCodeRow.classList.add("hidden");
    if (restoreTrackCounts) startTrackCountWatchers();
  }
}

async function joinOnlineGame(topic, mode, roomCode = "") {
  if (!supabase || !authUser) {
    setOnlineMessage("online.loginRequired");
    return;
  }
  if (multiplayerChannel) await leaveOnlineGame({ restoreTrackCounts: false });
  if (mode === "public") {
    await stopTrackCountWatcher(activeTrack.id);
  } else {
    startTrackCountWatchers();
  }
  multiplayerMode = mode;
  setOnlineMessage("online.connecting");
  onlineActions.classList.add("hidden");
  onlineLobby.classList.remove("hidden");
  roomCodeRow.classList.toggle("hidden", !roomCode);
  document.querySelector("#room-code").textContent = roomCode;

  const channel = supabase.channel(topic, {
    config: {
      broadcast: { self: false },
      presence: { key: playerSessionId },
    },
  });
  multiplayerChannel = channel;
  channel
    .on("presence", { event: "sync" }, updatePresencePlayers)
    .on("broadcast", { event: "player-state" }, ({ payload }) => {
      updateRemotePlayer(payload);
    })
    .on("broadcast", { event: "race-start" }, ({ payload }) => {
      if (payload?.trackId === activeTrack.id && (!state.started || state.won)) {
        restartGame({ online: true });
      }
    })
    .subscribe(async (status) => {
      if (multiplayerChannel !== channel) return;
      if (status === "SUBSCRIBED") {
        try {
          const result = await channel.track(getOnlinePayload());
          if (result !== "ok") {
            await leaveOnlineGame();
            showOnlineError(result);
            return;
          }
        } catch (error) {
          await leaveOnlineGame();
          showOnlineError(error);
          return;
        }
        setOnlineMessage(
          mode === "public" ? "online.publicReady" : roomCode ? "online.privateReady" : "online.privateJoined",
          { players: 1 },
        );
        updatePresencePlayers();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        showOnlineError(status);
      }
    });
}

function makeRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure random numbers are unavailable in this browser.");
  }
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

async function startOnlineRace() {
  if (!multiplayerChannel) return;
  try {
    const result = await multiplayerChannel.send({
      type: "broadcast",
      event: "race-start",
      payload: { trackId: activeTrack.id },
    });
    if (result !== "ok") {
      showOnlineError(result);
      return;
    }
  } catch (error) {
    showOnlineError(error);
    return;
  }
  restartGame({ online: true });
}

document.querySelector("#selected-track-name").textContent = activeTrack.name;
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

function updateAuthPanel(user) {
  if (user) isGuest = false;
  authUser = user;
  const canPlay = Boolean(user) || isGuest;
  authPanel.classList.toggle("hidden", canPlay);
  trackSelectPanel.classList.toggle("hidden", !canPlay);
  onlineActions.classList.toggle("hidden", !user);
  onlineLoginNote.classList.toggle("hidden", Boolean(user));
  document.querySelector("#username-form").classList.toggle("hidden", isGuest);
  accountLabel.textContent = translate(isGuest ? "account.playingAs" : "account.loggedIn");
  accountEmail.hidden = isGuest || !user?.email;
  document.querySelector("#sign-out").textContent =
    translate(isGuest ? "account.guestLogout" : "account.logout");
  if (canPlay) {
    startTrackCountWatchers();
    loadProgressForCurrentPlayer();
    const displayName = user?.user_metadata?.display_name;
    document.querySelector("#account-name").textContent =
      isGuest
        ? translate("account.guest")
        : typeof displayName === "string" && displayName.trim()
        ? displayName
        : user.email?.split("@")[0] ?? translate("account.defaultName");
    accountEmail.textContent = user?.email ?? "";
    if (document.activeElement !== displayNameInput) {
      displayNameInput.value = typeof displayName === "string"
        ? displayName
        : user?.email?.split("@")[0] ?? "";
    }
  } else {
    void stopTrackCountWatchers();
    resetPopCharge();
    if (multiplayerChannel) void leaveOnlineGame();
    resetAiRacers(false);
    state.started = false;
    state.paused = false;
    state.won = false;
    state.crashed = false;
    state.respawnTimer = 0;
    document.querySelector("#start-game-label").textContent = translate("menu.start");
    winScreen.classList.add("hidden");
    settingsPanel.classList.add("hidden");
    shopPanel.classList.add("hidden");
    pauseScreen.classList.add("hidden");
    menuScreen.classList.remove("hidden");
    updateModeLabel();
  }
}

if (supabase) {
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) setAuthMessage("auth.loadingError", { error: getAuthErrorMessage(error) });
    updateAuthPanel(data.session?.user ?? null);
  }).catch((error) => {
    setAuthMessage("auth.loadingError", {
      error: getAuthErrorMessage(error),
    });
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    updateAuthPanel(session?.user ?? null);
  });
} else {
  setAuthMessage("auth.configMissing");
  authEmail.disabled = true;
  authPassword.disabled = true;
  authUsername.disabled = true;
  authSubmit.disabled = true;
  authToggle.disabled = true;
}

function updateControlLabels() {
  const arrowKeys = gameSettings.controls === "arrows";
  const labels = arrowKeys
    ? { left: "←", right: "→", push: "↑", brake: "↓" }
    : { left: "A", right: "D", push: "W", brake: "S" };
  for (const prefix of ["hud", "menu"]) {
    document.querySelector(`#${prefix}-steer-left`).textContent = labels.left;
    document.querySelector(`#${prefix}-steer-right`).textContent = labels.right;
    document.querySelector(`#${prefix}-push-key`).textContent = labels.push;
    document.querySelector(`#${prefix}-brake-key`).textContent = labels.brake;
  }
}

function resetAirTrickProgress() {
  state.flipRotation = 0;
  state.spinRotation = 0;
  state.flipDirection = 0;
  state.spinDirection = 0;
  state.flipProgress = 0;
  state.spinProgress = 0;
  state.completedFlips = 0;
  state.completedSpins = 0;
  state.airborneTrickPoints = 0;
}

function advanceTrickRotation(axis, direction, delta) {
  if (direction === 0) return;
  const isFlip = axis === "flip";
  const rotationKey = isFlip ? "flipRotation" : "spinRotation";
  const directionKey = isFlip ? "flipDirection" : "spinDirection";
  const progressKey = isFlip ? "flipProgress" : "spinProgress";
  const completedKey = isFlip ? "completedFlips" : "completedSpins";
  if (state[directionKey] !== direction) {
    state[directionKey] = direction;
    state[progressKey] = 0;
  }
  const rotationStep = TRICK_ROTATION_PER_SECOND
    * (1 + getUpgradeLevel("airControl") * 0.12)
    * delta;
  state[rotationKey] += direction * rotationStep;
  state[progressKey] += rotationStep;
  const completed = Math.floor(state[progressKey] / FULL_ROTATION);
  state[completedKey] += completed;
  state[progressKey] -= completed * FULL_ROTATION;
}

function updateModeLabel() {
  document.body.classList.toggle("is-playing", state.started && !state.paused && !state.won);
  if (state.crashed) {
    modeElement.textContent = translate("hud.crashed");
    return;
  }
  if (!state.started && !state.paused) {
    modeElement.textContent = translate("hud.ready");
    return;
  }
  modeElement.textContent = translate("hud.riding", {
    speed: Math.round(state.speed * 3.6),
    airborne: state.airborne ? translate("hud.airborne") : "",
  });
}

function getTrickStatusText() {
  if (!state.airborne) return translate("hud.trickPoints", { points: state.trickPoints });
  const tricks = [
    state.completedFlips > 0
      ? `${translate("controls.flip").toUpperCase()} ×${state.completedFlips}`
      : "",
    state.completedSpins > 0
      ? `${translate("controls.spin").toUpperCase()} ×${state.completedSpins}`
      : "",
  ].filter(Boolean);
  return tricks.length
    ? translate("message.trickStatus", { tricks: tricks.join(" · ") })
    : translate("message.trickStatusAir");
}

function applyLanguage() {
  document.documentElement.lang = gameSettings.language;
  document.title = translate("page.title");
  languageSelect.value = gameSettings.language;
  authLanguageSelect.value = gameSettings.language;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = translate(element.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    element.setAttribute("aria-label", translate(element.dataset.i18nAria));
  });
  document.querySelector("#selected-track-name").textContent =
    translate(`track.${activeTrack.id}.name`);
  document.querySelector("#start-game-label").textContent =
    translate(state.paused ? "menu.newRide" : "menu.start");
  authTitle.textContent = translate(authMode === "signup" ? "auth.signup" : "auth.login");
  authSubmit.textContent = supabase && authSubmit.disabled
    ? translate(authMode === "signup" ? "auth.creating" : "auth.loggingIn")
    : translate(authMode === "signup" ? "auth.signup" : "auth.login");
  authToggle.textContent = translate(
    authMode === "signup" ? "auth.toggleLogin" : "auth.toggleSignup",
  );
  accountLabel.textContent = translate(isGuest ? "account.playingAs" : "account.loggedIn");
  document.querySelector("#sign-out").textContent =
    translate(isGuest ? "account.guestLogout" : "account.logout");
  volumeValue.value = `${gameSettings.volume}%`;
  musicValue.value = `${gameSettings.musicVolume}%`;
  updateControlLabels();
  updateModeLabel();
  if (currentMessage.key === "message.start") {
    currentMessage.values = {
      track: translate(`track.${activeTrack.id}.name`),
      controls: getControlsLabel(),
    };
  }
  messageElement.textContent = translate(currentMessage.key, currentMessage.values);
  if (currentAuthMessage) {
    authMessage.textContent = translate(currentAuthMessage.key, currentAuthMessage.values);
  }
  if (currentOnlineMessage) {
    onlineStatus.textContent = translate(currentOnlineMessage.key, currentOnlineMessage.values);
  }
  if (currentShopMessage) {
    document.querySelector("#shop-status").textContent =
      translate(currentShopMessage.key, currentShopMessage.values);
  }
  if (state.aiRace && state.won) {
    raceResult.textContent = translate(
      aiRacers.some((opponent) => opponent.finished) ? "win.aiWinner" : "win.playerWinner",
    );
  }
  updateLegalContent();
  if (!trickStatusElement.classList.contains("hidden")) {
    trickStatusElement.textContent = getTrickStatusText();
  }
  usernameMessage.textContent = "";
  updateWalletDisplay();
  renderUpgradeShop();
}

function showSettings() {
  if (!authUser && !isGuest) return;
  trackSelectPanel.classList.add("hidden");
  settingsPanel.classList.remove("hidden");
}

function showShop() {
  if (!authUser && !isGuest) return;
  trackSelectPanel.classList.add("hidden");
  settingsPanel.classList.add("hidden");
  shopPanel.classList.remove("hidden");
  updateWalletDisplay();
  renderUpgradeShop();
}

function updateLegalContent() {
  const termsSelected = currentLegalTab === "terms";
  document.querySelector("#legal-terms").classList.toggle("hidden", !termsSelected);
  document.querySelector("#legal-privacy").classList.toggle("hidden", termsSelected);
  document.querySelector("#legal-terms-tab").classList.toggle("active", termsSelected);
  document.querySelector("#legal-privacy-tab").classList.toggle("active", !termsSelected);
  document.querySelector("#legal-terms-tab").setAttribute("aria-selected", String(termsSelected));
  document.querySelector("#legal-privacy-tab").setAttribute("aria-selected", String(!termsSelected));
  document.querySelector("#legal-title").textContent =
    translate(termsSelected ? "legal.termsTitle" : "legal.privacyTitle");
}

function showLegal(tab) {
  currentLegalTab = tab;
  menuScreen.classList.add("hidden");
  document.querySelector("#legal-screen").classList.remove("hidden");
  updateLegalContent();
}

function closeLegal() {
  document.querySelector("#legal-screen").classList.add("hidden");
  menuScreen.classList.remove("hidden");
}

document.querySelector("#open-settings").addEventListener("click", showSettings);
document.querySelector("#open-shop").addEventListener("click", showShop);
document.querySelector("#settings-back").addEventListener("click", () => {
  settingsPanel.classList.add("hidden");
  trackSelectPanel.classList.remove("hidden");
});
document.querySelector("#shop-back").addEventListener("click", () => {
  shopPanel.classList.add("hidden");
  trackSelectPanel.classList.remove("hidden");
});
document.querySelector("#open-terms").addEventListener("click", () => showLegal("terms"));
document.querySelector("#open-privacy").addEventListener("click", () => showLegal("privacy"));
document.querySelector("#legal-terms-tab").addEventListener("click", () => showLegal("terms"));
document.querySelector("#legal-privacy-tab").addEventListener("click", () => showLegal("privacy"));
document.querySelector("#close-legal").addEventListener("click", closeLegal);

volumeSlider.value = String(gameSettings.volume);
volumeValue.value = `${gameSettings.volume}%`;
musicSlider.value = String(gameSettings.musicVolume);
musicValue.value = `${gameSettings.musicVolume}%`;
graphicsQuality.value = gameSettings.graphics;
cameraAngleSelect.value = gameSettings.cameraAngle;
controlLayout.value = gameSettings.controls;
touchControlSizeSelect.value = gameSettings.touchControlSize;
document.body.dataset.touchControlSize = gameSettings.touchControlSize;
aiDifficultySelect.value = gameSettings.aiDifficulty;
languageSelect.value = gameSettings.language;
authLanguageSelect.value = gameSettings.language;
updateControlLabels();
applyLanguage();

volumeSlider.addEventListener("input", () => {
  gameSettings.volume = Number(volumeSlider.value);
  volumeValue.value = `${gameSettings.volume}%`;
  if (masterGain && audioContext) {
    masterGain.gain.setTargetAtTime(gameSettings.volume / 100, audioContext.currentTime, 0.04);
  }
  saveGameSettings();
});

musicSlider.addEventListener("input", () => {
  gameSettings.musicVolume = Number(musicSlider.value);
  musicValue.value = `${gameSettings.musicVolume}%`;
  if (musicGain && audioContext) {
    musicGain.gain.setTargetAtTime(
      gameSettings.musicVolume / 100,
      audioContext.currentTime,
      0.12,
    );
  }
  if (gameSettings.musicVolume > 0) startBackgroundMusic();
  saveGameSettings();
});

graphicsQuality.addEventListener("change", () => {
  gameSettings.graphics = graphicsQuality.value;
  applyGraphicsSettings();
  saveGameSettings();
});

cameraAngleSelect.addEventListener("change", () => {
  gameSettings.cameraAngle = CAMERA_ANGLES.includes(cameraAngleSelect.value)
    ? cameraAngleSelect.value
    : "chase";
  cameraAngleSelect.value = gameSettings.cameraAngle;
  saveGameSettings();
});

controlLayout.addEventListener("change", () => {
  gameSettings.controls = controlLayout.value;
  updateControlLabels();
  saveGameSettings();
});

touchControlSizeSelect.addEventListener("change", () => {
  gameSettings.touchControlSize = touchControlSizeSelect.value;
  document.body.dataset.touchControlSize = gameSettings.touchControlSize;
  saveGameSettings();
});

aiDifficultySelect.addEventListener("change", () => {
  gameSettings.aiDifficulty = Object.hasOwn(
    AI_DIFFICULTY_MULTIPLIERS,
    aiDifficultySelect.value,
  )
    ? aiDifficultySelect.value
    : "medium";
  aiDifficultySelect.value = gameSettings.aiDifficulty;
  saveGameSettings();
});

function changeLanguage(event) {
  gameSettings.language = event.currentTarget.value === "en" ? "en" : "da";
  saveGameSettings();
  applyLanguage();
}

languageSelect.addEventListener("change", changeLanguage);
authLanguageSelect.addEventListener("change", changeLanguage);

window.addEventListener("pointerdown", startBackgroundMusic, { once: true });
window.addEventListener("keydown", startBackgroundMusic, { once: true });

authToggle.addEventListener("click", () => {
  authMode = authMode === "login" ? "signup" : "login";
  const creatingAccount = authMode === "signup";
  authUsernameGroup.classList.toggle("hidden", !creatingAccount);
  authUsername.required = creatingAccount;
  authTitle.textContent = translate(creatingAccount ? "auth.signup" : "auth.login");
  authSubmit.textContent = translate(creatingAccount ? "auth.signup" : "auth.login");
  authToggle.textContent = translate(creatingAccount ? "auth.toggleLogin" : "auth.toggleSignup");
  authPassword.autocomplete = creatingAccount ? "new-password" : "current-password";
  currentAuthMessage = null;
  authMessage.textContent = "";
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return;

  authSubmit.disabled = true;
  setAuthMessage(authMode === "signup" ? "auth.creating" : "auth.loggingIn");
  try {
    const email = authEmail.value.trim();
    const password = authPassword.value;
    const username = authUsername.value.trim();
    const result = authMode === "signup"
      ? await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: username },
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      })
      : await supabase.auth.signInWithPassword({ email, password });

    if (result.error) {
      currentAuthMessage = null;
      authMessage.textContent = getAuthErrorMessage(result.error);
    } else if (authMode === "signup" && !result.data.session) {
      setAuthMessage("auth.emailConfirmation");
    } else {
      setAuthMessage("auth.loggedIn");
    }
  } catch (error) {
    setAuthMessage("auth.loginError", {
      error: getAuthErrorMessage(error),
    });
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = translate(authMode === "signup" ? "auth.signup" : "auth.login");
  }
});

document.querySelector("#username-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase || !authUser) return;
  const username = displayNameInput.value.trim();
  usernameMessage.textContent = translate("username.saving");
  try {
    const { data, error } = await supabase.auth.updateUser({
      data: { display_name: username },
    });
    if (error) {
      usernameMessage.textContent = translate("username.error", {
        error: getAuthErrorMessage(error),
      });
      return;
    }
    updateAuthPanel(data.user);
    usernameMessage.textContent = translate("username.saved");
  } catch (error) {
    usernameMessage.textContent = translate("username.error", {
      error: getAuthErrorMessage(error),
    });
  }
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  if (isGuest) {
    isGuest = false;
    await leaveOnlineGame();
    updateAuthPanel(null);
    return;
  }
  if (!supabase) return;
  try {
    await leaveOnlineGame();
    const { error } = await supabase.auth.signOut();
    if (error) setAuthMessage("logout.error", { error: getAuthErrorMessage(error) });
  } catch (error) {
    setAuthMessage("logout.error", {
      error: getAuthErrorMessage(error),
    });
  }
});

document.querySelector("#play-as-guest").addEventListener("click", () => {
  isGuest = true;
  currentAuthMessage = null;
  authMessage.textContent = "";
  updateAuthPanel(null);
});

document.querySelector("#join-public-game").addEventListener("click", () => {
  void joinOnlineGame(`the-ride:public:${activeTrack.id}`, "public").catch(showOnlineError);
});

document.querySelector("#create-private-game").addEventListener("click", () => {
  try {
    const roomCode = makeRoomCode();
    void joinOnlineGame(
      `the-ride:private:${roomCode}:${activeTrack.id}`,
      "private",
      roomCode,
    ).catch(showOnlineError);
  } catch (error) {
    setOnlineMessage("online.error", {
      error: getAuthErrorMessage(error),
    });
    onlineLobby.classList.remove("hidden");
  }
});

document.querySelector("#join-private-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const roomCode = document.querySelector("#room-code-input").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(roomCode)) return;
  void joinOnlineGame(`the-ride:private:${roomCode}:${activeTrack.id}`, "private")
    .catch(showOnlineError);
});

document.querySelector("#copy-room-code").addEventListener("click", async () => {
  const roomCode = document.querySelector("#room-code").textContent;
  try {
    await navigator.clipboard.writeText(roomCode);
    setOnlineMessage("online.codeCopied");
  } catch {
    setOnlineMessage("online.codeCopyError");
  }
});

document.querySelector("#leave-online-game").addEventListener("click", () => {
  void leaveOnlineGame();
});
document.querySelector("#start-online-game").addEventListener("click", () => {
  void startOnlineRace();
});

function setMessage(key, values = {}, seconds = 2.4) {
  currentMessage = { key, values, seconds };
  messageElement.textContent = translate(key, values);
  state.messageTimer = seconds;
}

function startAudio() {
  if (typeof window.AudioContext !== "function") return;
  if (!audioContext) {
    audioContext = new window.AudioContext();
    masterGain = audioContext.createGain();
    masterGain.gain.value = gameSettings.volume / 100;
    masterGain.connect(audioContext.destination);
  }
  if (audioContext.state === "suspended") {
    audioContext.resume().catch((error) => console.warn("Kunne ikke starte spillyd:", error));
  }
}

function playChime(frequencies) {
  if (gameSettings.volume === 0) return;
  startAudio();
  if (!audioContext || !masterGain) return;
  frequencies.forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const startAt = audioContext.currentTime + index * 0.08;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(0.13, startAt + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.2);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.21);
  });
}

function scheduleMusicNote(frequency, startAt, duration, volume, type = "sine") {
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  envelope.gain.setValueAtTime(0.0001, startAt);
  envelope.gain.linearRampToValueAtTime(volume, startAt + 0.12);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(envelope);
  envelope.connect(musicGain);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

const musicPhrases = [
  [293.66, 392, 440, 587.33, 493.88, 440, 392, 329.63, 293.66, 392, 493.88, 440],
  [392, 440, 587.33, 659.25, 587.33, 493.88, 440, 392, 329.63, 392, 440, 587.33],
];
const musicChords = [
  [146.83, 220, 293.66],
  [130.81, 196, 261.63],
  [164.81, 246.94, 329.63],
  [146.83, 220, 293.66],
];
let musicPhraseIndex = 0;

function scheduleMusicPhrase() {
  musicTimer = 0;
  if (!audioContext || !musicGain || gameSettings.musicVolume === 0) return;
  const now = audioContext.currentTime + 0.05;
  const phrase = musicPhrases[musicPhraseIndex % musicPhrases.length];
  const step = 0.44;
  phrase.forEach((frequency, index) => {
    scheduleMusicNote(frequency, now + index * step, 0.38, 0.045);
  });
  for (let chord = 0; chord < 3; chord += 1) {
    const startAt = now + chord * step * 4;
    musicChords[(musicPhraseIndex + chord) % musicChords.length].forEach((frequency) => {
      scheduleMusicNote(frequency, startAt, step * 3.8, 0.012, "triangle");
    });
  }
  musicPhraseIndex += 1;
  musicTimer = window.setTimeout(scheduleMusicPhrase, phrase.length * step * 1000);
}

function startBackgroundMusic() {
  if (typeof window.AudioContext !== "function" || gameSettings.musicVolume === 0) return;
  startAudio();
  if (!audioContext) return;
  if (!musicGain) {
    musicGain = audioContext.createGain();
    musicGain.connect(audioContext.destination);
  }
  musicGain.gain.setTargetAtTime(gameSettings.musicVolume / 100, audioContext.currentTime, 0.12);
  if (musicTimer === 0) scheduleMusicPhrase();
}

function resetPopCharge() {
  state.popCharging = false;
  state.popCharge = 0;
  popStatusElement.hidden = true;
}

function beginPopCharge() {
  if (!state.started || state.won || state.airborne || state.popCharging) return;
  state.popCharging = true;
  state.popCharge = 0;
  state.jumpRequested = false;
  popStatusElement.hidden = false;
  popStatusElement.textContent = translate("hud.popCharge", { percent: 0 });
}

function releasePopCharge() {
  if (!state.popCharging) return;
  state.popCharging = false;
  state.jumpRequested = true;
}

function cancelPopCharge() {
  if (!state.popCharging) return;
  resetPopCharge();
}

function launchJump(power, popCharge = 0, isPop = false) {
  state.airborne = true;
  state.airHeight = 0.06;
  state.verticalVelocity = power;
  resetPopCharge();
  resetAirTrickProgress();
  trickStatusElement.classList.remove("hidden");
  trickStatusElement.textContent = translate("message.trickStatusAir");
  setMessage(
    isPop ? "message.pop" : "message.jump",
    { percent: Math.round(popCharge * 100) },
    1.4,
  );
}

function resetAiRacers(enabled) {
  for (const opponent of aiRacers) {
    opponent.x = courseCenter(-10) + opponent.lane;
    opponent.z = -10;
    opponent.speed = 0;
    opponent.finished = false;
    opponent.group.visible = enabled;
    opponent.group.position.set(
      opponent.x,
      surfaceHeight(opponent.x, opponent.z) + 0.03,
      opponent.z,
    );
    opponent.group.rotation.set(0, 0, 0);
  }
}

function respawnPlayer() {
  state.x = state.respawnX;
  state.z = state.respawnZ;
  state.started = true;
  state.paused = false;
  state.crashed = false;
  state.respawnTimer = 0;
  state.airborne = false;
  state.airHeight = 0;
  state.verticalVelocity = 0;
  state.facingYaw = 0;
  state.speed = 0;
  state.steering = 0;
  state.lateralVelocity = 0;
  state.jumpRequested = false;
  resetPopCharge();
  resetAirTrickProgress();
  resetJoystick();
  keys.clear();
  sled.position.set(state.x, surfaceHeight(state.x, state.z) + 0.03, state.z);
  sled.rotation.set(0, 0, 0);
  updateModeLabel();
  setMessage("message.respawn");
}

function updateAiRacers(delta) {
  if (!state.aiRace) return;
  const difficultyMultiplier = AI_DIFFICULTY_MULTIPLIERS[gameSettings.aiDifficulty];
  for (const opponent of aiRacers) {
    if (opponent.finished) continue;
    const targetSpeed = activeTrack.maxSpeed * opponent.pace * difficultyMultiplier;
    opponent.speed = Math.min(targetSpeed, opponent.speed + (4.8 + targetSpeed * 0.12) * delta);
    opponent.z -= opponent.speed * delta;
    opponent.x = courseCenter(opponent.z)
      + opponent.lane
      + Math.sin(elapsed * 1.2 + opponent.phase) * 0.55;
    if (opponent.z <= COURSE_END_Z + 3) {
      opponent.z = COURSE_END_Z + 3;
      opponent.finished = true;
    }
    const slope = surfaceHeight(opponent.x, opponent.z + 1)
      - surfaceHeight(opponent.x, opponent.z - 1);
    opponent.group.position.set(
      opponent.x,
      surfaceHeight(opponent.x, opponent.z) + 0.03,
      opponent.z,
    );
    opponent.group.rotation.set(-Math.atan2(slope, 2), 0, 0);
    opponent.group.rotation.y = -Math.atan2(
      courseCenter(opponent.z - 2) - courseCenter(opponent.z),
      2,
    );
  }
}

function updateRemoteRacers(delta) {
  for (const remote of remotePlayers.values()) {
    const x = remote.target.x;
    const z = remote.target.z;
    remote.group.position.x = THREE.MathUtils.damp(remote.group.position.x, x, 12, delta);
    remote.group.position.z = THREE.MathUtils.damp(remote.group.position.z, z, 12, delta);
    remote.group.position.y = surfaceHeight(x, z) + 0.03 + remote.target.y;
    remote.group.rotation.set(
      dampAngle(remote.group.rotation.x, remote.targetRotation.x, 12, delta),
      dampAngle(remote.group.rotation.y, remote.targetRotation.y, 12, delta),
      dampAngle(remote.group.rotation.z, remote.targetRotation.z, 12, delta),
    );
  }
}

let onlineBroadcastPending = false;
async function broadcastOnlineState() {
  const channel = multiplayerChannel;
  if (!channel || onlineBroadcastPending) return;
  onlineBroadcastPending = true;
  try {
    const result = await channel.send({
      type: "broadcast",
      event: "player-state",
      payload: getOnlinePayload(),
    });
    if (result !== "ok" && multiplayerChannel === channel) {
      setOnlineMessage("online.error", { error: result });
    }
  } catch (error) {
    if (multiplayerChannel === channel) {
      setOnlineMessage("online.error", {
        error: getAuthErrorMessage(error),
      });
    }
  } finally {
    onlineBroadcastPending = false;
  }
}

function restartGame({ aiRace = false, online = false } = {}) {
  if (!authUser && !isGuest) return;
  state.started = true;
  state.paused = false;
  state.won = false;
  state.crashed = false;
  state.respawnTimer = 0;
  state.aiRace = aiRace;
  state.onlineRace = online && Boolean(multiplayerChannel);
  state.jumpRequested = false;
  resetPopCharge();
  state.airborne = false;
  state.airHeight = 0;
  state.verticalVelocity = 0;
  resetAirTrickProgress();
  state.facingYaw = 0;
  state.trickPoints = 0;
  state.coinsEarned = 0;
  state.speed = 0;
  state.steering = 0;
  state.lateralVelocity = 0;
  state.x = courseCenter(-10);
  state.z = -10;
  resetSledRuts();
  resetJoystick();
  keys.clear();
  ramps.forEach((ramp) => { ramp.used = false; });
  sled.position.set(state.x, surfaceHeight(state.x, state.z) + 0.03, state.z);
  sled.rotation.set(0, 0, 0);
  resetAiRacers(aiRace);
  scoreElement.textContent = "0";
  trickStatusElement.textContent = translate("hud.trickPoints", { points: 0 });
  trickStatusElement.classList.add("hidden");
  progressElement.style.width = "0%";
  raceResult.textContent = "";
  raceResult.classList.toggle("hidden", !aiRace);
  updateModeLabel();
  winScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  settingsPanel.classList.add("hidden");
  menuScreen.classList.add("hidden");
  startAudio();
  startBackgroundMusic();
  setMessage("message.start", {
    track: translate(`track.${activeTrack.id}.name`),
    controls: getControlsLabel(),
  });
}

function showMainMenu() {
  const shouldPause = state.started && !state.won;
  state.paused = shouldPause;
  state.started = false;
  state.crashed = false;
  state.respawnTimer = 0;
  state.jumpRequested = false;
  resetPopCharge();
  state.won = false;
  resetJoystick();
  keys.clear();
  winScreen.classList.add("hidden");
  settingsPanel.classList.add("hidden");
  shopPanel.classList.add("hidden");
  document.querySelector("#start-game-label").textContent =
    translate(state.paused ? "menu.newRide" : "menu.start");
  updateModeLabel();
  pauseScreen.classList.toggle("hidden", !shouldPause);
  menuScreen.classList.toggle("hidden", shouldPause);
}

window.addEventListener("keydown", (event) => {
  if (event.code === "Escape") {
    if (!pauseScreen.classList.contains("hidden")) {
      resumeGame();
    } else if (!document.querySelector("#legal-screen").classList.contains("hidden")) {
      closeLegal();
    } else if (!shopPanel.classList.contains("hidden")) {
      shopPanel.classList.add("hidden");
      trackSelectPanel.classList.remove("hidden");
    } else if (!settingsPanel.classList.contains("hidden")) {
      settingsPanel.classList.add("hidden");
      trackSelectPanel.classList.remove("hidden");
    } else if (state.started && !state.won) {
      showMainMenu();
    } else if (state.paused) {
      resumeGame();
    }
    return;
  }
  if (event.target instanceof HTMLElement && event.target.matches("input, select, textarea, button")) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) beginPopCharge();
    return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
    event.preventDefault();
  }
  if (state.started && !state.won) keys.add(event.code);
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    releasePopCharge();
  }
  keys.delete(event.code);
});
window.addEventListener("blur", () => {
  resetJoystick();
  keys.clear();
  resetPopCharge();
  state.jumpRequested = false;
});

document.querySelectorAll("[data-key]").forEach((button) => {
  const code = button.dataset.key;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    if (code === "TouchJump") {
      beginPopCharge();
      return;
    }
    keys.add(code);
  });
  button.addEventListener("pointerup", () => {
    if (code === "TouchJump") releasePopCharge();
    else keys.delete(code);
  });
  button.addEventListener("pointercancel", () => {
    if (code === "TouchJump") cancelPopCharge();
    else keys.delete(code);
  });
  button.addEventListener("lostpointercapture", () => {
    if (code === "TouchJump") cancelPopCharge();
    else keys.delete(code);
  });
});
const joystick = document.querySelector("#steering-joystick");
const joystickKnob = joystick.querySelector(".joystick-knob");
let joystickPointerId = null;
let joystickX = 0;

function resetJoystick() {
  joystickPointerId = null;
  joystickX = 0;
  joystick.style.setProperty("--joystick-x", "0px");
  joystick.style.setProperty("--joystick-y", "0px");
  for (const code of ["TouchLeft", "TouchRight", "TouchUp", "TouchDown"]) {
    keys.delete(code);
  }
}

function updateJoystick(event) {
  const bounds = joystick.getBoundingClientRect();
  const maxOffset = bounds.width / 2 - joystickKnob.offsetWidth / 2 - 3;
  const dx = event.clientX - (bounds.left + bounds.width / 2);
  const dy = event.clientY - (bounds.top + bounds.height / 2);
  const distance = Math.hypot(dx, dy);
  const scale = distance > maxOffset ? maxOffset / distance : 1;
  const x = dx * scale;
  const y = dy * scale;
  const deadzone = 0.28;

  const horizontalAxis = x / maxOffset;
  joystickX = Math.abs(horizontalAxis) < deadzone
    ? 0
    : Math.sign(horizontalAxis) * (Math.abs(horizontalAxis) - deadzone) / (1 - deadzone);
  joystick.style.setProperty("--joystick-x", `${x}px`);
  joystick.style.setProperty("--joystick-y", `${y}px`);
  keys.delete("TouchLeft");
  keys.delete("TouchRight");
  keys.delete("TouchUp");
  keys.delete("TouchDown");
  if (x < -maxOffset * deadzone) keys.add("TouchLeft");
  if (x > maxOffset * deadzone) keys.add("TouchRight");
  if (y < -maxOffset * deadzone) keys.add("TouchUp");
  if (y > maxOffset * deadzone) keys.add("TouchDown");
}

joystick.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !state.started || state.won) return;
  event.preventDefault();
  joystickPointerId = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});
joystick.addEventListener("pointermove", (event) => {
  if (event.pointerId === joystickPointerId) updateJoystick(event);
});
joystick.addEventListener("pointerup", (event) => {
  if (event.pointerId === joystickPointerId) resetJoystick();
});
joystick.addEventListener("pointercancel", resetJoystick);
joystick.addEventListener("lostpointercapture", resetJoystick);

document.querySelector("#restart").addEventListener("click", () => {
  if (state.onlineRace) {
    void startOnlineRace();
  } else {
    restartGame({ aiRace: state.aiRace });
  }
});
document.querySelector("#start-game").addEventListener("click", () => {
  if (authUser || isGuest) {
    if (multiplayerChannel) void leaveOnlineGame();
    restartGame();
  }
});
document.querySelector("#ai-race").addEventListener("click", () => {
  if (authUser || isGuest) {
    if (multiplayerChannel) void leaveOnlineGame();
    restartGame({ aiRace: true });
  }
});
function resumeGame() {
  if ((!authUser && !isGuest) || !state.paused) return;
  state.started = true;
  state.paused = false;
  resetJoystick();
  keys.clear();
  updateModeLabel();
  menuScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  setMessage("message.resume");
}
document.querySelector("#resume-game").addEventListener("click", resumeGame);
document.querySelector("#pause-main-menu").addEventListener("click", () => {
  state.paused = false;
  showMainMenu();
});
document.querySelector("#menu-from-win").addEventListener("click", showMainMenu);
document.querySelector("#main-menu-button").addEventListener("click", showMainMenu);

function updateRiding(delta) {
  const left = keys.has(gameSettings.controls === "arrows" ? "ArrowLeft" : "KeyA")
    || keys.has("TouchLeft");
  const right = keys.has(gameSettings.controls === "arrows" ? "ArrowRight" : "KeyD")
    || keys.has("TouchRight");
  const brake = keys.has(gameSettings.controls === "arrows" ? "ArrowDown" : "KeyS")
    || keys.has("TouchDown");
  const push = keys.has(gameSettings.controls === "arrows" ? "ArrowUp" : "KeyW")
    || keys.has("TouchUp");
  if (state.popCharging && !state.airborne) {
    state.popCharge = Math.min(1, state.popCharge + delta / POP_CHARGE_SECONDS);
    const percent = Math.floor(state.popCharge * 10) * 10;
    const chargeText = translate("hud.popCharge", { percent });
    popStatusElement.hidden = false;
    if (popStatusElement.textContent !== chargeText) {
      popStatusElement.textContent = chargeText;
    }
  } else if (!state.popCharging) {
    popStatusElement.hidden = true;
  }
  const previousZ = state.z;
  let crashPose = null;

  const grade = clamp(
    (surfaceHeight(state.x, state.z + 1) - surfaceHeight(state.x, state.z - 1)) * 0.5,
    -0.35,
    0.35,
  );
  const gravityAcceleration = grade * 9.81;
  const aerodynamicDrag = (0.1 + state.speed * state.speed * 0.003)
    * (1 - getUpgradeLevel("aerodynamics") * 0.06);
  const topSpeed = activeTrack.maxSpeed * (1 + getUpgradeLevel("speed") * 0.045);
  state.speed = clamp(
    state.speed + (
      gravityAcceleration
      + activeTrack.acceleration * (1 + getUpgradeLevel("acceleration") * 0.08) * 0.65
      + (push ? 1.7 : 0)
      - aerodynamicDrag
    ) * delta,
    0,
    topSpeed,
  );
  if (brake) {
    state.speed = Math.max(
      0,
      state.speed - (
        activeTrack.braking * (1 + getUpgradeLevel("braking") * 0.08)
        + Math.max(0, gravityAcceleration) * 0.4
      ) * delta,
    );
  }

  const steeringInput = joystickPointerId === null
    ? Number(right) - Number(left)
    : joystickX;
  state.steering = THREE.MathUtils.damp(state.steering, steeringInput, 5.2, delta);
  const previousCenter = courseCenter(state.z);
  state.z -= state.speed * delta;
  const nextCenter = courseCenter(state.z);
  state.lateralVelocity += state.steering
    * (0.95 + state.speed * 0.11)
    * activeTrack.steering
    * (1 + getUpgradeLevel("steering") * 0.08)
    * delta;
  state.lateralVelocity *= Math.exp(
    -(1.9 + getUpgradeLevel("grip") * 0.24) * delta,
  );
  state.x += nextCenter - previousCenter;
  state.x += state.lateralVelocity * delta;
  const centeringAssist = activeTrack.steeringAssist * (steeringInput === 0 ? 1 : 0.18);
  state.x += (nextCenter - state.x) * Math.min(1, centeringAssist * delta);
  const laneLimit = activeTrack.laneHalfWidth;
  const minimumX = nextCenter - laneLimit;
  const maximumX = nextCenter + laneLimit;
  state.x = clamp(state.x, minimumX, maximumX);
  if (state.x === minimumX && state.lateralVelocity < 0) state.lateralVelocity = 0;
  if (state.x === maximumX && state.lateralVelocity > 0) state.lateralVelocity = 0;

  if (!state.airborne) {
    const crossedRamp = ramps.find((ramp) => (
      !ramp.used
      && previousZ >= ramp.z
      && state.z <= ramp.z
      && Math.abs(state.x - ramp.x) < ramp.width * 0.58
    ));
    if (crossedRamp) {
      crossedRamp.used = true;
      const cityJumpBoost = activeTrack.id === "skov" ? 1.12 : 1;
      const popCharge = state.popCharge;
      launchJump(
        activeTrack.rampPower
          * cityJumpBoost
          * (1 + getUpgradeLevel("jump") * 0.07)
          * (1 + popCharge * 0.2),
        popCharge,
        popCharge > 0,
      );
    } else if (state.jumpRequested) {
      const popCharge = state.popCharge;
      launchJump(
        (15.5 + POP_JUMP_BONUS * popCharge) * (1 + getUpgradeLevel("jump") * 0.07),
        popCharge,
        true,
      );
    }
  }
  state.jumpRequested = false;

  if (state.airborne) {
    const flipShortcut = keys.has("KeyQ") || keys.has("TouchFlip");
    const spinShortcut = keys.has("KeyE") || keys.has("TouchSpin");
    const flipDirection = flipShortcut
      ? -1
      : push === brake ? 0 : push ? -1 : 1;
    const spinDirection = left === right
      ? spinShortcut ? 1 : 0
      : right ? 1 : -1;
    advanceTrickRotation("flip", flipDirection, delta);
    advanceTrickRotation("spin", spinDirection, delta);

    const completedFlips = state.completedFlips;
    const completedSpins = state.completedSpins;
    const earnedInAir = (completedFlips + completedSpins)
      * (250 + getUpgradeLevel("trickScore") * 50);
    if (earnedInAir > state.airborneTrickPoints) {
      state.airborneTrickPoints = earnedInAir;
      const trickNames = [
        completedFlips > 0 ? `${translate("controls.flip").toUpperCase()} ×${completedFlips}` : "",
        completedSpins > 0 ? `${translate("controls.spin").toUpperCase()} ×${completedSpins}` : "",
      ].filter(Boolean);
      trickStatusElement.textContent = translate("message.trickStatus", {
        tricks: trickNames.join(" · "),
      });
      setMessage("message.trick", { tricks: trickNames.join(" + ") }, 1.2);
    }

    state.verticalVelocity -= 18 * delta;
    state.airHeight += state.verticalVelocity * delta;
    if (state.airHeight <= 0) {
      state.airHeight = 0;
      state.airborne = false;
      state.verticalVelocity = 0;
      const landingFlip = state.flipRotation;
      const landingHeading = normalizeAngle(state.facingYaw + state.spinRotation);
      state.facingYaw = landingHeading;
      if (!isStableLanding(landingFlip, landingHeading)) {
        state.crashed = true;
        state.started = false;
        state.respawnX = state.x;
        state.respawnZ = state.z;
        state.respawnTimer = 1.1;
        state.speed = 0;
        state.steering = 0;
        state.lateralVelocity = 0;
        state.jumpRequested = false;
        resetJoystick();
        keys.clear();
        resetPopCharge();
        crashPose = { pitch: normalizeAngle(landingFlip) };
        setMessage("message.badLanding");
      } else if (state.airborneTrickPoints > 0) {
        state.trickPoints += state.airborneTrickPoints;
        scoreElement.textContent = String(state.trickPoints);
        setMessage("message.trickLanded", { points: state.airborneTrickPoints });
        playChime([784, 988]);
      } else {
        setMessage("message.jumpLanded");
      }
      trickStatusElement.textContent = translate("hud.trickPoints", { points: state.trickPoints });
      trickStatusElement.classList.toggle("hidden", state.trickPoints === 0);
      resetAirTrickProgress();
    }
  }

  sled.position.set(
    state.x,
    surfaceHeight(state.x, state.z) + 0.03 + state.airHeight,
    state.z,
  );
  const courseTurn = courseCenter(state.z - 2) - courseCenter(state.z);
  const slopeHeight = surfaceHeight(state.x, state.z + 1)
    - surfaceHeight(state.x, state.z - 1);
  sled.rotation.y = -Math.atan2(courseTurn, 2) - state.steering * 0.1
    + state.facingYaw;
  sled.rotation.x = clamp(-Math.atan2(slopeHeight, 2), -0.32, 0.32) + state.flipRotation;
  sled.rotation.y += state.spinRotation;
  sled.rotation.z = clamp(
    -state.lateralVelocity * 0.035 - state.steering * 0.025,
    -0.18,
    0.18,
  );
  if (crashPose) sled.rotation.x += crashPose.pitch;

  for (const obstacle of state.crashed ? [] : obstacles) {
    if (state.airHeight > obstacle.height) continue;
    const distance = Math.hypot(state.x - obstacle.x, state.z - obstacle.z);
    if (distance < obstacle.radius + 0.55) {
      state.speed *= 0.82 + getUpgradeLevel("protection") * 0.025;
      state.x = clamp(
        state.x + (state.x < obstacle.x ? -1 : 1) * 0.55,
        nextCenter - laneLimit,
        nextCenter + laneLimit,
      );
      state.lateralVelocity *= 0.25;
      setMessage("message.obstacle", {}, 1.2);
      break;
    }
  }

  sled.position.set(
    state.x,
    surfaceHeight(state.x, state.z) + 0.03 + state.airHeight,
    state.z,
  );
  updateSledRuts();
  updateModeLabel();
  progressElement.style.width = `${Math.round(clamp((-state.z - 10) / (Math.abs(COURSE_END_Z) - 10), 0, 1) * 100)}%`;

  if (state.crashed) return;
  if (state.z < COURSE_END_Z + 3) {
    state.won = true;
    updateModeLabel();
    document.querySelector("#final-trick-score").textContent = String(state.trickPoints);
    awardRoundCoins();
    document.querySelector("#final-coins-earned").textContent = String(state.coinsEarned);
    if (state.aiRace) {
      const aiWon = aiRacers.some((opponent) => opponent.finished);
      raceResult.textContent = translate(aiWon ? "win.aiWinner" : "win.playerWinner");
    }
    winScreen.classList.remove("hidden");
    playChime([523, 659, 784]);
  }
}

function updateCamera(delta) {
  const scale = WORLD_SIZE_SCALE;
  const height = surfaceHeight(state.x, state.z) + state.airHeight * 0.4 * scale;
  const forwardCurve = courseCenter(state.z - 5) - courseCenter(state.z);
  const backCurve = courseCenter(state.z + 12) - courseCenter(state.z);
  let targetFov = 62 + Math.min(state.speed * 0.2, 5);

  switch (gameSettings.cameraAngle) {
    case "close":
      cameraTarget.set(
        state.x + forwardCurve * 0.25,
        height + 0.65 * scale,
        state.z - 2.2 * scale,
      );
      cameraPosition.set(
        state.x + backCurve * 0.25 + 1.6 * scale,
        height + 4.4 * scale + state.airHeight * 0.2 * scale,
        state.z + 7.8 * scale,
      );
      targetFov = 58 + Math.min(state.speed * 0.18, 5);
      break;
    case "high":
      cameraTarget.set(
        state.x + forwardCurve * 0.4,
        height + 0.2 * scale,
        state.z - 8 * scale,
      );
      cameraPosition.set(
        state.x + backCurve * 0.55 + 4 * scale,
        height + 15 * scale + state.airHeight * 0.25 * scale,
        state.z + 23 * scale,
      );
      targetFov = 66 + Math.min(state.speed * 0.12, 3);
      break;
    case "front":
      cameraTarget.set(
        state.x + forwardCurve * 0.15,
        height + 1.1 * scale,
        state.z + 2.4 * scale,
      );
      cameraPosition.set(
        state.x - forwardCurve * 0.25 - 1.8 * scale,
        height + 4.6 * scale + state.airHeight * 0.2 * scale,
        state.z - 9 * scale,
      );
      targetFov = 60 + Math.min(state.speed * 0.15, 4);
      break;
    case "side":
      cameraTarget.set(state.x, height + 0.8 * scale, state.z - 1.2 * scale);
      cameraPosition.set(
        state.x + 10 * scale + backCurve * 0.25,
        height + 4.5 * scale + state.airHeight * 0.2 * scale,
        state.z + 3.5 * scale,
      );
      targetFov = 56 + Math.min(state.speed * 0.12, 4);
      break;
    default:
      cameraTarget.set(
        state.x + forwardCurve * 0.35,
        height + 0.9 * scale,
        state.z - 4.2 * scale,
      );
      cameraPosition.set(
        state.x + backCurve * 0.55 + 3.2 * scale,
        height + 7.2 * scale + state.airHeight * 0.25 * scale,
        state.z + 13 * scale,
      );
  }

  camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 2.4, delta);
  camera.updateProjectionMatrix();
  camera.position.copy(cameraPosition);
  camera.lookAt(cameraTarget);
}

function updateSunPosition() {
  const scale = WORLD_SIZE_SCALE;
  const groundY = surfaceHeight(state.x, state.z);
  sun.position.set(state.x - 30 * scale, groundY + 45 * scale, state.z + 36 * scale);
  sun.target.position.set(state.x, groundY, state.z);
}

function animate() {
  const delta = Math.min(clock.getDelta(), 0.04);
  elapsed += delta;
  let respawned = false;
  if (state.crashed) {
    if (state.aiRace) updateAiRacers(delta);
    state.respawnTimer = Math.max(0, state.respawnTimer - delta);
    if (state.respawnTimer === 0) {
      respawnPlayer();
      respawned = true;
    }
  }
  if (state.started && !state.won && !respawned) {
    if (state.messageTimer > 0) state.messageTimer -= delta;
    updateAiRacers(delta);
    updateRiding(delta);
    if (state.onlineRace && elapsed - lastOnlineBroadcast >= 0.1) {
      lastOnlineBroadcast = elapsed;
      void broadcastOnlineState();
    }
  }

  updateSnowSpray(delta);
  updateRemoteRacers(delta);
  updateSunPosition();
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
  applyGraphicsSettings();
});

document.querySelector("#loading").classList.add("hidden");
animate();
