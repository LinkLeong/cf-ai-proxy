/**
 * 认证中间件
 */

export class AuthMiddleware {
  constructor(configManager) {
    this.configManager = configManager;
  }

  /**
   * 验证用户 API Key
   */
  async authenticate(request) {
    const authHeader = request.headers.get('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        success: false,
        error: 'Missing or invalid Authorization header',
        status: 401
      };
    }

    const apiKey = authHeader.substring(7); // 移除 "Bearer "

    // 获取用户信息
    const user = await this.configManager.getUser(apiKey);

    if (!user) {
      return {
        success: false,
        error: 'Invalid API key',
        status: 401
      };
    }

    if (!user.enabled) {
      return {
        success: false,
        error: 'User account is disabled',
        status: 403
      };
    }

    // 检查额度
    if (user.quota && user.used >= user.quota) {
      return {
        success: false,
        error: 'Quota exceeded',
        status: 429
      };
    }

    return {
      success: true,
      user
    };
  }

  /**
   * 验证管理员权限
   */
  async authenticateAdmin(request, adminApiKey) {
    const authHeader = request.headers.get('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return false;
    }

    const apiKey = authHeader.substring(7);
    return apiKey === adminApiKey;
  }
}
