---
title: 通过 SSH 在两台服务器之间迁移 Docker 镜像
description: 使用 docker save、SSH 和 docker load 在两台无法直接共享 Docker 存储的服务器之间迁移镜像。
date: 2026-12-15
tags:
  - Docker
  - SSH
  - Linux
  - 运维
---

# 通过 SSH 在两台服务器之间迁移 Docker 镜像

## 1. 问题背景

在服务器迁移或基础设施调整时，经常需要将一台服务器上的 Docker 镜像迁移到另一台服务器。

本次场景涉及两台服务器：

- 源服务器：阿里云服务器（ali）
- 目标服务器：火山引擎服务器（volc）
- 两台服务器之间已经配置 SSH 免密登录。
- 需要迁移的镜像体积较大，部分镜像达到十几 GB。

迁移目标是将源服务器上的镜像及其标签完整保存，并导入目标服务器，避免重新构建镜像或通过镜像仓库中转。

## 2. Docker 镜像迁移原理

Docker 提供了两个用于镜像导出和导入的命令：

- `docker save`：将一个或多个镜像保存为 tar 归档文件。
- `docker load`：从 tar 归档文件中加载镜像。

最直接的迁移方式是：

```text
源服务器                         目标服务器
   |                                |
   | docker save                    |
   |                                |
   |--------- 镜像归档数据 --------->|
   |                                |
   |                         docker load
   |                                |
```

由于两台服务器已经配置 SSH 免密登录，可以直接使用 SSH 传输归档数据。

整个过程不需要在磁盘上生成完整的中间 tar 文件。

## 3. 使用 SSH 管道迁移镜像

### 3.1 单个镜像迁移

在源服务器执行：

```bash
docker save demo-runtime-v1:latest \
  | gzip -1 \
  | ssh root@目标服务器IP \
    'gzip -dc | docker load'
```

命令执行过程：

1. `docker save` 将镜像序列化为 tar 数据。
2. `gzip -1` 对数据进行快速压缩。
3. SSH 将压缩后的数据传输到目标服务器。
4. 目标服务器通过 `gzip -dc` 解压。
5. `docker load` 将镜像导入本地 Docker。

这里使用 `gzip -1`，优先考虑压缩速度，而不是最大压缩率。

### 3.2 多个镜像批量迁移

可以将多个镜像名称放入数组，循环执行迁移：

```bash
#!/usr/bin/env bash

set -euo pipefail

TARGET="root@目标服务器IP"

images=(
  "demo-runtime-v1:latest"
  "demo-runtime:latest"
  "gitlab-ce:18.11.7"
  "dev-runtime:latest"
  "kernel-envs:latest"
)

for image in "${images[@]}"; do
  echo "开始迁移: ${image}"

  docker save "${image}" \
    | gzip -1 \
    | ssh "${TARGET}" 'gzip -dc | docker load'

  echo "迁移完成: ${image}"
done
```

注意：这里的 `set -euo pipefail` 要求使用 Bash 执行脚本。

不要使用：

```bash
sh migrate-images.sh
```

应该使用：

```bash
bash migrate-images.sh
```

或者：

```bash
chmod +x migrate-images.sh
./migrate-images.sh
```

如果使用 `sh` 显式执行脚本，即使文件第一行写了 `#!/usr/bin/env bash`，也不会自动切换到 Bash。

## 4. 迁移前检查

迁移大型镜像之前，建议先检查源端和目标端。

### 4.1 查看源端镜像

```bash
docker images
```

也可以只查看指定镜像：

```bash
docker images \
  demo-runtime-v1 \
  demo-runtime \
  gitlab-ce \
  dev-runtime \
  kernel-envs
```

### 4.2 检查目标端磁盘空间

```bash
df -h
```

同时检查 Docker 数据目录：

```bash
docker info --format '{{.DockerRootDir}}'
```

需要注意，镜像导入时会占用目标端 Docker 存储空间。目标端应预留足够空间，不能只按照压缩后的网络传输体积估算。

### 4.3 检查 SSH 连接

