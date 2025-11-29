require('dotenv').config();

let ChatOpenAI;
let ChatAlibabaTongyi;
let ChatPromptTemplate;
let z;

// 动态导入LangChain模块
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

// 尝试导入Agent相关模块（兼容不同版本的LangChain）
let createReactAgent = null;
let AgentExecutor = null;
let createOpenAIFunctionsAgent = null;
let createToolCallingAgent = null;

try {
  // LangChain 0.2.x 版本 - 尝试多种导入方式
  try {
    const langchainAgents = require('langchain/agents');
    createReactAgent = langchainAgents.createReactAgent;
    AgentExecutor = langchainAgents.AgentExecutor;
    createOpenAIFunctionsAgent = langchainAgents.createOpenAIFunctionsAgent;
    createToolCallingAgent = langchainAgents.createToolCallingAgent;
    console.log('[agent] Successfully imported from langchain/agents');
  } catch (e1) {
    console.log('[agent] langchain/agents import failed:', e1.message);
    try {
      // 尝试从@langchain/core导入
      const coreAgents = require('@langchain/core/agents');
      createReactAgent = coreAgents.createReactAgent;
      AgentExecutor = coreAgents.AgentExecutor;
      console.log('[agent] Successfully imported from @langchain/core/agents');
    } catch (e2) {
      console.log('[agent] @langchain/core/agents import failed:', e2.message);
      // 尝试单独导入
      try {
        const agents = require('langchain/agents');
        if (agents) {
          createReactAgent = agents.createReactAgent;
          AgentExecutor = agents.AgentExecutor;
          createOpenAIFunctionsAgent = agents.createOpenAIFunctionsAgent;
        }
      } catch (e3) {
        console.log('[agent] Individual imports failed:', e3.message);
      }
    }
  }
} catch (e) {
  console.error('[agent] All Agent import attempts failed:', e.message);
}

const { getAgentTools } = require('./agentTools');
const memoryStore = require('./agentMemory');

