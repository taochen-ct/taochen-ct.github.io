---
title: OpenCode 接入 LangChain：构建独立的长期记忆系统
description: 分析 OpenCode 与 LangChain 的集成方式，通过 MCP、外部 API 和自定义工具实现独立的 AI 长期记忆系统。
---

# OpenCode 接入 LangChain：构建独立的长期记忆系统

## 一、问题背景

AI Coding 工具通常具备会话上下文能力，但会话上下文并不等同于长期记忆。

例如，使用 OpenCode 开发项目时，可能希望它持续记住：

- 项目的技术栈和架构约定。
- 开发者长期使用的编码规范。
- 历史讨论中确定的技术决策。
- 已经解决的问题及其原因。
- 不同项目之间需要隔离的上下文。

如果只依赖当前会话，随着会话结束或上下文窗口变化，这些信息可能无法在后续任务中稳定使用。

一种思路是将记忆能力独立出来，由 LangChain 负责记忆检索、存储和整理，OpenCode 负责代码理解与任务执行。

整体职责可以划分为：

| 组件           | 职责                               |
| -------------- | ---------------------------------- |
| OpenCode       | AI Coding 交互、代码分析、任务执行 |
| LangChain      | 记忆检索流程、上下文组织           |
| 向量数据库     | 语义检索                           |
| 关系数据库     | 结构化记忆、元数据、历史记录       |
| Embedding 模型 | 将文本转换为向量                   |

## 二、整体架构

可以采用独立记忆服务的方式：

```text
                   用户
                    |
                    v
               OpenCode
                    |
              MCP / HTTP API
                    |
                    v
             Memory Service
                    |
               LangChain
                    |
          +---------+---------+
          |                   |
          v                   v
      Vector Store       SQL Database
          |                   |
          v                   v
      语义记忆             结构化记忆
```

这里有一个重要的设计原则：

**不要将记忆逻辑直接耦合到 OpenCode 的内部实现中。**

将记忆能力封装成独立服务，可以让其他 AI 客户端、Agent 或业务系统复用。

## 三、方案一：通过 MCP 集成

MCP（Model Context Protocol）是一种让 AI 应用连接外部工具和上下文服务的协议。

可以为记忆服务提供一组 MCP Tools。

例如：

```text
memory_search
memory_save
memory_update
memory_delete
memory_list
```

OpenCode 通过 MCP 调用这些工具，LangChain 服务负责真正的记忆处理。

### 1. 定义记忆工具

工具职责可以设计为：

| 工具            | 输入               | 作用         |
| --------------- | ------------------ | ------------ |
| `memory_search` | query、project_id  | 搜索相关记忆 |
| `memory_save`   | content、metadata  | 保存新记忆   |
| `memory_update` | memory_id、content | 更新记忆     |
| `memory_delete` | memory_id          | 删除指定记忆 |
| `memory_list`   | project_id         | 查看已有记忆 |

例如，OpenCode 需要了解项目的技术约定时：

```json
{
  "query": "项目使用什么数据库？",
  "project_id": "model-platform"
}
```

记忆服务返回：

```json
{
  "results": [
    {
      "content": "项目使用 PostgreSQL 作为主要关系数据库。",
      "score": 0.92
    }
  ]
}
```

以上 JSON 仅用于说明工具接口的数据结构，不代表实际检索结果。

### 2. OpenCode 配置 MCP

OpenCode 可以配置外部 MCP Server。具体配置字段应以当前安装版本的配置文档为准。

概念上需要配置：

- MCP Server 名称。
- 启动命令或远程连接地址。
- 认证信息（如果需要）。
- 工具启用范围。

使用 MCP 的优势是，记忆能力以工具形式暴露，不需要修改 OpenCode 的核心代码。

## 四、方案二：通过独立 HTTP API 集成

如果不希望引入 MCP，也可以直接实现一个 HTTP 服务。

例如使用 FastAPI：

```python
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()


class MemorySearchRequest(BaseModel):
    query: str
    project_id: str


class MemorySaveRequest(BaseModel):
    content: str
    project_id: str


@app.post("/memory/search")
async def search_memory(req: MemorySearchRequest):
    # 调用 LangChain 检索链
    return {
        "results": []
    }


@app.post("/memory/save")
async def save_memory(req: MemorySaveRequest):
    # 调用 LangChain 存储逻辑
    return {
        "success": True
    }
```

但需要注意：

HTTP API 的存在，并不意味着 OpenCode 会自动调用它。

必须有一个实际的调用入口，例如：

- MCP Server 将 HTTP API 包装成工具。
- OpenCode 可用的自定义工具机制。
- 外部 Agent 或编排服务负责调用 OpenCode 和记忆 API。

因此，HTTP API 更适合作为记忆系统的基础服务接口，而不是直接假设它能够注入 OpenCode 的每次模型请求。

## 五、方案三：通过项目文件提供记忆

还有一种非常简单的方式：将部分长期记忆保存为项目文件。

例如：

```text
project/
├── AGENTS.md
├── README.md
├── docs/
│   └── architecture.md
└── .memory/
    ├── conventions.md
    ├── decisions.md
    └── known-issues.md
```

OpenCode 可以通过项目上下文和规则文件了解项目约定。

