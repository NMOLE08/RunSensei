import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import WebSocket, {WebSocketServer} from 'ws';
import {coaches, relayDirections} from './personas.mjs';
import {runningContextTool, cacheRunningContext, readRunningContext} from './runningContext.mjs';
import {reserveVoiceSession, finalizeVoiceSession} from './voiceReservation.js';
import {workoutIntent} from '../../modules/torto-reminders/android/src/main/assets/torto-coach/run-intent.js';

const project = process.env.GCP_PROJECT;
const region = process.env.GCP_REGION || 'us-central1';
const model = process.env.GCP_LIVE_MODEL;
const port = Number(process.env.PORT || 4798);
const googleKey = process.env.GCP_API_KEY?.trim();
const supabaseUrl = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const relaySecret = process.env.COACH_VOICE_RELAY_SECRET?.trim();
if (!project || !model || !googleKey) throw new Error('Set GCP_PROJECT, GCP_LIVE_MODEL and the server-only GCP_API_KEY.');
if (!supabaseUrl || !supabaseKey) throw new Error('Configure the Torto Supabase project for live session authentication.');
if (!relaySecret) throw new Error('Set the server-only COACH_VOICE_RELAY_SECRET.');
const userUrl = new URL('/auth/v1/user', supabaseUrl);
if (userUrl.protocol !== 'https:') throw new Error('Torto authentication requires HTTPS.');

async function signedInUser(token) {
  if (typeof token !== 'string' || token.length > 8192 || !/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token)) return null;
  const result = await fetch(userUrl, { headers:{authorization:'Bearer '+token, apikey:supabaseKey}, signal:AbortSignal.timeout(8000), redirect:'error' });
  if (!result.ok) return null;
  const user = await result.json();
  return typeof user.id === 'string' ? user.id : null;
}