// 辅助函数
function summarize(workouts, intakes) {
  const totalBurned = (workouts || []).reduce((s, w) => s + (Number(w.calories_burned) || 0), 0);
  const totalIntake = (intakes || []).reduce((s, f) => s + (Number(f.calories) || 0), 0);
  return { totalBurned, totalIntake, net: totalIntake - totalBurned };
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
  const maxDays = 30;
  const msPerDay = 24 * 60 * 60 * 1000;
  if ((end - start) / msPerDay > maxDays) {
    const newEnd = new Date(start.getTime() + maxDays * msPerDay);
    return { startDate: start.toISOString().slice(0, 10), endDate: newEnd.toISOString().slice(0, 10) };
  }
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

// 启发式规划器（作为fallback）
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

// Agent状态
let agentExecutor = null;
let agentMeta = { provider: 'none', model: '', ready: false };

/**
 * 初始化Agent执行器
 */
function ensureAgentExecutor() {
  if (agentExecutor) {
    console.log('[agent] Using existing agent executor');
    return agentExecutor;
  }

  console.log('[agent] Initializing agent executor...');
  console.log('[agent] Dependencies check:', {
    createReactAgent: !!createReactAgent,
    AgentExecutor: !!AgentExecutor,
    ChatPromptTemplate: !!ChatPromptTemplate,
    ChatAlibabaTongyi: !!ChatAlibabaTongyi,
    ChatOpenAI: !!ChatOpenAI,
    DASHSCOPE_API_KEY: !!process.env.DASHSCOPE_API_KEY,
    OPENAI_API_KEY: !!process.env.OPENAI_API_KEY
  });

  // 检查必要的依赖
  if (!createReactAgent || !AgentExecutor || !ChatPromptTemplate) {
    console.warn('[agent] LangChain Agent dependencies not available, using fallback');
    console.warn('[agent] Missing:', {
      createReactAgent: !createReactAgent,
      AgentExecutor: !AgentExecutor,
      ChatPromptTemplate: !ChatPromptTemplate
    });
    agentMeta = { provider: 'none', model: '', ready: false };
    return null;
  }

  // 初始化LLM模型
  let baseModel = null;

  // 优先使用阿里云百炼（DashScope/通义千问）
  if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
    if (!process.env.ALIBABA_API_KEY) process.env.ALIBABA_API_KEY = process.env.DASHSCOPE_API_KEY;
    if (!process.env.ALIBABA_CLOUD_API_KEY) process.env.ALIBABA_CLOUD_API_KEY = process.env.DASHSCOPE_API_KEY;
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || process.env.QWEN_MODEL || 'qwen-turbo',
      temperature: 0.3
    });
    agentMeta = { provider: 'dashscope', model: process.env.DASHSCOPE_MODEL || process.env.QWEN_MODEL || 'qwen-turbo', ready: true };
    console.info(`[agent] Using DashScope model: ${agentMeta.model}`);
  } else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3
    });
    agentMeta = { provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini', ready: true };
    console.info(`[agent] Using OpenAI model: ${agentMeta.model}`);
  } else {
    agentMeta = { provider: 'none', model: '', ready: false };
    console.warn('[agent] No LLM credentials found');
    console.warn('[agent] Please configure DASHSCOPE_API_KEY or OPENAI_API_KEY in .env file');
    return null;
  }

  // 获取工具
  const tools = getAgentTools();

  // 创建Agent提示词
  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      [
        '你是一名专业的中文健身与营养教练型智能体（Agent）。',
        '你的任务是帮助用户制定个性化的健身和饮食计划。',
        '',
        '你可以使用以下工具来获取和分析用户数据：',
        '1. query_workouts - 查询用户的运动记录',
        '2. query_nutrition - 查询用户的饮食记录',
        '3. calculate_calories - 计算热量统计',
        '4. normalize_date_range - 规范化日期范围',
        '5. analyze_workout_pattern - 分析运动模式',
        '6. analyze_nutrition_pattern - 分析营养模式',
        '7. generate_calendar - 生成iCal格式的日历文件（将计划转换为日历事件）',
        '',
        '工作流程：',
        '1. 首先使用工具查询用户的历史数据（运动记录和饮食记录）',
        '2. 分析用户的数据模式和习惯',
        '3. 计算热量统计',
        '4. 根据用户目标、约束条件和历史数据，生成个性化的每日计划',
        '',
        '计划格式要求：',
        '- 每天包含：日期、目标、运动安排（时间和项目）、饮食建议（时间和内容）、提示',
        '- 计划要合理、渐进式、符合用户目标',
        '- 使用中文描述',
        '',
        '在生成最终计划前，确保你已经：',
        '- 查询了用户的历史数据',
        '- 分析了用户的运动模式和营养模式',
        '- 计算了热量统计',
        '- 考虑了用户的目标和约束条件',
        '',
        '最后，以JSON格式输出完整的计划，格式如下：',
        '{',
        '  "generator": "agent",',
        '  "period": { "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" },',
        '  "summary": { "totalBurned": number, "totalIntake": number, "net": number },',
        '  "days": [',
        '    {',
        '      "date": "YYYY-MM-DD",',
        '      "goals": ["目标1", "目标2"],',
        '      "workouts": [{"time": "HH:MM", "item": "运动项目"}],',
        '      "nutrition": [{"time": "HH:MM", "item": "饮食建议"}],',
        '      "tips": ["提示1", "提示2"]',
        '    }',
        '  ]',
        '}'
      ].join('\n')
    ],
    ['placeholder', '{chat_history}'],
    ['human', '{input}'],
    ['placeholder', '{agent_scratchpad}']
  ]);

  // 创建Agent（优先使用OpenAI Functions Agent，如果支持的话）
  try {
    let agent;
    
    // 尝试使用OpenAI Functions Agent（如果模型支持且可用）
    if (createOpenAIFunctionsAgent && ChatOpenAI && baseModel instanceof ChatOpenAI) {
      try {
        agent = createOpenAIFunctionsAgent({
          llm: baseModel,
          tools,
          prompt
        });
        console.info('[agent] Using OpenAI Functions Agent');
      } catch (error) {
        console.warn('[agent] OpenAI Functions Agent failed, trying ReAct:', error.message);
        // Fallback to ReAct
        if (createReactAgent) {
          agent = createReactAgent({
            llm: baseModel,
            tools,
            prompt
          });
          console.info('[agent] Using ReAct Agent');
        } else {
          throw new Error('No agent creation method available');
        }
      }
    } else if (createReactAgent) {
      // 使用ReAct Agent
      try {
        agent = createReactAgent({
          llm: baseModel,
          tools,
          prompt
        });
        console.info('[agent] Using ReAct Agent');
      } catch (error) {
        console.error('[agent] Failed to create ReAct Agent:', error);
        throw error;
      }
    } else {
      throw new Error('No agent creation method available. createReactAgent is null.');
    }

    // 创建Agent执行器
    try {
      agentExecutor = new AgentExecutor({
        agent,
        tools,
        verbose: process.env.NODE_ENV === 'development',
        maxIterations: 15, // 最大迭代次数，防止无限循环
        returnIntermediateSteps: false
      });

      console.info('[agent] Agent executor initialized successfully');
      return agentExecutor;
    } catch (error) {
      console.error('[agent] Failed to create AgentExecutor:', error);
      throw error;
    }
  } catch (error) {
    console.error('[agent] Failed to create agent:', error);
    console.error('[agent] Error details:', {
      message: error.message,
      stack: error.stack,
      createReactAgent: !!createReactAgent,
      AgentExecutor: !!AgentExecutor,
      baseModel: !!baseModel
    });
    agentMeta = { provider: 'none', model: '', ready: false };
    return null;
  }
}

