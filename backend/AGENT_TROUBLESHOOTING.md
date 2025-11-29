# Agent 问题诊断指南

## 🔍 为什么出现启发式内容而不是大模型？

如果你点击生成后看到的是预设的启发式内容（固定的运动类型轮换），说明 Agent 没有正常工作，系统回退到了启发式规划器。

## 📋 诊断步骤

### 步骤1：检查 Agent 状态

访问状态接口：

```bash
curl http://localhost:3001/api/plan/status
```

或者在前端控制台查看返回的 `plan.generator` 字段：
- `"generator": "agent"` → Agent 正常工作 ✅
- `"generator": "heuristic"` → 使用启发式规划器 ❌

### 步骤2：查看后端日志

启动服务后，查看控制台输出，应该看到：

**正常情况（Agent 工作）：**
```
[agent] Initializing agent executor...
[agent] Dependencies check: { ... }
[agent] Using DashScope model: qwen-turbo
[agent] Using ReAct Agent
[agent] Agent executor initialized successfully
[agent] agentPlan called with: { userId: 1, ... }
[agent] Starting agent execution...
[agent] Agent execution completed
```

**异常情况（回退到启发式）：**
```
[agent] LangChain Agent dependencies not available
或
[agent] No LLM credentials found, fallback to heuristic planner
或
[agent] Agent not available, using heuristic planner
```

### 步骤3：检查常见问题

#### ❌ 问题1：缺少 LLM API Key

**症状**：日志显示 `No LLM credentials found`

**解决**：
1. 检查 `.env` 文件是否存在
2. 确认 `DASHSCOPE_API_KEY` 或 `OPENAI_API_KEY` 已配置
3. 重启服务：`npm run dev`

```env
# 必需配置
DASHSCOPE_API_KEY=sk-你的密钥
```

#### ❌ 问题2：LangChain 依赖未安装

**症状**：日志显示 `LangChain Agent dependencies not available`

**解决**：
```bash
cd backend
npm install langchain
```

确认 `package.json` 中有：
```json
{
  "dependencies": {
    "langchain": "^0.2.0"
  }
}
```

#### ❌ 问题3：Agent 创建失败

**症状**：日志显示 `Failed to create agent`

**可能原因**：
- API Key 无效
- 网络连接问题
- 模型名称错误

**解决**：
1. 验证 API Key 是否有效
2. 检查网络连接
3. 确认模型名称正确（如 `qwen-turbo`）

#### ❌ 问题4：路由逻辑问题

**症状**：即使 Agent 初始化成功，仍然使用启发式

**原因**：路由判断逻辑问题（已修复）

**解决**：确保使用最新代码，默认会使用 Agent 模式

## 🔧 快速修复

### 修复1：检查并配置 .env

```bash
cd backend
cat .env
```

确保包含：
```env
DASHSCOPE_API_KEY=sk-你的密钥
```

如果没有，创建 `.env` 文件：
```bash
cp ENV_EXAMPLE.txt .env
# 然后编辑 .env 文件，填入 API Key
```

### 修复2：重新安装依赖

```bash
cd backend
rm -rf node_modules package-lock.json
npm install
```

### 修复3：检查 Agent 初始化

在代码中添加调试日志（已添加），查看控制台输出：

```javascript
// 应该看到这些日志
[agent] Initializing agent executor...
[agent] Dependencies check: { ... }
[agent] Using DashScope model: qwen-turbo
[agent] Agent executor initialized successfully
```

## 📊 状态检查清单

使用以下命令检查各项配置：

```bash
# 1. 检查 Agent 状态
curl http://localhost:3001/api/plan/status

# 2. 检查环境变量（在 Node.js 中）
node -e "require('dotenv').config(); console.log('DASHSCOPE_API_KEY:', !!process.env.DASHSCOPE_API_KEY)"

# 3. 检查依赖
cd backend && npm list langchain
```

## 🎯 预期行为

### Agent 正常工作时的表现：

1. **生成的内容**：
   - 计划更个性化
   - 根据用户历史数据调整
   - 包含详细的分析和建议

2. **返回数据**：
   ```json
   {
     "generator": "agent",
     "period": { ... },
     "summary": { ... },
     "days": [ ... ],
     "sessionId": "user_1_xxx"
   }
   ```

3. **日志输出**：
   - 显示 Agent 执行步骤
   - 显示工具调用情况
   - 显示 LLM 调用

### 启发式规划器的表现：

1. **生成的内容**：
   - 固定的运动类型轮换（跑步、力量训练、骑行）
   - 简单的饮食建议
   - 没有个性化分析

2. **返回数据**：
   ```json
   {
     "generator": "heuristic",
     ...
   }
   ```

## 🚨 紧急回退

如果 Agent 一直无法工作，可以临时使用传统模式：

在前端请求中添加：
```javascript
{
  "useAgent": false,
  // ... 其他参数
}
```

或者直接传入数据：
```javascript
{
  "workouts": [...],
  "intakes": [...],
  // ... 其他参数
}
```

## 📞 获取帮助

如果以上步骤都无法解决问题，请提供：

1. **状态接口返回**：`/api/plan/status` 的完整响应
2. **控制台日志**：完整的后端日志输出
3. **.env 配置**（隐藏敏感信息）：
   ```env
   DASHSCOPE_API_KEY=***（已配置/未配置）
   DASHSCOPE_MODEL=***
   ```
4. **依赖版本**：
   ```bash
   npm list langchain @langchain/core @langchain/community
   ```

## ✅ 验证修复

修复后，验证步骤：

1. 重启服务：`npm run dev`
2. 检查状态：访问 `/api/plan/status`
3. 生成计划：点击前端"生成"按钮
4. 查看结果：检查 `plan.generator` 是否为 `"agent"`
5. 查看日志：确认有 Agent 执行日志

---

**提示**：Agent 功能需要 LLM API Key，如果没有配置，系统会自动回退到启发式规划器以确保服务可用。

