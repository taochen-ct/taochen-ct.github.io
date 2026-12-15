---
title: Go HTTP 中间件、ResponseWriter 与协议升级兼容
description: 通过包装 http.ResponseWriter 记录状态码，并理解 Flusher、Hijacker、Pusher 等可选接口对 WebSocket 与流式响应的影响。
---

# Go HTTP 中间件、ResponseWriter 与协议升级兼容

## 一、问题背景

在 Go HTTP 服务中，中间件经常需要记录请求处理结果，例如：

- HTTP 状态码。
- 响应耗时。
- 请求路径。
- 请求来源。
- 响应大小。

但 `http.ResponseWriter` 本身并没有提供直接获取最终响应状态码的方法。

因此，通常需要包装 `http.ResponseWriter`，在业务 Handler 写入响应时记录状态码。

例如：

```go
type statusWriter struct {
    http.ResponseWriter
    status int
}
```

这里使用了匿名嵌入，将原始 `ResponseWriter` 包装在自定义结构体中。

## 二、理解 http.ResponseWriter

`http.ResponseWriter` 是 Go HTTP Handler 用于构造 HTTP 响应的接口：

```go
type ResponseWriter interface {
    Header() Header
    Write([]byte) (int, error)
    WriteHeader(statusCode int)
}
```

三个方法分别负责：

| 方法            | 作用             |
| --------------- | ---------------- |
| `Header()`      | 获取响应 Header  |
| `Write()`       | 写入响应 Body    |
| `WriteHeader()` | 设置 HTTP 状态码 |

典型 Handler：

```go
func handler(w http.ResponseWriter, r *http.Request) {
    w.WriteHeader(http.StatusCreated)
    w.Write([]byte("created"))
}
```

业务 Handler 并不直接操作底层网络连接，而是通过 `ResponseWriter` 接口写入响应。

这也使得中间件可以通过包装接口的方式观察或改变响应行为。

## 三、为什么需要包装 ResponseWriter

假设需要在中间件中记录响应状态码：

```go
func loggingMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        next.ServeHTTP(w, r)

        // 这里无法直接知道最终状态码
    })
}
```

`ResponseWriter` 没有 `Status()` 方法。

因此，可以创建一个自定义类型，在业务 Handler 调用 `WriteHeader` 时记录状态码。

```go
type statusWriter struct {
    http.ResponseWriter
    status int
}

func (w *statusWriter) WriteHeader(code int) {
    w.status = code
    w.ResponseWriter.WriteHeader(code)
}
```

然后在中间件中使用：

```go
func loggingMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        sw := &statusWriter{
            ResponseWriter: w,
            status:         http.StatusOK,
        }

        next.ServeHTTP(sw, r)

        log.Printf("status=%d path=%s",
            sw.status,
            r.URL.Path,
        )
    })
}
```

这样，业务 Handler 调用 `WriteHeader` 时，中间件就可以记录状态码。

## 四、为什么需要默认状态码 200

HTTP Handler 不一定显式调用 `WriteHeader`。

例如：

```go
func handler(w http.ResponseWriter, r *http.Request) {
    w.Write([]byte("hello"))
}
```

这种情况下，Go HTTP Server 会在第一次写入响应 Body 时隐式发送：

```text
HTTP/1.1 200 OK
```

如果 Handler 既没有调用 `WriteHeader`，也没有调用 `Write`，响应结束时同样会使用默认的 200 状态码。

因此，包装结构体初始化时通常设置：

```go
status: http.StatusOK
```

否则，日志可能记录为 0。

## 五、WriteHeader 的调用过程

需要特别理解下面这段代码：

```go
func (w *statusWriter) WriteHeader(code int) {
    w.status = code
    w.ResponseWriter.WriteHeader(code)
}
```

它包含两个不同动作。

### 第一步：记录状态码

```go
w.status = code
```

修改的是包装对象自己的字段。

例如：

```go
sw := &statusWriter{
    ResponseWriter: w,
    status:         200,
}
```

当业务 Handler 调用：

```go
sw.WriteHeader(404)
```

包装对象中的 `status` 就变成 404。

### 第二步：调用底层 ResponseWriter

```go
w.ResponseWriter.WriteHeader(code)
```

这里调用的是原始 `ResponseWriter` 的 `WriteHeader` 方法。

它负责真正提交 HTTP 响应状态码。

因此，包装器并不是替代底层响应写入，而是在调用底层方法之前或之后增加额外逻辑。

## 六、为什么 Write 也需要重写

前面的实现还有一个问题：

```go
w.Write([]byte("hello"))
```

业务 Handler 直接调用 `Write` 时，不会经过包装器重写的 `WriteHeader` 方法。

因此，如果业务 Handler 没有显式调用 `WriteHeader`，包装器可能没有记录到状态码。

虽然默认值 200 能覆盖这个常见场景，但更完整的实现应该在第一次 `Write` 时主动记录默认状态码。

```go
func (w *statusWriter) Write(p []byte) (int, error) {
    if !w.wroteHeader {
        w.WriteHeader(http.StatusOK)
    }

    return w.ResponseWriter.Write(p)
}
```

这里需要增加一个字段：

```go
type statusWriter struct {
    http.ResponseWriter
    status      int
    wroteHeader bool
}
```

同时修改 `WriteHeader`：

```go
func (w *statusWriter) WriteHeader(code int) {
    if w.wroteHeader {
        return
    }

    w.status = code
    w.wroteHeader = true

    w.ResponseWriter.WriteHeader(code)
}
```

