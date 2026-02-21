/**
 * 使用 CF AI Proxy 的 Node.js 示例
 */

import OpenAI from 'openai';

// 配置代理
const client = new OpenAI({
  apiKey: 'sk-your-user-api-key',  // 替换成你在管理面板创建的用户 API Key
  baseURL: 'https://your-worker.workers.dev/v1',
});

async function testProxy() {
  console.log('🚀 测试 CF AI Proxy...\n');

  // 测试 1: 普通请求
  console.log('📝 测试 1: 普通请求');
  const response = await client.chat.completions.create({
    model: 'claude-sonnet-4-5',
    messages: [
      { role: 'user', content: '你好，请用中文介绍一下你自己' }
    ],
  });

  console.log('✅ 响应:', response.choices[0].message.content);
  console.log('\n');

  // 测试 2: 流式响应
  console.log('📝 测试 2: 流式响应');
  const stream = await client.chat.completions.create({
    model: 'claude-sonnet-4-5',
    messages: [
      { role: 'user', content: '写一首关于代码的诗' }
    ],
    stream: true,
  });

  process.stdout.write('✅ 流式输出: ');
  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content || '';
    process.stdout.write(content);
  }

  console.log('\n\n🎉 测试完成！');
}

testProxy().catch(console.error);
