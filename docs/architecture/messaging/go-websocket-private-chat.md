---
title: Go WebSocket 私聊服务：身份认证与消息路由设计
description: 使用 Go WebSocket、Session 认证和 NATS 构建私聊服务，梳理消息协议、连接管理和服务端消息路由。
---

# Go WebSocket 私聊服务：身份认证与消息路由设计

## 一、问题背景

在实时私聊系统中，客户端之间需要建立可靠的消息传递机制。

如果直接使用 HTTP 轮询，客户端需要不断向服务端询问是否存在新消息，会产生额外请求开销，也无法提供良好的实时交互体验。

WebSocket 可以建立持久的双向通信连接：

- 客户端可以主动发送消息。
- 服务端可以主动推送消息。
- 连接建立后不需要反复创建 HTTP 请求。
- 适合聊天、通知和实时状态更新等场景。

但 WebSocket 本身只负责通信，并不负责用户身份认证、消息路由和消息持久化。

因此，一个私聊服务需要在 WebSocket 连接之上建立完整的业务协议。

## 二、整体架构

一个简单的私聊服务可以分为以下几个部分：

```text
                  ┌──────────────────┐
                  │     Browser      │
                  │                  │
                  │ WebSocket Client │
                  └────────┬─────────┘
                           │
                           │ WSS
                           │
                  ┌────────▼─────────┐
                  │    Go Backend    │
                  │                  │
                  │ Session Auth     │
                  │ WebSocket Handler│
                  │ Message Router   │
                  └────────┬─────────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
       ┌──────▼─────┐ ┌────▼─────┐ ┌────▼─────┐
       │  Database  │ │   NATS   │ │  Client  │
       │            │ │          │ │          │
       │ Users      │ │ Pub/Sub  │ │ Sessions │
       │ Sessions   │ │          │ │          │
       │ Messages   │ │          │ │          │
       └────────────┘ └──────────┘ └──────────┘
```

各组件职责：

| 组件       | 职责                             |
| ---------- | -------------------------------- |
| Go Backend | 处理 HTTP、WebSocket 和业务逻辑  |
| Session    | 验证当前连接对应的用户           |
| NATS       | 在不同服务实例之间转发消息       |
| Database   | 保存用户、Session 和聊天消息     |
| WebSocket  | 提供客户端与服务端之间的实时通信 |

如果系统只有一个后端实例，可以先使用进程内连接管理器。

当需要多个后端实例时，再引入 NATS 等消息中间件解决跨实例消息路由问题。

## 三、HTTP 路由设计

可以将服务端接口划分为：

| 路由             | 方法 | 作用                |
| ---------------- | ---- | ------------------- |
| `/`              | GET  | 首页和登录入口      |
| `/auth/login`    | GET  | 发起 OIDC 登录      |
| `/auth/callback` | GET  | 处理 OIDC 回调      |
| `/auth/logout`   | POST | 退出登录            |
| `/api/me`        | GET  | 获取当前用户        |
| `/ws`            | GET  | 建立 WebSocket 连接 |
| `/healthz`       | GET  | 健康检查            |

其中，`/ws` 不应作为一个匿名通信入口。

WebSocket 握手阶段就应该完成身份认证，确保连接与登录用户绑定。

## 四、WebSocket 身份认证

如果前端使用 Cookie Session 进行登录，可以让浏览器在建立 WebSocket 连接时自动携带符合域名和 Cookie 策略的 Cookie。

例如：

```javascript
const ws = new WebSocket("wss://chat.example.com/ws");
```

浏览器会根据 Cookie 的域名、路径、Secure 和 SameSite 等规则决定是否携带 Cookie。

服务端在升级连接前读取 Session：

```go
func handleWebSocket(
    w http.ResponseWriter,
    r *http.Request,
) {
    user, err := userFromRequest(r)
    if err != nil {
        http.Error(
            w,
            "unauthorized",
            http.StatusUnauthorized,
        )
        return
    }

    // 认证通过后再升级 WebSocket
}
```

这里的 `userFromRequest` 应复用 HTTP Session 认证逻辑，而不是为 WebSocket 单独设计一套身份体系。

### 为什么要在升级前认证

如果先升级 WebSocket，再验证身份，未授权连接已经占用了连接资源。

先认证再升级，可以更早拒绝非法请求。

此外，WebSocket 握手也应检查 `Origin`，限制允许建立连接的前端来源。

注意：Cookie 认证的 WebSocket 仍然需要考虑跨站 WebSocket 劫持风险，不能将 Origin 检查视为可有可无的步骤。

