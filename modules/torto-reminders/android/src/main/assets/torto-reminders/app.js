import {createPuppet, fitCoachFallback} from './puppet.js';
import {speechMotion} from './speech-motion.js';

const $ = id => document.getElementById(id);

async function showReminder() {
  const payload = await fetch('payload.json').then(response => response.json());
  if (payload.coach !== 'moss' && payload.coach !== 'jett') return;
  document.documentElement.dataset.coach = payload.coach;
  document.documentElement.classList.toggle('overlay',payload.displayMode === 'overlay');
  const at = new Date(payload.scheduledAtMs);
  const options = {timeZone:payload.timezone};
  $('time').textContent = new Intl.DateTimeFormat(undefined,{...options,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);
  $('day').textContent = new Intl.DateTimeFormat(undefined,{...options,weekday:'long',day:'numeric',month:'long'}).format(at);
  $('workout').textContent = payload.title;
  if (payload.durationSeconds) $('duration').textContent = Math.ceil(payload.durationSeconds/60)+' min';
  else { $('divider').hidden = true; $('duration').hidden = true; }
  $('prompt').textContent = 'Time to lace up.';
  let audio, analyser, speaking=false, frame;
  let dismissed=false;
  function stop() {
    speaking=false;
    cancelAnimationFrame(frame);
    if (audio && audio.state !== 'closed') void audio.close().catch(()=>{});
  }
  for (const action of ['open','snooze','dismiss']) $(action).onclick = () => {
    dismissed=true;
    stop();
    window.TortoReminder?.action(action);
  };
  window.addEventListener('pagehide',stop,{once:true});
  let puppet;
  try {
    puppet = createPuppet($('coach'),$('coach-fallback'));
    void puppet?.setCoach(payload.coach);
  } catch { /* The portrait stays visible when WebGL is unavailable. */ }
  if (!puppet) fitCoachFallback($('coach-fallback'),payload.coach);
  function draw(now) {
    const motion = speechMotion(speaking ? analyser : null,speaking);
    puppet?.draw(now,{...motion,speaking,listening:false});
    frame=requestAnimationFrame(draw);
  }
  if (puppet) frame=requestAnimationFrame(draw);
  const lines = await fetch('lines.json').then(r=>r.json());
  const index = Math.floor(Math.random()*lines[payload.coach].length);
  if (dismissed) return;
  $('prompt').textContent = lines[payload.coach][index];
  try {
    audio = new AudioContext();
    analyser = audio.createAnalyser();
    analyser.fftSize=256;
    analyser.connect(audio.destination);
    const clip = await fetch(payload.coach+'-'+index+'.mp3').then(r=>r.arrayBuffer());
    if (audio.state === 'closed') return;
    const source = audio.createBufferSource();
    source.buffer=await audio.decodeAudioData(clip);
    if (audio.state === 'closed') return;
    source.connect(analyser);
    source.onended = () => {
      speaking=false;
      if (audio.state !== 'closed') void audio.close().catch(()=>{});
    };
    await audio.resume();
    if (audio.state === 'closed') return;
    speaking=true;
    source.start();
  } catch {
    // Android may suppress audio. Keep the randomized line and workout actions visible.
    speaking=false;
  }
}
void showReminder().catch(() => { $('prompt').textContent='Your scheduled run is ready.'; });
