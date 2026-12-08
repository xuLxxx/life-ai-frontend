# README

`@umijs/max` 模板项目，更多功能参考 [Umi Max 简介](https://umijs.org/docs/max/introduce)

## 同域部署

浏览器只访问 `app.xxx.com`：

- `/`、页面路由：Nginx 托管 Umi SPA
- `/api/*`：Nginx 反向代理到 Nest，并去掉 `/api` 前缀

开发环境由 `.umirc.ts` 的 proxy 实现同样的路由，后端默认地址为 `http://127.0.0.1:3000`。

生产镜像构建：

```powershell
docker build -t life-ai-frontend .
docker run --rm -p 80:80 -e BACKEND_UPSTREAM=http://backend:3000 life-ai-frontend
```

`BACKEND_UPSTREAM` 必须能从前端容器访问。容器入口会把 `deploy/nginx.conf.template` 渲染为 Nginx 配置。

后端为 refreshToken Cookie 使用以下属性：

- `HttpOnly`
- `Secure`（生产 HTTPS 环境）
- `SameSite=Lax` 或 `SameSite=Strict`
- `Path=/api/auth`
- 不设置跨域 `Domain`，保持为 `app.xxx.com` 的 host-only Cookie

refreshToken 接口由 Cookie 鉴权；accessToken 只存内存，并由前端通过 Bearer Header 发送。
