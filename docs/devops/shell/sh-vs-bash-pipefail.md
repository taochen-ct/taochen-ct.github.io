---
title: 使用 sh 执行 Bash 脚本时 pipefail 不受支持
description: 通过 Docker 镜像迁移脚本的实际报错，解释 sh 与 Bash 的区别，以及 pipefail 在 Shell 脚本中的使用方式。
date: 2026-12-15
tags:
  - Linux
  - Shell
  - Bash
  - Docker
---

# 使用 sh 执行 Bash 脚本时 pipefail 不受支持

## 1. 问题背景

在一次 Docker 镜像迁移任务中，需要将阿里云服务器上的镜像迁移到火山引擎服务器。两台服务器之间已经配置 SSH 免密登录，因此计划通过 `docker save`、SSH 和 `docker load` 实现镜像流式传输。

迁移脚本开头使用了：

```bash
#!/bin/bash
set -euo pipefail
```

实际执行时使用了：

```bash
sh migrate-images.sh
```

随后出现错误：

```text
migrate-images.sh: 3: set: Illegal option -o pipefail
```

## 2. 原因分析

问题并不是 `pipefail` 参数本身写错，而是脚本使用的 Shell 解释器与脚本预期不一致。

### 2.1 sh 和 Bash 不是同一个解释器

`sh` 是一个 Shell 命令名称，通常指向系统提供的 POSIX 兼容 Shell，例如 Debian/Ubuntu 环境中的 `dash`。

Bash 则是功能更丰富的 Shell，支持数组、`[[ ]]`、`pipefail` 等扩展特性。

因此，不能假设所有能够执行 Shell 脚本的解释器都支持 Bash 的语法和选项。

### 2.2 pipefail 的作用

默认情况下，Shell 管道的退出状态通常由最后一个命令决定。

例如：

```bash
command_a | command_b | command_c
```

如果 `command_a` 执行失败，但 `command_c` 成功，整个管道仍可能返回成功状态。

启用：

```bash
set -o pipefail
```

之后，管道中任意命令失败，整个管道就可以体现失败状态。具体返回值遵循 Shell 对 `pipefail` 的定义。

这对于镜像迁移、压缩、远程传输等由多个命令组成的管道尤其重要。

例如：

```bash
docker save IMAGE:TAG \
  | gzip -1 \
  | ssh user@target-host 'gzip -dc | docker load'
```

如果导出、压缩、SSH 传输或远端导入失败，仅依赖最后一个命令的退出状态可能无法准确反映整个流程的问题。

### 2.3 为什么 shebang 没有生效

脚本第一行：

```bash
#!/bin/bash
```

称为 shebang，用于指定直接执行脚本时使用的解释器。

但是：

```bash
sh migrate-images.sh
```

明确要求系统使用 `sh` 解释器读取脚本内容，因此不会按照脚本 shebang 自动切换到 Bash。

这就是本次错误出现的直接原因。

## 3. 解决方式

### 3.1 显式使用 Bash 执行

最直接的方式：

```bash
bash migrate-images.sh
```

这种方式明确指定 Bash 作为解释器，不依赖脚本文件的执行权限。

### 3.2 使用 shebang 直接执行

如果希望通过脚本自身指定解释器，可以采用：

```bash
#!/usr/bin/env bash

set -euo pipefail

echo "开始执行迁移任务"
```

然后赋予执行权限：

```bash
chmod +x migrate-images.sh
```

直接执行：

```bash
./migrate-images.sh
```

此时系统会根据 shebang 查找并使用 Bash。

### 3.3 不要为了兼容 sh 而简单删除 pipefail

另一种看似简单的处理方式是删除：

```bash
set -o pipefail
```

但这可能改变脚本的错误处理行为。

对于镜像迁移这种包含多个管道环节的任务，如果前面的命令失败而最后一个命令成功，脚本可能无法正确感知失败。

因此，应先确定脚本到底需要 POSIX sh 还是 Bash，再选择对应的解释器和语法，而不是为了消除报错直接删除选项。

## 4. 如何选择 Shell 解释器

| 使用场景                        | 建议                               |
| ------------------------------- | ---------------------------------- |
| 只使用 POSIX Shell 语法         | `sh script.sh`                     |
| 使用 Bash 数组、`[[ ]]` 等语法  | `bash script.sh`                   |
| 使用 `set -o pipefail`          | Bash 或明确支持该选项的 Shell      |
| 脚本需要通过 `./script.sh` 执行 | 使用正确的 shebang，并设置执行权限 |

需要注意，`#!/bin/bash` 和 `#!/usr/bin/env bash` 都要求目标环境中存在 Bash。后者通过环境变量 `PATH` 查找 Bash，适用于 Bash 不一定安装在固定路径的环境。

## 5. 总结

本次问题的关键在于：

1. `sh` 和 Bash 不是可以随意互换的解释器。
2. `sh script.sh` 会明确使用 sh，而不是按照 shebang 选择解释器。
3. `pipefail` 可以帮助检测管道中前序命令的失败。
4. 使用 Bash 特性的脚本，应通过 `bash script.sh` 或正确配置 shebang 后直接执行。

对于自动化部署、Docker 镜像迁移等脚本，应明确解释器要求，并保留合理的错误处理机制。

## 6. 验证状态

历史记录确认了实际报错：

```text
migrate-images.sh: 3: set: Illegal option -o pipefail
```

也确认了当时使用的执行命令为：

```bash
sh migrate-images.sh
```

本文给出的 Bash 执行方式属于针对该问题的修正建议。现有历史记录没有确认用户后续是否重新执行脚本，也没有确认整批 Docker 镜像是否迁移成功。
