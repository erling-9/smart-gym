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
        <el-button type="primary" @click="generate">生成</el-button>
        <el-button :disabled="!plan" @click="exportExcel">导出Excel</el-button>
        <el-button :disabled="!plan" @click="exportICS">导出日历</el-button>
      </el-form-item>
    </el-form>

    <el-alert v-if="plan" :title="`区间：${plan.period?.startDate} ~ ${plan.period?.endDate}；净热量：${plan.summary?.net} kcal`" type="success" show-icon />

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
import { ref } from 'vue'
import { post } from '../utils/api'
import * as XLSX from 'xlsx'
const form = ref({ userId: '1', goal: '健康减脂' })
const dateRange = ref<[string, string]>([new Date().toISOString().slice(0,10), new Date(Date.now()+6*24*3600*1000).toISOString().slice(0,10)])
const plan = ref<any | null>(null)

async function generate() {
  const [startDate, endDate] = dateRange.value
  plan.value = (await post('/api/plan/schedule', { userId: form.value.userId, goal: form.value.goal, startDate, endDate }))?.plan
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

