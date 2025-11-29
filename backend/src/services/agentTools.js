const { DynamicStructuredTool } = require('@langchain/core/tools');
const { z } = require('zod');
const { pool } = require('../config/database');

/**
 * Agent工具系统
 * 为Agent提供数据库查询、计算等能力
 */

/**
 * 查询用户运动记录工具
 */
const queryWorkoutsTool = new DynamicStructuredTool({
  name: 'query_workouts',
  description: '查询用户的运动记录。可以按时间范围、活动类型筛选。返回运动记录列表，包括活动类型、时长、距离、消耗热量等信息。',
  schema: z.object({
    userId: z.number().describe('用户ID'),
    from: z.string().optional().describe('开始日期，格式：YYYY-MM-DD'),
    to: z.string().optional().describe('结束日期，格式：YYYY-MM-DD'),
    activityType: z.string().optional().describe('活动类型筛选，如：跑步、力量训练、骑行等'),
    limit: z.number().optional().default(200).describe('返回记录数量限制，默认200')
  }),
  func: async ({ userId, from, to, activityType, limit = 200 }) => {
    try {
      const conditions = ['user_id = ?'];
      const params = [userId];
      
      if (from) {
        conditions.push('start_time >= ?');
        params.push(from);
      }
      if (to) {
        conditions.push('start_time <= ?');
        params.push(to);
      }
      if (activityType) {
        conditions.push('activity_type = ?');
        params.push(activityType);
      }
      
      const sql = `SELECT id, activity_type, duration_min, distance_km, calories_burned, start_time, notes
                   FROM workouts 
                   WHERE ${conditions.join(' AND ')}
                   ORDER BY start_time DESC
                   LIMIT ?`;
      params.push(limit);
      
      const [rows] = await pool.execute(sql, params);
      return JSON.stringify({
        success: true,
        count: rows.length,
        workouts: rows
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 查询用户饮食记录工具
 */
const queryNutritionTool = new DynamicStructuredTool({
  name: 'query_nutrition',
  description: '查询用户的饮食记录。可以按时间范围筛选。返回饮食记录列表，包括食物名称、热量、蛋白质、碳水、脂肪等信息。',
  schema: z.object({
    userId: z.number().describe('用户ID'),
    from: z.string().optional().describe('开始日期，格式：YYYY-MM-DD'),
    to: z.string().optional().describe('结束日期，格式：YYYY-MM-DD'),
    limit: z.number().optional().default(200).describe('返回记录数量限制，默认200')
  }),
  func: async ({ userId, from, to, limit = 200 }) => {
    try {
      const conditions = ['user_id = ?'];
      const params = [userId];
      
      if (from) {
        conditions.push('taken_at >= ?');
        params.push(from);
      }
      if (to) {
        conditions.push('taken_at <= ?');
        params.push(to);
      }
      
      const sql = `SELECT id, food_name, calories, protein_g, carbs_g, fat_g, quantity, taken_at, notes
                   FROM nutrition_intakes 
                   WHERE ${conditions.join(' AND ')}
                   ORDER BY taken_at DESC
                   LIMIT ?`;
      params.push(limit);
      
      const [rows] = await pool.execute(sql, params);
      return JSON.stringify({
        success: true,
        count: rows.length,
        intakes: rows
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 计算热量统计工具
 */
const calculateCaloriesTool = new DynamicStructuredTool({
  name: 'calculate_calories',
  description: '计算用户的热量统计。根据运动记录和饮食记录，计算总消耗、总摄入和净热量。',
  schema: z.object({
    workouts: z.array(z.object({
      calories_burned: z.number().optional()
    })).describe('运动记录数组'),
    intakes: z.array(z.object({
      calories: z.number().optional()
    })).describe('饮食记录数组')
  }),
  func: async ({ workouts, intakes }) => {
    try {
      const totalBurned = (workouts || []).reduce((sum, w) => {
        return sum + (Number(w.calories_burned) || 0);
      }, 0);
      
      const totalIntake = (intakes || []).reduce((sum, i) => {
        return sum + (Number(i.calories) || 0);
      }, 0);
      
      const net = totalIntake - totalBurned;
      
      return JSON.stringify({
        success: true,
        totalBurned,
        totalIntake,
        net,
        summary: `总摄入：${totalIntake} kcal，总消耗：${totalBurned} kcal，净热量：${net} kcal${net > 0 ? '（盈余）' : net < 0 ? '（赤字）' : '（平衡）'}`
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 格式化日期范围工具
 */
const normalizeDateRangeTool = new DynamicStructuredTool({
  name: 'normalize_date_range',
  description: '规范化日期范围，确保开始日期早于结束日期，并限制最大范围为30天。',
  schema: z.object({
    startDate: z.string().describe('开始日期，格式：YYYY-MM-DD'),
    endDate: z.string().describe('结束日期，格式：YYYY-MM-DD'),
    maxDays: z.number().optional().default(30).describe('最大天数限制，默认30天')
  }),
  func: async ({ startDate, endDate, maxDays = 30 }) => {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return JSON.stringify({
          success: false,
          error: '无效的日期格式'
        });
      }
      
      // 确保开始日期早于结束日期
      let normalizedStart = start;
      let normalizedEnd = end;
      if (end < start) {
        normalizedStart = end;
        normalizedEnd = start;
      }
      
      // 限制最大天数
      const msPerDay = 24 * 60 * 60 * 1000;
      const daysDiff = (normalizedEnd - normalizedStart) / msPerDay;
      if (daysDiff > maxDays) {
        normalizedEnd = new Date(normalizedStart.getTime() + maxDays * msPerDay);
      }
      
      return JSON.stringify({
        success: true,
        startDate: normalizedStart.toISOString().slice(0, 10),
        endDate: normalizedEnd.toISOString().slice(0, 10),
        days: Math.ceil((normalizedEnd - normalizedStart) / msPerDay)
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 分析运动模式工具
 */
const analyzeWorkoutPatternTool = new DynamicStructuredTool({
  name: 'analyze_workout_pattern',
  description: '分析用户的运动模式，包括最常做的运动类型、平均时长、运动频率等。',
  schema: z.object({
    workouts: z.array(z.object({
      activity_type: z.string().optional(),
      duration_min: z.number().optional(),
      calories_burned: z.number().optional(),
      start_time: z.string().optional()
    })).describe('运动记录数组')
  }),
  func: async ({ workouts }) => {
    try {
      if (!workouts || workouts.length === 0) {
        return JSON.stringify({
          success: true,
          message: '暂无运动记录',
          patterns: {}
        });
      }
      
      // 统计活动类型
      const activityCounts = {};
      let totalDuration = 0;
      let totalCalories = 0;
      const validWorkouts = workouts.filter(w => w.activity_type);
      
      validWorkouts.forEach(w => {
        activityCounts[w.activity_type] = (activityCounts[w.activity_type] || 0) + 1;
        totalDuration += Number(w.duration_min) || 0;
        totalCalories += Number(w.calories_burned) || 0;
      });
      
      const mostCommonActivity = Object.entries(activityCounts)
        .sort((a, b) => b[1] - a[1])[0]?.[0] || '无';
      
      return JSON.stringify({
        success: true,
        patterns: {
          totalWorkouts: validWorkouts.length,
          mostCommonActivity,
          activityDistribution: activityCounts,
          averageDuration: validWorkouts.length > 0 ? Math.round(totalDuration / validWorkouts.length) : 0,
          averageCalories: validWorkouts.length > 0 ? Math.round(totalCalories / validWorkouts.length) : 0
        }
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 分析营养模式工具
 */
const analyzeNutritionPatternTool = new DynamicStructuredTool({
  name: 'analyze_nutrition_pattern',
  description: '分析用户的营养摄入模式，包括平均热量、蛋白质、碳水、脂肪摄入等。',
  schema: z.object({
    intakes: z.array(z.object({
      calories: z.number().optional(),
      protein_g: z.number().optional(),
      carbs_g: z.number().optional(),
      fat_g: z.number().optional()
    })).describe('饮食记录数组')
  }),
  func: async ({ intakes }) => {
    try {
      if (!intakes || intakes.length === 0) {
        return JSON.stringify({
          success: true,
          message: '暂无饮食记录',
          patterns: {}
        });
      }
      
      let totalCalories = 0;
      let totalProtein = 0;
      let totalCarbs = 0;
      let totalFat = 0;
      
      intakes.forEach(i => {
        totalCalories += Number(i.calories) || 0;
        totalProtein += Number(i.protein_g) || 0;
        totalCarbs += Number(i.carbs_g) || 0;
        totalFat += Number(i.fat_g) || 0;
      });
      
      const count = intakes.length;
      
      return JSON.stringify({
        success: true,
        patterns: {
          totalRecords: count,
          averageCalories: Math.round(totalCalories / count),
          averageProtein: Math.round(totalProtein / count),
          averageCarbs: Math.round(totalCarbs / count),
          averageFat: Math.round(totalFat / count),
          totalCalories,
          totalProtein,
          totalCarbs,
          totalFat
        }
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 生成日历文件工具（iCal格式）
 */
const generateCalendarTool = new DynamicStructuredTool({
  name: 'generate_calendar',
  description: '根据健身计划生成iCal格式的日历文件。可以将计划中的训练和饮食安排转换为日历事件，方便用户导入到日历应用中。',
  schema: z.object({
    plan: z.object({
      period: z.object({
        startDate: z.string(),
        endDate: z.string()
      }),
      days: z.array(z.object({
        date: z.string(),
        goals: z.array(z.string()).optional(),
        workouts: z.array(z.object({
          time: z.string(),
          item: z.string()
        })).optional(),
        nutrition: z.array(z.object({
          time: z.string(),
          item: z.string()
        })).optional(),
        tips: z.array(z.string()).optional()
      }))
    }).describe('健身计划对象')
  }),
  func: async ({ plan }) => {
    try {
      const lines = [];
      lines.push('BEGIN:VCALENDAR');
      lines.push('VERSION:2.0');
      lines.push('PRODID:-//Smart Gym//Planner//CN');
      lines.push('CALSCALE:GREGORIAN');
      lines.push('METHOD:PUBLISH');
      
      const toDateTime = (dateStr, timeStr, addMinutes = 60) => {
        const [y, m, d] = (dateStr || '').split('-').map(s => Number(s));
        const [hh, mm] = (timeStr || '08:00').split(':').map(s => Number(s));
        const start = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 8, mm || 0, 0));
        const end = new Date(start.getTime() + addMinutes * 60 * 1000);
        const fmt = (n) => String(n).padStart(2, '0');
        const stamp = (dt) => 
          `${dt.getUTCFullYear()}${fmt(dt.getUTCMonth() + 1)}${fmt(dt.getUTCDate())}T${fmt(dt.getUTCHours())}${fmt(dt.getUTCMinutes())}${fmt(dt.getUTCSeconds())}Z`;
        return { dtStart: stamp(start), dtEnd: stamp(end) };
      };
      
      const escapeText = (s) => (s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
      
      let uidCounter = 1;
      const timestamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      
      for (const d of plan.days || []) {
        // 训练事件
        for (const w of (d.workouts || [])) {
          const { dtStart, dtEnd } = toDateTime(d.date, w.time || '08:00', 60);
          lines.push('BEGIN:VEVENT');
          lines.push(`UID:smartgym-w-${Date.now()}-${uidCounter++}@smart-gym`);
          lines.push(`DTSTAMP:${timestamp}`);
          lines.push(`DTSTART:${dtStart}`);
          lines.push(`DTEND:${dtEnd}`);
          lines.push(`SUMMARY:${escapeText(`训练 - ${w.item || ''}`)}`);
          const desc = [
            `目标：${(d.goals || []).join('、')}`,
            ...(d.tips || []).map(t => `提示：${t}`)
          ].join('\\n');
          lines.push(`DESCRIPTION:${escapeText(desc)}`);
          lines.push('END:VEVENT');
        }
        
        // 饮食事件
        for (const n of (d.nutrition || [])) {
          const { dtStart, dtEnd } = toDateTime(d.date, n.time || '12:00', 30);
          lines.push('BEGIN:VEVENT');
          lines.push(`UID:smartgym-n-${Date.now()}-${uidCounter++}@smart-gym`);
          lines.push(`DTSTAMP:${timestamp}`);
          lines.push(`DTSTART:${dtStart}`);
          lines.push(`DTEND:${dtEnd}`);
          lines.push(`SUMMARY:${escapeText(`饮食 - ${n.item || ''}`)}`);
          const desc = (d.tips || []).join('\\n');
          if (desc) {
            lines.push(`DESCRIPTION:${escapeText(desc)}`);
          }
          lines.push('END:VEVENT');
        }
      }
      
      lines.push('END:VCALENDAR');
      const icalContent = lines.join('\r\n');
      
      return JSON.stringify({
        success: true,
        icalContent,
        filename: `智能规划_${plan.period?.startDate || ''}_${plan.period?.endDate || ''}.ics`,
        eventCount: uidCounter - 1,
        message: '日历文件已生成，包含训练和饮食事件'
      }, null, 2);
    } catch (error) {
      return JSON.stringify({
        success: false,
        error: error.message
      });
    }
  }
});

/**
 * 获取所有工具
 */
function getAgentTools() {
  return [
    queryWorkoutsTool,
    queryNutritionTool,
    calculateCaloriesTool,
    normalizeDateRangeTool,
    analyzeWorkoutPatternTool,
    analyzeNutritionPatternTool,
    generateCalendarTool
  ];
}

module.exports = {
  getAgentTools,
  queryWorkoutsTool,
  queryNutritionTool,
  calculateCaloriesTool,
  normalizeDateRangeTool,
  analyzeWorkoutPatternTool,
  analyzeNutritionPatternTool,
  generateCalendarTool
};

