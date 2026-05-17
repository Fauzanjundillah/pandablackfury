const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const gravity = 0.8;
const worldWidth = 7000;
const groundRatio = 0.78;

function getGroundLevel(){
  return canvas.height * groundRatio;
}

const bgImages = {
  1: "layer1.png",
  2: "layer2.png",
  3: "layer3.png",
  4: "layer4.png"
};

const playerAnimations = {};
const enemyAnimations = {};
const npcAnimations = {};
const propertyImages = {};

// Load player animations
for(let i = 1; i <= 50; i++){
  const img = new Image();
  img.src = `assets/player/${i}.webp`;
  playerAnimations[i] = img;
}

// Load enemy animations (frames 3-5 for walk)
const enemyFrameNums = [3, 4, 5];
for(let i = 0; i < enemyFrameNums.length; i++){
  const img = new Image();
  img.src = `assets/enemy/${enemyFrameNums[i]}.webp`;
  enemyAnimations[i] = img;
}

// Load NPC animations
// npc/5.png  = duduk terikat
// npc/1.png  = berdiri
// npc/3.png, npc/4.png = jalan
for(let i = 1; i <= 10; i++){
  const img = new Image();
  img.src = `assets/npc/${i}.webp`;
  npcAnimations[i] = img;
}

// Load property images
const propNums = [58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,92,93,94];
for(let n of propNums){
  const img = new Image();
  img.src = `assets/property/${n}.webp`;
  propertyImages[n] = img;
}

// Load tank sprites (assets/tank/1.webp - 4.webp)
// 1 = full health, 2 = damaged, 3 = side view, 4 = destroyed/burning
const tankSprites = {};
for(let i = 1; i <= 4; i++){
  const img = new Image();
  img.src = `assets/tank/${i}.webp`;
  tankSprites[i] = img;
}

// ─── AUDIO SYSTEM ─────────────────────────────────────────────────
// Semua audio dengan fallback graceful kalau file belum ada
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function initAudio(){
  if(!audioCtx){
    try { audioCtx = new AudioCtx(); } catch(e){}
  }
}

// Cache audio buffers
const audioBuffers = {};
const audioFiles = {
  shoot:    "assets/audio/shoot.mp3",
  jump:     "assets/audio/jump.mp3",
  death:    "assets/audio/death.mp3",
  hit:      "assets/audio/hit.mp3",
  explosion:"assets/audio/explosion.mp3",
  tankShoot:"assets/audio/tank_shoot.mp3",
  rescue:   "assets/audio/rescue.mp3",
  portal:   "assets/audio/portal.mp3",
  btnClick: "assets/audio/btn_click.mp3",
  bgm:      "assets/audio/bgm.mp3",
  gameOver: "assets/audio/gameOver.mp3"
};

async function loadAudio(key){
  if(!audioCtx || audioBuffers[key]) return;
  try {
    const res = await fetch(audioFiles[key]);
    if(!res.ok) return;
    const arr = await res.arrayBuffer();
    audioBuffers[key] = await audioCtx.decodeAudioData(arr);
  } catch(e){
    // File belum ada, skip gracefully
  }
}

function playSound(key, volume = 1.0, pitch = 1.0){
  if(!audioCtx || !audioBuffers[key]) return;
  try {
    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffers[key];
    source.playbackRate.value = pitch;
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = volume;
    source.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    source.start(0);
  } catch(e){}
}

// BGM looping
let bgmSource = null;
let bgmGain = null;

function playBGM(){
  if(!audioCtx || !audioBuffers["bgm"] || bgmSource) return;
  try {
    bgmSource = audioCtx.createBufferSource();
    bgmSource.buffer = audioBuffers["bgm"];
    bgmSource.loop = true;
    bgmGain = audioCtx.createGain();
    bgmGain.gain.value = 0.4;
    bgmSource.connect(bgmGain);
    bgmGain.connect(audioCtx.destination);
    bgmSource.start(0);
  } catch(e){}
}

function stopBGM(){
  if(bgmSource){
    try { bgmSource.stop(); } catch(e){}
    bgmSource = null;
  }
}

function setBGMVolume(v){
  if(bgmGain) bgmGain.gain.value = v;
}

// Load semua audio (fire and forget)
async function loadAllAudio(){
  initAudio();
  for(const key of Object.keys(audioFiles)){
    await loadAudio(key);
  }
  playBGM();
}

// Inisiasi audio setelah user interaction pertama
let audioReady = false;
function ensureAudio(){
  if(audioReady) return;
  audioReady = true;
  loadAllAudio();
}

// Volume control state
let masterVolume = 1.0;
let sfxVolume = 0.8;
let bgmVolume = 0.4;

// Portal (property 94)
const portalImg = propertyImages[94];

let currentLevel = 1;
let rescuedNPC = 0;
let gameStarted = false;
let gameOver = false;
let cameraX = 0;

const keys = {};

const player = {
  x:150,
  y:getGroundLevel() - 100,
  width:100,
  height:100,
  velX:0,
  velY:0,
  speed:6,
  jump:16,
  grounded:false,
  health:100,
  coins:0,
  kills:0,
  facing:1,
  rage:false,
  animFrame:1,
  animCounter:0,
  isMoving:false,
  isJumping:false,
  isShooting:false,
  weaponEquipped:false
};

