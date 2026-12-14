(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const breeze = $('.breeze');
  const dialog = $('dialog');
  const rail = $('.rail');
  const label = $('#viewer-label');
  const player = $('video',dialog);
  const upcoming = document.createElement('video');
  upcoming.muted = upcoming.playsInline = true;
  upcoming.preload = 'auto';
  const screen = $('.wide-screen', dialog);
  const playButton = $('.toggle', dialog);
  const soundButton = $('.sound', dialog);
  const timeline = $('.reel-index');
  const jump = $('.direct');
  let isReel = false;
  let reelMuted = false;
  const items = Array.from(document.querySelectorAll('.world'), (world, index) => ({
    world, index, video: $('video', world), panel: $('.capture', world),
    frame: $('.screen', world), toggle: $('.toggle', world),
    expand: $('.expand', world), tab: $('.tab[href="#' + world.id + '"]'),
    title: $('h3', world).firstChild.textContent.trim(), intent: null,
    seen: false, watchedHD: false, blocked: false
  }));
  let enlarged = null;
  let previousActive = null;
  let tick = 0;
  let anim = 0;
  const isManual = () => reduce.matches || navigator.connection?.saveData;
  // Start with a lightweight preview. Reuse an HD clip after viewing it.
  function prepare(item) {
    const v = item.video;
    const file = item.watchedHD ? v.dataset.hd : v.dataset.file;
    if (v.getAttribute('src') === file) return;
    const position = v.currentTime;
    v.muted = v.defaultMuted = true;
    v.autoplay = false;
    v.preload = 'metadata';
    v.src = file;
    if (position) v.currentTime = position;
  }
  function clearUpcoming() {
    if (!upcoming.hasAttribute('src')) return;
    upcoming.removeAttribute('src');
    upcoming.load();
  }
  // Only warm up the next game once the user has started the reel.
  function prepareNext() {
    if (!dialog.open || !enlarged || !isReel || player.paused || navigator.connection?.saveData) return;
    if (!player.duration || player.duration - player.currentTime > 2.5) return;
    const next = items[(enlarged.index + 1) % items.length];
    if (!next.watchedHD && upcoming.getAttribute('src') !== next.video.dataset.hd) {
      upcoming.src = next.video.dataset.hd;
    }
  }
  function wanted(item) {
    if (document.hidden || enlarged || !item.seen) return false;
    return item.intent ?? !isManual();
  }
  function reflect(item) {
    const running = !item.video.paused && !item.video.ended;
    item.panel.classList.toggle('running', running);
    item.toggle.setAttribute('aria-label', (running ? 'Pause' : 'Play') + ' ' + item.title + ' preview');
    if (running && !anim) anim = requestAnimationFrame(progress);
  }
  function progress() {
    anim = 0;
    for (const {video, panel} of items) {
      if (video.paused || !video.duration || document.hidden) continue;
      panel.style.setProperty('--played', video.currentTime / video.duration);
      if (!anim) anim = requestAnimationFrame(progress);
    }
  }
  function sync() {
    for (const item of items) {
      const v = item.video;
      if (wanted(item)) {
        prepare(item);
        if (!v.paused || item.blocked) continue;
        v.play().catch(error => {
          if (error.name === 'NotAllowedError') item.blocked = true;
          reflect(item);
        });
      } else if (!v.paused) v.pause();
      reflect(item);
    }
  }
  function update() {
    tick = 0;
    const top = rail.offsetHeight;
    const h = window.innerHeight;
    const pickLine = top + (h - top) * .38;
    let active = items[0];
    for (const item of items) {
      const wr = item.world.getBoundingClientRect();
      if (wr.top <= pickLine) active = item;
      const frame = item.frame.getBoundingClientRect();
      const covered = Math.min(h, frame.bottom) - Math.max(top, frame.top);
      item.seen = covered > .22 * Math.min(frame.height, h - top);
    }
    if (previousActive !== active) {
      previousActive?.tab.removeAttribute('aria-current');
      active.tab.setAttribute('aria-current','location');
      previousActive = active;
    }
    sync();
  }
  function schedule() {
    if (!tick) tick = requestAnimationFrame(update);
  }
  function applySound() {
    player.defaultMuted = player.muted = !isReel || reelMuted;
    soundButton.hidden = !isReel;
    soundButton.classList.toggle('muted', player.muted);
    soundButton.title = player.muted ? 'Unmute gameplay' : 'Mute gameplay';
    soundButton.setAttribute('aria-label', soundButton.title);
  }
  function show(index, reel = isReel) {
    const opening = !dialog.open;
    isReel = reel;
    const item = items[(index + items.length) % items.length];
    enlarged = item;
    dialog.style.setProperty('--accent',item.world.style.getPropertyValue('--accent'));
    label.textContent = '0' + (item.index + 1) + '  /  ' + item.title;
    $('.credit p').textContent = $('.role strong',item.world).textContent;
    jump.href = '#' + item.world.id;
    for (const [pos,button] of Array.from(timeline.children).entries()) {
      button.setAttribute('aria-pressed',String(item.index === pos));
    }
    if (opening) dialog.showModal();
    sync();
    applySound();
    player.loop = !isReel;
    player.setAttribute('aria-label',item.video.getAttribute('aria-label'));
    player.poster = item.video.poster;
    player.src = item.video.dataset.hd;
    if (upcoming.src !== player.src) clearUpcoming();
    screen.style.setProperty('--played','0');
    if (opening && !isReel && item.video.readyState > 0) player.currentTime = item.video.currentTime;
    player.play().catch(error => {
      if (error.name === 'NotAllowedError' && dialog.open && isReel && !player.muted) {
        reelMuted = true;
        applySound();
        player.play().catch(refreshPlayer);
      } else refreshPlayer();
    });
  }
  function refreshPlayer() {
    screen.classList.toggle('running', !player.paused);
    playButton.setAttribute('aria-label',player.paused ? 'Play preview' : 'Pause preview');
  }
  function togglePlayer(){
    if (player.paused) player.play().catch(refreshPlayer);
    else player.pause();
  }
  $('.explore').addEventListener('click', () => show(0,true));
  player.addEventListener('playing', () => {
    if (enlarged && player.currentSrc === player.src) {
      enlarged.watchedHD = true;
      clearUpcoming();
    }
  });
  player.addEventListener('ended', () => {
    if (enlarged && isReel) show(enlarged.index+1);
  });
  player.addEventListener('timeupdate', () => {
    if (player.duration) screen.style.setProperty('--played',player.currentTime / player.duration);
    prepareNext();
  });
  playButton.addEventListener('click',togglePlayer);
  soundButton.addEventListener('click', () => {
    reelMuted = !reelMuted;
    applySound();
  });
  player.addEventListener('click',togglePlayer);
  player.addEventListener('play',refreshPlayer);
  player.addEventListener('pause',refreshPlayer);
  for (const item of items) {
    const v = item.video;
    item.toggle.addEventListener('click', () => {
      item.blocked = false;
      item.intent = v.paused;
      if (item.intent) item.seen = true;
      sync();
    });
    item.expand.addEventListener('click', () => show(item.index, false));
    const marker = document.createElement('button');
    marker.setAttribute('aria-label',item.title);
    marker.type = 'button';
    marker.title = item.title;
    marker.style.cssText = item.tab.style.cssText;
    marker.innerHTML = '<span class="portrait"></span>';
    marker.addEventListener('click', () => show(item.index));
    timeline.append(marker);
    for (const e of ['playing','pause','loadedmetadata']) v.addEventListener(e, () => reflect(item));
    v.addEventListener('error', () => {
      if (v.getAttribute('src') === v.dataset.hd) {
        item.watchedHD = false;
        item.blocked = false;
        sync();
        return;
      }
      item.blocked = true;
      item.panel.classList.add('failed');
      const trailer = $('a[href*="youtu.be"]',item.world).cloneNode(true);
      trailer.className = 'fallback';
      trailer.textContent = 'Watch trailer ↗';
      $('.controls',item.panel).replaceChildren(trailer);
    });
  }
  $('.viewer-head button').addEventListener('click', () => dialog.close());
  $('.viewer-nav > button:first-child').addEventListener('click', () => show(enlarged.index-1));
  $('.viewer-nav > button:last-child').addEventListener('click', () => show(enlarged.index+1));
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(enlarged.index-1);
    if (e.key === 'ArrowRight') show(enlarged.index+1);
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  jump.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearUpcoming();
    player.pause();
    player.muted = true;
    player.removeAttribute('src');
    player.load();
    enlarged = null;
    update();
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('pageshow',update);
  document.addEventListener('visibilitychange',update);
  document.fonts.ready.then(schedule);
  reduce.addEventListener('change',update);
  // A few petals and pinpoints of light in the existing cover.
  for (let i=0;i<24;i++) {
    const particle = document.createElement('i');
    const leaf = i%3 === 0;
    const x = (19.8 + i*61.803) % 97;
    const y = 28 + (i*19.4) % 53;
    if (x > 22 && x < 78 && y < 38) continue;
    particle.className = leaf ? 'petal':'star';
    const style = particle.style;
    style.setProperty('--x',x+'%');
    style.setProperty('--y',y+'%');
    style.setProperty('--size',(leaf?9+i%9:5+i%11)+'px');
    style.setProperty('--speed',(leaf?9+i%6:2.8+i%4)+'s');
    style.setProperty('--delay',(-i*1.52)+'s');
    breeze.append(particle);
  }
  update();
})();

