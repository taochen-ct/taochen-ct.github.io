---
title: Docker 容器入口脚本：服务模式选择与进程信号管理
description: 使用 Docker ENTRYPOINT 和 Shell 脚本实现多服务模式启动，处理命令行参数、环境变量优先级及容器退出信号。
---

# Docker 容器入口脚本：服务模式选择与进程信号管理

## 一、问题背景

一个 Docker 镜像有时需要支持多种运行模式。

例如，同一套应用代码需要启动两种不同服务：

- `runtime`：启动运行时服务。
- `schedule`：启动调度服务。

如果为每种模式分别构建 Docker 镜像，会增加镜像维护和发布成本。

一种更灵活的方式是：构建一个镜像，通过容器启动参数或环境变量决定运行模式。

期望支持以下启动方式：

```bash
# 通过命令行参数指定
docker run my-app runtime

# 通过环境变量指定
docker run -e SERVICE_TYPE=runtime my-app

# 指定另一种运行模式
docker run my-app schedule
```

这里需要解决三个问题：

1. 如何确定最终启动模式？
2. 如何处理命令行参数与环境变量之间的优先级？
3. 如何确保容器能够正确接收停止信号？

## 二、定义服务模式优先级

可以约定以下优先级：

1. 命令行第一个参数。
2. 环境变量 `SERVICE_TYPE`。
3. 两者都不存在时，启动失败。

命令行参数优先于环境变量。

例如：

```bash
docker run \
  -e SERVICE_TYPE=schedule \
  my-app runtime
```

最终应该启动 `runtime`。

这种优先级设计可以让同一个镜像在不同部署环境中复用，同时允许临时通过命令行覆盖默认配置。

## 三、编写入口脚本

创建 `entrypoint.sh`：

```bash
#!/usr/bin/env bash

set -euo pipefail

SERVICE_TYPE="${1:-${SERVICE_TYPE:-}}"

if [[ -z "$SERVICE_TYPE" ]]; then
    echo "ERROR: SERVICE_TYPE is required"
    echo "Usage: docker run my-app runtime|schedule"
    exit 1
fi

case "$SERVICE_TYPE" in
    runtime)
        echo "Starting runtime service..."
        exec ./app runtime
        ;;
    schedule)
        echo "Starting schedule service..."
        exec ./app schedule
        ;;
    *)
        echo "ERROR: unsupported service type: $SERVICE_TYPE"
        exit 1
        ;;
esac
```

这里有几个值得注意的细节。

### 1. `${1:-...}` 的参数优先级

```bash
SERVICE_TYPE="${1:-${SERVICE_TYPE:-}}"
```

这是 Bash 的参数展开语法。

含义是：

- 如果 `$1` 存在且非空，使用 `$1`。
- 否则尝试使用环境变量 `SERVICE_TYPE`。
- 如果环境变量也不存在或为空，则使用空字符串。

相当于：

```bash
if [[ -n "${1:-}" ]]; then
    SERVICE_TYPE="$1"
elif [[ -n "${SERVICE_TYPE:-}" ]]; then
    SERVICE_TYPE="$SERVICE_TYPE"
else
    SERVICE_TYPE=""
fi
```

需要注意，左侧赋值会覆盖当前 Shell 中的 `SERVICE_TYPE` 变量。

### 2. 为什么使用 `set -euo pipefail`

```bash
set -euo pipefail
```

这几个选项分别用于：

| 选项          | 作用                                           |
| ------------- | ---------------------------------------------- |
| `-e`          | 命令执行失败时退出脚本，存在条件判断等例外规则 |
| `-u`          | 使用未定义变量时视为错误                       |
| `-o pipefail` | 管道中任意命令失败时，管道整体返回失败         |

例如：

```bash
cat missing.txt | grep hello
```

没有 `pipefail` 时，管道的退出状态通常取决于最后一个命令。

启用 `pipefail` 后，前面的命令失败也可以反映到管道退出状态中。

注意：`pipefail` 是 Bash 等 Shell 提供的能力，不能直接假设 `/bin/sh` 支持它。

因此，入口脚本使用 Bash 时，应确保镜像中存在 Bash，并使用正确的解释器。

## 四、Dockerfile 配置

可以使用以下 Dockerfile：

```dockerfile
FROM alpine:3.21

RUN apk add --no-cache bash

WORKDIR /app

COPY app .
COPY entrypoint.sh .

RUN chmod +x entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
```

这里使用 JSON 数组形式的 `ENTRYPOINT`：

```dockerfile
ENTRYPOINT ["/entrypoint.sh"]
```

它属于 Docker 的 exec form，不会额外启动一个 `/bin/sh -c` 来解释入口命令。

