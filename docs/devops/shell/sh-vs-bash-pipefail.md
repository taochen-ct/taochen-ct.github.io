---
title: 使用 sh 执行 Bash 脚本时 pipefail 不受支持
description: 通过 Docker 镜像迁移脚本中的 pipefail 报错，说明 sh 与 Bash 的差异及正确的脚本启动方式。
date: 2026-12-15
tags:
  - Linux
  - Shell
  - Bash
  - Docker
---

# 使用 sh 执行 Bash 脚本时 pipefail 不受支持

## 问题背景

在两台 Linux 服务器之间迁移 Docker 镜像时，使用 Shell 脚本自动执行镜像导出、传输和导入。

当时的环境和需求：

- 源服务器为阿里云服务器，目标服务器为火山引擎服务器。
- 两台服务器之间已经配置 SSH 免密登录。
- 待迁移镜像包括 `automodel-runtime-v1:latest`、`automodel-runtime`、`gitlab-ce:18.11.7`、`model-development-runtime` 和 `model-kernel-venvs`。
- 镜像体积较大，因此采用脚本统一处理迁移流程。

## 问题现象

执行迁移脚本：

```bash
sh migrate-images.sh
```

出现错误：

```text
migrate-images.sh: 3: set: Illegal option -o pipefail
```

错误发生在脚本设置 `pipefail` 选项时。

## 原因分析

问题不是 Docker 镜像本身，也不是 SSH 连接失败，而是脚本使用的 Shell 解释器与脚本所依赖的语法不匹配。

### `sh` 与 Bash 不是同一个解释器

`sh` 通常指向系统提供的 POSIX Shell 实现。在 Debian、Ubuntu 等系统上，它可能由 `dash` 提供；不同发行版的实现也可能不同。

`pipefail` 是 Bash 等部分 Shell 提供的选项，不属于 POSIX `sh` 的可移植语法。

例如：

```bash
set -o pipefail
```

它的作用是让管道命令的返回状态能够反映管道中失败的命令，而不只是最后一个命令的退出状态。

假设执行：

```bash
false | true
```

在没有启用 `pipefail` 时，管道状态通常取最后一个命令 `true` 的退出状态，因此整体返回成功。

在 Bash 中启用 `pipefail` 后，只要管道中有命令失败，整个管道就会返回非零状态。

### 为什么脚本的 shebang 没有生效

脚本通常通过第一行 shebang 指定解释器，例如：

```bash
#!/usr/bin/env bash
```

但显式执行：

```bash
sh migrate-images.sh
```

时，实际启动的是 `sh`，而不是 shebang 指定的 Bash。

因此，即使脚本第一行写了 Bash shebang，使用 `sh script.sh` 仍然会绕过它。

## 解决方案

如果脚本使用了 Bash 特有的语法或选项，应使用 Bash 执行。

### 方式一：显式使用 Bash

```bash
bash migrate-images.sh
```

这是最直接的修正方式，不需要修改文件权限。

### 方式二：使用 shebang 并直接执行

确保脚本第一行指定 Bash：

```bash
#!/usr/bin/env bash
```

然后赋予执行权限：

```bash
chmod +x migrate-images.sh
```

直接执行：

```bash
./migrate-images.sh
```

此时系统会根据 shebang 选择 Bash 解释器。

### 不建议的处理方式

不要为了让 `sh migrate-images.sh` 能够运行，就简单删除：

```bash
set -o pipefail
```

如果脚本使用管道传输数据，例如镜像导出、压缩、SSH 传输和远端导入，忽略管道前序命令的失败可能导致错误没有及时暴露。

如果确实需要兼容 POSIX `sh`，应重新检查脚本使用的全部语法，并采用 POSIX 兼容的错误处理方式，而不是只删除报错选项。

## 排查与使用建议

编写 Shell 脚本时，可以遵循以下约定：

1. 使用 Bash 数组、`[[ ... ]]`、`pipefail` 等特性时，明确将脚本定位为 Bash 脚本。
2. 在文件开头声明 `#!/usr/bin/env bash`。
3. 直接执行脚本或使用 `bash script.sh`，不要使用 `sh script.sh`。
4. 如果脚本需要兼容 POSIX `sh`，则避免 Bash 专有语法，并在目标环境中验证。
5. 对包含 `docker save`、压缩、SSH 传输等环节的管道，合理处理每个环节的失败状态。

## 本次问题的记录边界

已确认的历史记录是：执行 `sh migrate-images.sh` 后，出现 `set: Illegal option -o pipefail`。

使用 `bash migrate-images.sh` 或通过正确的 Bash shebang 直接执行，是针对该解释器不匹配问题的修正方式。

现有记录没有确认后续是否重新执行脚本，也没有确认所有 Docker 镜像是否成功迁移。因此，本文不将镜像迁移描述为已经完成；这里总结的是已出现的 Shell 兼容问题及对应的修正方法。

## 总结

`sh` 和 `bash` 不能简单视为同一个命令。

当脚本依赖 Bash 特性时，应明确使用 Bash 解释器。尤其是包含管道、压缩、远程传输等步骤的自动化脚本，正确的错误传播机制非常重要。