/**
 * 使用Agent生成计划（支持多轮对话）
 */
async function agentPlan({ userId, goal, startDate, endDate, constraints, sessionId, userMessage }) {
  console.log('[agent] agentPlan called with:', { userId, goal, startDate, endDate });
  const { startDate: normalizedStart, endDate: normalizedEnd } = normalizeDateRange(startDate, endDate);
  
  let executor;
  try {
    executor = ensureAgentExecutor();
  } catch (error) {
    console.error('[agent] Error ensuring agent executor:', error);
    executor = null;
  }

  if (!executor) {
    // 尝试使用简化版LLM规划器（不使用Agent框架）
    console.warn('[agent] ⚠️  Agent framework not available, trying simple LLM planner');
    console.warn('[agent] This will still use LLM to generate plans, just without Agent framework');
    console.log('[agent] Checking if simple LLM planner module exists...');
    
    // 强制使用简化版LLM规划器，不要回退到heuristic
    try {
      const simpleAgentModule = require('./simpleAgentPlanner');
      console.log('[agent] Simple LLM planner module loaded:', !!simpleAgentModule);
      console.log('[agent] generatePlanWithLLM function:', typeof simpleAgentModule.generatePlanWithLLM);
      
      if (!simpleAgentModule.generatePlanWithLLM) {
        throw new Error('generatePlanWithLLM function not found in simpleAgentPlanner module');
      }
      
      console.log('[agent] Calling simple LLM planner with params:', { userId, goal, startDate: normalizedStart, endDate: normalizedEnd });
      const plan = await simpleAgentModule.generatePlanWithLLM({ userId, goal, startDate: normalizedStart, endDate: normalizedEnd, constraints });
      console.info('[agent] ✅✅✅ Simple LLM planner succeeded! Generator:', plan.generator);
      console.log('[agent] Plan summary:', { days: plan.days?.length, generator: plan.generator });
      return {
        ...plan,
        generator: plan.generator || 'llm-simple',
        sessionId: sessionId || `user_${userId}_${Date.now()}`
      };
    } catch (llmError) {
      console.error('[agent] ❌❌❌ Simple LLM planner failed!');
      console.error('[agent] Error message:', llmError.message);
      console.error('[agent] Error name:', llmError.name);
      console.error('[agent] Error stack:', llmError.stack);
      
      // 不要静默回退，抛出错误让调用者知道
      console.error('[agent] ⚠️  LLM planner failed, but NOT falling back to heuristic');
      console.error('[agent] ⚠️  This error should be visible in the response');
      
      // 重新抛出错误，而不是回退到heuristic
      throw new Error(`LLM planner failed: ${llmError.message}. Please check API Key configuration and backend logs.`);
    }
  }

  try {
    // 获取或创建会话
    const session = sessionId || `user_${userId}_${Date.now()}`;
    const chatHistory = memoryStore.getChatHistory(session);
    
    // 保存用户上下文
    if (goal) memoryStore.setContext(session, 'goal', goal);
    if (constraints) memoryStore.setContext(session, 'constraints', constraints);
    memoryStore.setContext(session, 'userId', userId);
    memoryStore.setContext(session, 'startDate', normalizedStart);
    memoryStore.setContext(session, 'endDate', normalizedEnd);

    // 构建Agent输入
    let input;
    if (userMessage) {
      // 多轮对话模式：使用用户消息
      input = userMessage;
      memoryStore.addMessage(session, 'human', userMessage);
    } else {
      // 初始规划模式
      input = [
        `用户ID: ${userId}`,
        `规划目标: ${goal || '健康减脂'}`,
        `时间范围: ${normalizedStart} 至 ${normalizedEnd}`,
        constraints && Object.keys(constraints).length ? `约束条件: ${JSON.stringify(constraints, null, 2)}` : '约束条件: 无',
        '',
        '请按照以下步骤工作：',
        '1. 使用query_workouts工具查询用户的运动记录（可以查询最近的数据，不需要指定时间范围）',
        '2. 使用query_nutrition工具查询用户的饮食记录',
        '3. 使用analyze_workout_pattern工具分析用户的运动模式',
        '4. 使用analyze_nutrition_pattern工具分析用户的营养模式',
        '5. 使用calculate_calories工具计算热量统计',
        '6. 根据分析结果和用户目标，生成个性化的每日健身和饮食计划',
        '7. 最后以JSON格式输出完整的计划'
      ].join('\n');
      memoryStore.addMessage(session, 'human', input);
    }

    console.info('[agent] Starting agent execution...');
    let result;
    try {
      result = await executor.invoke({
        input,
        chat_history: chatHistory.map(msg => [msg.role, msg.content])
      });
      console.info('[agent] Agent execution completed successfully');
    } catch (execError) {
      console.error('[agent] Agent execution failed:', execError);
      console.error('[agent] Execution error details:', {
        message: execError.message,
        stack: execError.stack,
        name: execError.name
      });
      throw execError;
    }
    
    // 保存Agent回复
    const agentResponse = result.output || result;
    memoryStore.addMessage(session, 'assistant', typeof agentResponse === 'string' ? agentResponse : JSON.stringify(agentResponse));

    console.info('[agent] Agent execution completed');

    // 解析Agent输出
    let planData;
    const output = result.output || result;

    // 尝试从输出中提取JSON
    try {
      // 如果输出是字符串，尝试提取JSON
      if (typeof output === 'string') {
        const jsonMatch = output.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          planData = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in output');
        }
      } else if (typeof output === 'object') {
        planData = output;
      } else {
        throw new Error('Unexpected output format');
      }
    } catch (parseError) {
      console.warn('[agent] Failed to parse agent output, using heuristic fallback:', parseError);
      // Fallback
      const { pool } = require('../config/database');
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
      return heuristicPlan({ goal, startDate: normalizedStart, endDate: normalizedEnd, workouts, intakes, constraints });
    }

    // 验证和规范化计划数据
    const summary = planData.summary || { totalBurned: 0, totalIntake: 0, net: 0 };
    const days = Array.isArray(planData.days) && planData.days.length > 0
      ? planData.days
      : heuristicPlan({
          goal,
          startDate: normalizedStart,
          endDate: normalizedEnd,
          workouts: [],
          intakes: [],
          constraints
        }).days;

    return {
      generator: 'agent',
      period: planData.period || { startDate: normalizedStart, endDate: normalizedEnd },
      summary,
      days,
      agentSteps: result.intermediateSteps || [], // 可选：返回Agent的执行步骤
      sessionId: session // 返回会话ID，用于后续对话
    };
  } catch (error) {
    console.error('[agent] Agent execution error:', error?.response?.data || error?.message || error);
    // Fallback到启发式规划器
    const { pool } = require('../config/database');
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
    return heuristicPlan({ goal, startDate: normalizedStart, endDate: normalizedEnd, workouts, intakes, constraints });
  }
}

