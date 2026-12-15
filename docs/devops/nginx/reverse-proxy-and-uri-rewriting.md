---
title: Nginx 反向代理、URI 重写与静态资源路由
description: 理解 Nginx location 匹配、rewrite、proxy_pass URI 拼接和 SPA 静态资源回退。
---

# Nginx 反向代理、URI 重写与静态资源路由

Nginx 经常同时承担静态资源服务器和 API 反向代理的职责。

在前端项目部署中，一个常见需求是：

- `/` 返回前端静态页面。
- `/ant_home/api` 转发到后端 `/api`。
- 静态资源继续由 Nginx 提供。
- 前端路由刷新时回退到 `index.html`。

这类配置最容易出问题的地方，是 `location` 匹配和 `proxy_pass` 的 URI 拼接规则。

## 1. location 匹配规则

Nginx 常见的 location 类型包括：

```nginx
location = /path {
    # 精确匹配
}

location ^~ /api/ {
    # 前缀匹配，优先于正则匹配
}

location / {
    # 普通前缀匹配
}

location ~ \.php$ {
    # 正则匹配
}
```

常见匹配优先级可以概括为：

1. 精确匹配 `=`
2. 最长前缀匹配
3. 如果最长前缀没有 `^~`，再检查正则 location
4. 没有正则匹配时，使用此前选中的前缀 location

因此，配置多个 API 和静态资源 location 时，应该明确它们的匹配边界。

## 2. proxy_pass 的 URI 拼接

`proxy_pass` 是否包含 URI 部分，会影响请求转发结果。

假设客户端请求：

```text
/ant_home/api/users
```

### 2.1 proxy_pass 不带 URI

```nginx
location /ant_home/api/ {
    proxy_pass http://backend;
}
```

这种形式通常会将原始 URI 转发给上游：

```text
/ant_home/api/users
```

### 2.2 proxy_pass 带 URI

```nginx
location /ant_home/api/ {
    proxy_pass http://backend/api/;
}
```

由于 `proxy_pass` 带有 URI 部分，Nginx 会将匹配到的 location 前缀替换为指定 URI。

结果是：

```text
/api/users
```

因此，如果希望：

```text
/ant_home/api/users
```

转发为：

```text
/api/users
```

可以使用第二种方式。

需要特别注意斜杠、location 前缀和目标 URI 的组合，不要只凭直觉判断转发结果。

## 3. 使用 rewrite 实现路径转换

也可以显式使用 rewrite：

```nginx
location ^~ /ant_home/api/ {
    rewrite ^/ant_home/api/(.*)$ /api/$1 break;

    proxy_pass http://backend;
}
```

这里的 `break` 表示停止当前 rewrite 指令处理，并继续在当前 location 中处理请求。

与 `last` 不同，`last` 会重新进行 location 匹配。

两者的区别：

| 指令     | 行为                                     |
| -------- | ---------------------------------------- |
| `break`  | 停止当前 rewrite 处理，继续当前 location |
| `last`   | 修改 URI 后重新进行 location 匹配        |
| `return` | 直接返回响应或重定向                     |

如果使用 `last`，新的 URI 可能进入另一个 location，从而改变后续代理行为。

## 4. 静态页面与 API 分离

一个简单的部署配置可以写成：

```nginx
server {
    listen 8002;
    server_name _;

    root /app/frontend;
    index index.html;

    location ^~ /ant_home/api/ {
        proxy_pass http://127.0.0.1:8080/api/;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

这里：

- API 请求由代理 location 处理。
- 其他请求先查找本地文件。
- 文件不存在时回退到 SPA 的 `index.html`。

如果前端构建产物已经包含 `/ant_home/` 前缀，还需要根据实际静态目录布局调整 `root`、`alias` 和资源请求路径，不能直接套用上述配置。

## 5. root 与 alias 的区别

`root` 会将请求 URI 拼接到根目录后面。

例如：

```nginx
location /static/ {
    root /app/frontend;
}
```

请求：

```text
/static/app.js
```

对应文件：

```text
/app/frontend/static/app.js
```

而 `alias` 会用指定目录替换匹配的 location 前缀：

```nginx
location /static/ {
    alias /app/assets/;
}
```

同样的请求对应：

```text
/app/assets/app.js
```

两者适用场景不同，配置时需要注意尾部斜杠。

## 6. 常见故障：rewrite 循环

例如：

```nginx
location / {
    try_files $uri /index.html;
}
```

如果 `index.html` 本身无法正确定位，或者内部重定向再次进入相同的处理逻辑，就可能出现循环。

排查时应关注：

1. `root` 是否指向真正包含 `index.html` 的目录。
2. `try_files` 的最后一个参数是否正确。
3. `location` 是否发生内部重定向。
4. `alias` 与 `try_files` 是否组合错误。
5. Nginx 错误日志中的 internal redirection 信息。

不要通过无限增加 rewrite 规则来解决路径问题。先明确每个请求最终应该映射到哪个文件或上游 URI。

## 7. 配置验证

修改配置后先执行：

```bash
nginx -t
```

确认语法正确后再 reload：

```bash
nginx -s reload
```

然后使用 curl 验证：

```bash
curl -i http://127.0.0.1:8002/
curl -i http://127.0.0.1:8002/ant_home/api/health
curl -i http://127.0.0.1:8002/static/app.js
```

重点检查：

- API 上游收到的 URI。
- 静态资源是否返回正确内容。
- SPA 路由刷新是否正常。
- 是否出现 301、302 或内部重定向循环。

## 总结

Nginx 路径问题的核心不是 rewrite 指令本身，而是请求 URI 在整个处理链路中的变化。

排查时应依次明确：

1. 请求命中了哪个 location。
2. URI 是否被 rewrite 修改。
3. 是否发生重新匹配。
4. proxy_pass 如何拼接上游 URI。
5. 静态文件最终映射到哪个磁盘路径。

理解这些规则之后，多前端、多 API 前缀和 SPA 部署就更容易维护。
