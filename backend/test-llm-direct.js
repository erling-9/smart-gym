/**
 * 直接测试LLM调用
 * 运行: node test-llm-direct.js
 */

require('dotenv').config();

console.log('=== 直接测试LLM调用 ===\n');

// 检查环境变量
console.log('1. 检查环境变量:');
console.log('   DASHSCOPE_API_KEY:', process.env.DASHSCOPE_API_KEY ? `✅ ${process.env.DASHSCOPE_API_KEY.substring(0, 10)}...` : '❌ 未配置');
console.log('   OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? `✅ ${process.env.OPENAI_API_KEY.substring(0, 10)}...` : '❌ 未配置');
console.log('');

// 测试导入
console.log('2. 测试模块导入:');
let ChatAlibabaTongyi = null;
let ChatOpenAI = null;
let ChatPromptTemplate = null;
let z = null;

try {
  ({ ChatAlibabaTongyi } = require('@langchain/community/chat_models/alibaba_tongyi'));
  console.log('   ChatAlibabaTongyi: ✅');
} catch (e) {
  console.log('   ChatAlibabaTongyi: ❌', e.message);
}

try {
  ({ ChatOpenAI } = require('@langchain/openai'));
  console.log('   ChatOpenAI: ✅');
} catch (e) {
  console.log('   ChatOpenAI: ❌', e.message);
}

try {
  ({ ChatPromptTemplate } = require('@langchain/core/prompts'));
  console.log('   ChatPromptTemplate: ✅');
} catch (e) {
  console.log('   ChatPromptTemplate: ❌', e.message);
}

try {
  ({ z } = require('zod'));
  console.log('   zod: ✅');
} catch (e) {
  console.log('   zod: ❌', e.message);
}
console.log('');

// 测试LLM初始化
console.log('3. 测试LLM初始化:');
let baseModel = null;

if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
  try {
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || 'qwen-turbo',
      temperature: 0.3
    });
    console.log('   ✅ DashScope模型初始化成功');
  } catch (e) {
    console.log('   ❌ DashScope模型初始化失败:', e.message);
  }
} else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
  try {
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3
    });
    console.log('   ✅ OpenAI模型初始化成功');
  } catch (e) {
    console.log('   ❌ OpenAI模型初始化失败:', e.message);
  }
} else {
  console.log('   ❌ 没有可用的LLM配置');
}

if (!baseModel) {
  console.log('\n❌ 无法初始化LLM模型，测试终止');
  process.exit(1);
}

// 测试简单调用
console.log('\n4. 测试LLM调用:');
if (ChatPromptTemplate && baseModel) {
  try {
    const prompt = ChatPromptTemplate.fromMessages([
      ['system', '你是一个助手，用中文回答。'],
      ['human', '请用一句话回答：1+1等于几？']
    ]);
    
    const chain = prompt.pipe(baseModel);
    console.log('   正在调用LLM...');
    const result = await chain.invoke({});
    const text = result.content || result.text || String(result);
    console.log('   ✅ LLM调用成功！');
    console.log('   响应:', text.substring(0, 100));
  } catch (e) {
    console.log('   ❌ LLM调用失败:', e.message);
    console.log('   错误详情:', e.stack);
  }
} else {
  console.log('   ❌ ChatPromptTemplate或baseModel不可用');
}

console.log('\n=== 测试完成 ===');

