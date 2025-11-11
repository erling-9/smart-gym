<template>
  <div class="page">
  <el-card header="记录运动" shadow="never" style="width:100%">
    <el-form :model="form" label-width="120px" @submit.prevent>
      <el-form-item label="用户ID"><el-input v-model="form.userId" /></el-form-item>
      <el-form-item label="类型"><el-input v-model="form.activityType" placeholder="跑步" /></el-form-item>
      <el-form-item label="时长(分钟)"><el-input-number v-model="form.durationMin" :min="0" /></el-form-item>
      <el-form-item label="距离(公里)"><el-input-number v-model="form.distanceKm" :min="0" :step="0.1" /></el-form-item>
      <el-form-item label="消耗(kcal)"><el-input-number v-model="form.caloriesBurned" :min="0" /></el-form-item>
      <el-form-item label="开始时间"><el-date-picker v-model="form.startTime" type="datetime" placeholder="选择时间" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="form.notes" /></el-form-item>
      <el-form-item>
        <el-button type="primary" @click="submit">提交</el-button>
      </el-form-item>
    </el-form>
  </el-card>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { post } from '../utils/api'

const form = reactive<any>({ userId: '1', activityType: '跑步', durationMin: 30, distanceKm: 5, caloriesBurned: 300, startTime: '', notes: '' })

async function submit() {
  try {
    await post('/api/workouts', form)
    ElMessage.success('运动记录提交成功！')
    // 重置表单
    Object.assign(form, { userId: '1', activityType: '跑步', durationMin: 30, distanceKm: 5, caloriesBurned: 300, startTime: '', notes: '' })
  } catch (error) {
    ElMessage.error('提交失败，请重试')
    console.error('Submit error:', error)
  }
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

