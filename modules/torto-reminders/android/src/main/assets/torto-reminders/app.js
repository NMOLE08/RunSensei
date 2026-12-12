'use strict';
(async () => {
  const payload = await fetch('payload.json').then(r => r.json());
  const $ = id => document.getElementById(id);
  if (payload.coach !== 'moss' && payload.coach !== 'jett') return;
  document.documentElement.classList.toggle('overlay', payload.displayMode === 'overlay');
  const at = new Date(payload.scheduledAtMs);
  const options = { timeZone: payload.timezone };
  $('time').textContent = new Intl.DateTimeFormat(undefined, { ...options, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  $('day').textContent = new Intl.DateTimeFormat(undefined, { ...options, weekday: 'long', day: 'numeric', month: 'long' }).format(at);
  $('workout').textContent = payload.title;
  if (payload.durationSeconds) $('duration').textContent = Math.ceil(payload.durationSeconds / 60) + ' min';
  else { $('divider').hidden = true; $('duration').hidden = true; }
  $('prompt').textContent = payload.coach === 'moss' ? 'A little movement. A good start.' : 'Shoes on. Let’s go.';
  const asset = payload.coach === 'jett' ? 'jett' : payload.mossTimerVariant === 'wrist' ? 'moss_wrist' : 'moss';
  const image = $('coach');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  let finished = false;
  const duration = payload.coach === 'jett' ? 9999 : 5999;
  const play = () => {
    clearTimeout(timer);
    if (reduced.matches || document.hidden) { image.src = asset + '-first.webp'; return; }
    if (finished) { image.src = asset + '-last.webp'; return; }
    image.onload = () => {
      image.onload = null;
      timer = setTimeout(() => { finished = true; image.src = asset + '-last.webp'; }, duration + 60);
    };
    image.src = asset + '-animation.webp';
  };
  document.addEventListener('visibilitychange', play);
  reduced.addEventListener('change', play);
  let audio;
  let dismissed = false;
  const stopAudio = () => {
    dismissed = true;
    audio?.pause();
  };
  window.addEventListener('pagehide', stopAudio, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAudio(); });
  for (const action of ['open', 'snooze', 'dismiss']) $(action).addEventListener('click', () => {
    stopAudio();
    if (window.TortoReminder) window.TortoReminder.action(action);
  });
  play();
  try {
    const lines = await fetch('lines.json').then(response => response.json());
    const coachLines = lines[payload.coach];
    const index = Math.floor(Math.random() * coachLines.length);
    if (dismissed || document.hidden) return;
    $('prompt').textContent = coachLines[index];
    audio = new Audio(payload.coach + '-' + index + '.mp3');
    await audio.play();
  } catch { /* The reminder and workout actions remain available. */ }
})().catch(() => { document.getElementById('prompt').textContent = 'Close this reminder and return to Torto.'; });