const server = createServer((request,response) => {
  if (request.url === '/health') response.writeHead(200).end('ok');
  else response.writeHead(404).end();
});
const sockets = new WebSocketServer({noServer:true,maxPayload:240000,perMessageDeflate:false});
server.on('upgrade',(request,socket,head) => {
  if (request.url !== '/live' || sockets.clients.size >= 64) { socket.destroy(); return; }
  sockets.handleUpgrade(request,socket,head,client => sockets.emit('connection',client));
});
const activeOwners = new Set();
sockets.on('connection', client => {
  let opening = false;
  let ready = false;
  let reserving = false;
  let pendingContent = [];
  let owner;
  let upstream;
  let inputSpeech = '';
  let sentWorkout = false;
  let expiry;
  let failed = false;
  let sessionId;
  let sessionToken;
  let reserved = false;
  let finalized = false;
  const setup = setTimeout(() => fail('The live connection timed out.'),25000);
  const send = (message) => {
    if (client.readyState !== WebSocket.OPEN) return;
    if (client.bufferedAmount > 512000) { client.close(1013,'Playback connection fell behind'); return; }
    client.send(typeof message === 'string' ? message : JSON.stringify(message));
  };
  function fail(message) {
    if (failed) return;
    failed = true;
    send({type:'error',message});
    if (client.readyState === WebSocket.OPEN) client.close(1011,'Live coach unavailable');
  }
  function finishSession() {
    if (finalized || !reserved || !sessionId || !sessionToken) return;
    finalized = true;
    void finalizeVoiceSession({baseUrl:supabaseUrl,publishableKey:supabaseKey,relaySecret,token:sessionToken,sessionId}).catch(() => undefined);
  }
  function relay(message) {
    if (upstream?.readyState !== WebSocket.OPEN) return;
    if (upstream.bufferedAmount > 256000) { fail('Voice connection fell behind. Reconnect to continue.'); return; }
    upstream.send(JSON.stringify(message));
  }
  function recognizeWorkout() {
    const mode = workoutIntent(inputSpeech);
    if (mode && !sentWorkout) {
      sentWorkout = true;
      send({type:'workout',mode});
    }
  }
  function handleContent(content) {
    if (content.interrupted) {
      inputSpeech = '';
      send({type:'interrupted'});
    }
    if (content.inputTranscription?.text) {
      inputSpeech = (inputSpeech + content.inputTranscription.text).slice(0,181);
      send({type:'caption',speaker:'runner',text:content.inputTranscription.text});
    }
    if (content.inputTranscription?.finished || content.turnComplete) recognizeWorkout();
    if (!sentWorkout && !content.interrupted) {
      if (content.outputTranscription?.text) send({type:'caption',speaker:'coach',text:content.outputTranscription.text});
      for (const part of content.modelTurn?.parts ?? []) {
        if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/pcm')) send('pcm:'+part.inlineData.data);
      }
    }
    if (content.turnComplete) {
      inputSpeech = '';
      send({type:'turn-end'});
    }
  }
  client.on('error', () => client.close());
  client.on('close', () => {
    clearTimeout(setup);
    clearTimeout(expiry);
    if (owner) activeOwners.delete(owner);
    finishSession();
    if (upstream && upstream.readyState < WebSocket.CLOSING) upstream.close();
  });
  client.on('message', async (bytes, binary) => {
    if (binary) return;
    const raw = bytes.toString();
    if (raw.startsWith('pcm:')) {
      const pcm = raw.slice(4);
      if (ready && pcm.length <= 8600 && /^[A-Za-z0-9+/]+=*$/.test(pcm)) {
        const size = Buffer.from(pcm,'base64').length;
        if (size && size <= 6400 && size % 2 === 0) relay({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:pcm}}});
      }
      return;
    }
    let data;
    try { data = JSON.parse(raw); } catch { return; }
    if (data?.type === 'start' && !opening && typeof data.coach === 'string' && Object.hasOwn(coaches,data.coach)) {
      opening = true;
      try {
        const id = await signedInUser(data.token);
        if (client.readyState !== WebSocket.OPEN) return;
        if (!id) { fail('Sign in again to talk to your coach.'); return; }
        if (activeOwners.has(id)) { fail('A live coach session is already open for this account.'); return; }
        owner = id;
        activeOwners.add(owner);
        sessionId = randomUUID();
        sessionToken = data.token;
        const coach = coaches[data.coach];
        const context = cacheRunningContext(data.evidence, data.coach);
        const guidance = relayDirections + " Never infer feelings from GPS or guess a prescription.";
        const healthHold = context?.context.healthConcern || context?.context.plan?.state === 'health_hold';
        const instruction = [coach.instruction, guidance, healthHold ? "There is a health hold. Do not recommend training or intensity." : ""].join(" ");
        upstream = new WebSocket('wss://'+region+'-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent', {
          headers:{'x-goog-api-key':googleKey},handshakeTimeout:10000,maxPayload:2_000_000,
        });
        upstream.on('open', () => relay({setup:{
          model:`projects/${project}/locations/${region}/publishers/google/models/${model}`,
          generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:coach.voice}}}},
          systemInstruction:{parts:[{text:instruction}]},
          tools:[{functionDeclarations:[runningContextTool]}],
          inputAudioTranscription:{},outputAudioTranscription:{},
          realtimeInputConfig:{automaticActivityDetection:{silenceDurationMs:650,startOfSpeechSensitivity:'START_SENSITIVITY_LOW'},activityHandling:'START_OF_ACTIVITY_INTERRUPTS'},
        }}));
        upstream.on('message', bytes => {
          let event;
          try { event = JSON.parse(bytes); } catch { return; }
          if (event.setupComplete && !ready && !reserving) {
            // Charge only after Google Cloud confirms the model setup. A connect that
            // fails before this point never reaches the quota, and nothing starts until
            // the reservation succeeds, so the client cannot open a free session.
            reserving = true;
            clearTimeout(setup);
            void (async () => {
              if (failed || client.readyState !== WebSocket.OPEN) return;
              const reservationStartedAt = Date.now();
              const reservation = await reserveVoiceSession({baseUrl:supabaseUrl,publishableKey:supabaseKey,relaySecret,token:sessionToken,sessionId});
              if (!reservation.ok) {
                if (!failed && client.readyState === WebSocket.OPEN) fail(reservation.message);
                return;
              }
              reserved = true;
              if (failed || client.readyState !== WebSocket.OPEN) { finishSession(); return; }
              const deadline = Number.isFinite(reservation.expiresAt) ? reservation.expiresAt : reservationStartedAt + reservation.seconds*1000;
              const remaining = deadline - Date.now();
              if (remaining <= 0) { fail('The live session could not start in time. Try again shortly.'); finishSession(); return; }
              ready = true;
              clearTimeout(expiry);
              expiry = setTimeout(() => client.close(1000,'Session ended'),remaining);
              send({type:'ready'});
              const queued = pendingContent;
              pendingContent = [];
              for (const held of queued) handleContent(held);
            })();
          }
          if (event.goAway) send({type:'ending'});
          const calls = event.toolCall?.functionCalls;
          if (Array.isArray(calls) && calls.length) {
            const functionResponses = calls.map(call => ({
              id: call.id, name: call.name,
              response: call.name === runningContextTool.name
                ? readRunningContext(context, call.args?.topic)
                : {status:'unavailable'},
            }));
            relay({toolResponse:{functionResponses}});
          }
          const content = event.serverContent;
          if (!content) return;
          if (!ready) {
            // Hold model output until the reservation settles, then flush it in order.
            if (reserving && pendingContent.length < 128) pendingContent.push(content);
            return;
          }
          handleContent(content);
        });
        upstream.on('error', () => fail('Couldn’t reach Google Cloud. Try again.'));
        upstream.on('close', code => {
          if (code === 1000 && client.readyState === WebSocket.OPEN) client.close(1000,'Session ended');
          else if (client.readyState === WebSocket.OPEN) fail('Google Cloud closed the voice session. Try again.');
        });
      } catch {
        fail('Live coach couldn’t authenticate or reach Google Cloud.');
      }
    } else if (ready && data?.type === 'text' && typeof data.text === 'string' && data.text.trim()) {
      const text = data.text.trim().slice(0,1200);
      const mode = workoutIntent(text);
      if (mode) send({type:'workout',mode});
      else relay({realtimeInput:{text}});
    } else if (ready && data?.type === 'mute') relay({realtimeInput:{audioStreamEnd:true}});
  });
});
server.listen(port,process.env.HOST || '127.0.0.1',() => console.log('Torto live coach relay listening on ' + port));
