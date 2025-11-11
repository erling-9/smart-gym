<template>
  <div class="page">
  <el-space direction="vertical" fill :size="16" style="display:flex;flex-direction:column">
    <el-card shadow="never">
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <el-input v-model="userId" style="width:200px" placeholder="用户ID" />
        <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" />
        <el-button type="primary" @click="loadAll">刷新</el-button>
      </div>
    </el-card>
    <el-row :gutter="16">
      <el-col :span="8">
        <el-statistic title="总消耗" :value="summary.totalBurned" suffix="kcal" />
      </el-col>
      <el-col :span="8">
        <el-statistic title="总摄入" :value="summary.totalIntake" suffix="kcal" />
      </el-col>
      <el-col :span="8">
        <el-statistic title="净热量" :value="summary.net" suffix="kcal" />
      </el-col>
    </el-row>
    <el-card shadow="never" header="最近运动">
      <el-empty v-if="!workouts.length" description="暂无数据" />
      <el-table v-else :data="workouts" size="small" border>
        <el-table-column prop="start_time" label="时间" width="180" />
        <el-table-column prop="activity_type" label="类型" />
        <el-table-column prop="duration_min" label="时长(min)" width="120" />
        <el-table-column prop="calories_burned" label="消耗(kcal)" width="120" />
      </el-table>
    </el-card>
    <el-card shadow="never" header="最近饮食">
      <el-empty v-if="!nutrition.length" description="暂无数据" />
      <el-table v-else :data="nutrition" size="small" border>
        <el-table-column prop="taken_at" label="时间" width="180" />
        <el-table-column prop="food_name" label="食物" />
        <el-table-column prop="calories" label="热量(kcal)" width="120" />
      </el-table>
    </el-card>
  </el-space>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { get, getSummary } from '../utils/api'

const userId = ref('1')
const dateRange = ref<[string, string] | ''>('')
const workouts = ref<any[]>([])
const nutrition = ref<any[]>([])
const summary = ref({ totalBurned: 0, totalIntake: 0, net: 0 })

async function loadAll() {
  if (!userId.value) return
  const from = Array.isArray(dateRange.value) ? dateRange.value[0] : undefined
  const to = Array.isArray(dateRange.value) ? dateRange.value[1] : undefined
  workouts.value = await get('/api/workouts', { userId: userId.value, from, to })
  nutrition.value = await get('/api/nutrition', { userId: userId.value, from, to })
  const summaryData = await getSummary('/api/calories/summary', { userId: userId.value, from, to })
  summary.value = {
    totalBurned: Number(summaryData.totalBurned) || 0,
    totalIntake: Number(summaryData.totalIntake) || 0,
    net: Number(summaryData.net) || 0
  }
}

loadAll()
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

