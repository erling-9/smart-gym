/**
 * Agent内存管理系统
 * 用于存储和管理Agent的对话历史和状态
 */

class AgentMemoryStore {
  constructor() {
    // 使用Map存储，key为sessionId，value为对话历史
    this.sessions = new Map();
    // 设置过期时间（30分钟）
    this.expirationTime = 30 * 60 * 1000;
  }

  /**
   * 获取或创建会话
   */
  getSession(sessionId) {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        chatHistory: [],
        context: {},
        createdAt: Date.now(),
        lastAccessed: Date.now()
      });
    } else {
      // 更新最后访问时间
      const session = this.sessions.get(sessionId);
      session.lastAccessed = Date.now();
    }
    return this.sessions.get(sessionId);
  }

  /**
   * 添加消息到对话历史
   */
  addMessage(sessionId, role, content) {
    const session = this.getSession(sessionId);
    session.chatHistory.push({
      role,
      content,
      timestamp: Date.now()
    });
    // 限制历史记录长度（最多保留20轮对话）
    if (session.chatHistory.length > 40) {
      session.chatHistory = session.chatHistory.slice(-40);
    }
  }

  /**
   * 获取对话历史
   */
  getChatHistory(sessionId) {
    const session = this.getSession(sessionId);
    return session.chatHistory || [];
  }

  /**
   * 设置上下文信息
   */
  setContext(sessionId, key, value) {
    const session = this.getSession(sessionId);
    session.context[key] = value;
  }

  /**
   * 获取上下文信息
   */
  getContext(sessionId, key) {
    const session = this.getSession(sessionId);
    return session.context[key];
  }

  /**
   * 获取完整上下文
   */
  getAllContext(sessionId) {
    const session = this.getSession(sessionId);
    return session.context || {};
  }

  /**
   * 清除会话
   */
  clearSession(sessionId) {
    this.sessions.delete(sessionId);
  }

  /**
   * 清理过期会话
   */
  cleanup() {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastAccessed > this.expirationTime) {
        this.sessions.delete(sessionId);
      }
    }
  }

  /**
   * 获取所有活跃会话
   */
  getActiveSessions() {
    return Array.from(this.sessions.keys());
  }
}

// 创建全局实例
const memoryStore = new AgentMemoryStore();

// 定期清理过期会话（每10分钟）
setInterval(() => {
  memoryStore.cleanup();
}, 10 * 60 * 1000);

module.exports = memoryStore;