## 五、WebSocket 连接管理

一个用户可能存在多个连接，例如：

- 同时打开多个浏览器标签页。
- 在电脑和手机上同时登录。
- 网络断开后重新连接。

因此，不建议简单使用：

```go
map[string]*websocket.Conn
```

将一个用户映射到唯一连接。

更合理的设计是维护用户到连接集合的映射：

```go
type Hub struct {
    clients map[string]map[*Client]struct{}
    mu      sync.RWMutex
}
```

例如：

```text
user-1
 ├── connection-1
 ├── connection-2
 └── connection-3

user-2
 └── connection-4
```

连接建立后注册到 Hub，连接断开时从集合中删除。

实际实现中还需要定义：

- 连接注册和注销的并发安全。
- 连接写入的串行化。
- 慢客户端的处理策略。
- 心跳与超时。
- 服务关闭时的连接清理。

## 六、消息协议设计

客户端发送消息时，不应该允许客户端自行指定发送者身份。

可以定义客户端消息：

```json
{
  "to": "user-2",
  "ciphertext": "BASE64_ENCRYPTED_CONTENT"
}
```

其中：

- `to`：接收方用户标识。
- `ciphertext`：客户端加密后的消息内容。

服务端根据当前 WebSocket 连接绑定的认证用户确定发送者。

服务端推送消息：

```json
{
  "id": "message-uuid",
  "from": "user-1",
  "to": "user-2",
  "ciphertext": "BASE64_ENCRYPTED_CONTENT",
  "created_at": "2026-12-15T08:00:00Z"
}
```

这样可以避免客户端伪造 `from` 字段。

消息协议还可以逐步扩展：

- 消息类型。
- 客户端消息 ID。
- 服务端消息 ID。
- 发送确认。
- 已读状态。
- 消息时间戳。
- 协议版本。

建议在协议设计初期就区分客户端请求消息和服务端推送消息，避免字段含义混乱。

## 七、客户端加密与服务端职责

如果聊天系统采用端到端加密，客户端负责加密和解密消息。

基本流程：

```text
Sender Client
     |
     | 明文消息
     v
客户端加密
     |
     | ciphertext
     v
Go Backend
     |
     | 转发密文
     v
Receiver Client
     |
     | ciphertext
     v
客户端解密
     |
     | 明文消息
     v
显示消息
```

服务端只负责：

- 验证发送者身份。
- 校验消息格式。
- 确认接收方是否合法。
- 转发或持久化密文。
- 维护消息状态。

如果需要端到端加密，密钥协商、密钥轮换、设备管理和身份验证都需要单独设计。

仅仅将明文进行 Base64 编码并不构成加密。

## 八、NATS 跨实例消息路由

如果 Go 后端只有一个实例，可以直接通过内存中的 Hub 将消息推送给接收方。

但当后端部署多个实例时，问题就出现了：

```text
                Load Balancer
                      |
             ┌────────┴────────┐
             │                 │
       ┌─────▼─────┐     ┌─────▼─────┐
       │ Backend A │     │ Backend B │
       │           │     │           │
       │ User-1    │     │ User-2    │
       └───────────┘     └───────────┘
```

发送者连接在 Backend A，接收者连接在 Backend B。

Backend A 无法直接访问 Backend B 的内存连接集合。

可以使用 NATS Pub/Sub 进行消息转发。

例如，每个后端实例订阅用户消息主题：

```text
chat.user.user-1
chat.user.user-2
chat.user.user-3
```

当 Backend A 收到消息时：

1. 验证发送者身份。
2. 校验接收方。
3. 将消息发布到接收方主题。
4. Backend B 收到消息。
5. Backend B 查询本地连接集合。
6. 将消息推送给在线接收者。

伪代码：

```go
func publishMessage(
    to string,
    message ChatMessage,
) error {
    payload, err := json.Marshal(message)
    if err != nil {
        return err
    }

    subject := "chat.user." + to

    return nc.Publish(subject, payload)
}
```

订阅示意：

```go
func subscribeUser(
    userID string,
    callback func([]byte),
) (*nats.Subscription, error) {
    subject := "chat.user." + userID

    return nc.Subscribe(subject, func(msg *nats.Msg) {
        callback(msg.Data)
    })
}
```

这里的订阅粒度需要结合连接分布设计。

如果每个用户都在所有实例上订阅自己的主题，可能产生大量订阅关系。也可以设计实例级主题，再由实例维护本地在线用户集合。

对于要求消息可靠投递的系统，还需要评估 NATS JetStream 等持久化机制。普通 Pub/Sub 不能保证离线用户收到历史消息。

