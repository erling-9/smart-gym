<template>
  <div class="page">
    <el-card header="记录饮食" shadow="never" style="width:100%">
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
              💡 <strong>智能分析模式</strong>：直接描述你吃了什么，AI会自动识别食物并计算营养成分。
              <br>示例：<code>"一碗米饭，200g鸡胸肉，一个苹果，一杯牛奶"</code>
            </div>
          </template>
        </el-alert>

        <el-form :model="simpleForm" label-width="120px">
          <el-form-item label="用户ID">
            <el-input v-model="simpleForm.userId" style="width: 200px;" />
          </el-form-item>
          <el-form-item label="食物描述" required>
            <el-input
              v-model="simpleForm.description"
              type="textarea"
              :rows="4"
              placeholder="例如：一碗米饭，200g鸡胸肉，一个苹果，一杯牛奶"
            />
            <div style="font-size: 12px; color: #999; margin-top: 4px;">
              支持描述多种食物，用逗号、顿号或换行分隔
            </div>
          </el-form-item>
          <el-form-item label="用餐时间">
            <el-date-picker
              v-model="simpleForm.takenAt"
              type="datetime"
              placeholder="选择时间（默认当前时间）"
              style="width: 100%;"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="analyzing" @click="analyzeFood">
              {{ analyzing ? '分析中...' : '🔍 智能分析' }}
            </el-button>
            <el-button :disabled="!analyzedFoods || analyzedFoods.length === 0" @click="clearAnalysis">
              清空
            </el-button>
          </el-form-item>
        </el-form>

        <!-- 分析结果 -->
        <el-card v-if="analyzedFoods && analyzedFoods.length > 0" shadow="hover" style="margin-top: 20px;">
          <template #header>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span>📊 分析结果（共 {{ analyzedFoods.length }} 种食物）</span>
              <el-button type="primary" size="small" :loading="submitting" @click="submitBatch">
                {{ submitting ? '提交中...' : '✅ 确认提交' }}
              </el-button>
            </div>
          </template>

          <el-table :data="analyzedFoods" border stripe>
            <el-table-column prop="foodName" label="食物名称" width="150" />
            <el-table-column prop="quantity" label="数量" width="100" />
            <el-table-column prop="calories" label="热量(kcal)" width="100" align="right" />
            <el-table-column prop="proteinG" label="蛋白质(g)" width="100" align="right" />
            <el-table-column prop="carbsG" label="碳水(g)" width="100" align="right" />
            <el-table-column prop="fatG" label="脂肪(g)" width="100" align="right" />
            <el-table-column label="操作" width="100">
              <template #default="{ row, $index }">
                <el-button link type="danger" size="small" @click="removeFood($index)">
                  删除
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 总计 -->
          <div style="margin-top: 16px; padding: 12px; background: #f5f7fa; border-radius: 4px;">
            <div style="display: flex; justify-content: space-around; font-weight: bold;">
              <span>总热量：<span style="color: #409eff;">{{ totalCalories }}</span> kcal</span>
              <span>总蛋白质：<span style="color: #67c23a;">{{ totalProtein }}</span> g</span>
              <span>总碳水：<span style="color: #e6a23c;">{{ totalCarbs }}</span> g</span>
              <span>总脂肪：<span style="color: #f56c6c;">{{ totalFat }}</span> g</span>
            </div>
          </div>
        </el-card>
      </div>

      <!-- 详细模式 -->
      <div v-else>
        <el-form :model="detailedForm" label-width="120px" @submit.prevent>
          <el-form-item label="用户ID"><el-input v-model="detailedForm.userId" /></el-form-item>
          <el-form-item label="食物名"><el-input v-model="detailedForm.foodName" placeholder="鸡胸肉" /></el-form-item>
          <el-form-item label="热量(kcal)"><el-input-number v-model="detailedForm.calories" :min="0" /></el-form-item>
          <el-form-item label="蛋白质(g)"><el-input-number v-model="detailedForm.proteinG" :min="0" :step="0.1" /></el-form-item>
          <el-form-item label="碳水(g)"><el-input-number v-model="detailedForm.carbsG" :min="0" :step="0.1" /></el-form-item>
          <el-form-item label="脂肪(g)"><el-input-number v-model="detailedForm.fatG" :min="0" :step="0.1" /></el-form-item>
          <el-form-item label="份量"><el-input v-model="detailedForm.quantity" placeholder="200g" /></el-form-item>
          <el-form-item label="时间"><el-date-picker v-model="detailedForm.takenAt" type="datetime" placeholder="选择时间" /></el-form-item>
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
const analyzedFoods = ref<any[]>([])

// 简易模式表单
const simpleForm = reactive({
  userId: '1',
  description: '',
  takenAt: null as string | null
})

// 详细模式表单
const detailedForm = reactive<any>({ 
  userId: '1', 
  foodName: '鸡胸肉', 
  calories: 200, 
  proteinG: 30, 
  carbsG: 0, 
  fatG: 5, 
  quantity: '200g', 
  takenAt: '', 
  notes: '' 
})

// 计算总计
const totalCalories = computed(() => 
  analyzedFoods.value.reduce((sum, f) => sum + (f.calories || 0), 0)
)
const totalProtein = computed(() => 
  analyzedFoods.value.reduce((sum, f) => sum + (f.proteinG || 0), 0)
)
const totalCarbs = computed(() => 
  analyzedFoods.value.reduce((sum, f) => sum + (f.carbsG || 0), 0)
)
const totalFat = computed(() => 
  analyzedFoods.value.reduce((sum, f) => sum + (f.fatG || 0), 0)
)

// 智能分析食物
async function analyzeFood() {
  if (!simpleForm.description.trim()) {
    ElMessage.warning('请输入食物描述')
    return
  }

  analyzing.value = true
  try {
    const result = await post('/api/nutrition/analyze', {
      description: simpleForm.description,
      userId: simpleForm.userId
    })
    
    if (result.success && result.foods) {
      analyzedFoods.value = result.foods
      ElMessage.success(`成功识别 ${result.foods.length} 种食物！`)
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
  analyzedFoods.value = []
  simpleForm.description = ''
}

// 删除食物
function removeFood(index: number) {
  analyzedFoods.value.splice(index, 1)
}

// 批量提交
async function submitBatch() {
  if (!analyzedFoods.value || analyzedFoods.value.length === 0) {
    ElMessage.warning('没有可提交的食物')
    return
  }

  submitting.value = true
  try {
    const result = await post('/api/nutrition/batch', {
      userId: simpleForm.userId,
      foods: analyzedFoods.value,
      takenAt: simpleForm.takenAt || new Date().toISOString()
    })

    if (result.success) {
      ElMessage.success(`成功记录 ${result.inserted} 种食物！`)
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
    await post('/api/nutrition', detailedForm)
    ElMessage.success('饮食记录提交成功！')
    // 重置表单
    Object.assign(detailedForm, { 
      userId: '1', 
      foodName: '', 
      calories: 0, 
      proteinG: 0, 
      carbsG: 0, 
      fatG: 0, 
      quantity: '', 
      takenAt: '', 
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
