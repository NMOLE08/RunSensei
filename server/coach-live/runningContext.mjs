// This snapshot belongs to one authenticated socket. Reopening Live reads history again.
export const runningContextTool = {
  name: 'get_running_context',
  description: 'Read the relevant part of the saved training snapshot. Use plan for the unlocked prescription only, latest for the last run, trends for comparisons, history for specific older activities. Locked future weeks are unavailable: never reveal or guess them.',
  parameters: {
    type: 'OBJECT',
    properties: {topic: {type: 'STRING', enum: ['plan', 'latest', 'trends', 'history']}},
    required: ['topic'],
  },
};

export function cacheRunningContext(evidence, coach) {
  if (evidence?.version !== 1 || !evidence.context || !Array.isArray(evidence.activities) ||
      !Array.isArray(evidence.facts) || evidence.context.dataMode === 'synthetic') return null;
  const plan = evidence.context.plan;
  return {
    context: {
      ...evidence.context, coach,
      plan: plan ? {
        ...plan,
        sessions: plan.state === 'active' && !evidence.context.healthConcern && Array.isArray(plan.sessions)
          ? plan.sessions.slice(0, 1)
          : [],
      } : null,
    },
    capturedAtMs: evidence.capturedAtMs,
    latest: evidence.latestRun,
    facts: evidence.facts.slice(0, 100),
    daily: Array.isArray(evidence.daily) ? evidence.daily.slice(0, 45) : [],
    activities: evidence.activities.slice(0, 200),
    warnings: Array.isArray(evidence.warnings) ? evidence.warnings.slice(0, 12) : [],
  };
}

export function readRunningContext(cache, topic) {
  if (!cache) return {status: 'unavailable', detail: 'Ask the runner for the details you need.'};
  const {context, capturedAtMs, warnings} = cache;
  const common = {status: 'ok', capturedAtMs, units: context.units, timezone: context.timezone, warnings};
  switch (topic) {
    case 'plan': return {...common, context};
    case 'latest': return {...common, latestRun: cache.latest ?? null};
    case 'trends': return {...common, facts: cache.facts, daily: cache.daily};
    case 'history': {
      const activities = cache.activities.map((activity, index) => index < 8 ? activity : {...activity, splits: []});
      if (JSON.stringify(activities).length > 175000) return {...common, status: 'too_large', detail: 'Use trends or latest instead.'};
      return {...common, activities};
    }
    default: return {status: 'unknown_topic', detail: 'Choose plan, latest, trends or history.'};
  }
}
