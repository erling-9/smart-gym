import { createRouter, createWebHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import Plan from '../views/Plan.vue'
import RecordWorkout from '../views/RecordWorkout.vue'
import RecordFood from '../views/RecordFood.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/dashboard', component: Dashboard },
    { path: '/plan', component: Plan },
    { path: '/record/workout', component: RecordWorkout },
    { path: '/record/food', component: RecordFood }
  ]
})

export default router

