# 检查日志指南

## 问题：返回的是 `heuristic` 而不是 LLM 生成的内容

## 请检查后端控制台日志

当你点击"生成"按钮后，后端控制台应该显示以下日志之一：

### 情况1：Agent框架不可用，尝试简化版LLM
```
[agent] ⚠️  Agent framework not available, trying simple LLM planner
[agent] Checking if simple LLM planner module exists...
[agent] Simple LLM planner module loaded: true
[agent] Calling simple LLM planner with params: { ... }
[simpleAgent] Starting LLM plan generation...
[simpleAgent] Using DashScope model
[simpleAgent] Attempting structured output...
```

### 情况2：简化版LLM成功
```
[agent] ✅✅✅ Simple LLM planner succeeded! Generator: llm
```

### 情况3：简化版LLM失败（会回退到heuristic）
```
[agent] ❌❌❌ Simple LLM planner failed!
[agent] Error message: ...
[agent] ⚠️  Falling back to heuristic planner
[agent] ⚠️  Using heuristic planner result (generator: heuristic)
```

## 如果后端控制台没有任何输出

可能的原因：
1. **后端服务没有运行**
   - 检查是否有终端窗口运行 `npm run dev`
   - 确认端口 3001 是否被占用

2. **请求没有到达后端**
   - 检查前端代理配置
   - 检查网络请求（浏览器 Network 标签）

3. **日志被抑制**
   - 检查 Node.js 版本
   - 检查是否有日志重定向

## 快速诊断命令

在浏览器控制台运行：
```javascript
// 测试后端是否可达
fetch('http://localhost:3001/api/plan/status')
  .then(r => r.json())
  .then(d => console.log('Backend status:', d))
  .catch(e => console.error('Backend unreachable:', e))
```

## 如果看到错误日志

请把完整的错误信息发给我，包括：
- 错误消息
- 错误堆栈
- 任何相关的日志行

