---
title: FastAPI 中使用 APScheduler：SQLAlchemy JobStore 与 Redis JobStore 选型
description: 分析 APScheduler 的持久化任务存储方案，以及在 FastAPI 异步服务中使用 Redis JobStore 的注意事项。
---

# FastAPI 中使用 APScheduler：SQLAlchemy JobStore 与 Redis JobStore 选型

## 一、问题背景

在 FastAPI 项目中使用 APScheduler 管理定时任务，当前调度器配置如下：

```python
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.jobstores.sqlalchemy import SQLAlchemyJobStore
from datetime import timezone

scheduler = AsyncIOScheduler(
    jobstores={
        "default": build_sqlalchemy_jobstore(database_url)
    },
    timezone=timezone.utc,
)
```

任务通过 SQLAlchemy JobStore 持久化到数据库。

随着项目发展，考虑是否可以将 JobStore 替换为 Redis，以便复用已有 Redis 服务。

这个问题涉及几个方面：

- APScheduler 是否支持 Redis JobStore？
- Redis 和 SQLAlchemy JobStore 有什么区别？
- FastAPI 中如何管理调度器生命周期？
- 多个服务实例能否共享同一个 Redis JobStore？

## 二、APScheduler 是否支持 Redis JobStore

如果使用 APScheduler 3.x，官方提供了 RedisJobStore。

导入方式：

```python
from apscheduler.jobstores.redis import RedisJobStore
```

安装 Redis 依赖：

```bash
pip install redis
```

配置示例：

```python
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.jobstores.redis import RedisJobStore
from datetime import timezone

scheduler = AsyncIOScheduler(
    jobstores={
        "default": RedisJobStore(
            host="127.0.0.1",
            port=6379,
            db=2,
            password="your-password",
            jobs_key="apscheduler.jobs",
            run_times_key="apscheduler.run_times",
        )
    },
    timezone=timezone.utc,
)
```

RedisJobStore 会将任务信息持久化到 Redis，而不是仅保存在当前 Python 进程的内存中。

需要注意：以上配置针对 APScheduler 3.x。APScheduler 4.x 的架构和 API 有较大变化，不能直接照搬 3.x 的 JobStore 配置。实际项目应先确认安装的 APScheduler 版本。

查看版本：

```bash
pip show APScheduler
```

## 三、SQLAlchemy JobStore 与 Redis JobStore 对比

| 对比项     | SQLAlchemy JobStore      | Redis JobStore               |
| ---------- | ------------------------ | ---------------------------- |
| 存储位置   | 关系型数据库             | Redis                        |
| 数据持久化 | 依赖数据库持久化能力     | 依赖 Redis 持久化配置        |
| 查询与管理 | 可以通过 SQL 查询        | 主要通过 Redis 数据结构管理  |
| 额外依赖   | SQLAlchemy 和数据库驱动  | Redis 服务和 redis-py        |
| 适用场景   | 已有关系型数据库         | 已有 Redis 基础设施          |
| 任务共享   | 不应由多个调度器实例共享 | 同样不应由多个调度器实例共享 |

两种 JobStore 都可以用于任务持久化，但它们解决的是任务存储问题，而不是分布式调度协调问题。

## 四、Redis JobStore 的几个注意事项

### 1. Redis 持久化配置

RedisJobStore 使用 Redis 保存任务数据。

如果 Redis 没有配置持久化，发生 Redis 重启或数据丢失时，任务可能无法恢复。

常见持久化方式：

- RDB：定期生成数据快照。
- AOF：记录写操作日志。
- RDB + AOF：根据业务需要组合使用。

如果定时任务属于关键业务，应根据任务恢复要求配置 Redis 持久化，并评估备份和恢复策略。

### 2. 任务需要能够序列化

APScheduler 的持久化 JobStore 需要保存任务定义及相关参数。

因此不适合直接将任意运行时对象作为任务参数。

例如，不推荐：

```python
scheduler.add_job(
    some_function,
    "interval",
    seconds=60,
    args=[fastapi_request_object],
)
```

更推荐传递简单、可序列化的参数：

```python
scheduler.add_job(
    process_task,
    "interval",
    seconds=60,
    kwargs={
        "task_id": "task-001",
    },
)
```

对于持久化任务，任务函数应尽量使用可稳定导入的模块级函数，而不是局部函数或依赖临时闭包的对象。

### 3. 不要让多个调度器直接共享同一个 JobStore

这是一个非常重要的限制。

例如，服务通过多个 Uvicorn Worker 启动：

```bash
uvicorn main:app --workers 4
```

