/**
 * AI API 代理处理器
 */

export class ProxyHandler {
  constructor(configManager, loadBalancer) {
    this.configManager = configManager;
    this.loadBalancer = loadBalancer;
  }

  /**
   * 处理代理请求
   */
  async handleProxy(request, user) {
    try {
      // 1. 解析请求体
      const body = await request.json();
      const model = body.model;

      if (!model) {
        return this.errorResponse('Model is required', 400);
      }

      // 2. 获取渠道配置
      const channels = await this.configManager.getChannels();

      if (channels.length === 0) {
        return this.errorResponse('No channels configured', 503);
      }

      // 3. 选择渠道（带重试）
      const maxRetries = 3;
      let lastError = null;

      for (let i = 0; i < maxRetries; i++) {
        try {
          const channel = await this.loadBalancer.selectChannel(channels, model);

          // 4. 转发请求
          const response = await this.forwardRequest(channel, body, request);

          // 5. 成功，重置失败计数
          await this.loadBalancer.resetHealth(channel.id, channels);

          // 6. 异步更新使用统计
          this.updateUsageAsync(user, body, response);

          return response;

        } catch (error) {
          lastError = error;
          console.error(`Attempt ${i + 1} failed:`, error.message);

          // 标记渠道失败
          if (error.channelId) {
            await this.loadBalancer.markFailure(error.channelId, channels);
          }

          // 如果还有重试机会，继续
          if (i < maxRetries - 1) {
            continue;
          }
        }
      }

      // 所有重试都失败
      return this.errorResponse(
        `All channels failed: ${lastError?.message || 'Unknown error'}`,
        503
      );

    } catch (error) {
      console.error('Proxy error:', error);
      return this.errorResponse(error.message, 500);
    }
  }

  /**
   * 转发请求到上游 API
   */
  async forwardRequest(channel, body, originalRequest) {
    const API_PATHS = {
      'openai-responses': '/v1/responses',
      'claude': '/v1/messages',
    };
    const apiPath = API_PATHS[channel.provider] || channel.apiPath || '/v1/chat/completions';
    const url = `${channel.baseUrl}${apiPath}`;

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${channel.apiKey}`,
    };

    // 如果是 Claude API，需要特殊处理
    if (channel.provider === 'claude') {
      headers['anthropic-version'] = '2023-06-01';
    }

    // Responses API 需要将 messages 转换为 input
    if (channel.provider === 'openai-responses') {
      const { messages, ...rest } = body;
      body = { ...rest, input: messages };
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let errBody = '';
      try { errBody = await response.text(); } catch (e) { errBody = String(e); }
      const error = new Error(`Upstream API error: ${response.status} [${url}] ${errBody.slice(0, 200)}`);
      error.channelId = channel.id;
      throw error;
    }

    // 如果是流式响应
    if (body.stream) {
      if (channel.provider === 'openai-responses') {
        // 将 Responses API SSE 转换为 Chat Completions SSE
        const transformed = convertResponsesStream(response.body);
        return new Response(transformed, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' },
        });
      }
      return new Response(response.body, {
        status: response.status,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // 非流式响应
    if (channel.provider === 'openai-responses') {
      const data = await response.json();
      // 将 Responses API 格式转换为 Chat Completions 格式
      const text = data.output?.find(o => o.type === 'message')
        ?.content?.find(c => c.type === 'output_text')?.text || '';
      const converted = {
        id: data.id,
        object: 'chat.completion',
        created: data.created_at,
        model: data.model,
        choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
        usage: {
          prompt_tokens: data.usage?.input_tokens || 0,
          completion_tokens: data.usage?.output_tokens || 0,
          total_tokens: data.usage?.total_tokens || 0,
        },
      };
      return new Response(JSON.stringify(converted), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // 非流式响应
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  /**
   * 异步更新使用统计
   */
  async updateUsageAsync(user, requestBody, response) {
    try {
      // 这里简化处理，实际应该解析响应获取真实 token 数
      const estimatedTokens = this.estimateTokens(requestBody);

      await this.configManager.updateUserUsage(user.apiKey, estimatedTokens);
    } catch (error) {
      console.error('Failed to update usage:', error);
    }
  }

  /**
   * 估算 token 数量（简化版）
   */
  estimateTokens(body) {
    const messages = body.messages || [];
    let totalChars = 0;

    for (const msg of messages) {
      if (msg.content) {
        totalChars += msg.content.length;
      }
    }

    // 粗略估算：4 个字符 ≈ 1 token
    return Math.ceil(totalChars / 4);
  }

  /**
   * 返回错误响应
   */
  errorResponse(message, status = 500) {
    return new Response(
      JSON.stringify({
        error: {
          message,
          type: 'proxy_error',
          code: status,
        },
      }),
      {
        status,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}

/**
 * 将 Responses API SSE 流转换为 Chat Completions SSE 流
 */
function convertResponsesStream(body) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';

  return body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;
        try {
          const evt = JSON.parse(raw);
          if (evt.type === 'response.output_text.delta') {
            const out = { object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: evt.delta }, finish_reason: null }] };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(out)}\n\n`));
          } else if (evt.type === 'response.completed') {
            const out = { object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(out)}\n\ndata: [DONE]\n\n`));
          }
        } catch (e) { /* ignore */ }
      }
    },
    flush(controller) {
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }
  }));
}
