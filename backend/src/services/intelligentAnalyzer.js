/**
 * 智能分析服务
 * 使用LLM解析自然语言描述，智能分析食物营养成分和运动消耗
 */

require('dotenv').config();

let ChatOpenAI;
let ChatAlibabaTongyi;
let ChatPromptTemplate;
let z;

try {
  ({ ChatOpenAI } = require('@langchain/openai'));
} catch (_) {
  ChatOpenAI = null;
}

try {
  ({ ChatAlibabaTongyi } = require('@langchain/community/chat_models/alibaba_tongyi'));
} catch (_) {
  ChatAlibabaTongyi = null;
}

try {
  ({ ChatPromptTemplate } = require('@langchain/core/prompts'));
} catch (_) {
  ChatPromptTemplate = null;
}

try {
  ({ z } = require('zod'));
} catch (_) {
  z = null;
}

/**
 * 智能分析食物描述，提取营养成分
 * @param {string} description - 食物描述，如"一碗米饭，200g鸡胸肉，一个苹果"
 * @param {number} userId - 用户ID（可选，用于个性化）
 * @returns {Promise<Array>} 食物列表，包含营养成分
 */
async function analyzeFoodDescription(description, userId = null) {
  if (!description || !description.trim()) {
    throw new Error('食物描述不能为空');
  }

  // 初始化LLM
  let baseModel = null;
  
  if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
    if (!process.env.ALIBABA_API_KEY) process.env.ALIBABA_API_KEY = process.env.DASHSCOPE_API_KEY;
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || 'qwen-turbo',
      temperature: 0.1 // 降低温度，提高准确性
    });
  } else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.1
    });
  } else {
    throw new Error('LLM未配置，无法进行智能分析');
  }

  if (!ChatPromptTemplate || !z) {
    throw new Error('缺少必要的依赖');
  }

  // 定义输出schema
  const foodSchema = z.object({
    foods: z.array(z.object({
      foodName: z.string().describe('食物名称'),
      quantity: z.string().optional().describe('数量/重量，如：200g、一碗、一个'),
      calories: z.number().describe('热量（kcal）'),
      proteinG: z.number().describe('蛋白质（g）'),
      carbsG: z.number().describe('碳水化合物（g）'),
      fatG: z.number().describe('脂肪（g）'),
      notes: z.string().optional().describe('备注或说明')
    })).min(1).describe('识别出的食物列表')
  });

  // 构建提示词
  const prompt = ChatPromptTemplate.fromMessages([
    ['system', `你是一名专业的营养师和食品分析专家。你的任务是根据用户的自然语言描述，识别食物并计算营养成分。

请仔细分析用户的描述，识别出所有食物，并根据食物的种类、数量/重量，准确计算每种食物的营养成分。

计算规则：
1. 根据食物名称识别食物类型
2. 根据数量描述（如：200g、一碗、一个、半斤等）计算实际重量
3. 参考常见食物的营养成分数据，计算热量、蛋白质、碳水、脂肪
4. 如果描述中没有明确数量，使用常见份量估算

输出格式必须是有效的JSON，包含所有识别出的食物及其营养成分。`],
    ['human', `请分析以下食物描述，识别所有食物并计算营养成分：

"${description}"

请输出JSON格式，包含每种食物的名称、数量、热量、蛋白质、碳水、脂肪。`]
  ]);

  try {
    // 尝试使用结构化输出
    const structuredModel = baseModel.withStructuredOutput(foodSchema);
    const chain = prompt.pipe(structuredModel);
    const result = await chain.invoke({});
    
    console.log('[analyzer] Food analysis result (structured):', result);
    return result.foods || [];
  } catch (error) {
    console.warn('[analyzer] Structured output not available, using raw output:', error.message);
    
    // Fallback: 使用原始输出，要求明确JSON格式
    const fallbackPrompt = ChatPromptTemplate.fromMessages([
      ['system', `你是一名专业的营养师和食品分析专家。你的任务是根据用户的自然语言描述，识别食物并计算营养成分。

请仔细分析用户的描述，识别出所有食物，并根据食物的种类、数量/重量，准确计算每种食物的营养成分。

计算规则：
1. 根据食物名称识别食物类型
2. 根据数量描述（如：200g、一碗、一个、半斤等）计算实际重量
3. 参考常见食物的营养成分数据，计算热量、蛋白质、碳水、脂肪
4. 如果描述中没有明确数量，使用常见份量估算

**重要：你必须只输出有效的JSON格式，不要包含任何其他文字说明。JSON格式如下：**
{{
  "foods": [
    {{
      "foodName": "食物名称",
      "quantity": "数量/重量",
      "calories": 热量（数字）,
      "proteinG": 蛋白质（数字）,
      "carbsG": 碳水（数字）,
      "fatG": 脂肪（数字）,
      "notes": "备注（可选）"
    }}
  ]
}}`],
      ['human', `请分析以下食物描述，识别所有食物并计算营养成分：

"${description}"

**只输出JSON，不要其他文字：**`]
    ]);
    
    const chain = fallbackPrompt.pipe(baseModel);
    const result = await chain.invoke({});
    const text = result.content || result.text || String(result);
    
    console.log('[analyzer] Raw LLM output:', text);
    
    try {
      // 尝试多种方式提取JSON
      let jsonText = text.trim();
      
      // 移除可能的markdown代码块标记
      jsonText = jsonText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
      
      // 尝试找到JSON对象
      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonText = jsonMatch[0];
      }
      
      const parsed = JSON.parse(jsonText);
      console.log('[analyzer] Parsed JSON:', parsed);
      
      if (parsed.foods && Array.isArray(parsed.foods) && parsed.foods.length > 0) {
        return parsed.foods;
      } else if (Array.isArray(parsed) && parsed.length > 0) {
        // 如果直接返回数组
        return parsed;
      } else {
        console.warn('[analyzer] No foods found in parsed result:', parsed);
        return [];
      }
    } catch (parseError) {
      console.error('[analyzer] Failed to parse output:', parseError);
      console.error('[analyzer] Raw text was:', text);
      throw new Error(`无法解析LLM输出: ${parseError.message}`);
    }
  }
}

