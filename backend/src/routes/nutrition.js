const router = require('express').Router();
const { pool } = require('../config/database');
const { analyzeFoodDescription } = require('../services/intelligentAnalyzer');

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

// 智能分析食物描述
router.post('/analyze', async (req, res) => {
  try {
    const { description, userId } = req.body;
    if (!description) {
      return res.status(400).json({ success: false, message: '缺少食物描述' });
    }

    console.log('[nutrition.analyze] Analyzing food description:', description);
    const foods = await analyzeFoodDescription(description, userId);
    console.log('[nutrition.analyze] Analysis result:', foods);

    res.json({ success: true, foods });
  } catch (e) {
    console.error('[nutrition.analyze] Error:', e);
    res.status(500).json({ 
      success: false, 
      message: '智能分析失败', 
      error: e?.message || String(e) 
    });
  }
});

// 批量添加饮食记录
router.post('/batch', async (req, res) => {
  try {
    const { userId, foods, takenAt } = req.body;
    if (!userId || !foods || !Array.isArray(foods) || foods.length === 0) {
      return res.status(400).json({ success: false, message: '缺少必填参数 userId 或 foods 数组' });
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
    let formattedTakenAt = new Date();
    if (takenAt) {
      formattedTakenAt = new Date(takenAt);
    }
    const mysqlDateTime = formattedTakenAt.toISOString().slice(0, 19).replace('T', ' ');

    // 批量插入
    const values = foods.map(food => [
      userIdInt,
      food.foodName || food.name || '',
      food.calories || 0,
      food.proteinG || food.protein || 0,
      food.carbsG || food.carbs || 0,
      food.fatG || food.fat || 0,
      food.quantity || null,
      mysqlDateTime,
      food.notes || null
    ]);

    // 使用循环插入（更可靠）
    const ids = [];
    for (const value of values) {
      const sql = `INSERT INTO nutrition_intakes (user_id, food_name, calories, protein_g, carbs_g, fat_g, quantity, taken_at, notes)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
      const [r] = await pool.execute(sql, value);
      ids.push(r.insertId);
    }

    res.json({ success: true, inserted: values.length, ids });
  } catch (e) {
    console.error('[nutrition.batch] Error:', e);
    res.status(500).json({ success: false, message: '批量添加失败', error: e?.message || String(e) });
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