const bullets = [];
const enemies = [];
const enemyBullets = [];
const survivors = [];
const explosions = [];
const particles = [];
const obstacles = [];
const spikes = [];
const tanks = [];

// ─── Portal ────────────────────────────────────────────────────────
let portal = null;

function createPortal(x){
  const ground = Math.round(getGroundLevel());
  portal = {
    x: x,
    y: ground - 120,
    width: 80,
    height: 120,
    active: true,
    animTimer: 0
  };
}

// ─── NPC state machine ─────────────────────────────────────────────
// state: 'sitting' | 'rising' | 'following' | 'entering'
function createSurvivor(x){
  const ground = Math.round(getGroundLevel());
  return {
    x: x,
    y: ground - 80,
    width: 70,
    height: 80,
    rescued: false,
    state: 'sitting',
    riseTimer: 0,
    animFrame: 5,   // 5 = duduk
    animCounter: 0,
    walkFrame: 3,
    facing: -1
  };
}

// ─── Spawn level ───────────────────────────────────────────────────
function spawnLevel(){
  const ground = Math.round(getGroundLevel());

  enemies.length = 0;
  survivors.length = 0;
  obstacles.length = 0;
  spikes.length = 0;
  tanks.length = 0;
  bullets.length = 0;
  enemyBullets.length = 0;
  explosions.length = 0;
  particles.length = 0;

  // Regular enemies
  const enemyCount = 6 + currentLevel * 2;
  for(let i = 0; i < enemyCount; i++){
    enemies.push({
      x: 700 + i * 500,
      y: ground - 80,
      width: 80,
      height: 80,
      health: 80 + currentLevel * 20,
      maxHealth: 80 + currentLevel * 20,
      alive: true,
      shootTimer: Math.floor(Math.random()*60),
      direction: -1,
      animFrame: 0,
      animCounter: 0,
      attacking: false,
      attackCooldown: 0,
      type: 'soldier'
    });
  }

  // Tanks
  if(currentLevel === 1){
    // Level 1: Tank sebagai obstacle (diam, nembak kalau deket)
    tanks.push({
      x: 3500,
      y: ground - 90,
      width: 120,
      height: 90,
      health: 300,
      maxHealth: 300,
      alive: true,
      shootTimer: 0,
      type: 'obstacle',
      animCounter: 0
    });
  } else if(currentLevel >= 2){
    // Level 2+: Tank sebagai musuh bergerak
    tanks.push({
      x: 1000,
      y: ground - 90,
      width: 120,
      height: 90,
      health: 400,
      maxHealth: 400,
      alive: true,
      shootTimer: 0,
      type: 'moving',
      speed: 1.5,
      animCounter: 0
    });
    tanks.push({
      x: 4000,
      y: ground - 90,
      width: 120,
      height: 90,
      health: 400,
      maxHealth: 400,
      alive: true,
      shootTimer: 0,
      type: 'moving',
      speed: 1.5,
      animCounter: 0
    });
  }

  // Spike traps (property 68, 69, 70 bergantian)
  const spikeSlots = [1000, 2200, 3000, 4500, 5500];
  spikeSlots.forEach((sx, idx) => {
    spikes.push({
      x: sx,
      y: ground - 38,
      width: 80,
      height: 38,
      propNum: [68, 69, 70][idx % 3],
      damageTimer: 0
    });
  });

  // NPC survivor
  survivors.push(createSurvivor(6200));

  // Portal muncul setelah NPC diselamatkan
  portal = null;
  createPortal(6600);
  if(portal) portal.active = false; // aktif setelah NPC rescued
}

spawnLevel();

// ─── Input ─────────────────────────────────────────────────────────
window.addEventListener("keydown", e => {
  keys[e.key.toLowerCase()] = true;
  if(e.key === "Enter" || e.key === " "){
    ensureAudio();
    playSound("btnClick", sfxVolume);
    startGame();
  }
  if(e.key.toLowerCase() === "j"){ shoot(); }
  if(e.key.toLowerCase() === "l"){
    player.weaponEquipped = !player.weaponEquipped;
    playSound("btnClick", sfxVolume * 0.5);
  }
});

window.addEventListener("keyup", e => {
  keys[e.key.toLowerCase()] = false;
});
// Touch/click to start (mobile & desktop)
const introEl = document.getElementById("intro");
if(introEl){
  introEl.addEventListener("touchstart", function(e){
    e.preventDefault();
    ensureAudio();
    startGame();
  }, { passive: false });
  introEl.addEventListener("click", function(){
    ensureAudio();
    startGame();
  });
}

// ─── Shoot ─────────────────────────────────────────────────────────
function shoot(){
  player.isShooting = true;
  player.animCounter = 0;
  playSound("shoot", sfxVolume, 0.9 + Math.random() * 0.2);
  bullets.push({
    x: player.x + (player.facing === 1 ? player.width : 0),
    y: player.y + 40,
    width: 22,
    height: 8,
    speed: 14 * player.facing,
    trail: []
  });
}

