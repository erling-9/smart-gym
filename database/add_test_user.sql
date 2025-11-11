USE smart_gym;

-- 添加测试用户
INSERT INTO users (id, username, email) VALUES (1, 'test_user', 'test@example.com');

-- 验证用户是否创建成功
SELECT * FROM users;