const router = require('express').Router();
const { pool } = require('../config/database');
const { generateSchedulePlan, getPlannerStatus } = require('../services/agentPlanner');

router.post('/schedule', async (req, res) => {
  try {
    const { userId, goal, startDate, endDate, constraints } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: '缺少 userId' });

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

    const plan = await generateSchedulePlan({
      userId,
      goal: goal || '健康减脂',
      startDate: startDate || new Date().toISOString().slice(0,10),
      endDate: endDate || new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10),
      constraints: constraints || {},
      workouts,
      intakes
    });

    res.json({ success: true, plan });
  } catch (e) {
    console.error('[plan.schedule] error:', e?.response?.data || e?.message || e);
    res.status(500).json({
      success: false,
      message: '生成日程规划失败',
      error: e?.message || String(e)
    });
  }
});

router.get('/status', (req, res) => {
  try {
    const status = getPlannerStatus();
    res.json({ success: true, status });
  } catch (e) {
    res.status(500).json({ success: false, message: '获取规划器状态失败', error: e?.message || String(e) });
  }
});

module.exports = router;

