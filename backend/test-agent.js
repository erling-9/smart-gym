/**
 * 测试Agent是否可用
 * 运行: node test-agent.js
 */

require('dotenv').config();

console.log('=== Agent 可用性测试 ===\n');

// 1. 检查环境变量
console.log('1. 检查环境变量:');
console.log('   DASHSCOPE_API_KEY:', process.env.DASHSCOPE_API_KEY ? '✅ 已配置' : '❌ 未配置');
console.log('   OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? '✅ 已配置' : '❌ 未配置');
console.log('');

// 2. 检查依赖
console.log('2. 检查依赖:');
try {
  const langchain = require('langchain');
  console.log('   langchain:', '✅ 已安装');
} catch (e) {
  console.log('   langchain:', '❌ 未安装');
}

try {
  const { ChatOpenAI } = require('@langchain/openai');
  console.log('   @langchain/openai:', '✅ 已安装');
} catch (e) {
  console.log('   @langchain/openai:', '❌ 未安装');
}

try {
  const { ChatAlibabaTongyi } = require('@langchain/community/chat_models/alibaba_tongyi');
  console.log('   @langchain/community:', '✅ 已安装');
} catch (e) {
  console.log('   @langchain/community:', '❌ 未安装');
}
console.log('');

// 3. 检查Agent相关函数
console.log('3. 检查Agent函数:');
let createReactAgent = null;
let AgentExecutor = null;

try {
  const langchainAgents = require('langchain/agents');
  createReactAgent = langchainAgents.createReactAgent;
  AgentExecutor = langchainAgents.AgentExecutor;
  console.log('   createReactAgent:', createReactAgent ? '✅ 可用' : '❌ 不可用');
  console.log('   AgentExecutor:', AgentExecutor ? '✅ 可用' : '❌ 不可用');
} catch (e) {
  console.log('   langchain/agents:', '❌ 导入失败:', e.message);
}

if (!createReactAgent) {
  try {
    const coreAgents = require('@langchain/core/agents');
    createReactAgent = coreAgents.createReactAgent;
    AgentExecutor = coreAgents.AgentExecutor;
    console.log('   @langchain/core/agents:', '✅ 可用');
  } catch (e) {
    console.log('   @langchain/core/agents:', '❌ 导入失败:', e.message);
  }
}
console.log('');

// 4. 检查LLM模型
console.log('4. 检查LLM模型:');
try {
  if (process.env.DASHSCOPE_API_KEY) {
    const { ChatAlibabaTongyi } = require('@langchain/community/chat_models/alibaba_tongyi');
    console.log('   ChatAlibabaTongyi:', '✅ 可用');
  } else {
    console.log('   ChatAlibabaTongyi:', '⚠️  需要DASHSCOPE_API_KEY');
  }
} catch (e) {
  console.log('   ChatAlibabaTongyi:', '❌ 不可用:', e.message);
}

try {
  if (process.env.OPENAI_API_KEY) {
    const { ChatOpenAI } = require('@langchain/openai');
    console.log('   ChatOpenAI:', '✅ 可用');
  } else {
    console.log('   ChatOpenAI:', '⚠️  需要OPENAI_API_KEY');
  }
} catch (e) {
  console.log('   ChatOpenAI:', '❌ 不可用:', e.message);
}
console.log('');

// 5. 总结
console.log('=== 测试总结 ===');
if (createReactAgent && AgentExecutor && (process.env.DASHSCOPE_API_KEY || process.env.OPENAI_API_KEY)) {
  console.log('✅ Agent应该可以正常工作');
} else {
  console.log('❌ Agent可能无法工作，原因:');
  if (!createReactAgent) console.log('   - createReactAgent不可用');
  if (!AgentExecutor) console.log('   - AgentExecutor不可用');
  if (!process.env.DASHSCOPE_API_KEY && !process.env.OPENAI_API_KEY) {
    console.log('   - 缺少LLM API Key');
  }
}