因此，容器启动时，Docker 会直接执行入口脚本。

如果使用：

```dockerfile
ENTRYPOINT /entrypoint.sh
```

则属于 shell form，执行过程会有所不同。

对于需要可靠处理信号的容器，通常更推荐 exec form。

## 五、为什么入口脚本需要使用 exec

这是 Docker 入口脚本中非常重要的细节。

假设脚本这样启动应用：

```bash
./app runtime
```

进程关系可能是：

```text
PID 1: entrypoint.sh
  |
  +-- PID N: ./app runtime
```

此时 Shell 脚本仍然是容器的主进程。

Docker 停止容器时，会向容器主进程发送停止信号。Shell 是否以及如何将信号转发给子进程，取决于具体的脚本和 Shell 行为。

如果应用没有收到信号，可能无法执行正常退出逻辑。

更推荐：

```bash
exec ./app runtime
```

`exec` 会用应用进程替换当前 Shell 进程。

执行后，进程关系变成：

```text
PID 1: ./app runtime
```

这样，应用直接成为容器的主进程，可以接收 Docker 发送的停止信号。

## 六、使用 tini 管理容器主进程

即使使用 `exec`，容器进程管理仍然需要考虑 PID 1 的特殊行为。

例如：

- 僵尸进程回收。
- 信号处理。
- 子进程生命周期管理。

可以使用 `tini` 作为轻量级 init 进程。

Dockerfile：

```dockerfile
FROM alpine:3.21

RUN apk add --no-cache bash tini

WORKDIR /app

COPY app .
COPY entrypoint.sh .

RUN chmod +x entrypoint.sh

ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
```

进程关系：

```text
PID 1: tini
  |
  +-- entrypoint.sh
        |
        +-- exec ./app runtime
```

执行 `exec` 后，入口脚本进程被应用进程替换：

```text
PID 1: tini
  |
  +-- ./app runtime
```

`tini` 负责将信号转发给子进程，并处理子进程退出和回收等问题。

## 七、处理容器停止信号

Docker 停止容器时，通常会先向主进程发送 `SIGTERM`，等待配置的宽限时间，超时后再发送 `SIGKILL`。

应用应当主动处理 `SIGTERM`，完成必要的清理工作。

Go 应用示例：

```go
package main

import (
    "context"
    "log"
    "os"
    "os/signal"
    "syscall"
    "time"
)

func main() {
    ctx, stop := signal.NotifyContext(
        context.Background(),
        syscall.SIGTERM,
        syscall.SIGINT,
    )
    defer stop()

    if err := run(ctx); err != nil {
        log.Printf("service stopped: %v", err)
    }
}

func run(ctx context.Context) error {
    log.Println("service started")

    <-ctx.Done()

    log.Println("received shutdown signal")

    shutdownCtx, cancel := context.WithTimeout(
        context.Background(),
        10*time.Second,
    )
    defer cancel()

    return shutdown(shutdownCtx)
}

func shutdown(ctx context.Context) error {
    // 在这里关闭 HTTP Server、数据库连接等资源。
    return nil
}
```

生产环境中还需要保证：

- HTTP Server 正常执行 `Shutdown`。
- 停止接收新的任务。
- 等待正在执行的任务完成。
- 关闭数据库和消息队列连接。
- 清理超时时能够及时退出。

## 八、验证不同启动方式

构建镜像：

```bash
docker build -t my-app .
```

命令行指定模式：

```bash
docker run --rm my-app runtime
```

环境变量指定模式：

```bash
docker run --rm \
  -e SERVICE_TYPE=schedule \
  my-app
```

命令行覆盖环境变量：

```bash
docker run --rm \
  -e SERVICE_TYPE=schedule \
  my-app runtime
```

缺少启动模式：

```bash
docker run --rm my-app
```

应该得到明确的错误提示，而不是启动一个未知服务。

还可以验证容器内的进程关系：

```bash
docker exec CONTAINER_ID ps -ef
```

如果使用 `tini`，通常可以看到 `tini` 是 PID 1，应用是它的子进程。

## 九、总结

通过一个入口脚本，可以让同一个 Docker 镜像支持多种服务模式。

设计时需要关注：

1. 明确命令行参数和环境变量的优先级。
2. 对缺失或非法模式进行明确校验。
3. 使用 Bash 时，确认镜像中安装了 Bash。
4. 优先使用 exec form 配置 Docker ENTRYPOINT。
5. 使用 `exec` 让应用替换入口 Shell。
6. 根据进程管理需求使用 `tini`。
7. 应用本身需要正确处理 `SIGTERM`，完成优雅退出。

**核心原则：容器入口脚本不仅负责启动应用，还负责将启动参数、进程生命周期和信号处理正确地交接给应用。**
