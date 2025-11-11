const router = require('express').Router();
const { pool } = require('../config/database');

router.get('/summary', async (req, res) => {
  try {
    const { userId, from, to } = req.query;
    if (!userId) return res.status(400).json({ success: false, message: '缺少 userId' });

    const whereWorkout = ['user_id = ?'];
    const whereFood = ['user_id = ?'];
    const paramsWorkout = [userId];
    const paramsFood = [userId];
    if (from) { whereWorkout.push('start_time >= ?'); paramsWorkout.push(from); whereFood.push('taken_at >= ?'); paramsFood.push(from); }
    if (to) { whereWorkout.push('start_time <= ?'); paramsWorkout.push(to); whereFood.push('taken_at <= ?'); paramsFood.push(to); }

    const [burnRows] = await pool.execute(
      `SELECT COALESCE(SUM(calories_burned), 0) AS total_burned FROM workouts WHERE ${whereWorkout.join(' AND ')}`,
      paramsWorkout
    );
    const [intakeRows] = await pool.execute(
      `SELECT COALESCE(SUM(calories), 0) AS total_intake FROM nutrition_intakes WHERE ${whereFood.join(' AND ')}`,
      paramsFood
    );
    const totalBurned = burnRows[0]?.total_burned || 0;
    const totalIntake = intakeRows[0]?.total_intake || 0;
    const net = totalIntake - totalBurned;
    res.json({ totalBurned, totalIntake, net });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '获取热量汇总失败' });
  }
});

module.exports = router;

