const router = require('express').Router();
const { pool } = require('../config/database');

router.get('/', async (req, res) => {
  try {
    const { userId, from, to } = req.query;
    if (!userId) return res.status(400).json({ success: false, message: '缺少 userId' });
    const conditions = ['user_id = ?'];
    const params = [userId];
    if (from) { conditions.push('taken_at >= ?'); params.push(from); }
    if (to) { conditions.push('taken_at <= ?'); params.push(to); }
    const sql = `SELECT id, user_id, food_name, calories, protein_g, carbs_g, fat_g, quantity, taken_at, notes
                 FROM nutrition_intakes WHERE ${conditions.join(' AND ')}
                 ORDER BY taken_at DESC, id DESC`;
    const [rows] = await pool.execute(sql, params);
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '获取饮食记录失败' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { userId, foodName, calories, proteinG, carbsG, fatG, quantity, takenAt, notes } = req.body;
    if (!userId || !foodName) return res.status(400).json({ success: false, message: '缺少必填参数 userId / foodName' });
    
    // 处理日期格式，将ISO格式转换为MySQL兼容格式
    let formattedTakenAt = new Date();
    if (takenAt) {
      formattedTakenAt = new Date(takenAt);
    }
    const mysqlDateTime = formattedTakenAt.toISOString().slice(0, 19).replace('T', ' ');
    
    const sql = `INSERT INTO nutrition_intakes (user_id, food_name, calories, protein_g, carbs_g, fat_g, quantity, taken_at, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const params = [userId, foodName, calories || 0, proteinG || 0, carbsG || 0, fatG || 0, quantity || null, mysqlDateTime, notes || null];
    const [r] = await pool.execute(sql, params);
    res.json({ success: true, id: r.insertId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '新增饮食记录失败' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { foodName, calories, proteinG, carbsG, fatG, quantity, takenAt, notes } = req.body;
    
    // 处理日期格式
    let formattedTakenAt = null;
    if (takenAt) {
      formattedTakenAt = new Date(takenAt).toISOString().slice(0, 19).replace('T', ' ');
    }
    
    const sql = `UPDATE nutrition_intakes SET
      food_name = COALESCE(?, food_name),
      calories = COALESCE(?, calories),
      protein_g = COALESCE(?, protein_g),
      carbs_g = COALESCE(?, carbs_g),
      fat_g = COALESCE(?, fat_g),
      quantity = COALESCE(?, quantity),
      taken_at = COALESCE(?, taken_at),
      notes = COALESCE(?, notes)
      WHERE id = ?`;
    const params = [foodName ?? null, calories ?? null, proteinG ?? null, carbsG ?? null, fatG ?? null, quantity ?? null, formattedTakenAt, notes ?? null, id];
    await pool.execute(sql, params);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '更新饮食记录失败' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.execute('DELETE FROM nutrition_intakes WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: '删除饮食记录失败' });
  }
});

module.exports = router;

