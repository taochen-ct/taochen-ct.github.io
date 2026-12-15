---
title: FastAPI async 路由中执行同步代码：事件循环阻塞问题
description: 理解 FastAPI 对同步路由和异步路由的执行方式，避免在 async def 中直接调用阻塞函数导致事件循环卡顿。
---

# FastAPI async 路由中执行同步代码：事件循环阻塞问题

## 一、问题背景

在 FastAPI 项目中，经常会同时使用同步函数和异步函数。

例如：

```python
def query_database():
    # 执行同步数据库查询
    ...

async def get_data():
    result = query_database()
    return result
```

这段代码语法上没有问题，也能够正常执行。

但需要注意：`get_data()` 虽然是异步函数，内部调用的 `query_database()` 仍然是同步执行的。

如果同步函数执行时间较长，就可能阻塞当前线程中的事件循环，影响其他请求的处理。

因此，需要区分：

- FastAPI 如何调度同步路由函数。
- FastAPI 如何调度异步路由函数。
- 异步函数内部直接调用同步函数时会发生什么。

## 二、FastAPI 对同步和异步路由的处理

FastAPI 支持两种路由定义方式。

### 1. 同步路由：def

```python
from fastapi import FastAPI
import time

app = FastAPI()

@app.get("/sync")
def sync_route():
    time.sleep(3)
    return {"message": "done"}
```

对于普通的 `def` 路由函数，FastAPI 会通过线程池执行，而不是直接在事件循环线程中运行整个同步函数。

因此，`time.sleep(3)` 不会直接阻塞事件循环线程。

### 2. 异步路由：async def

```python
@app.get("/async")
async def async_route():
    await some_async_operation()
    return {"message": "done"}
```

对于 `async def` 路由，FastAPI 会在异步事件循环中执行。

当遇到真正的异步 I/O 操作时，`await` 会让出执行权，使事件循环能够处理其他任务。

但这并不意味着 `async def` 内部的所有代码都会自动切换到线程池。

## 三、async def 内直接调用同步函数的问题

考虑下面的代码：

```python
import time
from fastapi import FastAPI

app = FastAPI()

def blocking_operation():
    time.sleep(5)
    return "finished"

@app.get("/data")
async def get_data():
    result = blocking_operation()
    return {"result": result}
```

虽然路由函数是异步的，但 `blocking_operation()` 是普通同步函数。

调用：

```python
result = blocking_operation()
```

时，Python 会直接在当前线程执行这个函数。

它不会因为外层函数使用了 `async def` 就自动进入线程池。

执行 `time.sleep(5)` 时，当前线程无法继续运行事件循环中的其他任务。

如果多个请求同时进入该路由，可能导致：

- 其他异步请求响应延迟。
- 定时任务无法及时执行。
- WebSocket 消息处理延迟。
- 整体并发能力下降。

## 四、为什么 await 不能自动解决问题

很多人容易将 `async` 和 `await` 理解成自动并发执行。

实际上：

```python
async def get_data():
    result = blocking_operation()
    return result
```

这里没有任何异步切换。

即使改成：

```python
async def get_data():
    result = await blocking_operation()
    return result
```

也不能解决问题，因为普通同步函数返回的对象通常不可直接 `await`。

`await` 需要等待一个可等待对象，例如 coroutine、Task 或 Future。

同步函数调用本身不会自动变成异步操作。

## 五、方案一：使用线程池执行同步函数

如果同步函数暂时无法改写为异步函数，可以将其放入线程池执行。

FastAPI/Starlette 提供了 `run_in_threadpool`：

```python
from fastapi import FastAPI
from starlette.concurrency import run_in_threadpool
import time

app = FastAPI()

def blocking_operation():
    time.sleep(5)
    return "finished"

@app.get("/data")
async def get_data():
    result = await run_in_threadpool(blocking_operation)
    return {"result": result}
```

执行过程：

1. 异步路由在事件循环中运行。
2. 调用 `run_in_threadpool`。
3. 同步函数在线程池工作线程中执行。
4. 当前协程等待执行结果。
5. 执行完成后恢复协程。

这样，阻塞操作不会占用事件循环线程。

也可以使用 AnyIO：

```python
import anyio

@app.get("/data")
async def get_data():
    result = await anyio.to_thread.run_sync(blocking_operation)
    return {"result": result}
```

FastAPI 所依赖的 Starlette 本身就使用 AnyIO 处理相关并发任务。

## 六、方案二：将路由改为同步函数

如果整个路由主要由同步代码组成，可以直接定义为普通 `def`：

```python
@app.get("/data")
def get_data():
    result = blocking_operation()
    return {"result": result}
```

FastAPI 会将这个同步路由函数放到线程池中执行。

这种方式适合：

- 同步数据库驱动。
- 同步 HTTP 客户端。
- 同步文件操作。
- 主要依赖同步第三方 SDK 的业务逻辑。

但需要注意，如果路由中还需要调用异步函数，就不能直接在普通同步函数中使用 `await`。应重新设计调用边界，避免混用不当。

