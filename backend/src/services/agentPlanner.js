require('dotenv').config();

let ChatOpenAI;
let ChatAlibabaTongyi;
let ChatPromptTemplate;
let z;

try {
  ({ ChatOpenAI } = require('@langchain/openai'));
} catch (_) {
  ChatOpenAI = null;
}

try {
  ({ ChatAlibabaTongyi } = require('@langchain/community/chat_models/alibaba_tongyi'));
} catch (_) {
  ChatAlibabaTongyi = null;
}

try {
  ({ ChatPromptTemplate } = require('@langchain/core/prompts'));
} catch (_) {
  ChatPromptTemplate = null;
}

try {
  ({ z } = require('zod'));
} catch (_) {
  z = null;
}

function summarize(workouts, intakes) {
  const totalBurned = (workouts || []).reduce((s, w) => s + (Number(w.calories_burned) || 0), 0);
  const totalIntake = (intakes || []).reduce((s, f) => s + (Number(f.calories) || 0), 0);
  return { totalBurned, totalIntake, net: totalIntake - totalBurned };
}

function formatDate(dateLike) {
  if (!dateLike) return '';
  try {
    const d = typeof dateLike === 'string' ? new Date(dateLike) : dateLike;
    return Number.isNaN(d.getTime()) ? String(dateLike) : d.toISOString().replace('T', ' ').slice(0, 16);
  } catch (_) {
    return String(dateLike);
  }
}

function formatWorkouts(workouts = [], limit = 10) {
  if (!workouts.length) return '无';
  return workouts.slice(0, limit).map((w, idx) => {
    const parts = [
      `${idx + 1}. ${formatDate(w.start_time)}`,
      w.activity_type ? `项目：${w.activity_type}` : '',
      w.duration_min ? `时长：${w.duration_min} 分钟` : '',
      w.distance_km ? `距离：${w.distance_km} 公里` : '',
      w.calories_burned ? `消耗：${w.calories_burned} kcal` : ''
    ].filter(Boolean);
    return parts.join('；');
  }).join('\n');
}

function formatIntakes(intakes = [], limit = 10) {
  if (!intakes.length) return '无';
  return intakes.slice(0, limit).map((f, idx) => {
    const parts = [
      `${idx + 1}. ${formatDate(f.taken_at)}`,
      f.food_name ? `食物：${f.food_name}` : '',
      f.calories ? `热量：${f.calories} kcal` : '',
      f.protein_g ? `蛋白质：${f.protein_g} g` : '',
      f.carbs_g ? `碳水：${f.carbs_g} g` : '',
      f.fat_g ? `脂肪：${f.fat_g} g` : ''
    ].filter(Boolean);
    return parts.join('；');
  }).join('\n');
}

function normalizeDateRange(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { startDate, endDate };
  }
  if (end < start) {
    return { startDate: end.toISOString().slice(0, 10), endDate: start.toISOString().slice(0, 10) };
  }
  // 限制最多 30 天，避免超长上下文
  const maxDays = 30;
  const msPerDay = 24 * 60 * 60 * 1000;
  if ((end - start) / msPerDay > maxDays) {
    const newEnd = new Date(start.getTime() + maxDays * msPerDay);
    return { startDate: start.toISOString().slice(0, 10), endDate: newEnd.toISOString().slice(0, 10) };
  }
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