// ─── Explosion / Particles ─────────────────────────────────────────
function createExplosion(x, y, big){
  explosions.push({ x, y, radius: big ? 20 : 10, alpha: 1, big: !!big });
  const count = big ? 16 : 8;
  if(particles.length < 200){
    for(let i = 0; i < count; i++){
      particles.push({
        x, y,
        vx: (Math.random()-.5) * (big ? 14 : 9),
        vy: (Math.random()-.5) * (big ? 14 : 9),
        size: Math.random() * 6 + 2,
        alpha: 1,
        color: big ? `hsl(${30+Math.random()*30},100%,60%)` : "#ff5500"
      });
    }
  }
}

// ─── Player animation ──────────────────────────────────────────────
function updatePlayerAnimation(){
  if(player.isShooting){
    player.animFrame = 21;
    player.animCounter++;
    if(player.animCounter >= 10){ player.isShooting = false; player.animCounter = 0; }
  } else if(player.isJumping){
    player.animFrame = 15;
  } else if(player.weaponEquipped){
    player.animFrame = 19;
  } else if(player.isMoving){
    player.animCounter++;
    if(player.animCounter >= 5){
      player.animCounter = 0;
      player.animFrame++;
      if(player.animFrame > 4) player.animFrame = 3;
    }
  } else {
    player.animFrame = 3;
    player.animCounter = 0;
  }
}

// ─── Update Player ─────────────────────────────────────────────────
function updatePlayer(){
  player.isMoving = false;

  if(keys["arrowleft"] || keys["a"]){
    player.velX = -player.speed;
    player.facing = -1;
    player.isMoving = true;
  } else if(keys["arrowright"] || keys["d"]){
    player.velX = player.speed;
    player.facing = 1;
    player.isMoving = true;
  } else {
    player.velX *= 0.8;
  }

  updatePlayerAnimation();

  if((keys["arrowup"] || keys["w"]) && player.grounded){
    player.velY = -player.jump;
    player.grounded = false;
    playSound("jump", sfxVolume);
  }

  player.isJumping = !player.grounded;
  player.velY += gravity;
  player.x += player.velX;
  player.y += player.velY;

  const ground = Math.round(getGroundLevel());
  if(player.y + player.height >= ground){
    player.y = ground - player.height;
    player.velY = 0;
    player.grounded = true;
  }

  // Clamp in world
  if(player.x < 0) player.x = 0;
  if(player.x > worldWidth - player.width) player.x = worldWidth - player.width;

  // Camera
  cameraX = player.x - 300;
  if(cameraX < 0) cameraX = 0;
  if(cameraX > worldWidth - canvas.width) cameraX = worldWidth - canvas.width;

  // Spike collision
  spikes.forEach(spike => {
    if(
      player.x < spike.x + spike.width &&
      player.x + player.width > spike.x &&
      player.y + player.height > spike.y &&
      player.y < spike.y + spike.height
    ){
      spike.damageTimer++;
      if(spike.damageTimer % 10 === 0){
        player.health -= 8;
        createExplosion(player.x + 50, player.y + player.height - 10);
        screenShake(3, 200);
      }
    }
  });

  // Obstacle collision (tanks as obstacles)
  tanks.forEach(tank => {
    if(!tank.alive || tank.type !== 'obstacle') return;
    if(
      player.x < tank.x + tank.width &&
      player.x + player.width > tank.x &&
      player.y < tank.y + tank.height &&
      player.y + player.height > tank.y
    ){
      // push back
      if(player.x < tank.x) player.x = tank.x - player.width;
      else player.x = tank.x + tank.width;
      player.velX *= -0.5;
    }
  });

  if(player.health <= 0){
  player.health = 0;
  gameOver = true;
  playSound("death", sfxVolume);
  stopBGM();
  setTimeout(() => playSound("gameOver", sfxVolume), 600);
}
}

// ─── Screen shake ──────────────────────────────────────────────────
let shakeAmount = 0;
let shakeDuration = 0;
function screenShake(amount, duration){
  shakeAmount = amount;
  shakeDuration = duration;
}