如果每个 Worker 都在 FastAPI 启动时创建一个 APScheduler 实例，并且这些实例连接到同一个 Redis JobStore，就可能出现任务重复执行、任务状态竞争等问题。

原因是 APScheduler 3.x 的 JobStore 并不提供完整的多调度器分布式协调机制。

**持久化存储不等于分布式调度。**

即使 JobStore 使用 Redis，也不代表多个调度器可以安全地同时管理同一批任务。

## 五、FastAPI 中正确管理调度器生命周期

对于单进程运行的 FastAPI 服务，可以通过 lifespan 管理调度器的启动和关闭。

```python
from contextlib import asynccontextmanager

from fastapi import FastAPI
from apscheduler.schedulers.asyncio import AsyncIOScheduler


scheduler = AsyncIOScheduler(
    timezone="UTC",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()

    try:
        yield
    finally:
        scheduler.shutdown(wait=True)


app = FastAPI(lifespan=lifespan)
```

实际项目中还需要根据任务是否允许重叠执行，配置相应的任务参数。

例如：

```python
scheduler.add_job(
    process_task,
    trigger="interval",
    seconds=60,
    id="process_task",
    replace_existing=True,
    max_instances=1,
    coalesce=True,
)
```

几个参数的含义：

- `replace_existing=True`：添加任务时，如果同 ID 的任务已存在则替换。
- `max_instances=1`：限制单个调度器中同一个任务同时运行的实例数。
- `coalesce=True`：多个错过的执行时间合并为一次执行。

这些参数有助于控制单个调度器的任务执行行为，但不能代替跨进程、跨实例的分布式锁或协调机制。

## 六、推荐的生产部署架构

如果项目需要多个 FastAPI Worker 或多个业务实例，不建议让每个 Web Worker 都负责调度。

更合理的方式是将调度器独立部署。

```text
                 ┌──────────────────────┐
                 │      Nginx           │
                 └──────────┬───────────┘
                            │
                ┌───────────┴───────────┐
                │                       │
        ┌───────▼────────┐      ┌───────▼────────┐
        │ FastAPI Worker │      │ FastAPI Worker │
        │     API        │      │     API        │
        └───────┬────────┘      └───────┬────────┘
                │                       │
                └───────────┬───────────┘
                            │
                    ┌───────▼────────┐
                    │   PostgreSQL   │
                    │   或 Redis     │
                    └───────▲────────┘
                            │
                    ┌───────┴────────┐
                    │  Scheduler    │
                    │  独立进程      │
                    └────────────────┘
```

架构职责：

- FastAPI：提供业务接口、创建和修改任务。
- Scheduler：负责读取任务并触发执行。
- 数据存储：持久化任务定义和业务状态。

需要注意，图中的 Redis 或 PostgreSQL 可以承担任务存储职责，但它们本身并不会自动让 APScheduler 具备多调度器协调能力。

如果 Scheduler 需要高可用，应进一步设计调度器主节点选举、租约、分布式锁或其他协调机制，并处理节点故障、任务重复投递和执行结果确认。

## 七、如果需要真正的分布式任务调度

如果需求已经超出单实例 APScheduler 的能力，可以考虑以下方案：

| 方案                           | 适用场景                           |
| ------------------------------ | ---------------------------------- |
| APScheduler + 独立 Scheduler   | 单调度器、业务规模适中             |
| APScheduler + Redis + 分布式锁 | 需要自行实现协调机制               |
| Celery Beat + Celery Worker    | 定时任务与异步任务分离             |
| 专业分布式调度平台             | 任务数量大、需要调度管理和执行监控 |

需要区分：

- JobStore：负责保存任务定义。
- Scheduler：负责判断任务何时触发。
- Executor：负责执行任务。
- Worker：负责实际处理异步任务。
- 分布式协调机制：负责多个调度节点之间的互斥和故障处理。

它们是不同的职责，不能因为使用了 Redis 就认为这些能力已经全部具备。

## 八、总结

APScheduler 3.x 支持 RedisJobStore，可以将任务信息持久化到 Redis。

从技术上看，Redis 和 SQLAlchemy 都可以作为 JobStore，选择时应考虑现有基础设施、持久化策略、运维成本和任务管理需求。

但有一个重要结论：

**APScheduler 的 RedisJobStore 不是分布式调度器。**

如果项目只有一个独立 Scheduler 进程，使用 SQLAlchemy JobStore 或 RedisJobStore 都是可行的。

如果项目运行多个 FastAPI Worker，建议将调度器独立部署，不要让多个 Worker 同时启动并共享同一个 JobStore。

当任务调度进一步发展为多节点、高可用和分布式执行时，应考虑引入专门的协调机制或分布式任务调度方案。
