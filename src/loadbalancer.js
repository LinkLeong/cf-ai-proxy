/**
 * 负载均衡器
 */

export class LoadBalancer {
  constructor(kv) {
    this.kv = kv;
  }

  /**
   * 选择一个可用的渠道
   * @param {Array} channels - 渠道列表
   * @param {string} model - 模型名称
   * @param {string} group - 渠道分组
   */
  async selectChannel(channels, model, group = 'default') {
    // 1. 过滤可用渠道
    let availableChannels = channels.filter(c => {
      // 检查是否启用
      if (!c.enabled) return false;

      // 检查分组
      if (c.group && c.group !== group) return false;

      // 检查是否支持该模型
      if (c.models && !c.models.includes(model)) return false;

      // 检查健康状态
      if (c.failCount >= 3) return false;

      return true;
    });

    if (availableChannels.length === 0) {
      throw new Error('No available channels');
    }

    // 2. 加权轮询选择
    const selected = await this.weightedRoundRobin(availableChannels);

    return selected;
  }

  /**
   * 加权轮询算法
   */
  async weightedRoundRobin(channels) {
    // 计算总权重
    const totalWeight = channels.reduce((sum, c) => sum + (c.weight || 1), 0);

    // 获取当前计数器
    const counterKey = 'lb:counter';
    let counter = parseInt(await this.kv.get(counterKey)) || 0;
    counter = (counter + 1) % totalWeight;

    // 更新计数器
    await this.kv.put(counterKey, counter.toString());

    // 根据权重选择
    let currentWeight = 0;
    for (const channel of channels) {
      currentWeight += channel.weight || 1;
      if (counter < currentWeight) {
        return channel;
      }
    }

    // 默认返回第一个
    return channels[0];
  }

  /**
   * 标记渠道失败
   */
  async markFailure(channelId, channels) {
    const channel = channels.find(c => c.id === channelId);
    if (channel) {
      channel.failCount = (channel.failCount || 0) + 1;
      channel.lastFailTime = Date.now();
    }
  }

  /**
   * 重置渠道健康状态
   */
  async resetHealth(channelId, channels) {
    const channel = channels.find(c => c.id === channelId);
    if (channel) {
      channel.failCount = 0;
      channel.lastFailTime = null;
    }
  }

  /**
   * 健康检查（定期重置失败计数）
   */
  async healthCheck(channels) {
    const now = Date.now();
    const resetInterval = 5 * 60 * 1000; // 5分钟

    for (const channel of channels) {
      if (channel.lastFailTime && now - channel.lastFailTime > resetInterval) {
        channel.failCount = 0;
        channel.lastFailTime = null;
      }
    }
  }
}