// ─── Bullets ───────────────────────────────────────────────────────
function updateBullets(){
  // Player bullets
  for(let bi = bullets.length - 1; bi >= 0; bi--){
    const bullet = bullets[bi];

    // Trail
    bullet.trail.push({x: bullet.x, y: bullet.y, alpha: 0.6});
    if(bullet.trail.length > 6) bullet.trail.shift();

    bullet.x += bullet.speed;
    let hit = false;

    // vs enemies
    for(let i = 0; i < enemies.length; i++){
      const enemy = enemies[i];
      if(!enemy.alive) continue;
      if(rectsOverlap(bullet, enemy)){
        enemy.health -= 50;
        bullets.splice(bi, 1);
        createExplosion(enemy.x + 40, enemy.y + 30);
        playSound("hit", sfxVolume * 0.7);
        screenShake(4, 150);
        hit = true;
        if(enemy.health <= 0){
          enemy.alive = false;
          player.coins += 10;
          player.kills++;
          playSound("explosion", sfxVolume);
        }
        break;
      }
    }
    if(hit) continue;

    // vs tanks
    for(let i = 0; i < tanks.length; i++){
      const tank = tanks[i];
      if(!tank.alive) continue;
      if(rectsOverlap(bullet, tank)){
        tank.health -= 25;
        bullets.splice(bi, 1);
        createExplosion(tank.x + 60, tank.y + 30);
        playSound("hit", sfxVolume * 0.9);
        screenShake(5, 200);
        hit = true;
        if(tank.health <= 0){
          tank.alive = false;
          player.coins += 50;
          player.kills++;
          createExplosion(tank.x + 60, tank.y + 30, true);
          playSound("explosion", sfxVolume, 0.7);
        }
        break;
      }
    }
    if(hit) continue;

    if(bullet.x < 0 || bullet.x > worldWidth) bullets.splice(bi, 1);
  }

  // Enemy bullets
  for(let bi = enemyBullets.length - 1; bi >= 0; bi--){
    const bullet = enemyBullets[bi];

    bullet.trail = bullet.trail || [];
    bullet.trail.push({x: bullet.x, y: bullet.y, alpha: 0.5});
    if(bullet.trail.length > 5) bullet.trail.shift();

    bullet.x += bullet.speed;

    if(rectsOverlap(bullet, player)){
      player.health -= bullet.damage;
      enemyBullets.splice(bi, 1);
      createExplosion(player.x + 40, player.y + 30);
      screenShake(3, 100);
      continue;
    }

    if(bullet.x < 0 || bullet.x > worldWidth) enemyBullets.splice(bi, 1);
  }
}

function rectsOverlap(a, b){
  return a.x < b.x + b.width &&
         a.x + a.width > b.x &&
         a.y < b.y + b.height &&
         a.y + a.height > b.y;
}

// ─── Enemies ───────────────────────────────────────────────────────
function updateEnemies(){
  const ground = Math.round(getGroundLevel());

  enemies.forEach(enemy => {
    if(!enemy.alive) return;

    const dist = player.x - enemy.x;
    const absDist = Math.abs(dist);
    enemy.attackCooldown--;

    // Walk animation
    if(absDist < 600){
      enemy.animCounter++;
      if(enemy.animCounter >= 4){
        enemy.animCounter = 0;
        enemy.animFrame = (enemy.animFrame + 1) % enemyFrameNums.length;
      }
    }

    if(absDist < 500){
      enemy.x += dist > 0 ? 2.5 : -2.5;
      enemy.shootTimer++;

      if(enemy.shootTimer > 80 && enemy.attackCooldown <= 0){
        enemy.shootTimer = 0;
        enemy.attacking = true;
        enemy.attackCooldown = 60;

        // Shoot bullet
        const bx = dist > 0 ? enemy.x + enemy.width : enemy.x;
        const vel = dist > 0 ? 9 : -9;
        enemyBullets.push({
          x: bx,
          y: enemy.y + 25,
          width: 14,
          height: 7,
          speed: vel,
          damage: 8 + currentLevel * 2,
          trail: []
        });
        createExplosion(bx, enemy.y + 25);
      }
    } else {
      enemy.animFrame = 0;
      enemy.attacking = false;
      enemy.shootTimer = 0;
    }

    // Keep on ground
    enemy.y = ground - enemy.height;
  });
}

// ─── Tanks ─────────────────────────────────────────────────────────
function updateTanks(){
  const ground = Math.round(getGroundLevel());

  tanks.forEach(tank => {
    if(!tank.alive) return;

    tank.animCounter++;
    const dist = player.x - tank.x;

    if(tank.type === 'moving'){
      // Bergerak ke arah player
      if(Math.abs(dist) > 200){
        tank.x += dist > 0 ? tank.speed : -tank.speed;
      }
    }

    // Tembak (obstacle & moving)
    tank.shootTimer++;
    const shootInterval = tank.type === 'obstacle' ? 120 : 90;
    if(tank.shootTimer > shootInterval && Math.abs(dist) < 600){
      tank.shootTimer = 0;
      const bx = dist > 0 ? tank.x + tank.width : tank.x;
      const vel = dist > 0 ? 11 : -11;
      enemyBullets.push({
        x: bx, y: tank.y + 30,
        width: 18, height: 10,
        speed: vel, damage: 20,
        isTankBullet: true, trail: []
      });
      createExplosion(bx, tank.y + 30, false);
      playSound("tankShoot", sfxVolume);
      screenShake(3, 150);
    }

    // Keep on ground
    tank.y = ground - tank.height;
  });
}

