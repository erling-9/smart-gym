# .env 环境变量配置说明

## 📋 配置项总览

### 必需配置（6项）

| 配置项 | 说明 | 示例值 | 是否必需 |
|--------|------|--------|----------|
| `PORT` | 服务器端口 | `3001` | ✅ 必需 |
| `DB_HOST` | MySQL 主机地址 | `localhost` | ✅ 必需 |
| `DB_USER` | MySQL 用户名 | `root` | ✅ 必需 |
| `DB_PASSWORD` | MySQL 密码 | `your_password` | ✅ 必需（可为空） |
| `DB_NAME` | 数据库名称 | `smart_gym` | ✅ 必需 |
| `DASHSCOPE_API_KEY` | 阿里云百炼 API Key | `sk-xxxx` | ✅ 必需（Agent功能） |

### 可选配置（3项）

| 配置项 | 说明 | 示例值 | 是否必需 |
|--------|------|--------|----------|
| `DASHSCOPE_MODEL` | 通义千问模型 | `qwen-turbo` | ⚪ 可选（有默认值） |
| `OPENAI_API_KEY` | OpenAI API Key | `sk-xxxx` | ⚪ 可选（备用） |
| `OPENAI_MODEL` | OpenAI 模型 | `gpt-4o-mini` | ⚪ 可选（有默认值） |

---

## 📝 详细说明

### 1. 服务器配置

```env
PORT=3001
```
- **说明**：后端服务运行的端口
- **默认值**：如果未设置，默认为 `3001`
- **必需**：✅ 是

---

### 2. 数据库配置（4项）

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=smart_gym
```

- **DB_HOST**：MySQL 服务器地址
  - 本地开发：`localhost`
  - 远程服务器：IP 地址或域名
  
- **DB_USER**：MySQL 用户名
  - 通常为 `root` 或其他有权限的用户
  
- **DB_PASSWORD**：MySQL 密码
  - 如果密码为空，可以留空：`DB_PASSWORD=`
  
- **DB_NAME**：数据库名称
  - 确保数据库已创建

**必需**：✅ 全部必需（密码可为空）

---

### 3. LLM API 配置（Agent 功能必需）

#### 方案A：使用阿里云百炼（推荐）

```env
DASHSCOPE_API_KEY=sk-0fb0035378804f84ae904b41bf3a4a03
DASHSCOPE_MODEL=qwen-turbo
```

- **DASHSCOPE_API_KEY**：
  - 在 [阿里云百炼控制台](https://dashscope.console.aliyun.com/) 获取
  - 格式：`sk-xxxx`
  - **必需**：✅ 是（Agent 功能需要）
  
- **DASHSCOPE_MODEL**：
  - 可选模型：
    - `qwen-turbo`（默认，快速）
    - `qwen-plus`（更强大）
    - `qwen2.5-32b-instruct`（最强）
  - **必需**：⚪ 否（默认 `qwen-turbo`）

#### 方案B：使用 OpenAI（备用）

```env
OPENAI_API_KEY=sk-xxxx
OPENAI_MODEL=gpt-4o-mini
```

- **OPENAI_API_KEY**：
  - 在 [OpenAI 平台](https://platform.openai.com/) 获取
  - **必需**：⚪ 否（如果已配置 DashScope，可不配置）
  
- **OPENAI_MODEL**：
  - 可选模型：`gpt-4o-mini`（默认）、`gpt-4` 等
  - **必需**：⚪ 否（默认 `gpt-4o-mini`）

**优先级**：系统会优先使用 DashScope，如果不可用则回退到 OpenAI

---

## 🚀 快速配置

### 步骤1：复制示例文件

```bash
cd backend
cp ENV_EXAMPLE.txt .env
```

### 步骤2：编辑 .env 文件

```env
PORT=3001

# MySQL 配置
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=smart_gym

# 阿里云百炼（必需，Agent功能需要）
DASHSCOPE_API_KEY=sk-你的API密钥
DASHSCOPE_MODEL=qwen-turbo

# OpenAI（可选，备用）
# OPENAI_API_KEY=sk-你的API密钥
# OPENAI_MODEL=gpt-4o-mini
```

### 步骤3：验证配置

启动服务后，访问 `/api/plan/status` 检查 Agent 状态：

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
    "dashscopeKey": true,
    "openaiKey": false,
    "hasAgentDependencies": true
  }
}
```

---

## ⚠️ 常见问题

### Q1: 为什么需要 DASHSCOPE_API_KEY？

**A:** Agent 功能需要调用 LLM API 来：
- 分析用户数据
- 生成个性化计划
- 进行多轮对话

如果没有配置，系统会回退到简单的启发式规划器（功能受限）。

### Q2: 可以只配置 OpenAI 吗？

**A:** 可以！如果只配置 `OPENAI_API_KEY`，系统会使用 OpenAI。但建议优先使用 DashScope（更便宜、国内访问更快）。

### Q3: DB_PASSWORD 可以为空吗？

**A:** 可以。如果 MySQL 没有密码，可以设置为：
```env
DB_PASSWORD=
```

### Q4: 如何获取 DASHSCOPE_API_KEY？

**A:** 
1. 访问 [阿里云百炼控制台](https://dashscope.console.aliyun.com/)
2. 注册/登录账号
3. 创建 API Key
4. 复制到 `.env` 文件

### Q5: 配置后还是不工作？

**A:** 检查：
1. `.env` 文件是否在 `backend/` 目录下
2. 变量名是否正确（区分大小写）
3. API Key 是否有效
4. 数据库是否已创建
5. 重启服务：`npm run dev`

---

## 📊 配置项统计

- **必需配置**：6 项
  - 服务器：1 项
  - 数据库：4 项
  - LLM API：1 项（Agent 功能）
  
- **可选配置**：3 项
  - 模型选择：2 项
  - 备用 API：1 项

**总计**：9 项配置（6 必需 + 3 可选）

---

## 🔒 安全提示

1. **不要提交 .env 文件到 Git**
   - `.env` 已在 `.gitignore` 中
   - 使用 `ENV_EXAMPLE.txt` 作为模板

2. **保护 API Key**
   - 不要分享 API Key
   - 定期轮换密钥
   - 使用环境变量而非硬编码

3. **数据库安全**
   - 使用强密码
   - 限制数据库访问权限
   - 生产环境使用专用数据库用户

---

## 📚 相关文档

- [Agent 系统文档](./AGENT_SYSTEM.md)
- [快速启动指南](./QUICK_START_AGENT.md)
- [工具系统说明](./AGENT_TOOLS.md)

