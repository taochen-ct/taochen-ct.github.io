---
title: Docker 悬空镜像、Build Cache 与磁盘空间占用排查
description: 使用 docker system df 和 docker images 排查 Docker 镜像、悬空镜像、构建缓存及数据卷的磁盘占用。
date: 2026-12-15
tags:
  - Docker
  - Linux
  - 磁盘管理
  - 运维
---

# Docker 悬空镜像、Build Cache 与磁盘空间占用排查

## 1. 问题背景

Docker 长期运行后，镜像、构建缓存、容器可写层和数据卷都会占用磁盘空间。

在服务器迁移和镜像清理过程中，经常会遇到以下问题：

- `docker images` 中存在大量 `<none>:<none>` 镜像。
- 镜像列表看起来不多，但 Docker 实际占用空间较大。
- 删除容器后，磁盘空间没有明显释放。
- Build Cache 长期累积，占用大量磁盘。
- 不确定某个悬空镜像是否可以安全删除。

因此，排查 Docker 磁盘占用时，不能只看 `docker images`，还需要区分镜像、构建缓存、容器和数据卷。

## 2. 查看 Docker 磁盘使用情况

### 2.1 查看总体占用

执行：

```bash
docker system df
```

输出通常包含以下分类：

| 类型          | 含义             |
| ------------- | ---------------- |
| Images        | Docker 镜像占用  |
| Containers    | 容器可写层占用   |
| Local Volumes | 本地数据卷占用   |
| Build Cache   | 镜像构建缓存占用 |

如果需要查看更详细的信息：

```bash
docker system df -v
```

`-v` 会展示更详细的镜像、容器、数据卷和构建缓存信息。

### 2.2 理解镜像空间统计

详细输出中的镜像信息通常包含：

- REPOSITORY：镜像仓库名称。
- TAG：镜像标签。
- IMAGE ID：镜像 ID。
- SIZE：镜像大小。
- SHARED SIZE：与其他镜像共享的层大小。
- UNIQUE SIZE：该镜像独占的层大小。
- CONTAINERS：引用该镜像的容器数量。

需要特别注意：

**多个镜像可能共享相同的镜像层，因此不能简单地将每个镜像显示的 SIZE 相加，作为 Docker 的实际磁盘占用。**

例如，多个基于同一个 Python 基础镜像构建的业务镜像，可能共享大量底层镜像层。

## 3. 什么是悬空镜像

执行：

```bash
docker images
```

可能看到：

```text
REPOSITORY   TAG       IMAGE ID
<none>       <none>    6de3873c2f8d
```

这种没有仓库名称和标签的镜像通常被称为悬空镜像（Dangling Image）。

常见产生原因：

1. 重新构建同名镜像，旧镜像不再被标签引用。
2. 镜像标签被重新分配。
3. 构建过程中产生了不再被最终镜像引用的中间镜像。
4. 镜像清理或部署过程中遗留了未标记镜像。

可以使用以下命令只查看悬空镜像：

```bash
docker images -f dangling=true
```

也可以使用：

```bash
docker image ls --filter dangling=true
```

### 3.1 悬空镜像不等于无用镜像

悬空镜像只是缺少常规仓库名和标签，并不意味着它一定可以删除。

删除之前至少需要确认：

- 是否仍有容器引用。
- 是否需要用于回滚。
- 是否是某次构建过程中需要保留的产物。
- 是否已经存在其他可替代的镜像。

可以检查镜像关联的容器：

```bash
docker ps -a --filter ancestor=6de3873c2f8d
```

注意：容器引用检查只是判断依据之一，不能代替业务层面的回滚和保留策略。

## 4. 检查 Build Cache

除了镜像，Docker 构建缓存也可能占用大量空间。

查看构建缓存：

```bash
docker builder du
```

或者查看完整 Docker 磁盘使用情况：

```bash
docker system df -v
```

Build Cache 用于加速后续镜像构建。

例如，Dockerfile 中某些依赖安装步骤没有变化时，Docker 可以复用之前的构建结果，减少重复下载和编译。

但长期构建不同版本的镜像，也可能积累大量不再使用的缓存。

### 4.1 清理构建缓存

清理未使用的构建缓存：

```bash
docker builder prune
```

如果希望清理更多缓存：

```bash
docker builder prune -a
```

`-a` 会扩大清理范围。执行前应确认后续构建是否可以接受重新下载依赖和重新执行构建步骤。

## 5. 清理 Docker 资源

Docker 提供了多个清理命令，不同命令的清理范围不同。

### 5.1 清理悬空镜像

```bash
docker image prune
```

默认清理悬空镜像。

如果要清理所有未被容器使用的镜像：

```bash
docker image prune -a
```

这两个命令的清理范围并不相同。

尤其是 `-a`，可能删除暂时没有容器使用、但仍计划用于部署或回滚的镜像。

### 5.2 清理停止的容器

```bash
docker container prune
```

该命令会删除所有停止状态的容器。

如果停止的容器中还保留着需要排查的日志或现场信息，应先备份再清理。

### 5.3 清理未使用的数据卷

```bash
docker volume prune
```

数据卷可能包含数据库文件、上传文件和其他持久化数据。

删除前必须确认数据卷是否还有保留价值。不要仅凭当前没有容器挂载就判断数据可以丢弃。

### 5.4 综合清理

```bash
docker system prune
```

该命令会清理多类未使用资源，具体范围以 Docker 版本和命令参数为准。

需要特别谨慎：

```bash
docker system prune -a --volumes
```

这会扩大清理范围，可能影响后续部署和数据恢复。

生产环境不建议在没有检查清单的情况下直接执行大范围清理。

## 6. 历史排查案例

在一次 Docker 磁盘排查中，执行：

```bash
docker system df -v
```

观察到以下资源：

| 资源                               | 历史记录中的占用 |
| ---------------------------------- | ---------------: |
| 悬空镜像 `6de3873c2f8d`            |    SIZE 约 12 GB |
| 该悬空镜像 UNIQUE SIZE             |      约 11.06 GB |
| Build Cache                        |      约 9.501 GB |
| `mysql_mysql_data` 数据卷          |      约 1.206 GB |
| `model-development-runtime:latest` |         约 12 GB |
| `model-kernel-venvs:latest`        |         约 18 GB |
| `automodel-runtime-v1:latest`      |       约 5.24 GB |

其中，悬空镜像显示：

```text
REPOSITORY   TAG       IMAGE ID       SIZE
<none>       <none>    6de3873c2f8d   12GB
```

并且其容器引用数量显示为 0。

这说明该镜像没有被当前 Docker 容器引用，但仍然不能仅凭这一点认定它可以直接删除。

### 6.1 排查思路

对于这类情况，建议按照
