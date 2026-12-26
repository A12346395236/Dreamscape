(() => {
  'use strict';
  const root = document.documentElement;
  const motionControls = [...document.querySelectorAll('[data-motion-toggle]')];
  const state = document.querySelector('#scene-state');
  const announcement = document.querySelector('#motion-announcement');
  const hero = document.querySelector('.hero');
  const experience = document.querySelector('#experience');
  const tabs = [...document.querySelectorAll('[role="tab"][data-effect]')];
  const panels = [...document.querySelectorAll('.effect-panel')];
  const effectStatus = document.querySelector('#effect-status');
  const preferenceKey = 'dreamscape.motionPreference.v1';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const compactView = window.matchMedia('(max-width: 700px)');
  const ribbonWaves = [...document.querySelectorAll('.ribbon-wave-filter')].map(filter => ({
    offset: filter.querySelector('feOffset'),
    displacement: filter.querySelector('feDisplacementMap'),
  }));
  let explicitPreference = readMotionPreference();
  let running = explicitPreference ?? !reduceMotion.matches;
  let pointerFrame = 0;
  let pendingX = 0;
  let pendingY = 0;
  let heroVisible = true;
  let experienceVisible = false;
  let waveFrame = 0;
  let waveElapsed = 0;
  let waveTimestamp = null;
  let lastWavePaint = -Infinity;

  function readMotionPreference() {
    try {
      const value = localStorage.getItem(preferenceKey);
      if (value === 'running') return true;
      if (value === 'paused') return false;
    } catch {
      // Storage may be blocked; animation controls still work in this page.
    }
    return null;
  }

  function rememberMotion(enabled) {
    explicitPreference = enabled;
    try {
      localStorage.setItem(preferenceKey, enabled ? 'running' : 'paused');
    } catch {
      // Keep the manual choice in memory when persistent storage is unavailable.
    }
  }

  function paintRibbonWaves() {
    const phase = (waveElapsed / 8000) * Math.PI * 2;
    const amplitude = compactView.matches ? 3.5 : 5.5;
    ribbonWaves.forEach((wave, index) => {
      const angle = phase + index * 2.1;
      wave.offset.setAttribute('dx', (Math.sin(angle) * 7).toFixed(3));
      wave.offset.setAttribute('dy', (Math.cos(angle) * 4).toFixed(3));
      wave.displacement.setAttribute('scale', (amplitude + Math.sin(angle + .7) * 1.3).toFixed(3));
    });
  }

  function advanceRibbonWaves(timestamp) {
    waveFrame = 0;
    if (!running || (!heroVisible && !experienceVisible) || document.hidden) return;
    if (waveTimestamp !== null) waveElapsed = (waveElapsed + Math.min(timestamp - waveTimestamp, 64)) % 8000;
    waveTimestamp = timestamp;
    // Slow, small local deformations do not need a full-rate repaint on phones.
    if (!compactView.matches || timestamp - lastWavePaint >= 1000 / 30) {
      paintRibbonWaves();
      lastWavePaint = timestamp;
    }
    waveFrame = requestAnimationFrame(advanceRibbonWaves);
  }

  function updateRibbonPlayback() {
    if (waveFrame) cancelAnimationFrame(waveFrame);
    waveFrame = 0;
    waveTimestamp = null;
    if (running && (heroVisible || experienceVisible) && !document.hidden) waveFrame = requestAnimationFrame(advanceRibbonWaves);
  }

  function resetPointer() {
    root.style.setProperty('--px', '0px');
    root.style.setProperty('--py', '0px');
  }

  function setMotion(enabled, { announce = false, remember = false } = {}) {
    running = enabled;
    if (remember) rememberMotion(enabled);
    root.dataset.motion = enabled ? 'running' : 'paused';
    motionControls.forEach(control => {
      const isPreview = control.dataset.motionContext === 'preview';
      control.setAttribute('aria-pressed', String(enabled));
      control.setAttribute('aria-label', isPreview
        ? (enabled ? '暫停動畫體驗' : '播放動畫體驗')
        : (enabled ? '暫停頁面動畫' : '開啟頁面動畫'));
      control.querySelector('[data-motion-label]').textContent = isPreview
        ? (enabled ? '暫停體驗' : '播放體驗')
        : (enabled ? '暫停動畫' : '開啟動畫');
    });
    state.textContent = enabled ? '一段溫柔流動的日常' : '停留在這一刻的美好';
    if (!enabled) resetPointer();
    updateRibbonPlayback();
    if (announce) announcement.textContent = enabled ? '頁面動畫已開啟。' : '頁面動畫已暫停。';
  }

  motionControls.forEach(control => control.addEventListener('click', () => {
    setMotion(!running, { announce: true, remember: true });
  }));
  reduceMotion.addEventListener('change', event => {
    if (explicitPreference === null) setMotion(!event.matches);
  });
  setMotion(running);
  document.addEventListener('visibilitychange', updateRibbonPlayback);

  function selectEffect(tab, { focus = false, announce = false } = {}) {
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      item.querySelector('.card-action').firstChild.nodeValue = selected ? '正在體驗 ' : '點選體驗 ';
    });
    const panelId = tab.getAttribute('aria-controls');
    panels.forEach(panel => { panel.hidden = panel.id !== panelId; });
    const name = tab.querySelector('.card-title').textContent;
    effectStatus.textContent = `正在體驗・${name}`;
    if (focus) tab.focus();
    if (announce) announcement.textContent = `已切換為${name}。${running ? '動畫播放中。' : '動畫維持暫停。'}`;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectEffect(tab, { announce: true }));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      selectEffect(tabs[next], { focus: true, announce: true });
    });
  });

  hero.addEventListener('pointermove', event => {
    if (!running || !finePointer.matches || reduceMotion.matches) return;
    const box = hero.getBoundingClientRect();
    pendingX = ((event.clientX - box.left) / box.width - .5) * 11;
    pendingY = ((event.clientY - box.top) / box.height - .5) * 9;
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      if (running) {
        root.style.setProperty('--px', `${pendingX.toFixed(2)}px`);
        root.style.setProperty('--py', `${pendingY.toFixed(2)}px`);
      }
      pointerFrame = 0;
    });
  });
  hero.addEventListener('pointerleave', resetPointer);
  window.addEventListener('blur', resetPointer);
  // Pause offscreen work without resetting the eight-second cycle.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const visible = entry.isIntersecting;
        if (entry.target === hero) heroVisible = visible;
        if (entry.target === experience) experienceVisible = visible;
        entry.target.classList.toggle('is-offscreen', !visible);
        entry.target.querySelectorAll('.ambient').forEach(layer => {
          layer.style.animationPlayState = visible ? '' : 'paused';
        });
      });
      updateRibbonPlayback();
    }, { threshold: 0 });
    observer.observe(hero);
    observer.observe(experience);
  }
})();
