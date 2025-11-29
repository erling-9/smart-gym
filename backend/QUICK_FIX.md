# 快速修复：强制使用LLM

## 问题
系统返回 `heuristic` 而不是LLM生成的内容。

## 快速解决方案

### 方案1：检查后端服务

1. **确认后端服务正在运行**
   ```bash
   cd backend
   npm run dev
   ```
   
   应该看到：
   ```
   🚀 Smart Gym 后端运行在 http://localhost:3001
   ✅ 数据库连接成功
   ```

2. **检查.env文件**
   ```bash
   cd backend
   cat .env | grep DASHSCOPE_API_KEY
   ```
   
   如果为空，需要配置API Key。

### 方案2：直接测试LLM

在浏览器控制台运行：

```javascript
// 测试后端是否可达
fetch('http://localhost:3001/api/plan/status')
  .then(r => r.json())
  .then(d => {
    console.log('Backend Status:', d);
    console.log('LLM Ready:', d.status?.ready);
    console.log('Provider:', d.status?.provider);
  })
  .catch(e => console.error('Backend Error:', e));
```

### 方案3：临时强制使用LLM

如果简化版LLM规划器一直失败，可以临时修改代码，直接使用LLM而不经过Agent框架。

## 诊断步骤

1. **查看后端控制台**
   - 找到运行 `npm run dev` 的终端窗口
   - 点击"生成"按钮
   - 查看是否有日志输出

2. **如果没有日志输出**
   - 后端服务可能没有运行
   - 或者请求没有到达后端

3. **如果有错误日志**
   - 查看具体错误信息
   - 通常是API Key未配置或LLM调用失败

## 最可能的原因

1. **API Key未配置** - 检查 `.env` 文件
2. **后端服务未运行** - 确认服务正在运行
3. **LLM调用失败** - 查看后端错误日志

