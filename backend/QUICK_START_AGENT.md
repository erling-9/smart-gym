# Agent 系统快速启动指南

## 1. 安装依赖

```bash
cd backend
npm install
```

这会安装 `langchain` 包和其他必要的依赖。

## 2. 配置环境变量

确保 `backend/.env` 文件包含：

```env
# 数据库配置
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=smart_gym

# LLM API Key（至少配置一个）
DASHSCOPE_API_KEY=your_dashscope_key  # 推荐：阿里云百炼
# 或
OPENAI_API_KEY=your_openai_key  # OpenAI

# 可选：指定模型
DASHSCOPE_MODEL=qwen-turbo
OPENAI_MODEL=gpt-4o-mini
```

## 3. 启动服务

```bash
npm run dev
```

## 4. 测试 Agent 状态

```bash
curl http://localhost:3001/api/plan/status
```

应该返回：

```json
{
  "success": true,
  "status": {
    "provider": "dashscope",
    "model": "qwen-turbo",
    "ready": true,
    "mode": "agent",
    "hasAgentDependencies": true
  }
}
```

## 5. 测试生成计划（Agent 模式）

```bash
curl -X POST http://localhost:3001/api/plan/schedule \
  -H "Content-Type: application/json" \
  -d '{
    "userId": 1,
    "goal": "健康减脂",
    "startDate": "2024-01-01",
    "endDate": "2024-01-07",
    "useAgent": true
  }'
```

Agent 会自动：
1. 查询用户的运动记录
2. 查询用户的饮食记录
3. 分析运动模式
4. 分析营养模式
5. 计算热量统计
6. 生成个性化计划

## 6. 测试多轮对话

```bash
# 第一次对话
curl -X POST http://localhost:3001/api/plan/chat \
  -H "Content-Type: application/json" \
  -d '{
    "userId": 1,
    "message": "我想制定一个7天的减脂计划"
  }'

# 保存返回的 sessionId，继续对话
curl -X POST http://localhost:3001/api/plan/chat \
  -H "Content-Type: application/json" \
  -d '{
    "userId": 1,
    "sessionId": "user_1_xxx",
    "message": "我觉得计划太激进了，能减少一些运动量吗？"
  }'
```

## 7. 查看对话历史

```bash
curl http://localhost:3001/api/plan/chat/history/user_1_xxx
```

## 常见问题

### Q: Agent 初始化失败？

**A:** 检查：
1. 是否安装了 `langchain` 包：`npm list langchain`
2. LLM API Key 是否配置正确
3. 查看控制台日志了解详细错误

### Q: Agent 返回错误？

**A:** 可能的原因：
1. 数据库连接失败
2. LLM API 调用失败
3. Agent 工具执行错误

查看控制台日志，系统会自动回退到启发式规划器。

### Q: 如何禁用 Agent 模式？

**A:** 在请求中设置 `"useAgent": false`，或直接传入 `workouts` 和 `intakes` 参数。

### Q: Agent 响应很慢？

**A:** 这是正常的，因为 Agent 需要：
- 多次调用工具查询数据
- 进行多步骤推理
- 多次调用 LLM API

可以通过设置 `maxIterations` 限制迭代次数。

## 下一步

- 查看 `AGENT_SYSTEM.md` 了解详细文档
- 查看 `AGENT_UPGRADE_SUMMARY.md` 了解改造内容
- 根据实际需求优化 Agent 提示词和工具