function heuristicPlan({ goal, startDate, endDate, workouts, intakes, constraints }) {
  const summary = summarize(workouts, intakes);
  const { startDate: normalizedStart, endDate: normalizedEnd } = normalizeDateRange(startDate, endDate);
  const days = [];
  const start = new Date(normalizedStart);
  const end = new Date(normalizedEnd);
  const activities = ['跑步 30-45 分钟', '力量训练 30 分钟', '骑行 30 分钟'];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const pick = activities[d.getDay() % activities.length];
    days.push({
      date,
      goals: [goal || '健康改善'],
      workouts: [
        { time: '07:00', item: pick },
        { time: '19:00', item: '拉伸 10 分钟' }
      ],
      nutrition: [
        { time: '08:00', item: '高蛋白早餐' },
        { time: '12:30', item: '均衡午餐' },
        { time: '18:30', item: '清淡晚餐' }
      ],
      tips: [`净热量 ${summary.net} kcal（正=盈余 负=赤字）`, constraints && Object.keys(constraints).length ? `注意限制：${JSON.stringify(constraints)}` : null].filter(Boolean)
    });
  }
  return { generator: 'heuristic', period: { startDate: normalizedStart, endDate: normalizedEnd }, summary, days };
}

let plannerChain = null;
let plannerMode = 'structured'; // 'structured' | 'raw'
let plannerMeta = { provider: 'none', model: '', ready: false };

function ensurePlannerChain() {
  if (plannerChain || !ChatPromptTemplate || !z) {
    return plannerChain;
  }

  const planSchema = z.object({
    generator: z.string().optional(),
    period: z.object({
      startDate: z.string(),
      endDate: z.string()
    }),
    summary: z.object({
      totalBurned: z.coerce.number(),
      totalIntake: z.coerce.number(),
      net: z.coerce.number()
    }),
    days: z.array(z.object({
      date: z.string(),
      goals: z.array(z.string()).optional(),
      workouts: z.array(z.object({
        time: z.string(),
        item: z.string()
      })).default([]),
      nutrition: z.array(z.object({
        time: z.string(),
        item: z.string()
      })).default([]),
      tips: z.array(z.string()).default([])
    })).min(1)
  });

  let baseModel = null;

  // 优先使用阿里云百炼（DashScope/通义千问）
  if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
    // 兼容不同版本 SDK 对环境变量命名的要求
    if (!process.env.ALIBABA_API_KEY) process.env.ALIBABA_API_KEY = process.env.DASHSCOPE_API_KEY;
    if (!process.env.ALIBABA_CLOUD_API_KEY) process.env.ALIBABA_CLOUD_API_KEY = process.env.DASHSCOPE_API_KEY;
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || process.env.QWEN_MODEL || 'qwen-turbo',
      temperature: 0.3
    });
    plannerMeta = { provider: 'dashscope', model: process.env.DASHSCOPE_MODEL || process.env.QWEN_MODEL || 'qwen-turbo', ready: true };
    console.info(`[planner] Using DashScope model: ${plannerMeta.model}`);
  } else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3
    });
    plannerMeta = { provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini', ready: true };
    console.info(`[planner] Using OpenAI model: ${plannerMeta.model}`);
  } else {
    plannerMeta = { provider: 'none', model: '', ready: false };
    console.warn('[planner] No LLM credentials found, fallback to heuristic planner');
    return null;
  }

  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      [
        '你是一名专业的中文健身与营养教练型智能体，需要根据用户的历史运动与饮食数据制定每日训练/饮食计划。',
        '输出必须严格遵循 JSON Schema 并全部使用中文描述。',
        '对每一天给出合理的训练安排、饮食建议和提示，注意均衡、渐进式提升以及用户限制条件。'
      ].join(' ')
    ],
    [
      'human',
      [
        '规划目标：{goal}',
        '时间范围：{startDate} 至 {endDate}',
        '历史汇总：摄入 {totalIntake} kcal，消耗 {totalBurned} kcal，净值 {net} kcal',
        '约束条件：{constraintsText}',
        '最近训练记录：\n{workoutSummary}',
        '最近饮食记录：\n{intakeSummary}',
        '请生成覆盖整个日期范围的每日计划。'
      ].join('\n')
    ]
  ]);

  // 判断模型是否支持 withStructuredOutput（需要具备 bindTools 能力）
  const supportsStructured =
    typeof baseModel.withStructuredOutput === 'function' &&
    typeof baseModel.bindTools === 'function';

  if (supportsStructured) {
    const structuredModel = baseModel.withStructuredOutput(planSchema, { name: 'fitness_schedule_plan' });
    plannerChain = prompt.pipe(structuredModel);
    plannerMode = 'structured';
  } else {
    // 不支持结构化输出时，直接返回纯文本 JSON，并在调用处手动解析
    // 在提示中追加 JSON 结构要求
    // 注意：ChatPromptTemplate 使用花括号作为变量占位符，这里需要将 JSON 模板中的花括号转义为双花括号
    const jsonGuide =
      '请仅输出符合以下 JSON 结构的内容：{{"generator":"string","period":{{"startDate":"string","endDate":"string"}},"summary":{{"totalBurned":number,"totalIntake":number,"net":number}},"days":[{{"date":"string","goals":["string"],"workouts":[{{"time":"string","item":"string"}}],"nutrition":[{{"time":"string","item":"string"}}],"tips":["string"]}}]}}';
    const rawPrompt = ChatPromptTemplate.fromMessages([
      ...prompt.promptMessages,
      ['system', jsonGuide]
    ]);
    plannerChain = rawPrompt.pipe(baseModel);
    plannerMode = 'raw';
    console.info('[planner] Structured output not supported by model, using raw JSON mode');
  }
  return plannerChain;
}

