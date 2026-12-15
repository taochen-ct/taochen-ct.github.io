---
title: Go HTTP 服务中 CORS 中间件没有真正生效的问题
description: 排查 Go net/http 服务中已经创建 CORS 中间件，但实际 Server.Handler 没有使用包装后的 Handler 导致跨域请求失败的问题。
date: 2026-12-15
tags:
  - Go
  - HTTP
  - CORS
  - 后端开发
---

# Go HTTP 服务中 CORS 中间件没有真正生效的问题

## 1. 问题背景

在使用 Go 标准库 `net/http` 开发后端服务时，通常会通过中间件处理 CORS、日志、认证、安全响应头等横切逻辑。

一次前后端分离部署中，前端运行在 Cloudflare Workers 提供的域名下，后端使用独立域名。

浏览器请求后端接口时出现跨域错误：

```text
Access to fetch at 'https://chat.example.com/api/me'
from origin 'https://frontend.example.workers.dev'
has been blocked by CORS policy:

No 'Access-Control-Allow-Origin' header is present
```

检查后端代码时，发现已经创建了 CORS 中间件，但实际 HTTP Server 并没有使用它。

这是一个容易忽略的问题：**中间件创建成功，不代表中间件已经接入请求处理链。**

## 2. 问题代码

当时的代码结构可以简化为：

```go
mux := http.NewServeMux()

mux.HandleFunc("/", handleHome)
mux.HandleFunc("/api/me", handleMe)

// 创建 CORS 包装后的 Handler
handler := corsMiddleware(mux)

// 创建 HTTP Server
server := &http.Server{
    Addr:    ":8080",
    Handler: securityHeaders(mux),
}
```

问题出在：

```go
handler := corsMiddleware(mux)
```

虽然已经创建了包装后的 `handler`，但是创建 Server 时却使用：

```go
Handler: securityHeaders(mux)
```

这意味着实际请求经过的处理链是：

```text
HTTP Request
     |
     v
securityHeaders
     |
     v
ServeMux
     |
     v
业务 Handler
```

而不是预期的：

```text
HTTP Request
     |
     v
securityHeaders
     |
     v
corsMiddleware
     |
     v
ServeMux
     |
     v
业务 Handler
```

`corsMiddleware` 根本没有参与实际请求处理。

## 3. 修复方式

最直接的修复方式是使用已经创建的 `handler`：

```go
mux := http.NewServeMux()

mux.HandleFunc("/", handleHome)
mux.HandleFunc("/api/me", handleMe)

handler := corsMiddleware(mux)

server := &http.Server{
    Addr:    ":8080",
    Handler: securityHeaders(handler),
}
```

此时请求处理链变为：

```text
HTTP Request
     |
     v
securityHeaders
     |
     v
corsMiddleware
     |
     v
ServeMux
     |
     v
业务 Handler
```

也可以直接组合：

```go
server := &http.Server{
    Addr:    ":8080",
    Handler: securityHeaders(corsMiddleware(mux)),
}
```

两种方式的核心都是确保 Server.Handler 最终引用经过 CORS 包装的 Handler。

## 4. 理解 Go HTTP 中间件的组合

Go 标准库的 HTTP 中间件通常采用函数包装的方式实现。

典型定义：

```go
func middleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        // 请求处理前逻辑

        next.ServeHTTP(w, r)

        // 请求处理后逻辑
    })
}
```

例如：

```go
func securityHeaders(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        w.Header().Set("X-Content-Type-Options", "nosniff")

        next.ServeHTTP(w, r)
    })
}
```

CORS 中间件也遵循相同模式：

```go
func corsMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        origin := r.Header.Get("Origin")

        if origin == "https://frontend.example.workers.dev" {
            w.Header().Set(
                "Access-Control-Allow-Origin",
                origin,
            )
            w.Header().Set(
                "Access-Control-Allow-Credentials",
                "true",
            )
            w.Header().Set(
                "Vary",
                "Origin",
            )
        }

        if r.Method == http.MethodOptions {
            w.Header().Set(
                "Access-Control-Allow-Methods",
                "GET, POST, OPTIONS",
            )
            w.Header().Set(
                "Access-Control-Allow-Headers",
                "Content-Type, Authorization",
            )

            w.WriteHeader(http.StatusNoContent)
            return
        }

        next.ServeHTTP(w, r)
    })
}
```

以上代码是简化示例。实际使用时，还需要根据业务允许的来源、请求方法和请求头制定策略。

## 5. 中间件执行顺序

中间件通常通过嵌套函数组合：

```go
handler := securityHeaders(
    corsMiddleware(
        loggingMiddleware(mux),
    ),
)
```

对应的执行顺序：

```text
请求进入
   |
   v
securityHeaders
   |
   v
corsMiddleware
   |
   v
loggingMiddleware
   |
   v
mux
   |
   v
业务 Handler
```

响应返回时，包装函数中 `next.ServeHTTP` 之后的逻辑会按相反方向执行。

因此，中间件顺序不仅影响请求处理，也可能影响响应头、日志和错误处理。

对于 CORS，需要特别注意：

- OPTIONS 预检请求必须能进入 CORS 中间件。
- CORS 响应头应在业务 Handler 返回之前设置。
- 如果中间件提前返回，需要确保预检响应也包含必要的 CORS 响应头。
- 如果使用 Cookie 等凭据，不能将 `Access-Control-Allow-Origin` 设置为 `*`。

## 6. 如何排查 CORS 中间件是否生效

### 6.1 检查实际 Server.Handler

首先检查：

```go
server := &http.Server{
    Handler: xxx,
}
```

确认最终传入的 Handler 是否包含所有预期中间件。

不要只检查中间件函数有没有定义，或者有没有执行包装赋值。

### 6.2 使用 curl 模拟预检请求

浏览器跨域请求可能先发送 OPTIONS 预检请求。

可以使用：

```bash
curl -i -X OPTIONS \
  'https://chat.example.com/api/me' \
  -H 'Origin: https://frontend.example.workers.dev' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: content-type'
```

重点检查响应中是否包含：

```text
Access-Control-Allow-Origin
Access-Control-Allow-Methods
Access-Control-Allow-Headers
```

如果请求需要 Cookie，还需要检查：

```text
Access-Control-Allow-Credentials: true
```

### 6.3 检查实际 GET 请求

```bash
curl -i \
  'https://chat.example.com/api/me' \
  -H 'Origin: https://frontend.example.workers.dev'
```

注意，curl 不会像浏览器一样自动执行 CORS 安全限制，但可以用于检查服务端返回的响应头。

### 6.4 区分 CORS 与其他错误

并不是所有浏览器跨域错误都意味着 CORS 中间件没有接入。

还需要排查：

- Nginx 是否拦截或修改响应。
- OPTIONS 是否被反向代理错误处理。
- 请求是否进入了预期的 Go 服务。
- 是否存在重定向。
- 认证失败或业务错误响应是否缺少 CORS 响应头。

## 7. 总结

这次问题的根本原因不是 CORS 中间件实现错误，而是创建了包装后的 Handler，却没有将它传递给 HTTP Server。

在 Go 的中间件设计中：

```go
handler := middleware(mux)
```

只是在内存中创建了一个新的 Handler，并不会自动修改原来的 `mux`。

真正决定请求处理链的是：

```go
http.Server{
    Handler: handler,
}
```

因此，排查 Go HTTP 中间件问题时，除了检查中间件实现，还应该沿着 `http.Server.Handler` 向下检查完整的 Handler 包装链。

**中间件被定义、被创建和被实际执行，是三个不同的概念。**
