"""
使用 CF AI Proxy 的 Python 示例
"""

import openai

# 配置代理
client = openai.OpenAI(
    api_key="sk-your-user-api-key",  # 替换成你在管理面板创建的用户 API Key
    base_url="https://your-worker.workers.dev/v1"
)

# 测试请求
response = client.chat.completions.create(
    model="claude-sonnet-4-5",
    messages=[
        {"role": "user", "content": "你好，请用中文介绍一下你自己"}
    ]
)

print(response.choices[0].message.content)

# 流式响应示例
print("\n--- 流式响应 ---")
stream = client.chat.completions.create(
    model="claude-sonnet-4-5",
    messages=[
        {"role": "user", "content": "写一首关于代码的诗"}
    ],
    stream=True
)

for chunk in stream:
    if chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)
