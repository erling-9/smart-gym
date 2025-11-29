const router = require('express').Router();
const { pool } = require('../config/database');
const { analyzeWorkoutDescription } = require('../services/intelligentAnalyzer');

router.get('/', async (req, res) => {
  try {
    const { userId, from, to } = req.query;
    if (!userId) return res.status(400).json({ success: false, message: '缺少 userId' });
    const conditions = ['user_id = ?'];
    const params = [userId];
    if (from) { conditions.push('start_time >= ?'); params.push(from); }
    if (to) { conditions.push('start_time <= ?'); params.push(to); }
    const sql = `SELECT id, user_id, activity_type, duration_min, distance_km, calories_burned, start_time, notes
                 FROM workouts WHERE ${conditions.join(' AND ')}
                 ORDER BY start_time DESC, id DESC`;
    const [rows] = await pool.execute(sql, params);
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '获取运动记录失败' });
  }
});

// 智能分析运动描述
router.post('/analyze', async (req, res) => {
  try {
    const { description, userId } = req.body;
    if (!description) {
      return res.status(400).json({ success: false, message: '缺少运动描述' });
    }

    console.log('[workouts.analyze] Analyzing workout description:', description);
    const workouts = await analyzeWorkoutDescription(description, userId);
    console.log('[workouts.analyze] Analysis result:', workouts);

    res.json({ success: true, workouts });
  } catch (e) {
    console.error('[workouts.analyze] Error:', e);
    res.status(500).json({ 
      success: false, 
      message: '智能分析失败', 
      error: e?.message || String(e) 
    });
  }
});

// 批量添加运动记录
router.post('/batch', async (req, res) => {
  try {
    const { userId, workouts, startTime } = req.body;
    if (!userId || !workouts || !Array.isArray(workouts) || workouts.length === 0) {
      return res.status(400).json({ success: false, message: '缺少必填参数 userId 或 workouts 数组' });
    }

    // 转换 userId 为整数
    const userIdInt = parseInt(userId, 10);
    if (isNaN(userIdInt) || userIdInt <= 0) {
      return res.status(400).json({ success: false, message: '无效的 userId' });
    }

    // 验证用户是否存在
    const [userCheck] = await pool.execute('SELECT id FROM users WHERE id = ?', [userIdInt]);
    if (userCheck.length === 0) {
      return res.status(404).json({ success: false, message: `用户 ID ${userIdInt} 不存在，请先创建用户` });
    }

    // 处理日期格式
    let formattedStartTime = new Date();
    if (startTime) {
      formattedStartTime = new Date(startTime);
    }
    const mysqlDateTime = formattedStartTime.toISOString().slice(0, 19).replace('T', ' ');

    // 批量插入
    const values = workouts.map(workout => [
      userIdInt,
      workout.activityType || workout.type || '',
      workout.durationMin || workout.duration || 0,
      workout.distanceKm || workout.distance || null,
      workout.caloriesBurned || workout.calories || 0,
      mysqlDateTime,
      workout.notes || null
    ]);

    // 使用循环插入（更可靠）
    const ids = [];
    for (const value of values) {
      const sql = `INSERT INTO workouts (user_id, activity_type, duration_min, distance_km, calories_burned, start_time, notes)
                   VALUES (?, ?, ?, ?, ?, ?, ?)`;
      const [r] = await pool.execute(sql, value);
      ids.push(r.insertId);
    }

    res.json({ success: true, inserted: values.length, ids });
  } catch (e) {
    console.error('[workouts.batch] Error:', e);
    res.status(500).json({ success: false, message: '批量添加失败', error: e?.message || String(e) });
  }
});

router.post('/', async (req, res) => {
  try {
    const { userId, activityType, durationMin, distanceKm, caloriesBurned, startTime, notes } = req.body;
    if (!userId || !activityType) return res.status(400).json({ success: false, message: '缺少必填参数 userId / activityType' });
    
    // 处理日期格式，将ISO格式转换为MySQL兼容格式
    let formattedStartTime = new Date();
    if (startTime) {
      formattedStartTime = new Date(startTime);
    }
    const mysqlDateTime = formattedStartTime.toISOString().slice(0, 19).replace('T', ' ');
    
    const sql = `INSERT INTO workouts (user_id, activity_type, duration_min, distance_km, calories_burned, start_time, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [userId, activityType, durationMin || 0, distanceKm ?? null, caloriesBurned || 0, mysqlDateTime, notes || null];
    const [r] = await pool.execute(sql, params);
    res.json({ success: true, id: r.insertId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '新增运动记录失败' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { activityType, durationMin, distanceKm, caloriesBurned, startTime, notes } = req.body;
    
    // 处理日期格式
    let formattedStartTime = null;
    if (startTime) {
      formattedStartTime = new Date(startTime).toISOString().slice(0, 19).replace('T', ' ');
    }
    
    const sql = `UPDATE workouts SET
      activity_type = COALESCE(?, activity_type),
      duration_min = COALESCE(?, duration_min),
      distance_km = COALESCE(?, distance_km),
      calories_burned = COALESCE(?, calories_burned),
      start_time = COALESCE(?, start_time),
      notes = COALESCE(?, notes)
      WHERE id = ?`;
    const params = [activityType ?? null, durationMin ?? null, distanceKm ?? null, caloriesBurned ?? null, formattedStartTime, notes ?? null, id];
    await pool.execute(sql, params);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '更新运动记录失败' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.execute('DELETE FROM workouts WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '删除运动记录失败' });
  }
});

module.exports = router;