/**
 * 智能分析运动描述，计算消耗
 * @param {string} description - 运动描述，如"跑步30分钟，然后做了20分钟力量训练"
 * @param {number} userId - 用户ID（可选，用于个性化）
 * @returns {Promise<Array>} 运动列表，包含消耗信息
 */
async function analyzeWorkoutDescription(description, userId = null) {
  if (!description || !description.trim()) {
    throw new Error('运动描述不能为空');
  }

  // 初始化LLM
  let baseModel = null;
  
  if (ChatAlibabaTongyi && process.env.DASHSCOPE_API_KEY) {
    if (!process.env.ALIBABA_API_KEY) process.env.ALIBABA_API_KEY = process.env.DASHSCOPE_API_KEY;
    baseModel = new ChatAlibabaTongyi({
      apiKey: process.env.DASHSCOPE_API_KEY,
      model: process.env.DASHSCOPE_MODEL || 'qwen-turbo',
      temperature: 0.1
    });
  } else if (ChatOpenAI && process.env.OPENAI_API_KEY) {
    baseModel = new ChatOpenAI({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.1
    });
  } else {
    throw new Error('LLM未配置，无法进行智能分析');
  }

  if (!ChatPromptTemplate || !z) {
    throw new Error('缺少必要的依赖');
  }

  // 定义输出schema
  const workoutSchema = z.object({
    workouts: z.array(z.object({
      activityType: z.string().describe('运动类型，如：跑步、力量训练、游泳等'),
      durationMin: z.number().describe('时长（分钟）'),
      distanceKm: z.number().optional().describe('距离（公里），如果有的话'),
      caloriesBurned: z.number().describe('消耗热量（kcal），根据运动类型、时长、强度计算'),
      intensity: z.string().optional().describe('强度：低、中、高'),
      notes: z.string().optional().describe('备注或说明')
    })).min(1).describe('识别出的运动列表')
  });

  // 构建提示词
  const prompt = ChatPromptTemplate.fromMessages([
    ['system', `你是一名专业的运动教练和运动生理学专家。你的任务是根据用户的自然语言描述，识别运动并计算热量消耗。

请仔细分析用户的描述，识别出所有运动，并根据运动类型、时长、强度，准确计算每种运动的热量消耗。

计算规则：
1. 根据描述识别运动类型（跑步、力量训练、游泳、骑行等）
2. 提取运动时长（分钟）
3. 如果有距离信息，提取距离（公里）
4. 根据运动类型、时长、强度，参考标准MET值计算热量消耗
5. 假设用户体重70kg（标准参考），计算消耗：消耗(kcal) = MET × 体重(kg) × 时长(小时)

常见运动MET值参考：
- 慢跑（6km/h）：6 MET
- 快跑（10km/h）：10 MET
- 力量训练：6 MET
- 游泳（中等强度）：8 MET
- 骑行（中等强度）：8 MET
- 快走：4 MET
- 瑜伽：3 MET

输出格式必须是有效的JSON，包含所有识别出的运动及其消耗信息。`],
    ['human', `请分析以下运动描述，识别所有运动并计算热量消耗：

"${description}"

请输出JSON格式，包含每种运动的类型、时长、距离（如果有）、消耗热量。`]
  ]);

  try {
    // 尝试使用结构化输出
    const structuredModel = baseModel.withStructuredOutput(workoutSchema);
    const chain = prompt.pipe(structuredModel);
    const result = await chain.invoke({});
    
    console.log('[analyzer] Workout analysis result (structured):', result);
    return result.workouts || [];
  } catch (error) {
    console.warn('[analyzer] Structured output not available, using raw output:', error.message);
    
    // Fallback: 使用原始输出，要求明确JSON格式
    const fallbackPrompt = ChatPromptTemplate.fromMessages([
      ['system', `你是一名专业的运动教练和运动生理学专家。你的任务是根据用户的自然语言描述，识别运动并计算热量消耗。

请仔细分析用户的描述，识别出所有运动，并根据运动类型、时长、强度，准确计算每种运动的热量消耗。

计算规则：
1. 根据描述识别运动类型（跑步、力量训练、游泳、骑行等）
2. 提取运动时长（分钟）
3. 如果有距离信息，提取距离（公里）
4. 根据运动类型、时长、强度，参考标准MET值计算热量消耗
5. 假设用户体重70kg（标准参考），计算消耗：消耗(kcal) = MET × 体重(kg) × 时长(小时)

常见运动MET值参考：
- 慢跑（6km/h）：6 MET
- 快跑（10km/h）：10 MET
- 力量训练：6 MET
- 游泳（中等强度）：8 MET
- 骑行（中等强度）：8 MET
- 快走：4 MET
- 瑜伽：3 MET
- 足球：7 MET
- 徒步：5 MET

**重要：你必须只输出有效的JSON格式，不要包含任何其他文字说明。JSON格式如下：**
{{
  "workouts": [
    {{
      "activityType": "运动类型",
      "durationMin": 时长（数字）,
      "distanceKm": 距离（数字，可选）,
      "caloriesBurned": 消耗热量（数字）,
      "intensity": "低/中/高",
      "notes": "备注（可选）"
    }}
  ]
}}`],
      ['human', `请分析以下运动描述，识别所有运动并计算热量消耗：

"${description}"

**只输出JSON，不要其他文字：**`]
    ]);
    
    const chain = fallbackPrompt.pipe(baseModel);
    const result = await chain.invoke({});
    const text = result.content || result.text || String(result);
    
    console.log('[analyzer] Raw LLM output:', text);
    
    try {
      // 尝试多种方式提取JSON
      let jsonText = text.trim();
      
      // 移除可能的markdown代码块标记
      jsonText = jsonText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
      
      // 尝试找到JSON对象
      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonText = jsonMatch[0];
      }
      
      const parsed = JSON.parse(jsonText);
      console.log('[analyzer] Parsed JSON:', parsed);
      
      if (parsed.workouts && Array.isArray(parsed.workouts) && parsed.workouts.length > 0) {
        return parsed.workouts;
      } else if (Array.isArray(parsed) && parsed.length > 0) {
        // 如果直接返回数组
        return parsed;
      } else {
        console.warn('[analyzer] No workouts found in parsed result:', parsed);
        return [];
      }
    } catch (parseError) {
      console.error('[analyzer] Failed to parse output:', parseError);
      console.error('[analyzer] Raw text was:', text);
      throw new Error(`无法解析LLM输出: ${parseError.message}`);
    }
  }
}

module.exports = {
  analyzeFoodDescription,
  analyzeWorkoutDescription
};