async function llmPlan({ goal, startDate, endDate, workouts, intakes, constraints }) {
  const summary = summarize(workouts, intakes);
  const { startDate: normalizedStart, endDate: normalizedEnd } = normalizeDateRange(startDate, endDate);
  const chain = ensurePlannerChain();
  if (!chain) {
    return heuristicPlan({ goal, startDate: normalizedStart, endDate: normalizedEnd, workouts, intakes, constraints });
  }

  try {
    const result = await chain.invoke({
      goal: goal || '健康减脂',
      startDate: normalizedStart,
      endDate: normalizedEnd,
      totalIntake: summary.totalIntake,
      totalBurned: summary.totalBurned,
      net: summary.net,
      workoutSummary: formatWorkouts(workouts),
      intakeSummary: formatIntakes(intakes),
      constraintsText: constraints && Object.keys(constraints).length ? JSON.stringify(constraints, null, 2) : '无'
    });

    // 结构化链直接返回对象；原始链需要从 AI 消息中取文本并解析
    let obj = result;
    if (plannerMode === 'raw') {
      const text =
        (result && result.content && result.content[0] && result.content[0].text) ||
        result?.text ||
        String(result);
      try {
        obj = JSON.parse(text);
      } catch {
        console.warn('[planner] Failed to parse raw JSON output, falling back to heuristic');
        return heuristicPlan({ goal, startDate: normalizedStart, endDate: normalizedEnd, workouts, intakes, constraints });
      }
    }

    return {
      generator: obj.generator || 'langchain-agent',
      period: obj.period || { startDate: normalizedStart, endDate: normalizedEnd },
      summary: obj.summary || summary,
      days: Array.isArray(obj.days) && obj.days.length ? obj.days : heuristicPlan({
        goal,
        startDate: normalizedStart,
        endDate: normalizedEnd,
        workouts,
        intakes,
        constraints
      }).days
    };
  } catch (error) {
    console.error('LangChain planner error:', error?.response?.data || error?.message || error);
    return heuristicPlan({ goal, startDate: normalizedStart, endDate: normalizedEnd, workouts, intakes, constraints });
  }
}

async function generateSchedulePlan(params) {
  return llmPlan(params);
}

function getPlannerStatus() {
  // 尝试初始化一次（若尚未初始化）
  ensurePlannerChain();
  return {
    provider: plannerMeta.provider,
    model: plannerMeta.model,
    ready: !!plannerChain || plannerMeta.ready,
    dashscopeKey: !!process.env.DASHSCOPE_API_KEY,
    openaiKey: !!process.env.OPENAI_API_KEY
  };
}

module.exports = { generateSchedulePlan, getPlannerStatus };

