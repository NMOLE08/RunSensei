export function createPostgresChatStore(pool) {
  const query = (text,args) => pool.query(text,args);
  return {
    reserve: async input => (await query('SELECT public.reserve_coach_chat($1,$2,$3,$4,$5,$6::jsonb) AS value', [input.ownerId, input.conversationId, input.requestId, input.fingerprint, input.message, JSON.stringify(input.evidence)])).rows[0].value,
    history: async (owner,conversation) => (await query("SELECT message,answer FROM public.coach_chat_requests WHERE user_id=$1 AND conversation_id=$2 AND state='complete' ORDER BY created_at DESC LIMIT 8",[owner,conversation])).rows.reverse(),
    complete: async (owner,request,answer) => (await query("UPDATE public.coach_chat_requests r SET answer=$3::jsonb,state='complete' WHERE user_id=$1 AND request_id=$2 AND state='running' AND EXISTS (SELECT 1 FROM public.coach_chat_conversations c WHERE c.user_id=r.user_id AND c.id=r.conversation_id AND c.deleted_at IS NULL) RETURNING request_id",[owner,request,JSON.stringify(answer)])).rowCount===1,
    fail: async (owner,request) => { await query("UPDATE public.coach_chat_requests SET state='failed' WHERE user_id=$1 AND request_id=$2 AND state='running'",[owner,request]); },
    remove: async (owner,conversation) => { await query('SELECT public.delete_coach_chat($1,$2)',[owner,conversation]); },
    purge: async owner => { await query('SELECT public.purge_coach_chat($1)',[owner]); },
  };
}
