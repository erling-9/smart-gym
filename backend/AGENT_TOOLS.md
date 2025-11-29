# Agent 工具系统说明

## 当前可用的工具

Agent 现在可以调用以下 **7 个工具**：

### 1. 📊 query_workouts - 查询运动记录
**功能**：查询用户的运动记录，支持按时间范围和活动类型筛选

**参数**：
- `userId` (必需): 用户ID
- `from` (可选): 开始日期 YYYY-MM-DD
- `to` (可选): 结束日期 YYYY-MM-DD
- `activityType` (可选): 活动类型筛选
- `limit` (可选): 返回记录数量，默认200

**返回**：运动记录列表，包括活动类型、时长、距离、消耗热量等

**示例**：
```javascript
Agent调用: query_workouts({ userId: 1, from: "2024-01-01", to: "2024-01-07 })
```

---

### 2. 🍎 query_nutrition - 查询饮食记录
**功能**：查询用户的饮食记录，支持按时间范围筛选

**参数**：
- `userId` (必需): 用户ID
- `from` (可选): 开始日期 YYYY-MM-DD
- `to` (可选): 结束日期 YYYY-MM-DD
- `limit` (可选): 返回记录数量，默认200

**返回**：饮食记录列表，包括食物名称、热量、蛋白质、碳水、脂肪等

**示例**：
```javascript
Agent调用: query_nutrition({ userId: 1, from: "2024-01-01" })
```

---

### 3. 🔢 calculate_calories - 计算热量统计
**功能**：根据运动记录和饮食记录计算热量统计

**参数**：
- `workouts` (必需): 运动记录数组
- `intakes` (必需): 饮食记录数组

**返回**：总消耗、总摄入、净热量及统计摘要

**示例**：
```javascript
Agent调用: calculate_calories({ 
  workouts: [...], 
  intakes: [...] 
})
```

---

### 4. 📅 normalize_date_range - 规范化日期范围
**功能**：规范化日期范围，确保开始日期早于结束日期，并限制最大范围

**参数**：
- `startDate` (必需): 开始日期 YYYY-MM-DD
- `endDate` (必需): 结束日期 YYYY-MM-DD
- `maxDays` (可选): 最大天数限制，默认30天

**返回**：规范化后的日期范围和天数

**示例**：
```javascript
Agent调用: normalize_date_range({ 
  startDate: "2024-01-07", 
  endDate: "2024-01-01" 
})
// 会自动交换为正确的顺序
```

---

### 5. 📈 analyze_workout_pattern - 分析运动模式
**功能**：分析用户的运动模式，包括最常做的运动类型、平均时长、运动频率等

**参数**：
- `workouts` (必需): 运动记录数组

**返回**：运动模式分析结果，包括：
- 总运动次数
- 最常做的运动类型
- 活动类型分布
- 平均时长
- 平均消耗热量

**示例**：
```javascript
Agent调用: analyze_workout_pattern({ workouts: [...] })
```

---

### 6. 🥗 analyze_nutrition_pattern - 分析营养模式
**功能**：分析用户的营养摄入模式，包括平均热量、蛋白质、碳水、脂肪摄入等

**参数**：
- `intakes` (必需): 饮食记录数组

**返回**：营养模式分析结果，包括：
- 总记录数
- 平均热量、蛋白质、碳水、脂肪
- 总摄入量统计

**示例**：
```javascript
Agent调用: analyze_nutrition_pattern({ intakes: [...] })
```

---

### 7. 📆 generate_calendar - 生成日历文件 ⭐ 新增
**功能**：根据健身计划生成iCal格式的日历文件，将计划中的训练和饮食安排转换为日历事件

**参数**：
- `plan` (必需): 健身计划对象，包含：
  - `period`: 时间范围
  - `days`: 每日计划数组（包含训练和饮食安排）

**返回**：
- `icalContent`: iCal格式的日历内容
- `filename`: 建议的文件名
- `eventCount`: 生成的事件数量

