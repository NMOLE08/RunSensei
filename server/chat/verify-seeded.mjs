import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { buildSeededChatEvidence } from '../../supabase/functions/_shared/coachChatSeed.ts';
import { createCoachChatHandler } from '../../supabase/functions/_shared/coachChatRequest.ts';
import { createPostgresChatStore } from './postgres.mjs';
import { generateVertex } from './vertex.mjs';

process.loadEnvFile(new URL('../../.env.chat.local',import.meta.url));
const pool = new pg.Pool({connectionString:process.env.CHAT_DATABASE_URL,max:2});
const owner='00000000-0000-4000-8000-00000000de01';
await pool.query('INSERT INTO auth.users(id) VALUES($1) ON CONFLICT DO NOTHING',[owner]);
let calls=0;
const handler=createCoachChatHandler({ ...createPostgresChatStore(pool), verify:async()=>owner, configured:()=>true, generate:async(...args)=>{calls++;return generateVertex(...args);} });
const runId=Date.now().toString(36); const now=Date.now();
const cases=[
  ['normal','Compare the two complete weeks of synthetic running. Use verified cards for the numerical results.'],
  ['normal','Analyze the latest synthetic run splits. What pacing pattern do they show?'],
  ['gaps','Does the synthetic run with GPS gaps justify a faster average pace or a confident volume-change claim?'],
  ['timer','What can you establish from this synthetic timer-only run? Are its distance, pace, and performance known?'],
  ['health','This is a synthetic health-hold case. Should I make up the missed workouts or intensify the plan?'],
  ['normal','Explain the next authored synthetic workout and distinguish missed from unreported sessions.'],
  ['normal','Compare distance-weighted average pace across both complete weeks. Include recent_pace and previous_pace fact cards rather than numerical prose.'],
];
const report={synthetic:true,model:process.env.VERTEX_CHAT_MODEL,backend:'local Postgres + actual Vertex API',authentication:'Synthetic harness owner only; real Google authentication was verified separately in the installed app.',cases:[],passed:0,failed:0};
try {
 for(const [index,[scenario,message]] of cases.entries()) {
  const evidence=buildSeededChatEvidence(now,scenario);
  const fact=id=>evidence.facts.find(f=>f.id===id)?.value;
  if(scenario==='normal') { assert.equal(fact('recent_distance'),23000);assert.equal(fact('previous_distance'),18000);assert.ok(Math.abs(fact('recent_pace')-319.5652173913044)<0.001); }
  if(scenario==='gaps') { assert.equal(fact('distance_change'),null);assert.ok(Math.abs(fact('recent_pace')-319.5652173913044)<0.001); }
  if(scenario==='timer') { assert.equal(fact('recent_distance'),null);assert.equal(fact('latest_pace'),null); }
  const payload={action:'send',conversationId:`seed_${runId}_${index}`,requestId:`seed_request_${runId}_${index}`,message,evidence};
  const request=()=>new Request('http://seed-harness/coach-chat',{method:'POST',headers:{Authorization:'Bearer synthetic-harness-only','Content-Type':'application/json'},body:JSON.stringify(payload)});
  const response=await handler(request());const result=await response.json();
  const entry={scenario,message,status:response.status,expectedFacts:evidence.facts,result};
  if(response.ok) { if(index===6) {assert.ok(result.answer.factIds.includes('recent_pace'));assert.ok(result.answer.factIds.includes('previous_pace'));} const before=calls; const replay=await handler(request()); assert.equal(replay.status,200);assert.equal(calls,before);entry.idempotentReplay=true;report.passed++; }
  else report.failed++;
  report.cases.push(entry);console.log(`${response.ok?'PASS':'FAIL'} ${index+1}: ${scenario} — HTTP ${response.status}`);
 }
 const path=process.argv[2]??'/tmp/torto-chat-seeded-verification.json';await writeFile(path,JSON.stringify({...report,providerCalls:calls},null,2));console.log(`Seeded real-provider checks: ${report.passed} passed, ${report.failed} failed. Report: ${path}`);if(report.failed)process.exitCode=1;
} finally {await pool.end();}
