# Smart Gym Agent 系统文档

## 概述

Smart Gym 现在使用真正的 **LangChain Agent 系统**，而不仅仅是简单的 LLM 调用。Agent 具备以下能力：

1. **工具调用（Tools）**：可以主动查询数据库、分析数据、进行计算
2. **多步骤推理**：能够分解复杂任务，逐步完成
3. **决策循环**：根据中间结果决定下一步行动
4. **状态管理**：支持多轮对话，维护上下文
5. **自主规划**：Agent 会自主决定需要哪些数据，如何分析，如何生成计划

## 架构组件

### 1. 工具系统（Tools）

Agent 可以使用以下工具：

- **query_workouts**: 查询用户运动记录
- **query_nutrition**: 查询用户饮食记录
- **calculate_calories**: 计算热量统计
- **normalize_date_range**: 规范化日期范围
- **analyze_workout_pattern**: 分析运动模式
- **analyze_nutrition_pattern**: 分析营养模式

### 2. Agent 类型

系统支持两种 Agent 类型（根据模型自动选择）：

- **OpenAI Functions Agent**: 适用于 OpenAI 模型（如 GPT-4）
- **ReAct Agent**: 适用于其他模型（如通义千问）

### 3. 内存管理

- 会话管理：每个用户可以有多个会话
- 对话历史：自动保存对话记录（最多40条消息）
- 上下文存储：保存用户目标、约束条件等
- 自动清理：30分钟未使用的会话自动清理

## API 接口

### 1. 生成计划（Agent 模式）

**POST** `/api/plan/schedule`

```json
{
  "userId": 1,
  "goal": "健康减脂",
  "startDate": "2024-01-01",
  "endDate": "2024-01-07",
  "constraints": {
    "maxWorkoutTime": 60,
    "dietaryRestrictions": ["素食"]
  },
  "useAgent": true  // 使用Agent模式（默认）
}
```

**响应：**

```json
{
  "success": true,
  "plan": {
    "generator": "agent",
    "period": {
      "startDate": "2024-01-01",
      "endDate": "2024-01-07"
    },
    "summary": {
      "totalBurned": 1500,
      "totalIntake": 2000,
      "net": 500
    },
    "days": [
      {
        "date": "2024-01-01",
        "goals": ["减脂", "增肌"],
        "workouts": [
          {"time": "07:00", "item": "跑步 30分钟"},
          {"time": "19:00", "item": "拉伸 10分钟"}
        ],
        "nutrition": [
          {"time": "08:00", "item": "高蛋白早餐"},
          {"time": "12:30", "item": "均衡午餐"},
          {"time": "18:30", "item": "清淡晚餐"}
        ],
        "tips": ["注意补充水分", "运动后及时补充蛋白质"]
      }
    ],
    "sessionId": "user_1_1234567890"
  }
}
```

### 2. Agent 对话（多轮交互）

**POST** `/api/plan/chat`

```json
{
  "userId": 1,
  "message": "我想增加一些力量训练，可以帮我调整计划吗？",
  "sessionId": "user_1_1234567890"  // 可选，用于继续之前的对话
}
```

**响应：**

```json
{
  "success": true,
  "response": "好的，我会根据您的需求调整计划...",
  "sessionId": "user_1_1234567890",
  "chatHistory": [
    {
      "role": "human",
      "content": "我想增加一些力量训练...",
      "timestamp": 1234567890
    },
    {
      "role": "assistant",
      "content": "好的，我会根据您的需求调整计划...",
      "timestamp": 1234567891
    }
  ]
}
```

### 3. 获取对话历史

**GET** `/api/plan/chat/history/:sessionId`

**响应：**

```json
{
  "success": true,
  "history": [
    {
      "role": "human",
      "content": "...",
      "timestamp": 1234567890
    }
  ]
}
```

### 4. 清除会话

**DELETE** `/api/plan/chat/:sessionId`

**响应：**

```json
{
  "success": true
}
```

### 5. 获取 Agent 状态

**GET** `/api/plan/status`

