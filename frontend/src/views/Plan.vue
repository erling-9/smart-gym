<template>
  <div class="page">
  <el-card shadow="never" header="智能日程规划">
    <el-form inline :model="form">
      <el-form-item label="用户ID"><el-input v-model="form.userId" /></el-form-item>
      <el-form-item label="目标"><el-input v-model="form.goal" placeholder="健康减脂" /></el-form-item>
      <el-form-item label="日期范围">
        <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="generate">
          {{ loading ? '生成中...' : '生成' }}
        </el-button>
        <el-button :disabled="!plan || loading" @click="exportExcel">导出Excel</el-button>
        <el-button :disabled="!plan || loading" @click="exportICS">导出日历</el-button>
      </el-form-item>
      
      <!-- Agent状态提示 -->
      <el-alert v-if="agentStatus" type="info" :closable="false" style="margin-top: 12px;">
        <template #title>
          <div style="font-size: 12px;">
            <span v-if="agentStatus.ready">
              ✅ Agent已就绪 | 模式：<strong>{{ agentStatus.mode === 'agent' ? 'Agent' : 'LLM' }}</strong> | 
              模型：<strong>{{ agentStatus.provider === 'dashscope' ? '通义千问' : agentStatus.provider === 'openai' ? 'OpenAI' : '未配置' }}</strong>
            </span>
            <span v-else style="color: #f56c6c;">
              ⚠️ Agent未就绪，将使用模板模式。请检查API Key配置。
            </span>
          </div>
        </template>
      </el-alert>
    </el-form>

    <!-- Agent状态显示 -->
    <el-alert v-if="plan" :type="getGeneratorType(plan.generator).type" show-icon style="margin-bottom: 12px">
      <template #title>
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span>
            <strong>{{ getGeneratorType(plan.generator).label }}</strong>
            <span style="margin-left: 12px; font-size: 12px; color: #666;">
              区间：{{ plan.period?.startDate }} ~ {{ plan.period?.endDate }}；净热量：{{ plan.summary?.net }} kcal
            </span>
          </span>
          <el-tag v-if="plan.generator === 'agent'" type="success" size="small">🤖 Agent模式</el-tag>
          <el-tag v-else-if="plan.generator === 'llm' || plan.generator === 'llm-simple'" type="info" size="small">💡 LLM模式</el-tag>
          <el-tag v-else type="warning" size="small">📋 模板模式</el-tag>
        </div>
      </template>
    </el-alert>
    
    <!-- Agent执行步骤（如果有） -->
    <el-collapse v-if="plan?.agentSteps && plan.agentSteps.length > 0" style="margin-bottom: 12px">
      <el-collapse-item title="🤖 Agent执行步骤（点击查看）" name="agent-steps">
        <el-timeline>
          <el-timeline-item 
            v-for="(step, idx) in plan.agentSteps" 
            :key="idx" 
            :timestamp="`步骤 ${idx + 1}`"
            placement="top"
          >
            <el-card shadow="hover" size="small">
              <div><strong>工具调用：</strong>{{ step.action?.tool || 'N/A' }}</div>
              <div v-if="step.action?.toolInput" style="margin-top: 4px;">
                <strong>输入：</strong>
                <pre style="margin: 4px 0; font-size: 12px; background: #f5f5f5; padding: 8px; border-radius: 4px;">{{ JSON.stringify(step.action.toolInput, null, 2) }}</pre>
              </div>
              <div v-if="step.observation" style="margin-top: 4px;">
                <strong>结果：</strong>
                <pre style="margin: 4px 0; font-size: 12px; background: #f0f9ff; padding: 8px; border-radius: 4px; max-height: 200px; overflow: auto;">{{ typeof step.observation === 'string' ? step.observation : JSON.stringify(step.observation, null, 2) }}</pre>
              </div>
            </el-card>
          </el-timeline-item>
        </el-timeline>
      </el-collapse-item>
    </el-collapse>

    <el-timeline v-if="plan" style="margin-top:12px">
      <el-timeline-item v-for="d in plan.days" :key="d.date" :timestamp="d.date">
        <el-card shadow="never">
          <div><b>目标：</b>{{ d.goals?.join('，') }}</div>
          <div style="margin-top:6px"><b>训练</b></div>
          <el-table :data="d.workouts" size="small" border>
            <el-table-column prop="time" label="时间" width="120" />
            <el-table-column prop="item" label="内容" />
          </el-table>
          <div style="margin-top:6px"><b>饮食</b></div>
          <el-table :data="d.nutrition" size="small" border>
            <el-table-column prop="time" label="时间" width="120" />
            <el-table-column prop="item" label="内容" />
          </el-table>
          <div style="margin-top:6px"><b>提示</b></div>
          <el-tag v-for="t in d.tips" :key="t" style="margin:4px">{{ t }}</el-tag>
        </el-card>
      </el-timeline-item>
    </el-timeline>
  </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { post, get } from '../utils/api'
