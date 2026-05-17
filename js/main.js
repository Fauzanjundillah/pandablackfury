// mainMenu.png native size.
const IMG_W = 1536;
const IMG_H = 900;

// Coordinates are measured from the original 1536x1024 menu mockup.
const COORDS = {
  judul:    { x: 18,  y: 20,  w: 500, h: 205 },

  nav:      { x: 12,  y: 250, w: 268, h: 540 },

  topicons: { x: 1200, y: 10,  w: 500, h: 68  },

  p1:       { x: 900, y: 100,  w: 610, h: 300 },

  p2:       { x: 900, y: 425, w: 610, h: 245 },

  p3:       { x: 900, y: 650, w: 610, h: 240 },

  charinfo: { x: 25,  y: 780, w: 258, h: 280 },
};

const SHOP_DATA = {
  armor: [
    { icon: '&#128737;', name: 'Iron Armor', price: 500 },
    { icon: '&#128737;', name: 'Shadow Vest', price: 1200 },
    { icon: '&#128737;', name: 'Black Fury Armor', price: 2500 },
  ],
  weapons: [
    { icon: '&#128299;', name: 'Assault Rifle', price: 800 },
    { icon: '&#128163;', name: 'Grenade x5', price: 300 },
    { icon: '&#128481;', name: 'Shadow Blade', price: 1500 },
  ],
  skins: [
    { icon: '&#128060;', name: 'Classic Black', price: 0 },
    { icon: '&#128060;', name: 'Red Fury', price: 1000 },
    { icon: '&#128060;', name: 'Ghost Panda', price: 2000 },
  ],
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getImageRect() {
  const sw = window.innerWidth;
  const sh = window.innerHeight;
  const scaleX = sw / IMG_W;
  const scaleY = sh / IMG_H;

  return {
    scaleX,
    scaleY,
    fontScale: clamp(Math.min(scaleX, scaleY), 0.58, 1.18),
  };
}

function imgToScreen(c, r) {
  return {
    left: c.x * r.scaleX,
    top: c.y * r.scaleY,
    width: c.w * r.scaleX,
    height: c.h * r.scaleY,
  };
}

function scaledFont(r, size, min = 8, max = 30) {
  return clamp(Math.round(size * r.fontScale), min, max) + 'px';
}

function applyPos(el, pos) {
  if (!el) return;
  el.style.left = pos.left + 'px';
  el.style.top = pos.top + 'px';
  el.style.width = pos.width + 'px';
  el.style.height = pos.height + 'px';
}

function layout() {
  const r = getImageRect();

  applyPos(document.getElementById('el-judul'), imgToScreen(COORDS.judul, r));

  const navEl = document.getElementById('el-nav');
  applyPos(navEl, imgToScreen(COORDS.nav, r));
  if (navEl) navEl.style.gap = Math.round(r.scaleY * 5) + 'px';

  const tiEl = document.getElementById('el-topicons');
  applyPos(tiEl, imgToScreen(COORDS.topicons, r));
  if (tiEl) {
    const isz = clamp(Math.round(r.fontScale * 28), 18, 32);
    tiEl.querySelectorAll('.top-icon img').forEach((img) => {
      img.style.width = isz + 'px';
      img.style.height = isz + 'px';
    });
    tiEl.querySelectorAll('.top-icon span').forEach((sp) => {
      sp.style.fontSize = scaledFont(r, 8, 7, 11);
    });
    tiEl.querySelectorAll('.exit-sym').forEach((s) => {
      s.style.fontSize = scaledFont(r, 22, 16, 28);
    });
  }

  applyPos(document.getElementById('slot-story'), imgToScreen(COORDS.p1, r));
  applyPos(document.getElementById('slot-mode'), imgToScreen(COORDS.p2, r));
  applyPos(document.getElementById('slot-news'), imgToScreen(COORDS.p3, r));

  const stEl = document.getElementById('slot-story');
  if (stEl) {
    stEl.querySelectorAll('.story-content').forEach((el) => {
      el.style.fontSize = scaledFont(r, 12, 8, 14);
    });
  }

  const mdEl = document.getElementById('slot-mode');
  if (mdEl) {
    mdEl.querySelectorAll('.mode-icon').forEach((el) => {
      el.style.fontSize = scaledFont(r, 26, 16, 30);
    });
    mdEl.querySelectorAll('.mode-name').forEach((el) => {
      el.style.fontSize = scaledFont(r, 11, 8, 13);
    });
    mdEl.querySelectorAll('.mode-desc').forEach((el) => {
      el.style.fontSize = scaledFont(r, 9, 7, 11);
    });
  }

  const nwEl = document.getElementById('slot-news');
  if (nwEl) {
    nwEl.querySelectorAll('.si-icon').forEach((el) => {
      el.style.fontSize = scaledFont(r, 30, 16, 28);
    });
    nwEl.querySelectorAll('.si-label').forEach((el) => {
      el.style.fontSize = scaledFont(r, 9, 7, 11);
    });
  }

  const ciEl = document.getElementById('el-charinfo');
  applyPos(ciEl, imgToScreen(COORDS.charinfo, r));
  if (ciEl) {
    ciEl.querySelector('.char-name').style.fontSize = scaledFont(r, 18, 13, 21);
    ciEl.querySelector('.char-sub').style.fontSize = scaledFont(r, 10, 8, 12);
    ciEl.querySelector('.char-desc').style.fontSize = scaledFont(r, 10, 8, 12);
  }
}

const Game = (() => {
  const state = {
    coins: 1200,
    musicVol: 70,
    sfxVol: 80,
    fullscreen: false,
    currentPanel: null,
    mode: 'pc',
    language: 'en',
    shopTab: 'armor',
    loadingTarget: null,
    owned: ['skins:0'],
    selected: { armor: null, weapons: null, skins: 0 },
  };

  let loadingInterval = null;
  let loadingTimeout = null;
  const msgTimers = {};

  function clearLoading() {
    clearInterval(loadingInterval);
    clearTimeout(loadingTimeout);
    loadingInterval = null;
    loadingTimeout = null;
  }

  function showScreen(id) {
    if (id !== 'screen-loading') {
      state.loadingTarget = null;
      clearLoading();
    }

    if (state.currentPanel) closePanel(state.currentPanel, true);

    document.querySelectorAll('.screen').forEach((screen) => {
      screen.classList.remove('active');
      screen.style.display = 'none';
    });

    const target = document.getElementById(id);
    if (!target) return;

    target.style.display = 'flex';
    requestAnimationFrame(() => target.classList.add('active'));

    if (id === 'screen-loading') startBar();
    if (id === 'screen-mainmenu') setTimeout(layout, 40);
    if (id === 'screen-game') updateGameScreen();
  }

  function openPanel(id) {
    if (state.currentPanel) closePanel(state.currentPanel, true);

    const panel = document.getElementById(id);
    if (!panel) return;

    panel.classList.remove('hidden');
    requestAnimationFrame(() => panel.classList.add('visible'));
    state.currentPanel = id;

    document.removeEventListener('keydown', escKey);
    document.addEventListener('keydown', escKey);
  }

  function closePanel(id, instant = false) {
    const panel = document.getElementById(id);
    if (!panel) return;

    panel.classList.remove('visible');
    if (instant) {
      panel.classList.add('hidden');
    } else {
      setTimeout(() => panel.classList.add('hidden'), 280);
    }

    if (state.currentPanel === id) {
      state.currentPanel = null;
      document.removeEventListener('keydown', escKey);
    }
  }

  function escKey(e) {
    if (e.key === 'Escape' && state.currentPanel) closePanel(state.currentPanel);
  }

  function flash(id, message, tone = '') {
    const el = document.getElementById(id);
    if (!el) return;

    el.textContent = message;
    el.classList.remove('good', 'warn');
    if (tone) el.classList.add(tone);

    clearTimeout(msgTimers[id]);
    msgTimers[id] = setTimeout(() => {
      el.textContent = '';
      el.classList.remove('good', 'warn');
    }, 2400);
  }

  function setVol(type, val) {
    const value = Number(val);
    state[type + 'Vol'] = value;

    const readout = document.getElementById(type + '-vol-value');
    if (readout) readout.textContent = value + '%';
    flash('setting-msg', type.toUpperCase() + ' volume: ' + value + '%', 'good');
  }

  async function toggleFS() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      flash('setting-msg', 'Fullscreen diblokir browser.', 'warn');
    } finally {
      updateFSButton();
      setTimeout(layout, 120);
    }
  }

  function updateFSButton() {
    const btn = document.getElementById('btn-fs');
    state.fullscreen = Boolean(document.fullscreenElement);

    if (btn) {
      btn.textContent = state.fullscreen ? 'ON' : 'OFF';
      btn.classList.toggle('on', state.fullscreen);
    }
  }

  function setLang(lang) {
    state.language = lang;
    flash('setting-msg', lang === 'id' ? 'Bahasa diatur ke Indonesia.' : 'Language set to English.', 'good');
  }

  function itemKey(tab, index) {
    return tab + ':' + index;
  }

  function owns(tab, index) {
    return state.owned.includes(itemKey(tab, index));
  }

  function syncCoins() {
    const coins = document.getElementById('coins');
    if (coins) coins.textContent = state.coins;
  }

  function shopTab(tab, el) {
    state.shopTab = tab;

    document.querySelectorAll('#panel-shop .tab').forEach((button) => {
      button.classList.toggle('active', button === el || button.dataset.tab === tab);
    });

    renderShop(tab);
  }

  function renderShop(tab = state.shopTab) {
    const grid = document.getElementById('shop-items');
    if (!grid) return;

    const items = SHOP_DATA[tab] || SHOP_DATA.armor;
    grid.innerHTML = items.map((item, index) => {
      const owned = owns(tab, index);
      const selected = state.selected[tab] === index;
      const locked = !owned && item.price > state.coins;
      const price = item.price === 0 ? 'FREE' : item.price;
      const classes = ['shop-product'];
      if (locked) classes.push('locked');
      if (owned) classes.push('owned');
      if (selected) classes.push('selected');

      return `
        <button type="button" class="${classes.join(' ')}" onclick="Game.buyItem('${tab}', ${index})">
          <div class="spi">${item.icon}</div>
          <div class="spn">${item.name}</div>
          <div class="spp">${owned ? 'OWNED' : '&#129689; ' + price}</div>
        </button>`;
    }).join('');

    syncCoins();
  }

  function buyItem(tab, index) {
    const item = (SHOP_DATA[tab] || [])[index];
    if (!item) return;

    if (owns(tab, index)) {
      state.selected[tab] = index;
      renderShop(tab);
      flash('shop-msg', item.name + ' selected.', 'good');
      return;
    }

    if (item.price > state.coins) {
      flash('shop-msg', 'Coin belum cukup untuk ' + item.name + '.', 'warn');
      return;
    }

    state.coins -= item.price;
    state.owned.push(itemKey(tab, index));
    state.selected[tab] = index;
    renderShop(tab);
    flash('shop-msg', item.name + ' unlocked.', 'good');
  }

  function startMission(index) {
    if (index !== 1) {
      flash('story-msg', 'Mission ' + String(index).padStart(2, '0') + ' masih terkunci.', 'warn');
      return;
    }

    closePanel('panel-story', true);
    startGame(state.mode);
  }

  function startGame(mode = state.mode) {
    state.mode = mode === 'campaign' ? state.mode : mode;
    syncModeButtons();

    if (state.currentPanel) closePanel(state.currentPanel, true);
    state.loadingTarget = 'screen-game';
    showScreen('screen-loading');
  }

  function syncModeButtons() {
    document.querySelectorAll('.mode-btn').forEach((button) => {
      button.classList.toggle('selected', button.dataset.mode === state.mode);
    });
  }

  function startBar() {
    const bar = document.getElementById('loading-bar');
    if (!bar) return;

    clearLoading();
    let progress = 0;
    bar.style.width = '0%';

    loadingInterval = setInterval(() => {
      const step = progress < 60 ? 4 : progress < 88 ? 1.6 : 0.8;
      progress = Math.min(progress + step + Math.random() * 2.4, 100);
      bar.style.width = progress + '%';

      if (progress >= 100) {
        clearInterval(loadingInterval);
        loadingInterval = null;

        loadingTimeout = setTimeout(() => {
          const target = state.loadingTarget;
          state.loadingTarget = null;

          if (target === 'screen-game') {
            window.location.href = 'gameplay.html';
          } else if (target) {
            showScreen(target);
          }

        }, 320);
      }
    }, 70);
  }

  function updateGameScreen() {
    const mode = document.getElementById('hud-mode');
    const status = document.getElementById('game-status');

    if (mode) mode.textContent = state.mode.toUpperCase() + ' MODE';
    if (status) {
      status.textContent = state.mode === 'hp'
        ? 'Mobile controls ready. Mission 01: Iron Claw Frontline.'
        : 'Keyboard controls ready. Mission 01: Iron Claw Frontline.';
    }
  }

  function exitGame() {
    flash('exit-msg', 'Mencoba menutup tab...', 'good');

    try {
      window.open('', '_self');
      window.close();
    } catch (error) {
      // Browser security can block closing tabs that were not opened by script.
    }

    setTimeout(() => {
      flash('exit-msg', 'Browser memblokir auto-close. Tutup tab manual atau tekan Cancel.', 'warn');
    }, 350);
  }

  function init() {
    const main = document.getElementById('screen-mainmenu');
    if (main) {
      main.style.display = 'flex';
      requestAnimationFrame(() => main.classList.add('active'));
    }

    layout();
    syncCoins();
    shopTab('armor');
    syncModeButtons();
    updateFSButton();

    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
    document.addEventListener('fullscreenchange', updateFSButton);

    document.querySelectorAll('.overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closePanel(overlay.id);
      });
    });

    console.log('%cPANDA BLACK FURY - Ready!', 'color:#e74c3c;font-size:16px;font-weight:bold;');
  }

  return {
    showScreen,
    openPanel,
    closePanel,
    setVol,
    toggleFS,
    setLang,
    shopTab,
    buyItem,
    startMission,
    startGame,
    exitGame,
    init,
    state,
  };
})();

window.Game = Game;
document.addEventListener('DOMContentLoaded', Game.init);
