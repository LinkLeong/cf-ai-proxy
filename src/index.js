/**
 * Cloudflare Workers AI API Proxy
 * 主入口文件
 */

import { ConfigManager } from './config.js';
import { LoadBalancer } from './loadbalancer.js';
import { AuthMiddleware } from './auth.js';
import { ProxyHandler } from './proxy.js';
import { AdminHandler } from './admin.js';

export default {
  async fetch(request, env, ctx) {
    // 初始化模块
    const configManager = new ConfigManager(env.KV);
    const loadBalancer = new LoadBalancer(env.KV);
    const authMiddleware = new AuthMiddleware(configManager);
    const proxyHandler = new ProxyHandler(configManager, loadBalancer);
    const adminHandler = new AdminHandler(configManager);

    const url = new URL(request.url);
    const pathname = url.pathname;

    // CORS 预检请求
    if (request.method === 'OPTIONS') {
      return handleCORS();
    }

    // 健康检查
    if (pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 管理 API
    if (pathname.startsWith('/admin/')) {
      const isAdmin = await authMiddleware.authenticateAdmin(request, env.ADMIN_API_KEY);

      if (!isAdmin) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return adminHandler.handleAdmin(request, pathname);
    }

    // 模型列表
    if (pathname === '/v1/models') {
      const authResult = await authMiddleware.authenticate(request);
      if (!authResult.success) {
        return new Response(JSON.stringify({ error: { message: authResult.error } }), {
          status: authResult.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const channels = await configManager.getChannels();
      const models = [...new Set(channels.filter(c => c.enabled).flatMap(c => c.models || []))];
      return new Response(JSON.stringify({
        object: 'list',
        data: models.map(id => ({ id, object: 'model', owned_by: 'cf-ai-proxy' }))
      }), { headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
    }

    // 代理 API
    if (pathname === '/v1/chat/completions') {
      // 认证
      const authResult = await authMiddleware.authenticate(request);

      if (!authResult.success) {
        return new Response(
          JSON.stringify({ error: { message: authResult.error } }),
          {
            status: authResult.status,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }

      // 处理代理请求
      return proxyHandler.handleProxy(request, authResult.user);
    }

    // 默认响应
    return new Response(
      JSON.stringify({
        name: 'CF AI Proxy',
        version: '1.0.0',
        endpoints: {
          proxy: 'POST /v1/chat/completions',
          admin: {
            channels: 'GET/POST /admin/channels',
            channel: 'PUT/DELETE /admin/channels/:id',
            users: 'POST /admin/users',
          },
          health: 'GET /health',
        },
      }),
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
  },
};

/**
 * 处理 CORS
 */
function handleCORS() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}
