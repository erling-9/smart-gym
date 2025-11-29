<template>
  <div class="page">
    <el-card header="记录运动" shadow="never" style="width:100%">
      <!-- 模式切换 -->
      <el-radio-group v-model="mode" style="margin-bottom: 20px;">
        <el-radio-button label="simple">🤖 简易模式（智能分析）</el-radio-button>
        <el-radio-button label="detailed">📝 详细模式（手动输入）</el-radio-button>
      </el-radio-group>

      <!-- 简易模式 -->
      <div v-if="mode === 'simple'">
        <el-alert type="info" :closable="false" style="margin-bottom: 16px;">
          <template #title>
            <div style="font-size: 13px;">
              💡 <strong>智能分析模式</strong>：直接描述你的运动，AI会自动识别运动类型并计算热量消耗。
              <br>示例：<code>"跑步30分钟，然后做了20分钟力量训练"</code> 或 <code>"游泳1小时，距离约2公里"</code>
            </div>
          </template>
        </el-alert>

        <el-form :model="simpleForm" label-width="120px">
          <el-form-item label="用户ID">
            <el-input v-model="simpleForm.userId" style="width: 200px;" />
          </el-form-item>
          <el-form-item label="运动描述" required>
            <el-input
              v-model="simpleForm.description"
              type="textarea"
              :rows="4"
              placeholder="例如：跑步30分钟，然后做了20分钟力量训练"
            />
            <div style="font-size: 12px; color: #999; margin-top: 4px;">
              支持描述多种运动，用逗号、顿号或换行分隔
            </div>
          </el-form-item>
          <el-form-item label="开始时间">
            <el-date-picker
              v-model="simpleForm.startTime"
              type="datetime"
              placeholder="选择时间（默认当前时间）"
              style="width: 100%;"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="analyzing" @click="analyzeWorkout">
              {{ analyzing ? '分析中...' : '🔍 智能分析' }}
            </el-button>
            <el-button :disabled="!analyzedWorkouts || analyzedWorkouts.length === 0" @click="clearAnalysis">
              清空
            </el-button>
          </el-form-item>
        </el-form>

        <!-- 分析结果 -->
        <el-card v-if="analyzedWorkouts && analyzedWorkouts.length > 0" shadow="hover" style="margin-top: 20px;">
          <template #header>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span>📊 分析结果（共 {{ analyzedWorkouts.length }} 项运动）</span>
              <el-button type="primary" size="small" :loading="submitting" @click="submitBatch">
                {{ submitting ? '提交中...' : '✅ 确认提交' }}
              </el-button>
            </div>
          </template>

          <el-table :data="analyzedWorkouts" border stripe>
            <el-table-column prop="activityType" label="运动类型" width="150" />
            <el-table-column prop="durationMin" label="时长(分钟)" width="120" align="right" />
            <el-table-column prop="distanceKm" label="距离(公里)" width="120" align="right">
              <template #default="{ row }">
                {{ row.distanceKm ? row.distanceKm.toFixed(2) : '-' }}
              </template>
            </el-table-column>
            <el-table-column prop="caloriesBurned" label="消耗(kcal)" width="120" align="right">
              <template #default="{ row }">
                <span style="color: #f56c6c; font-weight: bold;">{{ row.caloriesBurned }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="intensity" label="强度" width="100" />
            <el-table-column label="操作" width="100">
              <template #default="{ row, $index }">
                <el-button link type="danger" size="small" @click="removeWorkout($index)">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 总计 -->
          <div style="margin-top: 16px; padding: 12px; background: #f5f7fa; border-radius: 4px;">
            <div style="display: flex; justify-content: space-around; font-weight: bold;">
              <span>总时长：<span style="color: #409eff;">{{ totalDuration }}</span> 分钟</span>
              <span>总距离：<span style="color: #67c23a;">{{ totalDistance.toFixed(2) }}</span> 公里</span>
              <span>总消耗：<span style="color: #f56c6c;">{{ totalCalories }}</span> kcal</span>
            </div>
          </div>
        </el-card>
      </div>

      <!-- 详细模式 -->
      <div v-else>
        <el-form :model="detailedForm" label-width="120px" @submit.prevent>
          <el-form-item label="用户ID"><el-input v-model="detailedForm.userId" /></el-form-item>
          <el-form-item label="类型"><el-input v-model="detailedForm.activityType" placeholder="跑步" /></el-form-item>
          <el-form-item label="时长(分钟)"><el-input-number v-model="detailedForm.durationMin" :min="0" /></el-form-item>
          <el-form-item label="距离(公里)"><el-input-number v-model="detailedForm.distanceKm" :min="0" :step="0.1" /></el-form-item>
          <el-form-item label="消耗(kcal)"><el-input-number v-model="detailedForm.caloriesBurned" :min="0" /></el-form-item>
          <el-form-item label="开始时间"><el-date-picker v-model="detailedForm.startTime" type="datetime" placeholder="选择时间" /></el-form-item>
          <el-form-item label="备注"><el-input v-model="detailedForm.notes" /></el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="submitting" @click="submitDetailed">提交</el-button>
          </el-form-item>
        </el-form>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { post } from '../utils/api'

const mode = ref<'simple' | 'detailed'>('simple')
const analyzing = ref(false)
const submitting = ref(false)
const analyzedWorkouts = ref<any[]>([])

// 简易模式表单
const simpleForm = reactive({
  userId: '1',
  description: '',
  startTime: null as string | null
})

// 详细模式表单
const detailedForm = reactive<any>({ 
  userId: '1', 
  activityType: '跑步', 
  durationMin: 30, 
  distanceKm: 5, 
  caloriesBurned: 300, 
  startTime: '', 
  notes: '' 
})

// 计算总计
const totalDuration = computed(() => 
  analyzedWorkouts.value.reduce((sum, w) => sum + (w.durationMin || 0), 0)
)
const totalDistance = computed(() => 
  analyzedWorkouts.value.reduce((sum, w) => sum + (w.distanceKm || 0), 0)
)
const totalCalories = computed(() => 
  analyzedWorkouts.value.reduce((sum, w) => sum + (w.caloriesBurned || 0), 0)
)

// 智能分析运动
async function analyzeWorkout() {
  if (!simpleForm.description.trim()) {
    ElMessage.warning('请输入运动描述')
    return
  }

  analyzing.value = true
  try {
    const result = await post('/api/workouts/analyze', {
      description: simpleForm.description,
      userId: simpleForm.userId
    })
    
    if (result.success && result.workouts) {
      analyzedWorkouts.value = result.workouts
      ElMessage.success(`成功识别 ${result.workouts.length} 项运动！`)
    } else {
      ElMessage.error('分析失败，请重试')
    }
  } catch (error: any) {
    console.error('Analyze error:', error)
    ElMessage.error(error?.response?.data?.message || '分析失败，请检查网络连接')
  } finally {
    analyzing.value = false
  }
}

// 清空分析结果
function clearAnalysis() {
  analyzedWorkouts.value = []
  simpleForm.description = ''
}

// 删除运动
function removeWorkout(index: number) {
  analyzedWorkouts.value.splice(index, 1)
}

// 批量提交
async function submitBatch() {
  if (!analyzedWorkouts.value || analyzedWorkouts.value.length === 0) {
    ElMessage.warning('没有可提交的运动')
    return
  }

  submitting.value = true
  try {
    const result = await post('/api/workouts/batch', {
      userId: simpleForm.userId,
      workouts: analyzedWorkouts.value,
      startTime: simpleForm.startTime || new Date().toISOString()
    })

    if (result.success) {
      ElMessage.success(`成功记录 ${result.inserted} 项运动！`)
      clearAnalysis()
    } else {
      ElMessage.error('提交失败，请重试')
    }
  } catch (error: any) {
    console.error('Submit error:', error)
    ElMessage.error(error?.response?.data?.message || '提交失败，请重试')
  } finally {
    submitting.value = false
  }
}

// 详细模式提交
async function submitDetailed() {
  submitting.value = true
  try {
    await post('/api/workouts', detailedForm)
    ElMessage.success('运动记录提交成功！')
    // 重置表单
    Object.assign(detailedForm, { 
      userId: '1', 
      activityType: '跑步', 
      durationMin: 30, 
      distanceKm: 5, 
      caloriesBurned: 300, 
      startTime: '', 
      notes: '' 
    })
  } catch (error: any) {
    console.error('Submit error:', error)
    ElMessage.error(error?.response?.data?.message || '提交失败，请重试')
  } finally {
    submitting.value = false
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