import * as XLSX from 'xlsx'

const form = ref({ userId: '1', goal: '健康减脂' })
const dateRange = ref<[string, string]>([new Date().toISOString().slice(0,10), new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10)])
const plan = ref<any | null>(null)
const loading = ref(false)
const agentStatus = ref<any>(null)

// 获取生成器类型信息
function getGeneratorType(generator: string) {
  switch (generator) {
    case 'agent':
      return {
        label: '🤖 AI Agent 智能规划',
        type: 'success',
        icon: 'Robot',
        description: '使用AI Agent自主调用工具、分析数据、生成个性化计划'
      }
    case 'llm':
    case 'llm-simple':
      return {
        label: '💡 LLM 智能规划',
        type: 'info',
        icon: 'Lightbulb',
        description: '使用大语言模型生成个性化计划'
      }
    case 'heuristic':
    default:
      return {
        label: '📋 模板规划',
        type: 'warning',
        icon: 'Document',
        description: '使用预设模板生成计划'
      }
  }
}

// 获取Agent状态
async function loadAgentStatus() {
  try {
    const result = await get('/api/plan/status')
    agentStatus.value = result?.status || {
      ready: false,
      mode: 'heuristic',
      provider: 'none'
    }
  } catch (error) {
    console.error('Failed to load agent status:', error)
    // 设置默认状态，避免界面错误
    agentStatus.value = {
      ready: false,
      mode: 'heuristic',
      provider: 'none',
      error: true
    }
  }
}

onMounted(() => {
  loadAgentStatus()
})

async function generate() {
  if (loading.value) return // 防止重复点击
  
  console.log('[Plan.vue] generate() called')
  loading.value = true
  
  try {
    const [startDate, endDate] = dateRange.value
    console.log('[Plan.vue] Request params:', { userId: form.value.userId, goal: form.value.goal, startDate, endDate })
    
    const result = await post('/api/plan/schedule', { userId: form.value.userId, goal: form.value.goal, startDate, endDate })
    console.log('[Plan.vue] Response received:', result)
    plan.value = result?.plan
    console.log('[Plan.vue] Plan generator:', plan.value?.generator)
  } catch (error) {
    console.error('[Plan.vue] Generate error:', error)
    // 可以在这里添加错误提示
  } finally {
    loading.value = false
  }
}

