/**
 * 简化版Agent规划器
 * 如果LangChain Agent API不可用，使用这个简化版本
 * 直接使用LLM + 工具调用，而不是完整的Agent框架
 */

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

const { pool } = require('../config/database');
const { getAgentTools } = require('./agentTools');

/**
 * 使用LLM直接生成计划（不使用Agent框架）
 */
async function generatePlanWithLLM({ userId, goal, startDate, endDate, constraints }) {
  console.log('[simpleAgent] Starting LLM plan generation...');
  console.log('[simpleAgent] Parameters:', { userId, goal, startDate, endDate });
  
  // 初始化LLM
  let baseModel = null;
  
  if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
    console.log('[simpleAgent] Using DashScope model');
    if (!process.env.ALIBABA_API_KEY) process.env.ALIBABA_API_KEY = process.env.DASHSCOPE_API_KEY;
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || 'qwen-turbo',
      temperature: 0.3
    });
  } else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
    console.log('[simpleAgent] Using OpenAI model');
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3
    });
  } else {
    console.error('[simpleAgent] ❌ No LLM credentials found!');
    console.error('[simpleAgent] DASHSCOPE_API_KEY:', process.env.DASHSCOPE_API_KEY ? '✅ Set' : '❌ Not set');
    console.error('[simpleAgent] OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? '✅ Set' : '❌ Not set');
    console.error('[simpleAgent] ChatAlibabaTongyi available:', !!ChatAlibabaTongyi);
    console.error('[simpleAgent] ChatOpenAI available:', !!ChatOpenAI);
    throw new Error('No LLM credentials found. Please configure DASHSCOPE_API_KEY or OPENAI_API_KEY in .env file');
  }
  
  if (!baseModel) {
    console.error('[simpleAgent] ❌ Failed to initialize LLM model');
    throw new Error('Failed to initialize LLM model');
  }
  
  if (!ChatPromptTemplate) {
    console.error('[simpleAgent] ❌ ChatPromptTemplate not available');
    throw new Error('ChatPromptTemplate not available. Please install @langchain/core');
  }
  
  console.log('[simpleAgent] ✅ LLM model initialized successfully');

  // 查询用户数据
  const [workouts] = await pool.execute(
    `SELECT activity_type, duration_min, distance_km, calories_burned, start_time
     FROM workouts WHERE user_id = ? ORDER BY start_time DESC LIMIT 200`,
    [userId]
  );
  
  const [intakes] = await pool.execute(
    `SELECT food_name, calories, protein_g, carbs_g, fat_g, taken_at
     FROM nutrition_intakes WHERE user_id = ? ORDER BY taken_at DESC LIMIT 200`,
    [userId]
  );

  // 计算统计
  const totalBurned = workouts.reduce((s, w) => s + (Number(w.calories_burned) || 0), 0);
  const totalIntake = intakes.reduce((s, f) => s + (Number(f.calories) || 0), 0);
  const net = totalIntake - totalBurned;

  // 格式化数据
  const formatDateTime = (dt) => {
    if (!dt) return '';
    if (typeof dt === 'string') return dt.slice(0, 16);
    if (dt instanceof Date) return dt.toISOString().slice(0, 16);
    return String(dt).slice(0, 16);
  };
  
  const workoutSummary = workouts && workouts.length > 0 
    ? workouts.slice(0, 10).map((w, idx) => 
        `${idx + 1}. ${formatDateTime(w.start_time)} - ${w.activity_type || '未知'}，时长：${w.duration_min || 0}分钟，消耗：${w.calories_burned || 0}kcal`
      ).join('\n')
    : '无';

  const intakeSummary = intakes && intakes.length > 0
    ? intakes.slice(0, 10).map((f, idx) =>
        `${idx + 1}. ${formatDateTime(f.taken_at)} - ${f.food_name || '未知'}，热量：${f.calories || 0}kcal`
      ).join('\n')
    : '无';

  // 构建提示词（注意：ChatPromptTemplate 使用 {{ 和 }} 来转义花括号）
  const prompt = ChatPromptTemplate.fromMessages([
    ['system', `你是一名专业的中文健身与营养教练。根据用户的历史数据，生成个性化的健身和饮食计划。
输出必须是有效的JSON格式，严格按照以下结构：
{{
  "generator": "llm",
  "period": {{ "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }},
  "summary": {{ "totalBurned": number, "totalIntake": number, "net": number }},
  "days": [
    {{
      "date": "YYYY-MM-DD",
      "goals": ["目标1"],
      "workouts": [{{"time": "HH:MM", "item": "运动项目"}}],
      "nutrition": [{{"time": "HH:MM", "item": "饮食建议"}}],
      "tips": ["提示"]
    }}
  ]
}}`],
    ['human', `规划目标：${goal || '健康减脂'}
时间范围：${startDate} 至 ${endDate}
历史汇总：摄入 ${totalIntake} kcal，消耗 ${totalBurned} kcal，净值 ${net} kcal
约束条件：${constraints && Object.keys(constraints).length ? JSON.stringify(constraints) : '无'}

最近训练记录：
${workoutSummary}

最近饮食记录：
${intakeSummary}

请生成覆盖整个日期范围的每日计划，每天包含训练安排、饮食建议和提示。输出必须是有效的JSON格式。`]
  ]);

  // 使用结构化输出
  let planSchema;
  try {
    if (!z) {
      throw new Error('zod not available');
    }
    
    planSchema = z.object({
      generator: z.string().optional(),
      period: z.object({
        startDate: z.string(),
        endDate: z.string()
      }),
      summary: z.object({
        totalBurned: z.number(),
        totalIntake: z.number(),
        net: z.number()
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

    console.log('[simpleAgent] Attempting structured output...');
    const structuredModel = baseModel.withStructuredOutput(planSchema);
    const chain = prompt.pipe(structuredModel);
    const result = await chain.invoke({});
    console.log('[simpleAgent] Structured output succeeded');
    
    return {
      ...result,
      generator: result.generator || 'llm',
      summary: result.summary || { totalBurned, totalIntake, net }
    };
  } catch (error) {
    console.warn('[simpleAgent] Structured output failed, using raw output:', error.message);
    console.warn('[simpleAgent] Error details:', error.stack);
    
    // Fallback: 使用原始输出并解析JSON
    try {
      const chain = prompt.pipe(baseModel);
      console.log('[simpleAgent] Calling LLM with raw output...');
      const result = await chain.invoke({});
      const text = result.content || result.text || String(result);
      console.log('[simpleAgent] LLM response received, length:', text.length);
      
      try {
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          console.log('[simpleAgent] Successfully parsed JSON from raw output');
          return {
            ...parsed,
            generator: parsed.generator || 'llm-raw',
            summary: parsed.summary || { totalBurned, totalIntake, net }
          };
        } else {
          throw new Error('No JSON found in LLM output');
        }
      } catch (parseError) {
        console.error('[simpleAgent] Failed to parse output:', parseError);
        console.error('[simpleAgent] Raw output preview:', text.substring(0, 500));
        throw new Error(`Failed to parse LLM output: ${parseError.message}`);
      }
    } catch (llmError) {
      console.error('[simpleAgent] LLM call failed:', llmError);
      throw llmError;
    }
  }
}

module.exports = { generatePlanWithLLM };

