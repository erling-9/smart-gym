<template>
  <div class="page">
  <el-card header="记录饮食" shadow="never" style="width:100%">
    <el-form :model="form" label-width="120px" @submit.prevent>
      <el-form-item label="用户ID"><el-input v-model="form.userId" /></el-form-item>
      <el-form-item label="食物名"><el-input v-model="form.foodName" placeholder="鸡胸肉" /></el-form-item>
      <el-form-item label="热量(kcal)"><el-input-number v-model="form.calories" :min="0" /></el-form-item>
      <el-form-item label="蛋白质(g)"><el-input-number v-model="form.proteinG" :min="0" :step="0.1" /></el-form-item>
      <el-form-item label="碳水(g)"><el-input-number v-model="form.carbsG" :min="0" :step="0.1" /></el-form-item>
      <el-form-item label="脂肪(g)"><el-input-number v-model="form.fatG" :min="0" :step="0.1" /></el-form-item>
      <el-form-item label="份量"><el-input v-model="form.quantity" placeholder="200g" /></el-form-item>
      <el-form-item label="时间"><el-date-picker v-model="form.takenAt" type="datetime" placeholder="选择时间" /></el-form-item>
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

const form = reactive<any>({ userId: '1', foodName: '鸡胸肉', calories: 200, proteinG: 30, carbsG: 0, fatG: 5, quantity: '200g', takenAt: '', notes: '' })

async function submit() {
  try {
    await post('/api/nutrition', form)
    ElMessage.success('饮食记录提交成功！')
    // 重置表单
    Object.assign(form, { userId: '1', foodName: '鸡胸肉', calories: 200, proteinG: 30, carbsG: 0, fatG: 5, quantity: '200g', takenAt: '', notes: '' })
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