/**
 * 生成计划（主入口，保持向后兼容）
 */
async function generateSchedulePlan(params) {
  console.log('[generateSchedulePlan] Called with params:', {
    userId: params.userId,
    hasWorkouts: params.workouts !== undefined,
    hasIntakes: params.intakes !== undefined,
    goal: params.goal
  });
  
  const { userId, goal, startDate, endDate, constraints, sessionId, userMessage } = params;

  // 如果提供了workouts和intakes，使用旧的方式（向后兼容）
  if (params.workouts !== undefined && params.intakes !== undefined) {
    console.info('[generateSchedulePlan] Using legacy mode with provided data');
    return heuristicPlan({ goal, startDate, endDate, workouts: params.workouts, intakes: params.intakes, constraints });
  }

  // 否则使用Agent模式
  if (!userId) {
    throw new Error('userId is required for agent mode');
  }

  console.log('[generateSchedulePlan] Calling agentPlan...');
  return agentPlan({ userId, goal, startDate, endDate, constraints, sessionId, userMessage });
}

/**
 * 与Agent进行对话（多轮交互）
 */
async function chatWithAgent({ userId, message, sessionId }) {
  if (!userId || !message) {
    throw new Error('userId and message are required');
  }

  const session = sessionId || `user_${userId}_${Date.now()}`;
  const context = memoryStore.getAllContext(session);
  
  // 如果没有上下文，尝试从会话历史中恢复
  if (!context.userId && !context.goal) {
    // 这是一个新会话，需要初始化
    memoryStore.setContext(session, 'userId', userId);
  }

  const executor = ensureAgentExecutor();
  if (!executor) {
    throw new Error('Agent not available');
  }

  const chatHistory = memoryStore.getChatHistory(session);
  memoryStore.addMessage(session, 'human', message);

  try {
    const result = await executor.invoke({
      input: message,
      chat_history: chatHistory.slice(0, -1).map(msg => [msg.role, msg.content]) // 排除刚添加的消息
    });

    const agentResponse = result.output || result;
    memoryStore.addMessage(session, 'assistant', typeof agentResponse === 'string' ? agentResponse : JSON.stringify(agentResponse));

    return {
      success: true,
      response: agentResponse,
      sessionId: session,
      chatHistory: memoryStore.getChatHistory(session)
    };
  } catch (error) {
    console.error('[agent] Chat error:', error);
    throw error;
  }
}

