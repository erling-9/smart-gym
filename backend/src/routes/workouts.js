const router = require('express').Router();
const { pool } = require('../config/database');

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

