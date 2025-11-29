const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();
const { pool, testConnection } = require('./src/config/database');
const workoutsRouter = require('./src/routes/workouts');
const nutritionRouter = require('./src/routes/nutrition');
const caloriesRouter = require('./src/routes/calories');
const planRouter = require('./src/routes/plan');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
app.use(limiter);

app.get('/', (req, res) => {
  res.json({ name: 'Smart Gym API', version: '1.0.0', status: 'running' });
});

// 添加请求日志中间件
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

app.use('/api/workouts', workoutsRouter);
app.use('/api/nutrition', nutritionRouter);
app.use('/api/calories', caloriesRouter);
app.use('/api/plan', planRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, message: '服务器内部错误' });
});

app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: '接口不存在' });
});

app.listen(PORT, async () => {
  console.log(`🚀 Smart Gym 后端运行在 http://localhost:${PORT}`);
  await testConnection();
});