**示例**：
```javascript
Agent调用: generate_calendar({ 
  plan: {
    period: { startDate: "2024-01-01", endDate: "2024-01-07" },
    days: [
      {
        date: "2024-01-01",
        workouts: [{ time: "07:00", item: "跑步30分钟" }],
        nutrition: [{ time: "08:00", item: "高蛋白早餐" }]
      }
    ]
  }
})
```

**使用场景**：
- 用户说："帮我把计划添加到日历"
- Agent会自动调用此工具生成iCal文件
- 用户可以下载并导入到Google Calendar、Outlook等

---

## 工具调用流程

当Agent需要生成计划时，典型的调用流程：

1. **查询数据**
   ```
   query_workouts → 获取运动记录
   query_nutrition → 获取饮食记录
   ```

2. **分析数据**
   ```
   analyze_workout_pattern → 分析运动习惯
   analyze_nutrition_pattern → 分析营养习惯
   calculate_calories → 计算热量平衡
   ```

3. **规范化输入**
   ```
   normalize_date_range → 确保日期范围正确
   ```

4. **生成计划**（LLM推理）

5. **可选：生成日历**
   ```
   generate_calendar → 如果用户需要日历文件
   ```

## 如何添加新工具

### 步骤1：在 `agentTools.js` 中创建工具

```javascript
const myNewTool = new DynamicStructuredTool({
  name: 'my_tool_name',
  description: '工具的描述，Agent会根据这个描述决定是否使用此工具',
  schema: z.object({
    // 定义参数
    param1: z.string().describe('参数1的描述'),
    param2: z.number().optional().describe('参数2的描述')
  }),
  func: async ({ param1, param2 }) => {
    // 实现工具逻辑
    try {
      // 执行操作
      const result = await doSomething(param1, param2);
      return JSON.stringify({
        success: true,
        data: result
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});
```

### 步骤2：添加到工具列表

```javascript
function getAgentTools() {
  return [
    // ... 现有工具
    myNewTool  // 添加新工具
  ];
}
```

### 步骤3：更新Agent提示词（可选）

在 `agentPlanner.js` 中更新系统提示词，告诉Agent新工具的用途。

### 步骤4：导出工具（可选）

```javascript
module.exports = {
  getAgentTools,
  // ... 其他工具
  myNewTool
};
```

## 工具设计原则

1. **清晰的描述**：工具描述要准确，帮助Agent理解何时使用
2. **结构化输入**：使用Zod schema定义清晰的参数
3. **错误处理**：始终返回JSON格式，包含success字段
4. **返回格式**：使用JSON.stringify确保返回字符串格式
5. **参数验证**：在func中验证参数，处理边界情况

## 常见问题

### Q: Agent为什么不调用我的工具？
**A:** 检查：
1. 工具描述是否清晰
2. 工具是否已添加到getAgentTools()列表
3. Agent提示词中是否提到了这个工具
4. 工具的参数schema是否正确

### Q: 如何调试工具调用？
**A:** 
1. 设置 `NODE_ENV=development` 查看详细日志
2. 在工具func中添加console.log
3. 检查Agent返回的intermediateSteps

### Q: 工具可以调用外部API吗？
**A:** 可以！工具可以：
- 调用数据库
- 调用外部API
- 执行计算
- 生成文件
- 任何Node.js能做的事情

## 未来可添加的工具建议

- 🌤️ **查询天气**：根据天气调整运动计划
- 🎥 **推荐视频**：根据运动类型推荐训练视频
- 🍽️ **查询营养数据库**：查询食物的营养成分
- 📊 **生成图表**：生成数据可视化图表
- 🔔 **发送提醒**：发送计划提醒通知
- 🗺️ **查找健身房**：根据位置查找附近的健身房

---

**提示**：工具是Agent的"手和脚"，让Agent能够主动获取数据、执行操作，而不仅仅是生成文本！