// ─── NPC / Survivors ───────────────────────────────────────────────
function updateSurvivors(){
  const ground = Math.round(getGroundLevel());
  const aliveEnemies = enemies.some(e => e.alive) || tanks.some(t => t.alive);

  survivors.forEach(npc => {
    if(npc.rescued) return;

    const distToPlayer = Math.abs(player.x - npc.x);

    if(npc.state === 'sitting'){
      npc.animFrame = 5; // duduk
      // Kalau semua musuh mati dan player deket, dia berdiri
      if(!aliveEnemies && distToPlayer < 200){
        npc.state = 'rising';
        npc.riseTimer = 0;
      }
    }

    else if(npc.state === 'rising'){
      npc.riseTimer++;
      // Frame transisi: duduk → berdiri
      if(npc.riseTimer < 20) npc.animFrame = 5;
      else if(npc.riseTimer < 40) npc.animFrame = 6; // setengah berdiri (pakai frame 6)
      else {
        npc.animFrame = 1; // berdiri
        npc.state = 'following';
      }
    }

    else if(npc.state === 'following'){
      npc.animFrame = 1;
      const dx = player.x - npc.x;
      const dist = Math.abs(dx);

      // Walk towards player
      if(dist > 80){
        const followSpeed = 3.5;
        npc.x += dx > 0 ? followSpeed : -followSpeed;
        npc.facing = dx > 0 ? 1 : -1;

        // Walk animation
        npc.animCounter++;
        if(npc.animCounter >= 6){
          npc.animCounter = 0;
          npc.walkFrame = npc.walkFrame === 3 ? 4 : 3;
        }
        npc.animFrame = npc.walkFrame;
      }

      npc.y = ground - npc.height;

      // Check portal
      if(portal && portal.active && rectsOverlap(npc, portal)){
        npc.state = 'entering';
      }
    }

    else if(npc.state === 'entering'){
      // NPC masuk portal → level up
      npc.rescued = true;
      rescuedNPC++;
      playSound("rescue", sfxVolume);
      nextLevel();
    }
  });
}

// ─── Portal ────────────────────────────────────────────────────────
function updatePortal(){
  if(!portal) return;

  // Aktifkan portal setelah semua musuh mati
  const aliveEnemies = enemies.some(e => e.alive) || tanks.some(t => t.alive);
  if(!aliveEnemies && !portal.active){
    portal.active = true;
  }

  portal.animTimer++;

  // Check player masuk portal (setelah NPC rescued)
  const allNPCRescued = survivors.every(s => s.rescued);
  if(portal.active && allNPCRescued && rectsOverlap(player, portal)){
    playSound("portal", sfxVolume);
    nextLevel();
  }
}

function nextLevel(){
  if(currentLevel < 4){
    currentLevel++;
    player.x = 150;
    player.y = getGroundLevel() - player.height;
    player.velX = 0;
    player.velY = 0;
    cameraX = 0;
    spawnLevel();
  } else {
    showVictory();
  }
}

function showVictory(){
  gameOver = true; // reuse gameOver state for victory screen
  drawVictory();
}

// ─── Effects ───────────────────────────────────────────────────────
function updateEffects(){
  for(let i = explosions.length - 1; i >= 0; i--){
    const exp = explosions[i];
    exp.radius += exp.big ? 4 : 2;
    exp.alpha -= exp.big ? 0.025 : 0.04;
    if(exp.alpha <= 0) explosions.splice(i, 1);
  }
  for(let i = particles.length - 1; i >= 0; i--){
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.3; // gravity on particles
    p.alpha -= 0.025;
    if(p.alpha <= 0) particles.splice(i, 1);
  }
}

function adjustGroundPositions(){
  const ground = Math.round(getGroundLevel());
  if(player.y + player.height > ground){ player.y = ground - player.height; player.velY = 0; player.grounded = true; }
  enemies.forEach(e => { e.y = ground - e.height; });
  survivors.forEach(s => { s.y = ground - s.height; });
  tanks.forEach(t => { t.y = ground - t.height; });
}

// ─── Draw Background ───────────────────────────────────────────────
const bgImgObjects = {};

function getOrLoadBg(level){
  if(!bgImgObjects[level]){
    const img = new Image();
    img.src = bgImages[level];
    bgImgObjects[level] = img;
  }
  return bgImgObjects[level];
}