```bash
ssh root@目标服务器IP 'hostname && docker version'
```

确认：

- SSH 免密连接正常。
- 目标端 Docker 服务可用。
- 当前 SSH 用户具有执行 Docker 命令的权限。

## 5. 迁移后核验

在目标服务器执行：

```bash
docker images
```

检查迁移的镜像及标签：

```bash
docker image inspect \
  demo-runtime-v1:latest \
  demo-runtime:latest \
  gitlab-ce:18.11.7
```

如果需要对比源端和目标端镜像，可以分别查看镜像 ID：

```bash
docker image inspect \
  --format '{{.Id}}' \
  demo-runtime-v1:latest
```

需要注意，镜像 ID 和 RepoDigest 是不同概念。对于本地构建或未推送到仓库的镜像，不一定存在 RepoDigest。

## 6. 其他迁移方式

### 6.1 先导出，再传输

如果不希望使用管道，也可以分成两个阶段。

源服务器：

```bash
docker save -o demo-runtime.tar demo-runtime:latest

gzip -1 demo-runtime.tar

scp demo-runtime.tar.gz root@目标服务器IP:/tmp/
```

目标服务器：

```bash
gzip -dc /tmp/demo-runtime.tar.gz | docker load
```

这种方式便于重复传输，但会产生额外的磁盘占用。

### 6.2 使用 Docker 镜像仓库

如果需要长期、频繁地在多台服务器之间分发镜像，可以考虑部署私有镜像仓库。

基本流程：

```text
源服务器
   |
   | docker push
   v
私有镜像仓库
   |
   | docker pull
   v
目标服务器
```

相比 SSH 文件传输，镜像仓库更适合持续交付和多节点部署。

## 7. 注意事项

### 7.1 管道错误处理

使用管道传输时，建议启用：

```bash
set -euo pipefail
```

其中 `pipefail` 可以让管道中的前置命令失败时，整个管道也返回失败状态。

否则，即使 `docker save` 或 `gzip` 失败，也可能只看到最后一个命令的退出状态，增加故障排查难度。

### 7.2 网络中断

SSH 管道传输依赖当前连接。传输中断后，通常需要重新执行该镜像的迁移操作。

如果镜像特别大、网络不稳定，可以考虑先生成归档文件，再使用支持断点续传的文件传输方案。

### 7.3 CPU 与网络开销

压缩可以减少网络传输量，但会增加源端压缩和目标端解压的 CPU 消耗。

对于已经高度压缩的镜像层，继续压缩可能收益有限。实际使用时需要结合网络带宽和 CPU 资源选择压缩级别。

### 7.4 CPU 架构兼容性

镜像迁移本身不会自动改变镜像的 CPU 架构。

如果源端和目标端架构不同，例如一个是 `amd64`，另一个是 `arm64`，需要额外确认镜像是否包含目标架构的构建产物。

可以通过以下命令检查：

```bash
docker image inspect \
  --format '{{.Os}}/{{.Architecture}}' \
  demo-runtime-v1:latest
```

## 8. 本次问题的验证状态

本次实际场景中，已经确认两台服务器配置了 SSH 免密登录，并列出了需要迁移的 Docker 镜像。

迁移脚本执行时曾出现：

```text
migrate-images.sh: 3: set: Illegal option -o pipefail
```

该错误与使用 `sh` 执行包含 Bash 专属选项的脚本有关。

**目前没有足够的历史记录证明所有镜像已经迁移完成，也没有目标端逐一核验的结果。**

因此，本文记录的是迁移方案、命令及排查经验，不将迁移成功作为已验证结论。

## 9. 总结

对于两台已经建立 SSH 免密连接的 Linux 服务器，使用：

```bash
docker save IMAGE | gzip -1 | ssh TARGET 'gzip -dc | docker load'
```

可以直接完成 Docker 镜像的流式迁移。

这种方式实现简单，不依赖额外的镜像仓库，也不需要在源端生成完整的镜像归档文件，适合一次性服务器迁移场景。

如果迁移任务长期存在，建议进一步使用私有镜像仓库管理镜像版本和分发流程。
