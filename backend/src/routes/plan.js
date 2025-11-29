const router = require('express').Router();
const { pool } = require('../config/database');
const { 
  generateSchedulePlan, 
  getPlannerStatus,
  chatWithAgent,
  getChatHistory,
  clearSession
} = require('../services/agentPlanner');

// 生成计划（支持Agent模式和传统模式）
router.post('/schedule', async (req, res) => {
  console.log('='.repeat(50));
  console.log('[plan.schedule] ====== 收到请求 ======');
  console.log('[plan.schedule] Request body:', JSON.stringify(req.body, null, 2));
  console.log('[plan.schedule] Request headers:', req.headers);
  
  try {
    const { userId, goal, startDate, endDate, constraints, sessionId, userMessage, useAgent, workouts, intakes } = req.body;
    console.log('[plan.schedule] Parsed params:', { userId, goal, startDate, endDate, useAgent, hasWorkouts: !!workouts, hasIntakes: !!intakes });
    
    if (!userId) {
      console.error('[plan.schedule] Missing userId');
      return res.status(400).json({ success: false, message: '缺少 userId' });
    }

    // 如果明确指定useAgent=false或提供了workouts/intakes，使用传统模式（向后兼容）
    if (useAgent === false || (workouts !== undefined && intakes !== undefined)) {
      console.log('[plan.schedule] Using LEGACY mode (useAgent=false or data provided)');
      // 传统模式：手动查询数据（向后兼容）
      let workoutData = workouts;
      let intakeData = intakes;
      
      if (!workoutData || !intakeData) {
        const [workoutRows] = await pool.execute(
          `SELECT activity_type, duration_min, distance_km, calories_burned, start_time
           FROM workouts WHERE user_id = ? ORDER BY start_time DESC LIMIT 200`,
          [userId]
        );
        const [intakeRows] = await pool.execute(
          `SELECT food_name, calories, protein_g, carbs_g, fat_g, taken_at
           FROM nutrition_intakes WHERE user_id = ? ORDER BY taken_at DESC LIMIT 200`,
          [userId]
        );
        workoutData = workoutRows;
        intakeData = intakeRows;
      }

      const plan = await generateSchedulePlan({
        userId,
        goal: goal || '健康减脂',
        startDate: startDate || new Date().toISOString().slice(0,10),
        endDate: endDate || new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10),
        constraints: constraints || {},
        workouts: workoutData,
        intakes: intakeData
      });

      console.log('[plan.schedule] Plan generated (legacy mode), generator:', plan?.generator);
      console.log('[plan.schedule] ====== 请求完成 ======');
      res.json({ success: true, plan });
    } else {
      // Agent模式：Agent会自动查询数据（默认）
      console.log('[plan.schedule] ====== Using AGENT mode (default) ======');
      console.log('[plan.schedule] Calling generateSchedulePlan...');
      
      try {
        const plan = await generateSchedulePlan({
          userId,
          goal: goal || '健康减脂',
          startDate: startDate || new Date().toISOString().slice(0,10),
          endDate: endDate || new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10),
          constraints: constraints || {},
          sessionId,
          userMessage
        });

        console.log('[plan.schedule] ✅ Plan generated successfully!');
        console.log('[plan.schedule] Generator:', plan?.generator);
        console.log('[plan.schedule] Days count:', plan?.days?.length);
        console.log('[plan.schedule] ====== 请求完成 ======');
        res.json({ success: true, plan });
      } catch (planError) {
        console.error('[plan.schedule] ❌ generateSchedulePlan failed:', planError);
        console.error('[plan.schedule] Error stack:', planError.stack);
        throw planError;
      }
    }
  } catch (e) {
    console.error('[plan.schedule] ====== ERROR ======');
    console.error('[plan.schedule] error:', e?.response?.data || e?.message || e);
    console.error('[plan.schedule] error stack:', e?.stack);
    console.error('[plan.schedule] ====================');
    res.status(500).json({
      success: false,
      message: '生成日程规划失败',
      error: e?.message || String(e),
      stack: process.env.NODE_ENV === 'development' ? e?.stack : undefined
    });
  }
});

// 获取规划器状态
router.get('/status', (req, res) => {
  try {
    console.log('[plan.status] Getting planner status...');
    const status = getPlannerStatus();
    console.log('[plan.status] Status:', status);
    res.json({ success: true, status });
  } catch (e) {
    console.error('[plan.status] Error:', e);
    res.status(500).json({ 
      success: false, 
      message: '获取规划器状态失败', 
      error: e?.message || String(e),
      stack: process.env.NODE_ENV === 'development' ? e?.stack : undefined
    });
  }
});

// 测试端点：强制使用LLM（用于调试）
router.post('/test-llm', async (req, res) => {
  console.log('[plan.test-llm] ====== 测试LLM调用 ======');
  try {
    const { generatePlanWithLLM } = require('../services/simpleAgentPlanner');
    const { userId, goal, startDate, endDate } = req.body;
    
    console.log('[plan.test-llm] Calling generatePlanWithLLM directly...');
    const plan = await generatePlanWithLLM({
      userId: userId || 1,
      goal: goal || '健康减脂',
      startDate: startDate || new Date().toISOString().slice(0,10),
      endDate: endDate || new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10),
      constraints: {}
    });
    
    console.log('[plan.test-llm] ✅ LLM plan generated, generator:', plan.generator);
    res.json({ success: true, plan });
  } catch (e) {
    console.error('[plan.test-llm] ❌ Error:', e);
    res.status(500).json({ success: false, error: e.message, stack: e.stack });
  }
});

// Agent聊天接口（多轮对话）
router.post('/chat', async (req, res) => {
  try {
    const { userId, message, sessionId } = req.body;
    if (!userId || !message) {
      return res.status(400).json({ success: false, message: '缺少 userId 或 message' });
    }

    const result = await chatWithAgent({ userId, message, sessionId });
    res.json(result);
  } catch (e) {
    console.error('[plan.chat] error:', e?.response?.data || e?.message || e);
    res.status(500).json({
      success: false,
      message: 'Agent对话失败',
      error: e?.message || String(e)
    });
  }
});

// 获取对话历史
router.get('/chat/history/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const history = getChatHistory(sessionId);
    res.json({ success: true, history });
  } catch (e) {
    res.status(500).json({ success: false, message: '获取对话历史失败', error: e?.message || String(e) });
  }
});

// 清除会话
router.delete('/chat/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const result = clearSession(sessionId);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, message: '清除会话失败', error: e?.message || String(e) });
  }
});

module.exports = router;