function drawBackground(){
  const img = getOrLoadBg(currentLevel);

  if(img.complete && img.naturalWidth > 0){
    const bgWidth = img.naturalWidth || 1920;
    const total = Math.ceil(worldWidth / bgWidth) + 2;
    for(let i = 0; i < total; i++){
      ctx.drawImage(img, i * bgWidth - (cameraX * 0.5), 0, bgWidth, canvas.height);
    }
  } else {
    // Fallback gradient biar ga full hitam
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#1a0a00");
    grad.addColorStop(0.65, "#2d1800");
    grad.addColorStop(1, "#0a0a0a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.fillStyle = "rgba(0,0,0,.18)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Ground fill biar ada tanah keliatan
  const ground = Math.round(getGroundLevel());
  ctx.fillStyle = "#3d2200";
  ctx.fillRect(0 - cameraX % 1, ground, canvas.width + 200, canvas.height - ground);
  ctx.fillStyle = "#5a3300";
  ctx.fillRect(0, ground, canvas.width, 6);
}

// ─── Draw Portal ───────────────────────────────────────────────────
function drawPortal(){
  if(!portal) return;

  const px = portal.x - cameraX;
  const py = portal.y;
  const pw = portal.width;
  const ph = portal.height;

  if(!portal.active){
    // Portal belum aktif: gambar samar
    ctx.globalAlpha = 0.3;
  }

  // Glow effect
  const pulse = Math.sin(portal.animTimer * 0.06) * 0.3 + 0.7;
  ctx.save();
  ctx.globalAlpha *= pulse;

  // Gambar propertyImg 94 (portal ungu)
  if(propertyImages[94].complete){
    ctx.drawImage(propertyImages[94], px, py, pw, ph);
  } else {
    // fallback
    const grad = ctx.createRadialGradient(px + pw/2, py + ph/2, 5, px + pw/2, py + ph/2, pw/2);
    grad.addColorStop(0, "rgba(180,0,255,0.9)");
    grad.addColorStop(1, "rgba(80,0,180,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px + pw/2, py + ph/2, pw/2, ph/2, 0, 0, Math.PI*2);
    ctx.fill();
  }

  // Extra glow ring
  ctx.globalAlpha = 0.4 * pulse;
  ctx.strokeStyle = "#cc00ff";
  ctx.lineWidth = 4;
  ctx.shadowColor = "#cc00ff";
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.ellipse(px + pw/2, py + ph/2, pw/2 + 8, ph/2 + 8, 0, 0, Math.PI*2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.restore();
  ctx.globalAlpha = 1;

  // Label
  if(portal.active){
    ctx.fillStyle = "#ee88ff";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText("PORTAL", px + pw/2, py - 8);
  }
}

// ─── Draw Player ───────────────────────────────────────────────────
function drawPlayer(){
  const frame = Math.min(Math.max(1, player.animFrame), 50);
  const img = playerAnimations[frame];
  if(!img) return;

  ctx.save();
  ctx.translate(player.x - cameraX, player.y);
  if(player.facing === -1){
    ctx.scale(-1, 1);
    ctx.drawImage(img, -player.width, 0, player.width, player.height);
  } else {
    ctx.drawImage(img, 0, 0, player.width, player.height);
  }
  ctx.restore();
}

// ─── Draw Bullets ──────────────────────────────────────────────────
function drawBullets(){
  // Player bullets
  bullets.forEach(b => {
    // Trail
    b.trail.forEach((t, i) => {
      ctx.globalAlpha = t.alpha * (i / b.trail.length) * 0.5;
      ctx.fillStyle = "#ffff88";
      ctx.fillRect(t.x - cameraX, t.y + 2, b.width * 0.7, b.height * 0.6);
    });
    ctx.globalAlpha = 1;

    // Main bullet
    ctx.save();
    ctx.shadowColor = "rgba(255,255,0,0.9)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#ffff00";
    ctx.fillRect(b.x - cameraX, b.y, b.width, b.height);
    ctx.restore();
  });

  // Enemy bullets
  enemyBullets.forEach(b => {
    if(b.trail){
      b.trail.forEach((t, i) => {
        ctx.globalAlpha = t.alpha * (i / b.trail.length) * 0.4;
        ctx.fillStyle = b.isTankBullet ? "#ff8800" : "#ff4400";
        ctx.fillRect(t.x - cameraX, t.y + 2, b.width * 0.7, b.height * 0.6);
      });
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.shadowColor = b.isTankBullet ? "rgba(255,136,0,0.9)" : "rgba(255,80,0,0.9)";
    ctx.shadowBlur = b.isTankBullet ? 18 : 12;
    ctx.fillStyle = b.isTankBullet ? "#ff8800" : "#ff4400";
    ctx.fillRect(b.x - cameraX, b.y, b.width, b.height);
    ctx.restore();
  });
}

// ─── Draw Enemies ──────────────────────────────────────────────────
function drawEnemies(){
  enemies.forEach(enemy => {
    if(!enemy.alive) return;

    const frame = Math.min(enemy.animFrame, enemyFrameNums.length - 1);
    const img = enemyAnimations[frame];
    if(!img) return;

    const facingLeft = player.x < enemy.x;

    ctx.save();
    if(facingLeft){
      ctx.scale(-1, 1);
      ctx.drawImage(img, -(enemy.x - cameraX + enemy.width), enemy.y, enemy.width, enemy.height);
    } else {
      ctx.drawImage(img, enemy.x - cameraX, enemy.y, enemy.width, enemy.height);
    }

    // Health bar
    ctx.fillStyle = "#330000";
    ctx.fillRect(enemy.x - cameraX, enemy.y - 12, enemy.width, 6);
    const hRatio = enemy.health / enemy.maxHealth;
    ctx.fillStyle = hRatio > 0.5 ? "#00ff44" : hRatio > 0.25 ? "#ffaa00" : "#ff2200";
    ctx.fillRect(enemy.x - cameraX, enemy.y - 12, enemy.width * hRatio, 6);

    ctx.restore();
  });
}

// ─── Draw Tanks ────────────────────────────────────────────────────
function drawTanks(){
  tanks.forEach(tank => {
    if(!tank.alive) return;

    const tx = tank.x - cameraX;
    const ty = tank.y;
    const facingLeft = player.x < tank.x;

    // Pilih sprite berdasarkan health
    const hRatio = tank.health / tank.maxHealth;
    let spriteNum = 1;
    if(hRatio > 0.66)      spriteNum = 1; // full health
    else if(hRatio > 0.33) spriteNum = 2; // damaged
    else                   spriteNum = 3; // kritis

    const sprite = tankSprites[spriteNum];

    ctx.save();

    if(sprite && sprite.complete && sprite.naturalWidth > 0){
      if(facingLeft){
        ctx.translate(tx + tank.width, ty);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, 0, tank.width, tank.height);
      } else {
        ctx.drawImage(sprite, tx, ty, tank.width, tank.height);
      }
    } else {
      // Fallback shapes kalau sprite belum load
      ctx.fillStyle = "#2d4a1e";
      ctx.fillRect(tx, ty + 20, tank.width, tank.height - 20);
      ctx.fillStyle = "#1e3a14";
      ctx.fillRect(tx + 20, ty, tank.width - 40, 30);
      const bDir = facingLeft ? -1 : 1;
      ctx.fillStyle = "#111";
      ctx.fillRect(tx + (bDir === 1 ? tank.width - 10 : -30), ty + 8, 30, 10);
    }

    // Muzzle flash
    if(tank.shootTimer < 6){
      const flashX = facingLeft ? tx - 20 : tx + tank.width + 8;
      const grad = ctx.createRadialGradient(flashX, ty + 30, 0, flashX, ty + 30, 18);
      grad.addColorStop(0, "rgba(255,255,180,1)");
      grad.addColorStop(0.4, "rgba(255,160,0,0.8)");
      grad.addColorStop(1, "rgba(255,60,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(flashX, ty + 30, 18, 0, Math.PI*2);
      ctx.fill();
    }

    // Health bar
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(tx, ty - 16, tank.width, 8);
    ctx.fillStyle = hRatio > 0.5 ? "#00ff44" : hRatio > 0.25 ? "#ffaa00" : "#ff2200";
    ctx.fillRect(tx, ty - 16, tank.width * hRatio, 8);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1;
    ctx.strokeRect(tx, ty - 16, tank.width, 8);

    // Label
    ctx.fillStyle = "#ffcc00";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 4;
    ctx.fillText(tank.type === 'obstacle' ? "⚙ TANK" : "⚙ TANK MK2", tx + tank.width/2, ty - 20);
    ctx.shadowBlur = 0;

    ctx.restore();
  });
}

// ─── Draw Spikes ───────────────────────────────────────────────────
function drawSpikes(){
  spikes.forEach(spike => {
    const img = propertyImages[spike.propNum];
    if(img && img.complete){
      ctx.drawImage(img, spike.x - cameraX, spike.y, spike.width, spike.height);
    } else {
      // Fallback
      ctx.fillStyle = "#8B0000";
      ctx.fillRect(spike.x - cameraX, spike.y, spike.width, spike.height);
    }
  });
}

// ─── Draw Survivors / NPC ──────────────────────────────────────────
function drawSurvivors(){
  survivors.forEach(npc => {
    if(npc.rescued) return;

    const img = npcAnimations[npc.animFrame];
    if(!img || !img.complete){
      // Fallback: green rectangle
      ctx.fillStyle = "#00ff99";
      ctx.fillRect(npc.x - cameraX, npc.y, npc.width, npc.height);
      return;
    }

    ctx.save();
    ctx.translate(npc.x - cameraX, npc.y);
    if(npc.facing === -1){
      ctx.scale(-1, 1);
      ctx.drawImage(img, -npc.width, 0, npc.width, npc.height);
    } else {
      ctx.drawImage(img, 0, 0, npc.width, npc.height);
    }
    ctx.restore();

    // Label di atas NPC
    if(npc.state === 'sitting'){
      const aliveEnemies = enemies.some(e => e.alive) || tanks.some(t => t.alive);
      if(!aliveEnemies){
        ctx.fillStyle = "#fff";
        ctx.font = "bold 12px Arial";
        ctx.textAlign = "center";
        const blink = Math.floor(Date.now() / 400) % 2 === 0;
        if(blink){
          ctx.fillText("RESCUE!", npc.x - cameraX + npc.width/2, npc.y - 10);
        }
      }
    } else if(npc.state === 'following'){
      ctx.fillStyle = "#00ff99";
      ctx.font = "12px Arial";
      ctx.textAlign = "center";
      ctx.fillText("🐾", npc.x - cameraX + npc.width/2, npc.y - 8);
    }
  });
}

// ─── Draw Effects ──────────────────────────────────────────────────
function drawEffects(){
  explosions.forEach(exp => {
    ctx.globalAlpha = exp.alpha;
    const grad = ctx.createRadialGradient(
      exp.x - cameraX, exp.y, 0,
      exp.x - cameraX, exp.y, exp.radius
    );
    grad.addColorStop(0, "#fff");
    grad.addColorStop(0.3, "#ffaa00");
    grad.addColorStop(1, "rgba(255,50,0,0)");
    ctx.beginPath();
    ctx.arc(exp.x - cameraX, exp.y, exp.radius, 0, Math.PI*2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  particles.forEach(p => {
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color || "#ff5500";
    ctx.fillRect(p.x - cameraX, p.y, p.size, p.size);
    ctx.globalAlpha = 1;
  });
}

// ─── Draw Game Over ────────────────────────────────────────────────
function drawGameOver(){
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ff0000";
  ctx.font = "bold 80px Arial";
  ctx.textAlign = "center";
  ctx.fillText("GAME OVER", canvas.width/2, canvas.height/2 - 50);

  ctx.fillStyle = "#fff";
  ctx.font = "24px Arial";
  ctx.fillText("COINS: " + player.coins + "  |  KILLS: " + player.kills, canvas.width/2, canvas.height/2 + 30);
  ctx.fillText("PRESS ENTER TO RESTART", canvas.width/2, canvas.height/2 + 80);
}

function drawVictory(){
  ctx.fillStyle = "rgba(0,0,0,0.8)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ffdd00";
  ctx.font = "bold 80px Arial";
  ctx.textAlign = "center";
  ctx.fillText("MISSION COMPLETE!", canvas.width/2, canvas.height/2 - 60);

  ctx.fillStyle = "#fff";
  ctx.font = "28px Arial";
  ctx.fillText("All survivors rescued!", canvas.width/2, canvas.height/2);
  ctx.fillText("COINS: " + player.coins + "  |  KILLS: " + player.kills, canvas.width/2, canvas.height/2 + 50);
  ctx.fillText("PRESS ENTER TO PLAY AGAIN", canvas.width/2, canvas.height/2 + 110);
}

// ─── HUD ───────────────────────────────────────────────────────────
function updateHUD(){
  document.getElementById("healthFill").style.width = player.health + "%";
  document.getElementById("coin").innerText = player.coins;
  document.getElementById("kills").innerText = player.kills;

  // Level indicator
  let lvlEl = document.getElementById("levelInfo");
  if(!lvlEl){
    lvlEl = document.createElement("div");
    lvlEl.id = "levelInfo";
    lvlEl.style.cssText = "position:fixed;top:70px;left:20px;color:#fff;font-size:16px;z-index:100;text-shadow:0 0 8px #ff2a2a;";
    document.body.appendChild(lvlEl);
  }
  lvlEl.innerText = `LEVEL ${currentLevel} / 4`;

  // Enemy counter
  let enemyEl = document.getElementById("enemyCount");
  if(!enemyEl){
    enemyEl = document.createElement("div");
    enemyEl.id = "enemyCount";
    enemyEl.style.cssText = "position:fixed;top:95px;left:20px;color:#ff6666;font-size:14px;z-index:100;";
    document.body.appendChild(enemyEl);
  }
  const aliveCount = enemies.filter(e=>e.alive).length + tanks.filter(t=>t.alive).length;
  enemyEl.innerText = aliveCount > 0 ? `☠ ENEMIES: ${aliveCount}` : "✅ Area Clear - Find the survivor!";
}

// ─── Start / Restart ───────────────────────────────────────────────
function startGame(){
  ensureAudio();
  if(gameOver){
    gameOver = false;
    currentLevel = 1;
    player.health = 100;
    player.coins = 0;
    player.kills = 0;
    rescuedNPC = 0;
    player.x = 150;
    player.y = getGroundLevel() - player.height;
    cameraX = 0;
    spawnLevel();
    stopBGM();
    bgmSource = null;
    playBGM();
  }
  gameStarted = true;
  playSound("btnClick", sfxVolume);
  document.getElementById("intro").style.display = "none";
  canvas.focus();
}

canvas.addEventListener("click", () => {
  ensureAudio();
  if(!gameStarted) startGame();
});

// ─── Game Loop ─────────────────────────────────────────────────────
function gameLoop(){
  // Screen shake
  let shakeX = 0, shakeY = 0;
  if(shakeDuration > 0){
    shakeX = (Math.random()-.5) * shakeAmount * 2;
    shakeY = (Math.random()-.5) * shakeAmount * 2;
    shakeDuration -= 16;
    if(shakeDuration <= 0){ shakeAmount = 0; shakeX = 0; shakeY = 0; }
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  ctx.clearRect(-shakeX, -shakeY, canvas.width, canvas.height);

  drawBackground();

  if(gameStarted && !gameOver){
    updateEffects();
    updatePlayer();
    updateBullets();
    updateEnemies();
    updateTanks();
    updateSurvivors();
    updatePortal();
  }

  drawPortal();
  drawSpikes();
  drawPlayer();
  drawBullets();
  drawEnemies();
  drawTanks();
  drawSurvivors();
  drawEffects();

  ctx.restore();

  if(gameOver) drawGameOver();

  updateHUD();

  requestAnimationFrame(gameLoop);
}

gameLoop();

// ─── Resize ────────────────────────────────────────────────────────
window.addEventListener("resize", () => {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  adjustGroundPositions();
});

// ─── Pause ─────────────────────────────────────────────────────────
let gamePaused = false;
const pauseBtn = document.getElementById("pauseBtn");
const pauseMenu = document.getElementById("pauseMenu");

pauseBtn.addEventListener("click", () => {
  ensureAudio();
  playSound("btnClick", sfxVolume * 0.6);
  gamePaused = true;
  pauseMenu.classList.remove("hidden");
});

function resumeGame(){
  playSound("btnClick", sfxVolume * 0.6);
  gamePaused = false;
  pauseMenu.classList.add("hidden");
}

function exitGame(){
  playSound("btnClick", sfxVolume);
  stopBGM();
  window.location.href = "index.html";
}