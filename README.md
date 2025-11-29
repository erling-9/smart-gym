Smart Gym

基于 Node.js + MySQL + Vue3 + LangChain 的健身追踪与智能日程规划应用。

🤖 **AI Agent 智能规划系统** - 使用 AI Agent 自主查询数据、分析模式、生成个性化健身计划。

目录结构
- backend/ Express 后端（MySQL、CRUD、热量汇总、LangChain 规划接口）
- database/ MySQL 初始化脚本
- frontend/ Vue3 前端（仪表盘、记录表单、智能规划页面）

快速开始
1) 数据库：创建 MySQL 数据库并执行 database/init.sql
2) 后端：
   - cd backend && npm i
   - cp .env.example .env 并按需修改
   - npm run dev
3) 前端：
   - cd frontend && npm i
   - npm run dev

后端环境变量（.env）
- PORT=3001
- DB_HOST=localhost
- DB_USER=root
- DB_PASSWORD=
- DB_NAME=smart_gym
- DASHSCOPE_API_KEY=（推荐，阿里云百炼/通义千问 API Key）
- DASHSCOPE_MODEL=qwen-turbo（可选，默认 qwen-turbo，可设 qwen-plus 等）
- OPENAI_API_KEY=（可选，作为回退）
- OPENAI_MODEL=gpt-4o-mini（可选）

你可以参考 backend/ENV_EXAMPLE.txt 创建 .env：
1) 复制 backend/ENV_EXAMPLE.txt 为 backend/.env
2) 填写 DASHSCOPE_API_KEY（或 OPENAI_API_KEY）与数据库配置
3) 重启后端服务

## 📚 使用指南

- **[Agent 使用指南](./AGENT_USER_GUIDE.md)** - 详细的使用教程
- **[Agent 特性说明](./AGENT_FEATURES.md)** - Agent 功能展示
- **[Agent 工具系统](./backend/AGENT_TOOLS.md)** - 可用工具列表
- **[问题诊断](./backend/AGENT_TROUBLESHOOTING.md)** - 常见问题解决