## 七、方案三：使用真正的异步 I/O

如果依赖库支持异步接口，优先考虑使用原生异步实现。

例如，使用异步 HTTP 客户端：

```python
import httpx
from fastapi import FastAPI

app = FastAPI()

@app.get("/remote")
async def get_remote():
    async with httpx.AsyncClient() as client:
        response = await client.get(
            "https://example.com"
        )

    return {"status": response.status_code}
```

相比同步 HTTP 请求，这种方式可以在等待网络响应时释放事件循环的执行权。

需要注意，异步 I/O 并不意味着 CPU 密集型计算也能获得相同收益。

## 八、同步函数、线程池与异步函数对比

| 执行方式                          | 执行位置             | 是否可能阻塞事件循环     |
| --------------------------------- | -------------------- | ------------------------ |
| `def` 路由                        | 线程池               | 通常不会直接阻塞事件循环 |
| `async def` 路由                  | 事件循环             | 同步阻塞调用会阻塞       |
| `async def` + `await` 异步 I/O    | 事件循环协程         | 等待期间可以让出执行权   |
| `async def` + `run_in_threadpool` | 同步函数在线程池     | 不会直接占用事件循环线程 |
| `async def` + CPU 密集计算        | 通常仍在事件循环线程 | 会阻塞事件循环           |

## 九、线程池不是万能方案

将同步函数放入线程池可以避免阻塞事件循环，但仍然有一些限制。

### 1. 线程池容量有限

线程池不是无限创建线程。

当大量请求同时提交阻塞任务时，可能出现排队等待。

因此，线程池适合处理适量的阻塞 I/O，不应该被当成无限并发执行器。

### 2. CPU 密集型任务不适合依赖线程池扩展

对于大量 Python CPU 计算，线程池通常不能有效突破 CPython GIL 对 Python 字节码并行执行的限制。

这类任务可以考虑：

- `ProcessPoolExecutor`。
- 独立任务队列。
- 独立计算服务。

具体选择取决于任务规模、数据传输成本和部署方式。

### 3. 取消协程不一定能终止同步函数

协程取消与线程中正在运行的同步函数不是一回事。

即使等待线程池结果的协程被取消，也不能简单认为底层同步函数已经停止执行。

对于可能长时间运行的任务，应设计超时、资源释放和任务取消策略。

## 十、如何验证事件循环是否被阻塞

可以通过一个简单的测试观察同步阻塞对并发请求的影响。

```python
import asyncio
import time
from fastapi import FastAPI
from starlette.concurrency import run_in_threadpool

app = FastAPI()

def blocking_operation():
    time.sleep(5)
    return "finished"

@app.get("/blocking")
async def blocking():
    result = blocking_operation()
    return {"result": result}

@app.get("/threadpool")
async def threadpool():
    result = await run_in_threadpool(blocking_operation)
    return {"result": result}

@app.get("/health")
async def health():
    return {"status": "ok"}
```

可以分别测试：

1. 请求 `/blocking`。
2. 在该请求执行期间请求 `/health`。
3. 再使用 `/threadpool` 进行相同测试。
4. 对比 `/health` 的响应延迟。

预期现象：

- `/blocking` 执行期间，事件循环被同步调用占用，`/health` 可能明显延迟。
- `/threadpool` 将同步操作放入线程池后，事件循环仍然可以处理 `/health`。

具体延迟取决于服务进程、线程池配置和机器负载，测试时应保持环境一致。

## 十一、实际开发中的选择原则

可以按照业务逻辑选择执行方式：

| 业务场景         | 建议                           |
| ---------------- | ------------------------------ |
| 同步数据库驱动   | 同步路由或线程池               |
| 异步数据库驱动   | `async def` + `await`          |
| 同步 HTTP 客户端 | 同步路由或线程池               |
| 异步 HTTP 客户端 | `async def` + `await`          |
| 文件读写         | 根据操作耗时选择异步库或线程池 |
| 大量 CPU 计算    | 进程池或独立计算服务           |
| 长时间后台任务   | 任务队列或独立 Worker          |

不要为了使用 `async def` 而强行将整个项目改成异步。

真正重要的是：**执行代码的方式要与依赖库的 I/O 模型相匹配。**

## 十二、总结

FastAPI 中最容易出现的误区，是认为只要路由定义为 `async def`，内部同步函数就会自动在线程池执行。

实际情况是：

- FastAPI 会将普通 `def` 路由放到线程池执行。
- `async def` 路由运行在事件循环中。
- 在 `async def` 内直接调用同步阻塞函数，仍然会阻塞当前事件循环线程。
- 可以使用 `run_in_threadpool` 或 `anyio.to_thread.run_sync` 将同步阻塞操作移出事件循环。
- 对于支持异步接口的依赖，优先使用真正的异步 I/O。
- CPU 密集型任务需要考虑进程池或独立任务系统。

理解这些执行边界，比单纯将函数声明为 `async` 更重要。