## 九、WebSocket 读写协程设计

使用 Gorilla WebSocket 时，一个连接通常采用独立读协程和写协程。

基本结构：

```text
             WebSocket Connection
                      |
             ┌────────┴────────┐
             │                 │
        Read Pump         Write Pump
             │                 │
             │                 │
       Client Message     Outbound Channel
             │                 │
             └────────┬────────┘
                      |
                 Client State
```

示例结构：

```go
type Client struct {
    conn *websocket.Conn

    send chan []byte

    userID string
}
```

使用缓冲 Channel：

```go
client := &Client{
    conn:  conn,
    send:  make(chan []byte, 64),
    userID: user.Sub,
}
```

读协程负责：

- 接收客户端消息。
- 解析 JSON。
- 校验消息字段。
- 执行业务消息处理。
- 处理 Ping/Pong。

写协程负责：

- 从 `send` Channel 获取消息。
- 写入 WebSocket。
- 发送心跳 Ping。
- 处理写入超时。

Gorilla WebSocket 对连接并发写入有约束，因此应保证同一连接的普通数据写入由单个写协程负责。

## 十、心跳与连接清理

WebSocket 是长连接，网络中断不一定会立即被应用感知。

可以通过 Ping/Pong 机制检测连接状态。

基本策略：

- 服务端定期发送 Ping。
- 客户端自动或主动返回 Pong。
- 服务端更新读取期限。
- 超时后关闭连接。
- 清理 Hub 中的连接记录。
- 取消对应 NATS 订阅。

例如：

```go
conn.SetReadLimit(64 * 1024)

conn.SetReadDeadline(
    time.Now().Add(pongWait),
)

conn.SetPongHandler(func(string) error {
    return conn.SetReadDeadline(
        time.Now().Add(pongWait),
    )
})
```

心跳周期、超时时间和代理层空闲超时需要相互匹配。

否则可能出现连接被 Nginx 或负载均衡提前关闭的情况。

## 十一、消息投递与离线处理

WebSocket 只能向在线连接推送消息。

如果接收方不在线，消息需要有明确的处理策略。

一种常见方案是先持久化消息，再尝试推送：

```text
接收消息
   |
   v
身份和权限校验
   |
   v
保存消息到数据库
   |
   v
发布到 NATS
   |
   v
接收方在线？
   |
  是/否
   |
   v
在线推送 / 等待后续拉取
```

这样即使接收方离线，也可以在重新连接后查询历史消息。

需要特别注意消息状态定义：

- 已接收：服务端接受了消息。
- 已持久化：消息已经写入数据库。
- 已投递：消息已经发送到接收方连接。
- 已读：接收方客户端确认用户已经阅读。

这些状态并不等价。

如果业务要求可靠投递，还需要设计消息 ID、幂等处理、重试和客户端确认机制。

## 十二、安全与资源限制

私聊服务需要特别关注以下问题：

### 1. 不能相信客户端提供的发送者 ID

发送者身份必须来自已认证 Session。

### 2. 校验接收方权限

不能只因为客户端知道某个用户 ID，就允许向其发送消息。

### 3. 限制消息大小

例如：

```go
conn.SetReadLimit(64 * 1024)
```

具体限制应根据业务消息大小确定。

### 4. 限制连接数量

防止单个用户或客户端建立大量连接，耗尽服务资源。

### 5. 防止慢客户端拖垮服务

如果发送 Channel 已满，应制定明确策略，例如断开慢连接或记录投递失败。

不能让消息写入无限阻塞。

### 6. 检查 Origin

只允许预期的前端来源建立连接。

### 7. 限制消息频率

对发送消息的频率和单用户资源使用量进行限制。

## 十三、总结

Go WebSocket 私聊服务需要的不只是一个 WebSocket Handler，而是一套完整的通信架构。

核心设计可以概括为：

- HTTP Session 负责用户身份认证。
- WebSocket 负责实时双向通信。
- Hub 负责管理当前实例的连接。
- NATS 负责不同实例之间的消息转发。
- 数据库负责消息持久化和离线查询。
- 客户端加密机制负责端到端消息保护。

需要特别明确几个边界：

1. WebSocket 连接建立不代表消息一定可靠送达。
2. NATS 普通 Pub/Sub 不等于持久化消息队列。
3. Base64 不等于加密。
4. 在线推送不等于已读。
5. 客户端不能决定消息发送者身份。

**核心原则：认证、连接管理、消息路由、消息持久化和端到端加密应当作为独立职责设计，再通过清晰的协议组合起来。**