这种方案不需要额外部署向量数据库，也不需要实现复杂的检索链。

适合保存：

- 项目架构。
- 代码规范。
- 重要技术决策。
- 固定的开发流程。

但它也存在局限：

- 文件内容需要维护。
- 不适合大量历史对话。
- 缺乏语义检索能力。
- 项目之间的记忆隔离需要自行设计。

因此，项目文件更适合作为显式规则和稳定知识的载体，而不是完整的长期记忆系统。

## 六、LangChain 记忆系统如何设计

如果决定使用 LangChain，可以将记忆拆分成不同类型。

### 1. 项目记忆

保存项目长期稳定的信息：

```json
{
  "type": "project",
  "project_id": "model-platform",
  "content": "后端主要使用 FastAPI，任务调度使用 APScheduler。"
}
```

### 2. 技术决策记忆

保存经过讨论确定的设计：

```json
{
  "type": "decision",
  "project_id": "model-platform",
  "content": "调度任务需要避免多个 Web Worker 重复执行。"
}
```

### 3. 问题解决记忆

保存工程问题及其解决过程：

```json
{
  "type": "issue",
  "project_id": "model-platform",
  "content": "Docker 镜像迁移脚本使用 sh 执行时不支持 pipefail，应使用 Bash。"
}
```

### 4. 用户偏好记忆

保存长期有效的交互和技术偏好，但需要与项目记忆分开管理。

例如：

```json
{
  "type": "preference",
  "content": "技术文档优先使用 Markdown，示例代码尽量完整。"
}
```

这些分类可以帮助检索系统缩小范围，避免把不相关的信息全部塞进模型上下文。

## 七、检索流程设计

一个基础的记忆检索流程可以分成四步：

```text
用户提出问题
     |
     v
提取检索关键词和项目范围
     |
     v
LangChain 检索相关记忆
     |
     v
按相关度和类型过滤
     |
     v
返回精简上下文
     |
     v
OpenCode 使用检索结果
```

检索时应重点考虑：

1. 项目隔离：不同项目的记忆不能随意混用。
2. 类型过滤：根据任务选择项目记忆或技术决策。
3. 相似度阈值：避免返回无关内容。
4. 数量限制：避免检索结果占用过多上下文。
5. 时间衰减：对于容易变化的信息，优先考虑较新的记录。
6. 来源追踪：保留记忆来自哪个会话、文件或任务。

不要简单地把所有历史记录拼接到 Prompt 中。记忆系统的价值在于筛选和组织，而不是无限增加上下文长度。

## 八、记忆写入不应完全自动化

记忆系统还需要解决另一个问题：什么时候保存记忆？

如果每次对话都直接写入长期记忆，会产生大量低价值内容：

- 临时命令。
- 一次性错误。
- 未确认的猜测。
- 重复信息。
- 已经失效的技术结论。

可以设计一个独立的记忆整理流程：

```text
会话结束
   |
   v
提取候选记忆
   |
   v
判断是否长期有效
   |
   v
去重与冲突检查
   |
   v
生成结构化记忆
   |
   v
保存到记忆库
```

建议给记忆增加状态：

| 状态      | 含义                 |
| --------- | -------------------- |
| candidate | 候选记忆，尚未确认   |
| confirmed | 已确认，可以参与检索 |
| outdated  | 已经过时             |
| deleted   | 已删除或不再使用     |

对于涉及重要技术决策的内容，最好保留来源和确认状态，避免将模型推测当成真实项目事实。

## 九、推荐的分层方案

如果目标是构建一个可持续扩展的独立记忆系统，可以采用以下结构：

```text
memory-system/
├── api/
│   ├── memory.py
│   └── health.py
├── mcp/
│   ├── server.py
│   └── tools.py
├── core/
│   ├── retrieval.py
│   ├── extraction.py
│   ├── deduplication.py
│   └── ranking.py
├── storage/
│   ├── vector_store.py
│   └── repository.py
├── models/
│   └── memory.py
└── main.py
```

各层职责：

- `api`：提供 HTTP API。
- `mcp`：将记忆能力封装为 MCP Tools。
- `core`：实现记忆提取、检索和整理。
- `storage`：负责向量与结构化数据存储。
- `models`：定义记忆数据结构。

这样可以让 MCP 和 HTTP API 共用同一套核心记忆逻辑。

## 十、总结

OpenCode 与 LangChain 可以通过独立服务实现记忆能力解耦。

三种主要方案：

| 方案     | 适用场景                       | 特点                   |
| -------- | ------------------------------ | ---------------------- |
| MCP      | 希望 OpenCode 主动调用记忆工具 | 集成边界清晰           |
| HTTP API | 希望多个客户端复用记忆服务     | 通用性强，需要调用入口 |
| 项目文件 | 保存稳定的项目知识             | 简单直接，无需额外服务 |

对于长期使用的工程记忆系统，比较合理的方向是：

**LangChain 负责记忆处理，向量数据库负责语义检索，MCP 负责向 OpenCode 暴露记忆工具，项目文件负责保存稳定且显式的工程规则。**

需要特别强调：这是一种可选架构设计，并不意味着 OpenCode 原生具备 LangChain 长期记忆能力。实际集成时，应根据 OpenCode 当前版本支持的 MCP 和工具配置能力完成验证。
