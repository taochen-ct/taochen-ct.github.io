---
title: Git Worktree 管理：多分支并行开发与工作区清理
description: 使用 Git Worktree 在同一个仓库中创建多个独立工作目录，实现多分支并行开发，并正确管理工作区生命周期。
---

# Git Worktree 管理：多分支并行开发与工作区清理

## 一、问题背景

日常开发中，经常需要同时处理多个分支。

例如：

- 当前分支正在开发一个功能。
- 需要临时切换到另一个分支修复 Bug。
- 需要对比两个分支的代码。
- 希望让不同 AI Coding Agent 在不同分支上并行工作。

传统方式通常是反复切换分支：

```bash
git switch feature-a
# 开发 feature-a

git switch feature-b
# 开发 feature-b
```

但如果当前分支存在未提交修改，切换分支可能受到限制，还需要使用 `git stash` 暂存工作。

Git Worktree 提供了另一种方式：

**在同一个 Git 仓库中创建多个独立工作目录，每个目录可以检出不同分支。**

## 二、Git Worktree 的基本结构

假设仓库位于：

```text
/disk1/tmp/model-platform
```

可以在仓库外创建多个工作区：

```text
model-platform/
├── .git/
└── ...

worktrees/
├── feature-a/
├── feature-b/
└── hotfix/
```

这些目录共享同一套 Git 对象数据库，但拥有各自独立的工作目录和索引。

因此：

- 不需要为每个工作区重新 clone 完整仓库。
- 每个工作区可以独立修改文件。
- 不同工作区可以同时执行构建和测试。
- 每个工作区可以检出不同分支。

需要注意，Worktree 共享仓库级别的部分元数据和对象存储，并不是完全隔离的多个独立 Git 仓库。

## 三、创建 Worktree

### 1. 基于已有分支创建

```bash
git worktree add ../model-platform-feature-a feature-a
```

这会创建一个新的工作目录，并检出已有的 `feature-a` 分支。

### 2. 创建新分支并检出

如果分支还不存在：

```bash
git worktree add -b feature-b ../model-platform-feature-b develop
```

参数含义：

| 参数                          | 作用         |
| ----------------------------- | ------------ |
| `-b feature-b`                | 创建新分支   |
| `../model-platform-feature-b` | 新工作区路径 |
| `develop`                     | 新分支的起点 |

### 3. 查看所有 Worktree

```bash
git worktree list
```

示例：

```text
/disk1/tmp/model-platform             abc1234 [develop]
/disk1/tmp/model-platform-feature-a   def5678 [feature-a]
/disk1/tmp/model-platform-feature-b   ghi9012 [feature-b]
```

通过该命令可以了解：

- 工作区路径。
- 当前检出的提交。
- 当前检出的分支。

## 四、一个分支不能同时被多个 Worktree 检出

Git Worktree 有一个重要限制：

**同一个分支通常不能同时被多个 Worktree 检出。**

例如：

```bash
git worktree add ../feature-a feature-a
```

如果 `feature-a` 已经在另一个 Worktree 中使用，再次执行通常会报错：

```text
fatal: 'feature-a' is already checked out at '...'
```

这是为了避免多个工作区同时修改同一个分支引用，造成难以预测的状态。

如果确实需要基于同一提交并行开发，可以创建独立分支：

```bash
git worktree add -b feature-a-agent-2 \
    ../feature-a-agent-2 \
    feature-a
```

这样两个工作区分别使用不同分支，但初始代码相同。

## 五、删除 Worktree

当任务完成后，可以使用：

```bash
git worktree remove ../model-platform-feature-a
```

这会删除对应的工作目录，并清理该 Worktree 的管理信息。

如果工作区存在未提交修改，Git 通常会阻止删除，避免意外丢失数据。

如果确认不需要保留修改，可以使用：

```bash
git worktree remove --force ../model-platform-feature-a
```

需要特别注意：

`--force` 可能导致未提交修改丢失，执行前应确认工作区内容。

## 六、清理失效的 Worktree 元数据

有时工作目录已经通过 `rm -rf` 删除，但 Git 仍然保留对应的 Worktree 管理记录。

例如：

```bash
rm -rf ../model-platform-feature-a
```

此时执行：

```bash
git worktree list
```

可能仍然看到已经不存在的工作区记录。

可以执行：

```bash
git worktree prune
```

清理已经失效的 Worktree 管理信息。

如果想先查看将被清理的记录：

```bash
git worktree prune --dry-run --verbose
```

建议优先使用：

```bash
git worktree remove
```

只有在工作区已经被外部删除或元数据失效时，才考虑使用 `prune`。

## 七、Worktree 与 Git Stash 的区别

两者都可以帮助开发者处理多任务切换，但解决的问题不同。

| 对比       | Git Worktree       | Git Stash      |
| ---------- | ------------------ | -------------- |
| 工作目录   | 多个独立目录       | 当前工作目录   |
| 分支切换   | 多个分支并行存在   | 在同一目录切换 |
| 未提交修改 | 每个工作区独立保存 | 暂存修改       |
| 并行开发   | 适合               | 不适合         |
| 资源占用   | 共享 Git 对象      | 只保存暂存内容 |

如果只是临时保存修改，使用 Stash 就足够。

如果需要多个分支同时开发，Worktree 更合适。

## 八、与 AI Coding Agent 配合

Worktree 特别适合多个 AI Coding Agent 并行处理任务。

例如：

```text
model-platform/
├── main-worktree/
│   └── develop
│
├── agent-worktrees/
│   ├── agent-auth/
│   │   └── feature/auth
│   │
│   ├── agent-api/
│   │   └── feature/api
│   │
│   └── agent-test/
│       └── feature/test
```

每个 Agent 可以在自己的工作目录中：

- 修改代码。
- 安装依赖。
- 执行测试。
- 创建提交。
- 独立进行代码审查。

这样可以减少不同任务之间的文件修改冲突。

不过，Worktree 共享 Git 仓库的部分状态，因此并行操作时仍需要注意：

- 不要让多个 Agent 同时操作共享分支。
- 避免多个任务同时执行影响仓库级状态的操作。
- 每个工作区使用独立的构建输出目录（如果构建工具支持）。
- 注意共享数据库、Docker 容器和端口冲突。

## 九、常用命令速查

```bash
# 查看所有工作区
git worktree list

# 基于已有分支创建工作区
git worktree add ../feature-a feature-a

# 创建新分支并创建工作区
git worktree add -b feature-b ../feature-b develop

# 删除工作区
git worktree remove ../feature-a

# 强制删除工作区
git worktree remove --force ../feature-a

# 查看失效记录清理预览
git worktree prune --dry-run --verbose

# 清理失效记录
git worktree prune

# 查看工作区详细信息
git worktree list --porcelain
```

## 十、总结

Git Worktree 通过共享仓库对象数据库，为一个仓库提供多个独立工作目录。

适合以下场景：

1. 多个功能分支并行开发。
2. 临时切换到其他分支修复问题。
3. 多个 AI Coding Agent 并行处理任务。
4. 同时对比不同分支的代码。
5. 避免频繁使用 Stash 切换开发任务。

需要记住三个关键命令：

- `git worktree add`：创建工作区。
- `git worktree remove`：删除工作区。
- `git worktree prune`：清理失效的工作区记录。

**核心原则：Worktree 管理的是工作目录及其与分支的关联，不是简单复制一份仓库。**
