import {speechMotion} from './speech-motion.js';
import {createPuppet, fitCoachFallback} from './puppet.js';
import {CoachSocket as WebSocket, post} from './transport.js';
import {workoutIntent} from './run-intent.js';

const $ = id => document.getElementById(id);
const voice = $('voice');
const end = $('end');
const feed = $('feed');
const input = $('message');
const canvas = $('puppet');
const fallback = $('puppet-fallback');
const latest = $('latest-line');
const names = {moss:'Moss', jett:'Jett'};
const openings = {
  moss:'How did your last run feel?',
  jett:'What’s on your mind today?',
};
const config = await fetch('/coach.json').then(response => response.json());
const coach = config.coach === 'jett' ? 'jett' : 'moss';
const voiceEnabled = config.voiceEnabled === true;
$('compose').hidden = !voiceEnabled;
voice.hidden = !voiceEnabled;
$('captions').hidden = !voiceEnabled;
$('text-chat').setAttribute('aria-label', 'Message ' + names[coach]);
$('text-chat').onclick = () => post({type:'text-chat'});
let session;
let puppet;
function mountPuppet() {
  try { puppet = createPuppet(canvas, fallback); }
  catch (error) { console.warn('Coach animation unavailable:', error.message); }
  if (puppet) void puppet.setCoach(coach);
  else {
    fallback.hidden = false;
    fitCoachFallback(fallback,coach);
  }
}
canvas.addEventListener('webglcontextrestored',mountPuppet);
const coachView = canvas.parentElement;
const stage = coachView.parentElement;
let restingStage;

function layoutCoach() {
  const stageHeight = stage.clientHeight;
  const viewHeight = window.visualViewport?.height ?? stageHeight;
  const availableHeight = Math.min(stageHeight, viewHeight);
  const keyboardOpen = restingStage && restingStage.width === stage.clientWidth
    && restingStage.height - availableHeight > 100;
  document.body.classList.toggle('keyboard-open', Boolean(keyboardOpen));
  if (keyboardOpen) {
    stage.style.setProperty('--coach-top', restingStage.top + 'px');
    stage.style.setProperty('--coach-height', restingStage.coachHeight + 'px');
    stage.style.setProperty('--visible-height', availableHeight + 'px');
  } else {
    restingStage = {
      width: stage.clientWidth,
      height: availableHeight,
      top: coachView.offsetTop,
      coachHeight: coachView.offsetHeight,
    };
  }
  if (!fallback.hidden) fitCoachFallback(fallback,coach);
}

layoutCoach();
window.addEventListener('resize', layoutCoach);
window.visualViewport?.addEventListener('resize', layoutCoach);

let caption;
let workoutPending = false;
const earlyAudioLimit = 300; // 12 seconds, in 40 ms microphone frames.

