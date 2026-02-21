/**
 * 管理 API 处理器
 */

export class AdminHandler {
  constructor(configManager) {
    this.configManager = configManager;
  }

  /**
   * 路由管理请求
   */
  async handleAdmin(request, pathname) {
    const method = request.method;

    // 渠道管理
    if (pathname === '/admin/channels' && method === 'GET') {
      return this.listChannels();
    }

    if (pathname === '/admin/channels' && method === 'POST') {
      return this.addChannel(request);
    }

    if (pathname.startsWith('/admin/channels/') && method === 'PUT') {
      const channelId = pathname.split('/')[3];
      return this.updateChannel(request, channelId);
    }

    if (pathname.startsWith('/admin/channels/') && method === 'DELETE') {
      const channelId = pathname.split('/')[3];
      return this.deleteChannel(channelId);
    }

    // 用户管理
    if (pathname === '/admin/users' && method === 'POST') {
      return this.addUser(request);
    }

    if (pathname === '/admin/users' && method === 'GET') {
      return this.listUsers(request);
    }

    return this.jsonResponse({ error: 'Not found' }, 404);
  }

  /**
   * 列出所有渠道
   */
  async listChannels() {
    const channels = await this.configManager.getChannels();
    return this.jsonResponse({ channels });
  }

  /**
   * 添加渠道
   */
  async addChannel(request) {
    try {
      const channel = await request.json();

      // 验证必填字段
      if (!channel.provider || !channel.apiKey || !channel.baseUrl) {
        return this.jsonResponse(
          { error: 'Missing required fields: provider, apiKey, baseUrl' },
          400
        );
      }

      const newChannel = await this.configManager.addChannel(channel);
      return this.jsonResponse({ channel: newChannel });

    } catch (error) {
      return this.jsonResponse({ error: error.message }, 400);
    }
  }

  /**
   * 更新渠道
   */
  async updateChannel(request, channelId) {
    try {
      const updates = await request.json();
      const channel = await this.configManager.updateChannel(channelId, updates);
      return this.jsonResponse({ channel });

    } catch (error) {
      return this.jsonResponse({ error: error.message }, 400);
    }
  }

  /**
   * 删除渠道
   */
  async deleteChannel(channelId) {
    try {
      await this.configManager.deleteChannel(channelId);
      return this.jsonResponse({ success: true });

    } catch (error) {
      return this.jsonResponse({ error: error.message }, 400);
    }
  }

  /**
   * 添加用户
   */
  async addUser(request) {
    try {
      const user = await request.json();
      const newUser = await this.configManager.addUser(user);
      return this.jsonResponse({ user: newUser });

    } catch (error) {
      return this.jsonResponse({ error: error.message }, 400);
    }
  }

  /**
   * 列出用户
   */
  async listUsers(request) {
    try {
      const users = await this.configManager.listUsers();
      return this.jsonResponse({ users });
    } catch (error) {
      return this.jsonResponse({ error: error.message }, 400);
    }
  }

  /**
   * JSON 响应辅助方法
   */
  jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
}