/**
 * 获取会话历史
 */
function getChatHistory(sessionId) {
  return memoryStore.getChatHistory(sessionId);
}

/**
 * 清除会话
 */
function clearSession(sessionId) {
  memoryStore.clearSession(sessionId);
  return { success: true };
}

/**
 * 获取Agent状态
 */
function getPlannerStatus() {
  try {
    // 尝试初始化Agent执行器（如果还没有初始化）
    try {
      ensureAgentExecutor();
    } catch (error) {
      console.warn('[getPlannerStatus] Error ensuring agent executor:', error.message);
      // 继续执行，返回当前状态
    }
    
    return {
      provider: agentMeta.provider || 'none',
      model: agentMeta.model || '',
      ready: !!agentExecutor || agentMeta.ready || false,
      mode: agentExecutor ? 'agent' : (agentMeta.ready ? 'llm' : 'heuristic'),
      dashscopeKey: !!process.env.DASHSCOPE_API_KEY,
      openaiKey: !!process.env.OPENAI_API_KEY,
      hasAgentDependencies: !!(createReactAgent && AgentExecutor && ChatPromptTemplate),
      hasLLMSupport: !!(ChatAlibabaTongyi || ChatOpenAI),
      hasPromptTemplate: !!ChatPromptTemplate
    };
  } catch (error) {
    console.error('[getPlannerStatus] Error:', error);
    // 返回基本状态，避免抛出错误
    return {
      provider: 'none',
      model: '',
      ready: false,
      mode: 'heuristic',
      dashscopeKey: !!process.env.DASHSCOPE_API_KEY,
      openaiKey: !!process.env.OPENAI_API_KEY,
      hasAgentDependencies: false,
      hasLLMSupport: false,
      hasPromptTemplate: false,
      error: error.message
    };
  }
}

module.exports = { 
  generateSchedulePlan, 
  getPlannerStatus, 
  agentPlan,
  chatWithAgent,
  getChatHistory,
  clearSession
};