function setStatus(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

function addTurn(speaker, text, generated = false) {
  const turn = document.createElement('div');
  turn.className = 'turn ' + speaker;
  const label = document.createElement('span');
  label.className = 'speaker';
  label.textContent = speaker === 'coach' ? names[coach] : 'You';
  const bubble = document.createElement('p');
  bubble.className = 'bubble';
  bubble.textContent = text;
  if (speaker === 'coach') latest.textContent = text;
  turn.append(label, bubble);
  if (speaker === 'coach' && generated) {
    const replyId = globalThis.crypto?.randomUUID?.() ?? `live-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const report = document.createElement('button');
    report.type = 'button';
    report.className = 'report-reply';
    report.textContent = 'Report reply';
    report.addEventListener('click', () => post({type:'report-reply', replyId, data:bubble.textContent.trim().slice(0, 6000)}));
    turn.append(report);
  }
  feed.append(turn);
  while (feed.children.length > 80) feed.firstElementChild.remove();
  feed.scrollTop = feed.scrollHeight;
  return bubble;
}

function updateCaption(speaker, text) {
  const follow = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 40;
  if (caption?.speaker === speaker) caption.bubble.textContent += text;
  else caption = {speaker, bubble:addTurn(speaker, text, true)};
  if (speaker === 'coach') {
    const spoken = caption.bubble.textContent.trim();
    const tail = spoken.slice(-162);
    latest.textContent = spoken.length > tail.length ? '…' + tail.slice(tail.indexOf(' ') + 1) : tail;
    latest.scrollTop = latest.scrollHeight;
  }
  if (follow) feed.scrollTop = feed.scrollHeight;
}

function showState() {
  const current = session;
  const live = current?.ready;
  const speaking = Boolean(current?.sources.size);
  const micOn = Boolean(current?.capture);
  const openingMic = !micOn && Boolean(current?.startingMic || current?.wantsMic);
  const action = micOn ? 'Mute mic' : openingMic ? 'Starting microphone…' :
    current ? 'Turn on mic' : 'Start voice chat';
  voice.querySelector('span').textContent = action;
  voice.setAttribute('aria-label',action);
  voice.title = action;
  voice.disabled = openingMic;
  voice.classList.toggle('live', micOn || speaking);
  end.hidden = !current;
  document.body.dataset.voice = speaking ? 'speaking' : 'quiet';
  document.body.dataset.mic = micOn ? 'on' : 'off';
  $('stage-status').textContent = speaking ? names[coach] + ' is speaking' : micOn ? 'Listening' :
    openingMic ? 'Starting microphone…' : current && !live ? 'Connecting…' : live ? 'Mic off' : '';
  if (live) setStatus(speaking ? names[coach] + ' is speaking' :
    current.replying ? names[coach] + ' is replying…' :
      current.startingMic ? 'Waiting for microphone access…' :
      micOn ? 'Listening. Speak naturally or cut in anytime.' : 'Mic off. Turn it on or type below.');
}

function stopAudio(current) {
  for (const source of current.sources) {
    source.onended = null;
    source.stop();
    source.disconnect();
  }
  current.sources.clear();
  current.nextTime = 0;
}

function stopMic(current, notify = true) {
  current.earlyAudio.length = 0;
  const capture = current.capture;
  if (!capture) return;
  current.capture = null;
  $('voice-hint').hidden = true;
  capture.worklet.port.onmessage = null;
  capture.source.disconnect();
  capture.worklet.disconnect();
  capture.stream.getTracks().forEach(track => track.stop());
  if (notify && current.ready && current.ws.readyState === WebSocket.OPEN) {
    current.ws.send(JSON.stringify({type:'mute'}));
  }
}

function endSession(message = '', error = false) {
  const current = session;
  if (current) {
    session = undefined;
    clearTimeout(current.timer);
    stopMic(current, false);
    stopAudio(current);
    if (current.ws.readyState < WebSocket.CLOSING) current.ws.close();
    current.audio.close().catch(() => {});
  }
  caption = undefined;
  showState();
  setStatus(message, error);
}

function play(current, bytes) {
  const pcm = new DataView(bytes);
  const length = Math.floor(pcm.byteLength / 2);
  if (!length) return;
  const clip = current.audio.createBuffer(1, length, 24000);
  const samples = clip.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768;
  const source = current.audio.createBufferSource();
  source.buffer = clip;
  source.connect(current.output);
  const now = current.audio.currentTime;
  const start = current.nextTime > now ? current.nextTime : now + .045;
  current.nextTime = start + clip.duration;
  const wasSilent = current.sources.size === 0;
  current.sources.add(source);
  source.onended = () => {
    current.sources.delete(source);
    source.disconnect();
    if (session === current && current.sources.size === 0) showState();
  };
  source.start(start);
  if (wasSilent) showState();
}

function startSession() {
  if (workoutPending || !voiceEnabled) return;
  if (session) return session;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) {
    setStatus('Audio playback is unavailable in this browser.', true);
    return;
  }
  const audio = new Audio();
  audio.resume().catch(() => {
    if (session === current) endSession('Audio playback is blocked. Try starting again.', true);
  });
  const ws = new WebSocket();
  ws.binaryType = 'arraybuffer';
  const output = audio.createAnalyser();
  output.fftSize = 256;
  output.connect(audio.destination);
  const current = {audio, output, ws, ready:false, sources:new Set(), nextTime:0, pending:[], earlyAudio:[], captureAllowed:false, wantsMic:false,
    timer:setTimeout(() => {
      if (session === current) endSession('Connection timed out. Try again.', true);
    }, 26000)};
  session = current;
  ws.onmessage = ({data}) => {
    if (session !== current) return;
    if (typeof data !== 'string') { play(current, data); return; }
    const event = JSON.parse(data);
    if (event.type === 'workout') {
      if (event.mode === 'run' || event.mode === 'walk') beginWorkout(event.mode);
    } else if (event.type === 'capture-allowed') {
      current.captureAllowed = true;
      if (current.wantsMic) void startMic(current);
    } else if (event.type === 'ready') {
      clearTimeout(current.timer);
      current.ready = true;
      for (const text of current.pending) sendText(current, text);
      current.pending.length = 0;
      for (const frame of current.earlyAudio) current.ws.send(frame);
      current.earlyAudio.length = 0;
      showState();
    } else if (event.type === 'caption') {
      updateCaption(event.speaker, event.text);
    } else if (event.type === 'turn-end') {
      current.replying = false;
      if (caption?.speaker === 'coach') caption = undefined;
      showState();
    } else if (event.type === 'interrupted') {
      current.replying = false;
      stopAudio(current);
      // Gemini may close the interrupted turn and deliver the runner transcript in the same message.
      if (caption?.speaker === 'coach') caption = undefined;
      showState();
    } else if (event.type === 'ending') {
      setStatus('This session will end soon. Reconnect to start a new one.');
    } else if (event.type === 'error') {
      endSession(event.message, true);
    }
  };
  ws.onerror = () => {
    if (session === current) endSession('Voice is unavailable. You can still message your coach.', true);
  };
  ws.onclose = event => {
    if (session === current) endSession(event.code === 1000 ? 'Session ended. Start again anytime.' : 'Voice disconnected. Try again.', event.code !== 1000);
  };
  showState();
  setStatus('Connecting to ' + names[coach] + '…');
  return current;
}

async function startMic(current) {
  if (current.startingMic || current.capture) return;
  current.wantsMic = false;
  current.startingMic = true;
  showState();
  let stream;
  let permissionTimer;
  let permissionTimedOut = false;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Mic unavailable');
    const request = navigator.mediaDevices.getUserMedia({
      audio:{echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1},
    }).then(result => {
      if (permissionTimedOut || current !== session) result.getTracks().forEach(track => track.stop());
      return result;
    });
    const timeout = new Promise((_, reject) => {
      permissionTimer = setTimeout(() => {
        permissionTimedOut = true;
        reject(new DOMException('Microphone request timed out', 'TimeoutError'));
      }, 20000);
    });
    current.micModule ??= current.audio.audioWorklet.addModule('/mic.js');
    current.micModule.catch(() => {}); // Permission may still be pending while the module loads.
    stream = await Promise.race([request, timeout]);
    clearTimeout(permissionTimer);
    if (current !== session) return;
    await current.micModule;
    if (current !== session) return;
    const source = current.audio.createMediaStreamSource(stream);
    const worklet = new AudioWorkletNode(current.audio, 'torto-microphone');
    const analyser = current.audio.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    analyser.connect(worklet);
    worklet.connect(current.audio.destination);
    current.capture = {stream, source, worklet, analyser, lastFrameAt:performance.now()};
    const streamAtStart = stream;
    stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (current !== session || current.capture?.stream !== streamAtStart) return;
      stopMic(current);
      showState();
      setStatus('The microphone disconnected. Turn it on again or type below.', true);
    });
    stream = undefined;
    worklet.port.onmessage = ({data}) => {
      if (session !== current || current.capture?.worklet !== worklet) return;
      current.capture.lastFrameAt = performance.now();
      if (!current.ready) {
        if (current.earlyAudio.length === earlyAudioLimit) current.earlyAudio.shift();
        current.earlyAudio.push(data);
      } else if (current.ws.readyState === WebSocket.OPEN && current.ws.bufferedAmount < 64000) current.ws.send(data);
    };
  } catch (error) {
    if (current === session) {
      const message = error.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow it in your browser, or type below.'
        : error.name === 'TimeoutError'
          ? 'Microphone access timed out. Check the browser prompt, or type below.'
          : 'Microphone unavailable. Check your input device, or type below.';
      current.micError = message;
    }
  } finally {
    clearTimeout(permissionTimer);
    stream?.getTracks().forEach(track => track.stop());
    current.startingMic = false;
    if (current === session) {
      showState();
      if (current.micError) { setStatus(current.micError, true); current.micError = undefined; }
    }
  }
}

function sendText(current, text) {
  stopAudio(current);
  current.replying = true;
  caption = undefined;
  addTurn('runner', text);
  current.ws.send(JSON.stringify({type:'text', text}));
  setStatus(names[coach] + ' is replying…');
}

voice.onclick = () => {
  if (session?.capture) {
    stopMic(session);
    showState();
  } else {
    const current = startSession();
    if (!current) return;
    if (current.captureAllowed) void startMic(current);
    else {
      current.wantsMic = true;
      showState();
    }
  }
};
end.onclick = () => endSession('Session ended. Start again anytime.');
$('compose').onsubmit = event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  const mode = workoutIntent(text);
  if (mode) { input.value = ''; beginWorkout(mode); return; }
  const current = startSession();
  if (!current) return;
  if (current.ready) sendText(current, text);
  else if (!current.pending.length) current.pending.push(text);
  else { setStatus('The session is still connecting. Try sending in a moment.'); return; }
  input.value = '';
};

function beginWorkout(mode) {
  if (workoutPending) return;
  workoutPending = true;
  endSession('Opening the tracker…');
  $('stage-status').textContent = 'Opening tracker…';
  voice.disabled = true;
  post({type:'workout',mode});
}
window.addEventListener('tortoCoach', ({detail}) => {
  if (detail.type !== 'workout-error') return;
  workoutPending = false;
  voice.disabled = false;
  showState();
  setStatus(detail.message, true);
});
$('profile').onclick = () => post({type:'profile'});
$('settings').onclick = () => post({type:'settings'});
function selectPuppet() {
  document.body.dataset.coach = coach;
  const label = names[coach] + (coach === 'moss' ? ', the tortoise running coach' : ', the hare running coach');
  canvas.setAttribute('aria-label', label);
  fallback.setAttribute('aria-label', label);
  input.placeholder = 'Talk to ' + names[coach] + '…';
  mountPuppet();
}
function toggleTranscript(open) {
  $('transcript').hidden = !open;
  $('captions').setAttribute('aria-expanded', String(open));
  $('captions').setAttribute('aria-label', open ? 'Hide transcript' : 'Show transcript');
  if (open) {
    feed.scrollTop = feed.scrollHeight;
    feed.focus();
  } else $('captions').focus();
}
$('captions').onclick = () => toggleTranscript($('transcript').hidden);
$('close-transcript').onclick = () => toggleTranscript(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('transcript').hidden) toggleTranscript(false);
});

const bars = Array.from($('meter').children);
function meter(now) {
  const speaking = Boolean(session?.sources.size);
  const listening = Boolean(session?.capture);
  const analyser = speaking ? session.output : session?.capture?.analyser;
  const {level:volume,roundness} = speechMotion(analyser,speaking);
  const capture = session?.capture;
  // Silent PCM frames still prove capture is working. Warn only when delivery stops.
  $('voice-hint').hidden = !session?.ready || !capture || speaking || now - capture.lastFrameAt < 6500;
  bars.forEach((bar, i) => { bar.style.height = (2 + volume * (7 - Math.abs(i - 2)*2)) + 'px'; });
  puppet?.draw(now, {level:volume, roundness, speaking, listening});
  requestAnimationFrame(meter);
}
selectPuppet();
showState();
requestAnimationFrame(meter);
addTurn('coach', openings[coach]);
window.addEventListener('pagehide', () => endSession());
