---
title: OpenCode Docker 部署：从独立模式切换到 Server 模式
description: 在 Docker 容器中以 Server 模式运行 OpenCode，配置监听地址、端口、访问密码和容器进程管理。
---

# OpenCode Docker 部署：从独立模式切换到 Server 模式

## 一、问题背景

OpenCode 除了可以作为命令行工具直接使用，也支持以 Server 模式运行。

在 Docker 环境中部署时，两种运行方式对应不同的使用场景：

- 独立模式：主要面向终端交互。
- Server 模式：启动 HTTP 服务，允许其他客户端通过网络访问。

如果希望将 OpenCode 部署为一个长期运行的容器服务，就需要配置监听地址、端口、访问认证和容器进程管理。

## 二、从独立模式切换到 Server 模式

一种常见的独立模式启动方式是：

```dockerfile
ENTRYPOINT ["/usr/bin/tini", "--", "opencode", "--standalone"]
```

切换到 Server 模式后，可以使用：

```dockerfile
ENTRYPOINT [
    "/usr/bin/tini",
    "--",
    "opencode",
    "serve",
    "--hostname",
    "0.0.0.0",
    "--port",
    "4096"
]
```

这里最重要的是：

```bash
opencode serve
```

它会启动 OpenCode HTTP Server，而不是直接进入普通的终端交互流程。

## 三、监听地址与端口

Server 模式需要明确指定监听地址：

```bash
opencode serve \
    --hostname 0.0.0.0 \
    --port 4096
```

参数含义：

| 参数         | 作用                 |
| ------------ | -------------------- |
| `--hostname` | HTTP Server 监听地址 |
| `--port`     | HTTP Server 监听端口 |

容器中通常需要使用：

```text
0.0.0.0
```

而不是：

```text
127.0.0.1
```

原因是：

- `127.0.0.1` 只允许容器内部通过回环地址访问。
- `0.0.0.0` 表示监听容器内所有网络接口。
- Docker 可以通过端口映射将容器端口暴露给宿主机或其他网络。

例如：

```bash
docker run -d \
    --name opencode \
    -p 4096:4096 \
    my-opencode
```

之后可以通过宿主机地址访问对应端口。

需要注意，监听 `0.0.0.0` 并不意味着服务自动获得公网访问能力。实际可达范围还受到 Docker 网络、防火墙和宿主机端口映射等因素影响。

## 四、配置 Server 访问密码

如果服务需要通过网络访问，应当配置认证信息。

例如：

```dockerfile
ENV OPENCODE_SERVER_PASSWORD=change-me
```

也可以在运行容器时注入：

```bash
docker run -d \
    --name opencode \
    -p 4096:4096 \
    -e OPENCODE_SERVER_PASSWORD='your-password' \
    my-opencode
```

相比将密码直接写入 Dockerfile，运行时注入通常更适合生产环境。

原因包括：

- 避免将密码写入镜像构建文件。
- 可以在不同部署环境使用不同凭据。
- 减少凭据随镜像分发的风险。

生产环境建议使用 Docker Secrets 或外部密钥管理系统，并避免将密码输出到日志。

## 五、完整 Dockerfile 示例

```dockerfile
FROM your-opencode-base-image

WORKDIR /workspace

ENTRYPOINT [
    "/usr/bin/tini",
    "--",
    "opencode",
    "serve",
    "--hostname",
    "0.0.0.0",
    "--port",
    "4096"
]
```

运行时注入密码：

```bash
docker run -d \
    --name opencode \
    -p 127.0.0.1:4096:4096 \
    -e OPENCODE_SERVER_PASSWORD='your-password' \
    -v "$PWD/workspace:/workspace" \
    my-opencode
```

这里将宿主机端口绑定到 `127.0.0.1`，意味着只能从宿主机本地访问该端口。

如果需要让其他机器访问，应结合实际网络环境调整绑定地址，并通过防火墙或反向代理限制访问范围。

## 六、为什么使用 tini

Docker 容器通常需要一个明确的主进程。

这里使用：

```dockerfile
ENTRYPOINT [
    "/usr/bin/tini",
    "--",
    "opencode",
    "serve",
    "--hostname",
    "0.0.0.0",
    "--port",
    "4096"
]
```

`tini` 可以帮助处理：

- 向子进程转发终止信号。
- 回收退出的子进程。
- 改善容器内 PID 1 的进程管理行为。

当 Docker 停止容器时，`tini` 会将终止信号转发给 OpenCode Server。

不过，`tini` 并不能代替应用自身的优雅退出逻辑。服务是否能够正确关闭，还取决于 OpenCode Server 对信号和资源清理的处理。

## 七、部署检查

启动容器：

```bash
docker run -d \
    --name opencode \
    -p 4096:4096 \
    -e OPENCODE_SERVER_PASSWORD='your-password' \
    my-opencode
```

查看容器状态：

```bash
docker ps
```

查看启动日志：

```bash
docker logs -f opencode
```

检查端口监听：

```bash
docker exec opencode \
    sh -c 'ss -lntp || netstat -lntp'
```

如果容器内没有安装 `ss` 或 `netstat`，需要使用镜像中已有的网络诊断工具。

还应检查：

1. Server 是否成功启动。
2. 是否监听预期的容器端口。
3. 宿主机端口映射是否正确。
4. 认证配置是否生效。
5. 外部访问是否受到预期的网络策略限制。

具体 HTTP API 路径和认证协议应以当前 OpenCode 版本的官方文档为准，不应仅凭端口能够连接就认定服务已经完整可用。

## 八、部署安全建议

将 AI Coding 服务作为长期运行的网络服务时，需要特别关注工作区和访问权限。

建议：

- 不要无保护地将服务端口暴露到公网。
- 使用强密码或适当的认证机制。
- 通过反向代理提供 HTTPS。
- 限制容器能够访问的文件目录。
- 谨慎处理工作区中的 SSH 密钥、Token 和环境变量。
- 对容器使用非 root 用户运行（在应用权限允许的情况下）。
- 定期更新镜像和依赖。

OpenCode Server 不只是一个普通 HTTP 服务，它可能具有读取、修改和执行工作区内容的能力，因此网络访问控制和文件权限尤其重要。

## 九、总结

将 OpenCode 部署为 Docker Server，关键是将启动方式从终端交互切换为 HTTP 服务模式。

核心配置包括：

1. 使用 `opencode serve` 启动服务。
2. 使用 `0.0.0.0` 监听容器网络接口。
3. 明确配置服务端口。
4. 通过环境变量或密钥管理机制注入访问密码。
5. 使用 `tini` 管理容器进程。
6. 结合端口绑定、防火墙和 HTTPS 控制访问范围。

**核心原则：容器化部署不仅要让服务启动，还要明确服务的网络边界、认证边界和进程生命周期。**
