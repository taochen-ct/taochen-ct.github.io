---
title: Nginx 多个前端项目共用服务器时的路径前缀与 SPA 路由配置
description: 使用 Nginx 在不同端口部署多个前端项目，处理访问前缀、静态资源路径、SPA 回退和 API 反向代理。
date: 2026-12-15
tags:
  - Nginx
  - 前端部署
  - 反向代理
  - 运维
---

# Nginx 多个前端项目共用服务器时的路径前缀与 SPA 路由配置

## 1. 问题背景

在一台服务器上部署多个前端项目时，可以通过不同端口、域名或 URL 路径区分不同应用。

本次部署场景中，两个前端项目分别使用 Nginx 的不同监听端口：

| 端口 | 项目     | URL 前缀      | 静态文件目录                     |
| ---- | -------- | ------------- | -------------------------------- |
| 5173 | 登录前端 | `/app-login/` | `/app/demo/portal/current`      |
| 8002 | 业务前端 | `/app-biz/`   | `/app/demo/biz-static` |

两个项目有不同的构建产物特点：

- 登录前端构建时没有包含 `/app-login/` 前缀。
- 业务前端构建时已经包含 `/app-biz/` 前缀。

部署时希望尽量不修改前端构建配置，而是在 Nginx 层处理访问路径。

这类问题的关键不是简单地给请求增加一个前缀，而是要区分：

1. 浏览器访问的 URL。
2. HTML 中引用的静态资源 URL。
3. Nginx 实际查找的文件系统路径。
4. SPA 前端路由。
5. API 请求路径。

## 2. 理解 URL 前缀与文件系统路径

假设 Nginx 配置：

```nginx
server {
    listen 5173;
    root /app/demo/portal/current;
}
```

浏览器访问：

```text
http://example.com:5173/assets/index.js
```

Nginx 默认会尝试读取：

```text
/app/demo/portal/current/assets/index.js
```

如果希望通过：

```text
http://example.com:5173/app-login/assets/index.js
```

访问同一个文件，就需要明确 URL 与文件系统路径之间的映射关系。

这里有两种不同思路：

**思路 A：保留 URL 前缀，映射时剥离前缀。**

```text
浏览器请求：
/app-login/assets/index.js

Nginx 查找：
/app/demo/portal/current/assets/index.js
```

**思路 B：URL 前缀与文件系统目录保持一致。**

```text
浏览器请求：
/app-login/assets/index.js

Nginx 查找：
/app/demo/portal/current/app-login/assets/index.js
```

两种方式都可以，但必须与实际构建产物目录结构匹配。

## 3. 登录前端：构建产物不包含 URL 前缀

### 3.1 部署要求

登录前端的静态文件目录：

```text
/app/demo/portal/current/
├── index.html
├── assets/
│   ├── index.js
│   └── index.css
└── favicon.ico
```

希望用户通过以下地址访问：

```text
http://example.com:5173/app-login/
```

但不希望重新构建前端，也不希望把静态文件移动到 `app-login` 子目录。

因此需要让 Nginx 保留浏览器 URL 中的 `/app-login/`，同时在文件查找时剥离该前缀。

### 3.2 先处理入口路径

```nginx
server {
    listen 5173;
    server_name _;

    root /app/demo/portal/current;
    index index.html;

    absolute_redirect off;

    location = /app-login {
        return 302 /app-login/;
    }
}
```

这里将不带尾部斜杠的入口统一跳转到 `/app-login/`。

### 3.3 处理带前缀的请求

对于：

```text
/app-login/assets/index.js
```

需要映射到：

```text
/app/demo/portal/current/assets/index.js
```

可以使用 `rewrite`：

```nginx
location ^~ /app-login/ {
    rewrite ^/app-login/(.*)$ /$1 break;

    try_files $uri $uri/ /index.html;
}
```

这里有几个关键点：

- `rewrite` 将内部 URI 中的 `/app-login/` 前缀去掉。
- `break` 表示停止当前 rewrite 指令集，并继续在当前 location 中处理。
- `try_files` 先尝试查找实际静态文件。
- 文件不存在时回退到 SPA 入口。

例如：

| 浏览器请求                    | 内部 URI            | 文件系统路径           |
| ----------------------------- | ------------------- | ---------------------- |
| `/app-login/`                 | `/`                 | `.../index.html`       |
| `/app-login/assets/index.js`  | `/assets/index.js`  | `.../assets/index.js`  |
| `/app-login/assets/index.css` | `/assets/index.css` | `.../assets/index.css` |

实际使用时，必须根据构建产物验证静态资源 URL 和入口文件的映射关系。

### 3.4 SPA 路由回退

单页应用通常由前端路由管理页面路径。

例如：

```text
/app-login/user/profile
/app-login/settings
```

这些路径可能并不存在于文件系统中。

因此，Nginx 需要将它们回退到 `index.html`，由前端路由接管。

需要注意，不能把所有请求无差别地回退到入口文件。例如，某个 JS 文件不存在时，如果也返回 HTML，浏览器可能报 MIME 类型错误或 JavaScript 语法错误。

生产环境可以进一步将静态资源目录与前端路由分开处理，并为缺失的静态文件返回 404。

