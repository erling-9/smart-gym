<template>
  <el-config-provider namespace="el">
    <el-container style="height:100vh">
      <el-header height="56px" style="display:flex;align-items:center;gap:16px;padding:0 16px;box-sizing:border-box;width:100%">
        <div style="font-weight:700;font-size:28px;white-space:nowrap">Smart Gym</div>
        <el-menu mode="horizontal" :ellipsis="false" router style="flex:1;min-width:0;display:flex">
          <el-menu-item index="/dashboard" style="flex:1;justify-content:center">仪表盘</el-menu-item>
          <el-menu-item index="/record/workout" style="flex:1;justify-content:center">记录运动</el-menu-item>
          <el-menu-item index="/record/food" style="flex:1;justify-content:center">记录饮食</el-menu-item>
          <el-menu-item index="/plan" style="flex:1;justify-content:center">智能规划</el-menu-item>
        </el-menu>
      </el-header>
      <el-main style="height:calc(100vh - 56px);padding:0;overflow:auto">
        <router-view />
      </el-main>
    </el-container>
  </el-config-provider>
</template>

<script setup lang="ts">
</script>

<style>
html, body, #app { height: 100%; margin: 0; }
</style>