这样可以确保：

- 第一次调用 `WriteHeader` 时记录状态码。
- 重复调用 `WriteHeader` 不会覆盖已经提交的状态码。
- 直接调用 `Write` 时，会隐式记录 200。

## 七、完整实现

```go
type statusWriter struct {
    http.ResponseWriter

    status      int
    wroteHeader bool
}

func newStatusWriter(w http.ResponseWriter) *statusWriter {
    return &statusWriter{
        ResponseWriter: w,
        status:         http.StatusOK,
    }
}

func (w *statusWriter) WriteHeader(code int) {
    if w.wroteHeader {
        return
    }

    w.status = code
    w.wroteHeader = true

    w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(p []byte) (int, error) {
    if !w.wroteHeader {
        w.WriteHeader(http.StatusOK)
    }

    return w.ResponseWriter.Write(p)
}
```

配合中间件：

```go
func loggingMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(
        w http.ResponseWriter,
        r *http.Request,
    ) {
        sw := newStatusWriter(w)

        start := time.Now()

        next.ServeHTTP(sw, r)

        log.Printf(
            "method=%s path=%s status=%d duration=%s",
            r.Method,
            r.URL.Path,
            sw.status,
            time.Since(start),
        )
    })
}
```

## 八、http.Error 为什么也能被记录

业务 Handler 中经常使用：

```go
http.Error(
    w,
    "not found",
    http.StatusNotFound,
)
```

`http.Error` 内部会设置响应 Header、调用 `WriteHeader`，然后写入错误响应 Body。

因为传入的 `w` 是包装后的 `statusWriter`，所以调用链会经过：

```text
http.Error
    |
    v
statusWriter.WriteHeader(404)
    |
    v
记录 status = 404
    |
    v
原始 ResponseWriter.WriteHeader(404)
    |
    v
statusWriter.Write(body)
    |
    v
原始 ResponseWriter.Write(body)
```

因此，即使业务 Handler 统一使用 `http.Error` 返回错误，中间件也可以正常记录状态码。

## 九、ResponseWriter 的可选接口

标准 `http.ResponseWriter` 只有三个核心方法，但底层实现可能额外支持其他接口：

| 接口            | 用途                   |
| --------------- | ---------------------- |
| `http.Flusher`  | 将缓冲数据刷新到客户端 |
| `http.Hijacker` | 接管底层连接           |
| `http.Pusher`   | HTTP/2 Server Push     |
| `io.ReaderFrom` | 优化数据读取和写入     |

匿名嵌入只保留了 `http.ResponseWriter` 接口的方法集，不会自动暴露底层对象额外实现的所有接口。

### 1. Flusher

部分 HTTP Handler 需要通过 `http.Flusher` 主动刷新响应缓冲区。例如 SSE（Server-Sent Events）流式响应：

```go
flusher, ok := w.(http.Flusher)
if !ok {
    http.Error(
        w,
        "streaming unsupported",
        http.StatusInternalServerError,
    )
    return
}

fmt.Fprint(w, "data: hello\n\n")
flusher.Flush()
```

如果包装器没有实现 `Flush()`，业务 Handler 的类型断言会失败，流式刷新能力也就丢失了。

### 2. Hijacker

WebSocket 握手通常需要 `http.Hijacker` 接管底层 TCP 连接。

如果包装器只实现 `http.ResponseWriter`，没有暴露底层 `Hijacker` 能力，WebSocket 升级可能失败。

引入自定义包装器后，应检查项目是否使用：

- WebSocket。
- SSE。
- HTTP/2 Server Push。
- 其他需要底层连接控制的功能。

### 3. Pusher 与 ReaderFrom

HTTP/2 的 `http.Pusher` 和用于优化读写路径的 `io.ReaderFrom` 同样属于可选能力。包装器应根据实际使用场景决定是否转发。

需要注意：在包装器上无条件实现 `Hijacker`，并不意味着底层 Writer 一定支持它。接口能力应正确反映底层实现，否则类型断言成功但调用失败，问题会更隐蔽。

### 4. 设计建议

- 项目需要 WebSocket 或流式响应时，包装器必须兼容相应接口。
- 不需要的能力不必全部实现，按实际场景选择。
- 优先使用经过验证的响应记录实现，或者明确实现并转发所需接口。

## 十、测试建议

至少覆盖以下场景：

1. Handler 不显式调用 `WriteHeader`，直接写入内容。
2. Handler 调用 `http.Error`。
3. Handler 多次调用 `WriteHeader`。
4. Handler 使用 `http.Flusher`。
5. Handler 使用 WebSocket 升级。
6. Handler 写入空响应。

普通响应可以使用 `httptest.ResponseRecorder` 验证；WebSocket 升级场景需要真实 HTTP Server 和客户端进行集成测试。

## 十一、总结

Go 中间件通过包装 `http.ResponseWriter`，可以在不修改业务 Handler 的情况下记录 HTTP 状态码。

关键点：

1. `http.ResponseWriter` 本身没有状态码读取方法。
2. 包装器可以通过重写 `WriteHeader` 记录状态码。
3. 第一次调用 `Write` 时会隐式产生默认的 200。
4. 应防止重复调用 `WriteHeader` 覆盖已记录状态码。
5. `http.Error` 同样会经过包装器的 `WriteHeader`。
6. 包装器还需要考虑 `Flusher`、`Hijacker` 等可选接口能力。

**核心原则：ResponseWriter 包装不仅是增加一个状态码字段，还必须正确保留底层响应对象的行为和能力。**
