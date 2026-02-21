/**
 * 配置管理模块
 */

export class ConfigManager {
  constructor(kv) {
    this.kv = kv;
  }

  /**
   * 获取所有渠道配置
   */
  async getChannels() {
    const channelsJson = await this.kv.get('channels', { type: 'json' });
    return channelsJson || [];
  }

  /**
   * 获取单个渠道配置
   */
  async getChannel(channelId) {
    const channels = await this.getChannels();
    return channels.find(c => c.id === channelId);
  }

  /**
   * 添加渠道
   */
  async addChannel(channel) {
    const channels = await this.getChannels();

    // 生成 ID
    channel.id = channel.id || `ch_${Date.now()}`;
    channel.enabled = channel.enabled !== false;
    channel.weight = channel.weight || 1;
    channel.failCount = 0;

    channels.push(channel);
    await this.kv.put('channels', JSON.stringify(channels));

    return channel;
  }

  /**
   * 更新渠道
   */
  async updateChannel(channelId, updates) {
    const channels = await this.getChannels();
    const index = channels.findIndex(c => c.id === channelId);

    if (index === -1) {
      throw new Error('Channel not found');
    }

    channels[index] = { ...channels[index], ...updates };
    await this.kv.put('channels', JSON.stringify(channels));

    return channels[index];
  }

  /**
   * 删除渠道
   */
  async deleteChannel(channelId) {
    const channels = await this.getChannels();
    const filtered = channels.filter(c => c.id !== channelId);
    await this.kv.put('channels', JSON.stringify(filtered));
  }

  /**
   * 获取用户配置
   */
  async getUser(apiKey) {
    const userJson = await this.kv.get(`user:${apiKey}`, { type: 'json' });
    return userJson;
  }

  /**
   * 添加用户
   */
  async addUser(user) {
    user.apiKey = user.apiKey || `sk-${this.generateRandomString(32)}`;
    user.quota = user.quota || 1000000; // 默认 100 万 tokens
    user.used = user.used || 0;
    user.rateLimit = user.rateLimit || 100; // 每分钟 100 次
    user.enabled = user.enabled !== false;

    await this.kv.put(`user:${user.apiKey}`, JSON.stringify(user));

    return user;
  }

  /**
   * 列出所有用户
   */
  async listUsers() {
    const list = await this.kv.list({ prefix: 'user:' });
    const users = await Promise.all(
      list.keys.map(k => this.kv.get(k.name, { type: 'json' }))
    );
    return users.filter(Boolean);
  }

  /**
   * 更新用户使用量
   */
  async updateUserUsage(apiKey, tokens) {
    const user = await this.getUser(apiKey);
    if (!user) return;

    user.used += tokens;
    await this.kv.put(`user:${apiKey}`, JSON.stringify(user));
  }

  /**
   * 生成随机字符串
   */
  generateRandomString(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }
}