function exportExcel() {
  if (!plan.value) return
  const rows: any[] = []
  rows.push(['区间', `${plan.value.period?.startDate || ''} ~ ${plan.value.period?.endDate || ''}`])
  rows.push(['总摄入(kcal)', plan.value.summary?.totalIntake || 0, '总消耗(kcal)', plan.value.summary?.totalBurned || 0, '净热量(kcal)', plan.value.summary?.net || 0])
  rows.push([])
  rows.push(['日期', '目标', '训练(时间-内容; ...)', '饮食(时间-内容; ...)', '提示'])
  for (const d of plan.value.days || []) {
    const goals = Array.isArray(d.goals) ? d.goals.join('、') : ''
    const workouts = Array.isArray(d.workouts) ? d.workouts.map((w:any)=>`${w.time}-${w.item}`).join('; ') : ''
    const nutrition = Array.isArray(d.nutrition) ? d.nutrition.map((n:any)=>`${n.time}-${n.item}`).join('; ') : ''
    const tips = Array.isArray(d.tips) ? d.tips.join('；') : ''
    rows.push([d.date || '', goals, workouts, nutrition, tips])
  }
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  XLSX.utils.book_append_sheet(wb, ws, '智能规划')
  const filename = `智能规划_${plan.value?.period?.startDate || ''}_${plan.value?.period?.endDate || ''}.xlsx`
  XLSX.writeFile(wb, filename)
}

function exportICS() {
  if (!plan.value) return
  const lines: string[] = []
  lines.push('BEGIN:VCALENDAR')
  lines.push('VERSION:2.0')
  lines.push('PRODID:-//Smart Gym//Planner//CN')
  const tz = 'UTC' // 简化：使用 UTC，避免本地时区兼容问题
  const toDateTime = (dateStr: string, timeStr: string, addMinutes = 60) => {
    const [y, m, d] = (dateStr || '').split('-').map((s: string)=>Number(s))
    const [hh, mm] = (timeStr || '08:00').split(':').map((s: string)=>Number(s))
    const start = new Date(Date.UTC(y, (m||1)-1, d||1, hh||8, mm||0, 0))
    const end = new Date(start.getTime() + addMinutes * 60 * 1000)
    const fmt = (n:number)=> String(n).padStart(2,'0')
    const stamp = (dt: Date)=> `${dt.getUTCFullYear()}${fmt(dt.getUTCMonth()+1)}${fmt(dt.getUTCDate())}T${fmt(dt.getUTCHours())}${fmt(dt.getUTCMinutes())}${fmt(dt.getUTCSeconds())}Z`
    return { dtStart: stamp(start), dtEnd: stamp(end) }
  }
  const escapeText = (s:string)=> (s||'').replace(/\\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')
  let uidCounter = 1
  for (const d of plan.value.days || []) {
    // 训练事件
    for (const w of (d.workouts || [])) {
      const { dtStart, dtEnd } = toDateTime(d.date, w.time || '08:00', 60)
      lines.push('BEGIN:VEVENT')
      lines.push(`UID:smartgym-w-${Date.now()}-${uidCounter++}@smart-gym`)
      lines.push(`DTSTAMP:${dtStart}`)
      lines.push(`DTSTART:${dtStart}`)
      lines.push(`DTEND:${dtEnd}`)
      lines.push(`SUMMARY:${escapeText(`训练 - ${w.item || ''}`)}`)
      lines.push(`DESCRIPTION:${escapeText(`目标：${(d.goals||[]).join('、')}`)}`)
      lines.push('END:VEVENT')
    }
    // 饮食事件
    for (const n of (d.nutrition || [])) {
      const { dtStart, dtEnd } = toDateTime(d.date, n.time || '12:00', 30)
      lines.push('BEGIN:VEVENT')
      lines.push(`UID:smartgym-n-${Date.now()}-${uidCounter++}@smart-gym`)
      lines.push(`DTSTAMP:${dtStart}`)
      lines.push(`DTSTART:${dtStart}`)
      lines.push(`DTEND:${dtEnd}`)
      lines.push(`SUMMARY:${escapeText(`饮食 - ${n.item || ''}`)}`)
      lines.push(`DESCRIPTION:${escapeText(`提示：${(d.tips||[]).join('；')}`)}`)
      lines.push('END:VEVENT')
    }
  }
  lines.push('END:VCALENDAR')
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `智能规划_${plan.value?.period?.startDate || ''}_${plan.value?.period?.endDate || ''}.ics`
  a.click()
  URL.revokeObjectURL(a.href)
}
</script>

<style scoped>
.page {
  min-height: calc(100vh - 56px);
  padding: 16px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}
</style>