**响应：**

```json
{
  "success": true,
  "status": {
    "provider": "dashscope",
    "model": "qwen-turbo",
    "ready": true,
    "mode": "agent",
    "dashscopeKey": true,
    "openaiKey": false,
    "hasAgentDependencies": true
  }
}
```

## Agent 工作流程

当 Agent 收到生成计划的请求时，它会：

1. **分析任务**：理解用户的目标、时间范围、约束条件
2. **查询数据**：使用 `query_workouts` 和 `query_nutrition` 工具获取历史数据
3. **分析模式**：使用 `analyze_workout_pattern` 和 `analyze_nutrition_pattern` 分析用户习惯
4. **计算统计**：使用 `calculate_calories` 计算热量平衡
5. **生成计划**：基于分析结果，生成个性化的每日计划
6. **输出结果**：以结构化 JSON 格式返回计划

## 与传统模式的区别

### 传统模式（Chain）
- 一次性调用 LLM
- 需要手动查询数据并传入
- 无法自主决策
- 不支持多轮对话

### Agent 模式
- 自主调用工具查询数据
- 多步骤推理和决策
- 支持多轮对话
- 可以根据中间结果调整策略

## 配置要求

### 环境变量

```env
# 必需：至少配置一个 LLM API Key
DASHSCOPE_API_KEY=your_dashscope_key  # 阿里云百炼/通义千问
# 或
OPENAI_API_KEY=your_openai_key  # OpenAI

# 可选：指定模型
DASHSCOPE_MODEL=qwen-turbo  # 或 qwen-plus
OPENAI_MODEL=gpt-4o-mini  # 或 gpt-4
```

### 依赖包

确保安装了以下依赖：

```json
{
  "langchain": "^0.2.0",
  "@langchain/core": "^0.2.36",
  "@langchain/community": "^0.2.32",
  "@langchain/openai": "^0.2.6",
  "zod": "^3.23.8"
}
```

安装命令：

```bash
cd backend
npm install
```

## 向后兼容

系统保持向后兼容：

- 如果提供了 `workouts` 和 `intakes` 参数，使用传统模式
- 如果设置了 `useAgent: false`，使用传统模式
- 其他情况默认使用 Agent 模式

## 故障处理

如果 Agent 初始化失败，系统会自动回退到启发式规划器（heuristic planner），确保服务可用性。

## 性能优化

- Agent 最大迭代次数：15 次（防止无限循环）
- 对话历史限制：40 条消息
- 会话过期时间：30 分钟
- 数据库查询限制：200 条记录

## 开发模式

在开发环境中，设置 `NODE_ENV=development` 可以启用详细日志，查看 Agent 的执行步骤。

## 示例使用场景

### 场景1：首次生成计划

```javascript
// 用户首次请求，Agent 会自动查询数据并生成计划
POST /api/plan/schedule
{
  "userId": 1,
  "goal": "健康减脂",
  "startDate": "2024-01-01",
  "endDate": "2024-01-07"
}
```

### 场景2：调整计划

```javascript
// 用户想要调整计划
POST /api/plan/chat
{
  "userId": 1,
  "sessionId": "user_1_1234567890",
  "message": "我觉得计划太激进了，能不能减少一些运动量？"
}
```

### 场景3：询问建议

```javascript
// 用户询问营养建议
POST /api/plan/chat
{
  "userId": 1,
  "sessionId": "user_1_1234567890",
  "message": "我最近总是感觉饿，有什么建议吗？"
}
```

## 注意事项

1. Agent 需要 LLM API Key 才能工作
2. 首次调用可能较慢（需要初始化）
3. Agent 会消耗更多 Token（因为多步骤推理）
4. 建议在生产环境中设置 API 调用限制

## 未来改进

- [ ] 支持更多工具（如天气查询、运动视频推荐）
- [ ] 支持语音交互
- [ ] 支持图像识别（食物识别）
- [ ] 优化 Agent 提示词，提高计划质量
- [ ] 添加 Agent 执行步骤的可视化

