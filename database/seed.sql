USE smart_gym;

-- 示例用户
INSERT INTO users (username, email, password_hash)
VALUES ('demo-user', 'demo@example.com', 'x');

-- 获取刚插入的用户ID（手动：假设为 1）

-- 示例运动（近7天）
INSERT INTO workouts (user_id, activity_type, duration_min, distance_km, calories_burned, start_time)
VALUES
  (1, '跑步', 30, 5.00, 280, NOW() - INTERVAL 1 DAY),
  (1, '力量训练', 40, NULL, 220, NOW() - INTERVAL 2 DAY),
  (1, '骑行', 45, 15.00, 350, NOW() - INTERVAL 3 DAY);

-- 示例饮食（近7天）
INSERT INTO nutrition_intakes (user_id, food_name, calories, protein_g, carbs_g, fat_g, quantity, taken_at)
VALUES
  (1, '鸡胸肉', 220, 35.00, 0.00, 6.00, '200g', NOW() - INTERVAL 1 DAY),
  (1, '燕麦牛奶', 180, 10.00, 25.00, 5.00, '300ml', NOW() - INTERVAL 2 DAY),
  (1, '沙拉', 150, 5.00, 12.00, 8.00, '1份', NOW() - INTERVAL 3 DAY);