## 4. Nginx 内部重定向循环

历史配置调整过程中曾出现：

```text
rewrite or internal redirection cycle while internally redirecting to "/app-login/index.html"
```

这类错误通常意味着请求在内部重定向和 `try_files` 回退过程中形成了循环。

例如，当前 location 将请求回退到：

```text
/app-login/index.html
```

但这个 URI 再次匹配相同 location，经过 rewrite 后又进入相同的回退逻辑，就可能形成循环。

排查时重点检查：

1. `try_files` 最后一个参数。
2. `rewrite` 是否改变了当前 URI。
3. 回退 URI 是否再次匹配当前 location。
4. `index.html` 是否真实存在。
5. 是否有其他 location 对同一路径进行二次改写。

不要仅仅通过不断修改 `try_files` 的最后一个参数来解决问题。应先明确每次内部跳转后的 URI 和 location 匹配结果。

## 5. 业务前端：构建产物已经包含 URL 前缀

另一个项目的情况不同。

静态目录：

```text
/app/demo/biz-static/
├── index.html
└── ...
```

前端构建时已经配置了：

```text
/app-biz/
```

也就是说，HTML 中的静态资源引用已经带有 `/app-biz/` 前缀。

这种情况下，不能直接套用登录前端的前缀剥离逻辑。

如果 Nginx 再次剥离或重复添加前缀，就可能造成资源路径不正确。

### 5.1 关键区别

登录前端：

```text
构建资源路径：/assets/index.js
访问路径：    /app-login/assets/index.js
```

业务前端：

```text
构建资源路径：/app-biz/assets/index.js
访问路径：    /app-biz/assets/index.js
```

两者虽然都通过 URL 前缀访问，但 Nginx 的处理方式不应该完全相同。

配置之前，先检查构建产物：

```bash
grep -oE '(src|href)="[^"]+"' \
  /app/demo/biz-static/index.html
```

确认 HTML 中实际生成的资源路径，再决定是否需要 rewrite。

## 6. API 请求与静态资源分离

除了静态资源，前端项目通常还需要访问后端 API。

历史配置中还存在一个独立需求：

```text
/app-legacy/api
```

需要在 Nginx 内部转换为：

```text
/api
```

而其他请求仍然由静态文件服务处理。

可以使用精确或前缀 location 区分 API：

```nginx
location ^~ /app-legacy/api/ {
    rewrite ^/app-legacy/api/(.*)$ /api/$1 break;

    proxy_pass http://127.0.0.1:后端端口;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

这里需要根据后端实际 API 路由确认是否保留 `/api` 前缀。

`proxy_pass` 是否带 URI 部分，也会影响 Nginx 向上游传递的请求路径。不要在没有确认 URI 映射的情况下随意组合 rewrite 和 proxy_pass。

其他路径则可以由静态文件服务处理：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

API location 和静态资源 location 应明确分离，避免 API 请求意外回退到前端 `index.html`。

## 7. 推荐的排查方法

遇到多前端路径前缀问题时，建议按以下顺序排查。

### 第一步：检查构建产物

```bash
cat /path/to/frontend/index.html
```

确认：

- JS 资源路径。
- CSS 资源路径。
- 图片路径。
- 是否包含部署前缀。
- 前端路由是否使用对应的 basename 或 base path。

### 第二步：检查文件系统结构

```bash
find /app/demo/portal/current -maxdepth 3 -type f
```

确认 Nginx 最终应该读取哪个文件。

### 第三步：检查 Nginx 配置

```bash
nginx -t
```

确认语法正确后，再执行 reload：

```bash
nginx -s reload
```

如果由 systemd 管理，也可以使用：

```bash
systemctl reload nginx
```

### 第四步：逐个测试 URL

```bash
curl -I http://127.0.0.1:5173/app-login/

curl -I http://127.0.0.1:5173/app-login/assets/index.js

curl -I http://127.0.0.1:8002/app-biz/
```

对于 API，还需要检查：

- HTTP 状态码。
- 实际上游请求路径。
- 返回内容是否来自后端。
- 是否意外返回了前端 HTML。

### 第五步：查看错误日志

```bash
tail -f /var/log/nginx/error.log
```

对于 rewrite 或内部重定向循环，错误日志通常比浏览器控制台更容易定位问题。

## 8. 总结

多个前端项目共用 Nginx 时，路径前缀配置不能只考虑入口 URL。

需要同时考虑：

- URL 前缀。
- 前端构建时的 base path。
- 静态文件真实目录。
- SPA 路由回退。
- API 反向代理。
- Nginx 内部 rewrite 和 location 匹配。

最重要的原则是：

**先确认前端构建产物中的资源路径，再设计 Nginx 的 URL 映射，不要对所有项目使用同一种前缀处理方式。**

对于构建产物不带前缀的项目，可以考虑在 Nginx 层剥离前缀；对于构建产物已经包含前缀的项目，则应保留与构建配置一致的路径映射。

本文记录了实际部署需求和历史排查问题。由于没有完整的最终配置及验证结果，文中的配置片段属于方案示例，不代表两个项目最终都已部署验证通过。
