---
title: Python 语言基础
description: Python 核心知识汇总：常用语法、装饰器、上下文管理器与生成器、类型提示、垃圾回收与 Asyncio。
tags:
  - Python
  - 基础
---

# Python 语言基础

本文汇总 Python 语言的基础知识，包括常用语法、装饰器、上下文管理器与生成器、类型提示、垃圾回收以及异步编程。各主题按语法、对象模型到异步运行的顺序组织。

## Basic Commands

```bash
# Run Python
python script.py

# Run with specific version
python3 script.py
python3.11 script.py

# Interactive mode
python -i

# Install package
pip install requests
pip install -r requirements.txt

# Virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate     # Windows

# Format code
black .
ruff check .

# Type checking
mypy .
```

## Project Structure

```
myproject/
├── src/              # Source code
├── tests/            # Test files
├── venv/             # Virtual environment
├── requirements.txt  # Dependencies
├── setup.py          # Package config
└── pyproject.toml    # Project config (modern)
```

## Data Types

```python
# Basic types
x = 10          # int
y = 3.14        # float
name = "Alice"  # str
is_active = True  # bool

# Collections
numbers = [1, 2, 3]        # list
coords = (1, 2)            # tuple
data = {"key": "value"}    # dict
unique = {1, 2, 3}        # set
```

## Control Flow

```python
# Conditionals
if x > 10:
    print("big")
elif x > 5:
    print("medium")
else:
    print("small")

# Loops
for item in items:
    print(item)

while condition:
    break/continue
```

## Functions

```python
def greet(name, greeting="Hello"):
    return f"{greeting}, {name}!"

# Lambda
square = lambda x: x ** 2

# Type hints
def process(items: list[int]) -> int:
    return sum(items)
```

## Classes

```python
class Person:
    def __init__(self, name: str):
        self.name = name

    def greet(self) -> str:
        return f"Hello, {self.name}"

# Inheritance
class Student(Person):
    def __init__(self, name: str, grade: int):
        super().__init__(name)
        self.grade = grade
```

## Error Handling

```python
try:
    result = risky_operation()
except ValueError as e:
    print(f"Error: {e}")
except (TypeError, KeyError):
    print("Other error")
finally:
    cleanup()

# Custom exception
class MyError(Exception):
    pass
```

## File Operations

```python
# Read
with open("file.txt", "r") as f:
    content = f.read()

# Write
with open("file.txt", "w") as f:
    f.write("content")

# Context manager
with open("a.txt") as a, open("b.txt") as b:
    pass
```

## Comprehensions

```python
# List comprehension
squares = [x**2 for x in range(10)]

# Dict comprehension
word_lengths = {word: len(word) for word in words}

# Generator
gen = (x**2 for x in range(1000))
```

## Common Libraries

| Library | Purpose |
|---------|---------|
| `requests` | HTTP client |
| `json` | JSON handling |
| `datetime` | Date/time |
| `pathlib` | File paths |
| `asyncio` | Async programming |
| `functools` | Functional tools |
| `itertools` | Iterator tools |
| `collections` | Specialized containers |

## Decorator

<br>

在 Python 中，装饰器是一种用于包装函数或方法的工具，可以对其行为进行修改或扩展。装饰器有两种常见的写法：一种是使用函数实现的装饰器，另一种是使用类实现的装饰器。

### 1. 使用函数实现装饰器

函数装饰器通常是最常见的装饰器写法。它本质上是一个函数，接收一个函数作为参数，并返回一个新函数。

#### 示例代码

```python
def my_decorator(func):
    def wrapper(*args, **kwargs):
        print("Before the function is called.")
        result = func(*args, **kwargs)
        print("After the function is called.")
        return result
    return wrapper

@my_decorator
def say_hello(name):
    print(f"Hello, {name}!")

# 调用被装饰的函数
say_hello("Alice")
```

#### 输出结果

```
Before the function is called.
Hello, Alice!
After the function is called.
```

#### 说明

- `my_decorator` 是一个函数装饰器，它接收 `say_hello` 作为参数，并返回一个 `wrapper` 函数。
- `wrapper` 函数在调用原函数 `func` 前后分别打印一些信息，从而实现了功能扩展。

### 2. 使用类实现装饰器

类装饰器通过 `__call__` 方法实现。它允许装饰器持有状态或在类中定义更多的功能。

#### 示例代码

```python
class MyDecorator:
    def __init__(self, func):
        self.func = func

    def __call__(self, *args, **kwargs):
        print("Before the function is called.")
        result = self.func(*args, **kwargs)
        print("After the function is called.")
        return result

@MyDecorator
def say_hello(name):
    print(f"Hello, {name}!")

# 调用被装饰的函数
say_hello("Alice")
```

#### 输出结果

```
Before the function is called.
Hello, Alice!
After the function is called.
```

#### 说明

- `MyDecorator` 是一个类装饰器，它通过 `__init__` 方法保存被装饰的函数。
- `__call__` 方法使类的实例可以像函数一样被调用，类似于函数装饰器中的 `wrapper` 函数。

### 总结

- **函数装饰器**：简单直接，适合大多数不需要保持状态的场景。
- **类装饰器**：更灵活，适合需要在装饰器中保持状态或需要实现更多功能的场景。

这两种写法在功能上是等价的，但类装饰器可以持有更多的状态或逻辑，因此在需要更加复杂的装饰器时，类装饰器可能会更加合适。

## Context Managers

Context managers ensure resources are properly managed, especially for cleanup operations.

### Using `with` Statement

```python
# File operations (automatic close)
with open("file.txt", "r") as f:
    content = f.read()
# File is automatically closed here
```

### Class-based Context Manager

```python
class DatabaseConnection:
    def __enter__(self):
        self.conn = create_connection()
        return self.conn

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.conn.close()
        return False  # Don't suppress exceptions

# Usage
with DatabaseConnection() as conn:
    conn.execute("SELECT 1")
```

### Function-based Context Manager

```python
from contextlib import contextmanager

@contextmanager
def managed_resource():
    resource = acquire_resource()
    try:
        yield resource
    finally:
        release_resource(resource)

# Usage
with managed_resource() as res:
    res.use()
```

### Common Use Cases

```python
# Locking
from threading import Lock
lock = Lock()

with lock:
    # Critical section
    pass

# Temporary directory
import tempfile
with tempfile.TemporaryDirectory() as tmpdir:
    # Work in temp directory
    pass

# Timing
import time
with timeit():
    # Code to time
    pass
```

### Suppressing Exceptions

```python
# Return True in __exit__ to suppress
class SuppressError:
    def __exit__(self, exc_type, exc_val, exc_tb):
        return True  # Suppress all exceptions

with SuppressError():
    raise ValueError("This is suppressed")
```

---

## Generators

Generators are iterators that produce values lazily, one at a time.

### Basic Generator

```python
def count_up_to(n):
    i = 1
    while i <= n:
        yield i
        i += 1

# Usage
for num in count_up_to(5):
    print(num)  # 1, 2, 3, 4, 5

# Or convert to list
list(count_up_to(5))  # [1, 2, 3, 4, 5]
```

### Generator Expression

```python
# Like list comprehension but lazy
squares = (x**2 for x in range(10))

for sq in squares:
    print(sq)

# With next()
gen = (x**2 for x in range(3))
next(gen)  # 0
next(gen)  # 1
next(gen)  # 4
```

### Sending Values to Generator

```python
def echo():
    while True:
        received = yield
        print(received)

g = echo()
next(g)  # Start generator
g.send("Hello")  # Prints: Hello
g.send("World")  # Prints: World
```

### Yield From

```python
def chain(*iterables):
    for it in iterables:
        yield from it

# Flattens nested iterables
list(chain([1, 2], [3, 4], [5, 6]))  # [1, 2, 3, 4, 5, 6]
```

### Infinite Generator

```python
def infinite_counter():
    n = 0
    while True:
        yield n
        n += 1

# Usage - be careful!
counter = infinite_counter()
next(counter)  # 0
next(counter)  # 1
```

### Performance

```python
# Memory efficient for large sequences
# Don't do this:
big_list = [x**2 for x in range(10_000_000)]  # Loads all in memory

# Do this instead:
big_gen = (x**2 for x in range(10_000_000))  # Lazy evaluation

for val in big_gen:
    if val > 100:
        break
    print(val)
```

### Generator Pipeline

```python
# Read large file line by line
def read_lines(filename):
    with open(filename) as f:
        for line in f:
            yield line.strip()

def filter_lines(lines, keyword):
    for line in lines:
        if keyword in line:
            yield line

def process_lines(lines):
    for line in lines:
        yield line.upper()

# Chain operations (memory efficient)
for result in process_lines(filter_lines(read_lines("log.txt"), "ERROR")):
    print(result)
```

## Type Hints

Python type hints for better code quality and IDE support.

### Basic Types

```python
# Basic types
x: int = 10
y: float = 3.14
name: str = "Alice"
is_active: bool = True

# Collections
numbers: list[int] = [1, 2, 3]
names: list[str] = ["Alice", "Bob"]
coords: tuple[int, int] = (1, 2)
data: dict[str, int] = {"a": 1, "b": 2}
unique: set[int] = {1, 2, 3}
```

### Optional & Union

```python
from typing import Optional, Union

# Optional - can be None
name: Optional[str] = None
name: str | None = None  # Python 3.10+

# Union - multiple types
result: Union[int, str] = 10
result: int | str = 10  # Python 3.10+
```

### Callable

```python
from typing import Callable, TypeVar

# Function type
def callback(f: Callable[[int, int], int]) -> int:
    return f(1, 2)

# TypeVar
T = TypeVar('T')
def first(lst: list[T]) -> T | None:
    return lst[0] if lst else None
```

### Generics

```python
from typing import Generic, TypeVar

T = TypeVar('T')
U = TypeVar('U')

class Container(Generic[T]):
    def __init__(self, value: T):
        self.value = value

    def get(self) -> T:
        return self.value

# Multiple type parameters
class Pair(Generic[T, U]):
    def __init__(self, first: T, second: U):
        self.first = first
        self.second = second

# Usage
c: Container[int] = Container(10)
p: Pair[str, int] = Pair("age", 25)
```

### Protocol

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Drawable(Protocol):
    def draw(self) -> None: ...

class Circle:
    def draw(self) -> None:
        print("Drawing circle")

# Structural subtyping
def render(d: Drawable) -> None:
    d.draw()

c = Circle()
render(c)  # Works!
```

### TypedDict

```python
from typing import TypedDict, NotRequired

class UserDict(TypedDict):
    name: str
    age: int
    email: NotRequired[str]  # Optional field

# Usage
user: UserDict = {"name": "Alice", "age": 25}
user2: UserDict = {"name": "Bob", "age": 30, "email": "bob@example.com"}
```

### Type Guards

```python
from typing import TypeGuard

def is_string_list(val: list[object]) -> TypeGuard[list[str]]:
    return all(isinstance(x, str) for x in val)

# Usage - narrows type
def process(items: list[object]) -> None:
    if is_string_list(items):
        # items is narrowed to list[str]
        print(" ".join(items))
```

---

## Pydantic

Data validation using Python type annotations.

### Basic Model

```python
from pydantic import BaseModel, Field

class User(BaseModel):
    name: str
    age: int
    email: str | None = None

# Create instance
user = User(name="Alice", age=25)
print(user.name)
print(user.model_dump())

# From dict
data = {"name": "Bob", "age": 30}
user2 = User(**data)
```

### Field Validation

```python
from pydantic import Field, field_validator, model_validator
from typing import Annotated

class User(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    age: int = Field(ge=0, le=150)
    email: str

    @field_validator('email')
    @classmethod
    def validate_email(cls, v: str) -> str:
        if '@' not in v:
            raise ValueError('Invalid email')
        return v.lower()

    @model_validator(mode='after')
    def validate_model(self):
        if self.name == self.email:
            raise ValueError('name and email cannot match')
        return self
```

### Nested Models

```python
from pydantic import BaseModel

class Address(BaseModel):
    street: str
    city: str
    country: str

class User(BaseModel):
    name: str
    address: Address

# Nested validation
user = User(
    name="Alice",
    address={"street": "123 Main St", "city": "NYC", "country": "USA"}
)
```

### Config

```python
from pydantic import BaseModel, ConfigDict

class User(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        frozen=True,  # Immutable
        extra='forbid',  # Reject extra fields
    )

    name: str
    age: int
```

### Aliases

```python
from pydantic import BaseModel, Field

class User(BaseModel):
    first_name: str = Field(alias='firstName')
    last_name: str = Field(alias='lastName')

# Using alias
user = User(firstName='John', lastName='Doe')
print(user.first_name)  # "John"
print(user.model_dump(by_alias=True))  # {"firstName": "John", ...}
```

### Computed Fields

```python
from pydantic import computed_field

class Rectangle(BaseModel):
    width: float
    height: float

    @computed_field
    @property
    def area(self) -> float:
        return self.width * self.height

    @computed_field
    def perimeter(self) -> float:
        return 2 * (self.width + self.height)
```

### Validation Error

```python
from pydantic import ValidationError

try:
    user = User(name="", age=-5)
except ValidationError as e:
    print(e.errors())
    # [
    #   {'type': 'string_too_short', 'loc': ('name',), 'msg': ..., 'input': ''},
    #   {'type': 'greater_than_equal', 'loc': ('age',), 'msg': ..., 'input': -5}
    # ]
```

### Settings

```python
from pydantic_settings import BaseSettings

class Settings(BaseModel):
    app_name: str = "My App"
    debug: bool = False
    database_url: str
    api_key: str

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

# Usage
settings = Settings()  # Loads from env
print(settings.database_url)
```

### Generic Models

```python
from pydantic import BaseModel
from typing import Generic, TypeVar

T = TypeVar('T')

class Response(BaseModel, Generic[T]):
    data: T
    message: str
    status: int

# Usage
user_response: Response[User] = Response(
    data=User(name="Alice", age=25),
    message="success",
    status=200
)
```

### Migration from v1

```python
# v2 migration notes
# 1. Import from pydantic, not pydantic v1
from pydantic import BaseModel, Field

# 2. field_validator replaces @validator
@field_validator('name')
@classmethod
def name_must_be_valid(cls, v):
    return v

# 3. model_validator replaces @root_validator
@model_validator(mode='before')
def parse_data(cls, values):
    return values

# 4. Config is now model_config
class Model(BaseModel):
    model_config = ConfigDict(strict=True)
```

## Garbage Collection
<br>

在 Python 中，垃圾回收（GC）机制主要通过 **引用计数**、**分代回收** 和 **标记-清除（Mark-and-Sweep）** 三种方式来管理内存。

### 1. **引用计数（Reference Counting）**

引用计数是 Python 最基本的垃圾回收机制。当一个对象被创建时，系统会为它分配一个引用计数器，用来记录有多少个地方引用该对象。每当一个引用指向该对象时，计数器增加；当一个引用不再指向该对象时，计数器减少。如果计数器为零，说明没有任何地方再引用该对象，Python 就会释放该对象占用的内存。

#### **优点**：

- 简单直接，垃圾回收的延迟较低。
- 对于大多数简单对象来说，效果很好。

#### **缺点**：

- 无法处理循环引用问题，即当两个对象互相引用时，它们的引用计数永远不会为零，即使它们不再被其他地方引用。

---

### 2. **分代回收（Generational Garbage Collection）**

分代回收是 Python 在引用计数的基础上引入的优化机制。对象的生命周期会被划分为不同的 "代"（generations）。Python 将所有对象分为三个代：

- **第0代**（young generation）：新创建的对象。
- **第1代**（middle generation）：经历了一次垃圾回收的对象。
- **第2代**（old generation）：经历了多次垃圾回收的对象。

#### **工作原理**：

- **年轻代对象**通常更容易被垃圾回收，因为它们更有可能被很快丢弃。
- Python 的垃圾回收器会定期检查年轻代的对象，如果它们的引用计数降到 0，回收器会将它们从内存中清除。
- **老年代对象**不太容易被回收，因此它们会在进行垃圾回收时进行更少的检查。

#### **回收过程**：

- **年轻代回收**：如果第 0 代中的对象的数量达到某个阈值，回收器会对第 0 代进行垃圾回收。
- **提升（Promotion）**：如果第 0 代对象长时间存活，它们会被“提升”到第 1 代；如果它们在第 1 代存活足够长，它们会被提升到第 2 代。
- **老年代回收**：如果第 1 代和第 2 代的对象数超过阈值，Python 会进行全堆回收（包括年轻代和老年代），这通常比较消耗资源。

#### **优点**：

- 分代回收能提高垃圾回收的效率，因为对于年轻的对象，它们更可能是短期存在的，容易被回收，而对于存活时间较长的对象，回收频率较低。

#### **缺点**：

- 如果有大量的短期对象存在，可能会导致垃圾回收频繁运行，影响性能。

---

### 3. **标记-清除（Mark-and-Sweep）**

标记-清除是一种常见的垃圾回收算法，Python 的垃圾回收机制也采用了这一方法。这个方法通过标记和清除两个阶段来回收内存。

#### **工作原理**：

- **标记阶段（Mark Phase）**：垃圾回收器从所有活动的对象开始，递归地遍历所有对象并标记它们。如果一个对象可达（有引用指向它），则标记为“活动”对象。
- **清除阶段（Sweep Phase）**：垃圾回收器检查所有对象，如果一个对象未被标记为活动对象，则意味着它是垃圾，可以被清除，释放内存。

#### **优点**：

- 能够有效处理循环引用的问题，这种方式通过扫描整个对象图，标记存活的对象并清除那些不可达的对象。

#### **缺点**：

- 标记和清除阶段的过程可能比较消耗资源，尤其是在需要回收老年代或进行全堆回收时。

---

### **总结**

Python 的垃圾回收机制主要由以下三部分组成：

1. **引用计数**：简单、快速，但不能处理循环引用问题。
2. **分代回收**：通过将对象分为不同代来优化垃圾回收，适用于大部分场景。
3. **标记-清除**：用于处理循环引用，尤其是老年代回收时有效，但可能引起性能开销。

Python 的垃圾回收通常结合了这三种技术，其中引用计数是基础，分代回收和标记-清除则用于优化性能和处理复杂的内存管理问题。

## Event Loop

The event loop is the core of asynchronous programming in Python. It enables handling multiple I/O operations concurrently within a single thread.

### How Event Loop Works

1. **Register Events**: Register callbacks for I/O operations (network, file) or timers
2. **Wait**: Monitor for event readiness (non-blocking)
3. **Execute**: Run associated callbacks when events are ready
4. **Repeat**: Continue processing until all tasks complete

### Event Loop in asyncio

```python
import asyncio

async def main():
    print("Hello")
    await asyncio.sleep(1)
    print("World")

asyncio.run(main())
```

### Key Concepts

#### Coroutines

```python
# Coroutine function
async def fetch_data():
    await asyncio.sleep(1)
    return "data"

# Calling coroutine
async def main():
    result = await fetch_data()
    print(result)
```

#### Tasks

```python
# Create task from coroutine
async def main():
    task = asyncio.create_task(fetch_data())
    # Do other work
    result = await task
```

#### Futures

```python
# Future represents eventual result
async def main():
    loop = asyncio.get_event_loop()
    future = loop.create_future()
    await future
```

### Running Event Loop

```python
# Primary way (Python 3.7+)
asyncio.run(main())

# Manual control
loop = asyncio.new_event_loop()
asyncio.set_event_loop(loop)
try:
    loop.run_until_complete(main())
finally:
    loop.close()
```

### Multiple Coroutines

```python
import asyncio

async def task1():
    await asyncio.sleep(1)
    return "Task 1"

async def task2():
    await asyncio.sleep(2)
    return "Task 2"

async def main():
    # Run concurrently
    results = await asyncio.gather(task1(), task2())
    print(results)  # ['Task 1', 'Task 2']

asyncio.run(main())
```

## Asyncio Guide

### Basic Usage

```python
import asyncio

async def main():
    # Simple sleep
    await asyncio.sleep(1)
    print("Done!")

asyncio.run(main())
```

### Concurrent Tasks

#### gather()

Run multiple coroutines concurrently:

```python
async def fetch_url(url: str):
    await asyncio.sleep(1)  # Simulate network request
    return f"Data from {url}"

async def main():
    results = await asyncio.gather(
        fetch_url("http://example.com/1"),
        fetch_url("http://example.com/2"),
        fetch_url("http://example.com/3"),
    )
    for url, data in zip(["url1", "url2", "url3"], results):
        print(f"{url}: {data}")

asyncio.run(main())
```

#### TaskGroup (Python 3.11+)

```python
async def main():
    async with asyncio.TaskGroup() as tg:
        tg.create_task(fetch_url("url1"))
        tg.create_task(fetch_url("url2"))
    # All tasks completed
```

#### create_task()

Schedule coroutine to run soon:

```python
async def main():
    task = asyncio.create_task(my_async_func())
    # Do other work
    result = await task
```

#### wait()

Wait for multiple tasks:

```python
async def main():
    tasks = [asyncio.create_task(task(i)) for i in range(5)]
    done, pending = await asyncio.wait(tasks)
```

### Async Context Managers

```python
class AsyncDBConnection:
    async def __aenter__(self):
        await asyncio.sleep(0.1)  # Simulate connection
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await asyncio.sleep(0.1)  # Simulate cleanup

async def main():
    async with AsyncDBConnection() as conn:
        await conn.query("SELECT 1")
```

### Async Generators

```python
async def async_range(start, stop):
    for i in range(start, stop):
        await asyncio.sleep(0.1)
        yield i

async def main():
    async for num in async_range(0, 5):
        print(num)
```

### Semaphore

Limit concurrent operations:

```python
semaphore = asyncio.Semaphore(3)

async def limited_task(n):
    async with semaphore:
        print(f"Task {n} started")
        await asyncio.sleep(1)
        print(f"Task {n} done")

async def main():
    await asyncio.gather(*[limited_task(i) for i in range(10)])
```

### Lock

Protect shared resource:

```python
lock = asyncio.Lock()
counter = 0

async def increment():
    global counter
    async with lock:
        counter += 1
        await asyncio.sleep(0.1)
        print(counter)

async def main():
    await asyncio.gather(*[increment() for _ in range(10)])
```

### Queue

Producer-consumer pattern:

```python
async def producer(queue: asyncio.Queue):
    for i in range(5):
        await asyncio.sleep(0.5)
        await queue.put(i)
    await queue.put(None)  # Signal done

async def consumer(queue: asyncio.Queue):
    while True:
        item = await queue.get()
        if item is None:
            break
        print(f"Consumed: {item}")

async def main():
    queue = asyncio.Queue()
    await asyncio.gather(
        producer(queue),
        consumer(queue),
    )
```

### Timeout

```python
import asyncio

async def long_task():
    await asyncio.sleep(10)
    return "Done"

# Option 1: asyncio.wait_for
async def main():
    try:
        result = await asyncio.wait_for(long_task(), timeout=2)
    except asyncio.TimeoutError:
        print("Task timed out")

# Option 2: asyncio.timeout (Python 3.11+)
async def main():
    try:
        async with asyncio.timeout(2):
            await long_task()
    except asyncio.TimeoutError:
        print("Timed out")
```

### Retry with Backoff

```python
async def retry_async(func, max_retries=3, delay=1):
    for attempt in range(max_retries):
        try:
            return await func()
        except Exception as e:
            if attempt == max_retries - 1:
                raise
            await asyncio.sleep(delay * (attempt + 1))
```

### Real World Example

#### HTTP Requests with aiohttp

```python
import aiohttp

async def fetch_all(urls: list[str]):
    async with aiohttp.ClientSession() as session:
        async def fetch(url):
            async with session.get(url) as response:
                return await response.text()

        tasks = [fetch(url) for url in urls]
        return await asyncio.gather(*tasks)

async def main():
    urls = [
        "https://api.example.com/users",
        "https://api.example.com/posts",
    ]
    results = await fetch_all(urls)
    for url, data in zip(urls, results):
        print(f"{url}: {len(data)} bytes")
```

#### Async SQLite

```python
import aiosqlite

async def query_db():
    async with aiosqlite.connect(".db") as db:
        async with db.execute("SELECT * FROM users") as cursor:
            rows = await cursor.fetchall()
            return rows
```

### Best Practices

1. **Use asyncio.run()** as entry point
2. **Avoid blocking calls** in async functions:
   ```python
   # Bad
   time.sleep(10)

   # Good
   await asyncio.sleep(10)
   ```
3. **Use gather()** for concurrent operations
4. **Handle exceptions** in gather:
   ```python
   await asyncio.gather(task1(), task2(), return_exceptions=True)
   ```
5. **Use semaphores** to limit concurrency
6. **Cancel tasks** properly:
   ```python
   task = asyncio.create_task(long_operation())
   try:
       await task
   except asyncio.CancelledError:
       task.cancel()
       raise
   ```

## Advanced Asyncio

Advanced patterns for concurrent programming.

### TaskGroup (Python 3.11+)

```python
import asyncio

async def main():
    async with asyncio.TaskGroup() as tg:
        task1 = tg.create_task(coro1())
        task2 = tg.create_task(coro2())

    # All tasks completed here
    print(task1.result(), task2.result())

# Automatic cancellation on exception
async def main():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(coro1())
            tg.create_task(coro_may_fail())  # raises exception
    except* ValueError as eg:
        print(f"Caught {eg.exceptions}")
```

### Structured Concurrency

```python
import asyncio

# Background task with structured concurrency
async def main():
    # Task is part of current task group
    async with asyncio.TaskGroup() as tg:
        tg.create_task(background_service())
        await asyncio.sleep(1)

    # background_service is cancelled when exiting

# Running in separate thread
async def background_service():
    try:
        while True:
            await asyncio.sleep(1)
            print("running")
    except asyncio.CancelledError:
        print("Cleaning up...")
        raise  # Re-raise to propagate
```

### Timeout

```python
import asyncio

# Method 1: asyncio.wait_for
async def main():
    try:
        result = await asyncio.wait_for(long_operation(), timeout=5.0)
    except asyncio.TimeoutError:
        print("Operation timed out")

# Method 2: asyncio.timeout (Python 3.11+)
async def main():
    try:
        async with asyncio.timeout(5.0):
            await long_operation()
    except asyncio.TimeoutError:
        print("Timed out")

# Timeout with shield (protect from cancellation)
async def main():
    try:
        async with asyncio.timeout(1.0):
            # This won't be cancelled even if timeout
            result = await asyncio.shield(critical_operation())
    except asyncio.TimeoutError:
        print("Timeout, but critical operation completed")
```

### gather with Options

```python
import asyncio

# Gather with return_exceptions
async def main():
    results = await asyncio.gather(
        coro1(),
        coro2(),
        return_exceptions=True  # Don't raise on first exception
    )

    for r in results:
        if isinstance(r, Exception):
            print(f"Error: {r}")
        else:
            print(f"Result: {r}")

# Gather with different tasks
async def main():
    # Run coroutines concurrently
    results = await asyncio.gather(
        asyncio.create_task(coro1()),
        asyncio.create_task(coro2()),
    )

# Control concurrency with semaphore
async def main():
    semaphore = asyncio.Semaphore(3)

    async def limited_coro(n):
        async with semaphore:
            await asyncio.sleep(1)
            return n

    results = await asyncio.gather(*[limited_coro(i) for i in range(10)])
```

### wait

```python
import asyncio

# Wait for tasks with timeout
async def main():
    tasks = [asyncio.create_task(coro(i)) for i in range(5)]

    done, pending = await asyncio.wait(
        tasks,
        timeout=2.0,
        return_when=asyncio.FIRST_COMPLETED
    )

    print(f"Done: {len(done)}")
    print(f"Pending: {len(pending)}")

    # Cancel pending
    for task in pending:
        task.cancel()
```

### Asyncio Queues

```python
import asyncio

# Producer-Consumer
async def producer(queue: asyncio.Queue, n: int):
    for i in range(n):
        await asyncio.sleep(0.5)
        await queue.put(i)
    await queue.put(None)  # Signal end

async def consumer(queue: asyncio.Queue):
    while True:
        item = await queue.get()
        if item is None:
            break
        print(f"Consumed: {item}")
        queue.task_done()

async def main():
    queue = asyncio.Queue()
    await asyncio.gather(
        producer(queue, 10),
        consumer(queue)
    )

# Priority queue
async def main():
    queue = asyncio.PriorityQueue()

    await queue.put((2, "low priority"))
    await queue.put((1, "high priority"))
    await queue.put((3, "medium priority"))

    # Get in priority order
    priority, item = await queue.get()
    print(item)  # "high priority"
```

### Event

```python
import asyncio

async def waiter(event: asyncio.Event):
    print("Waiting for event...")
    await event.wait()
    print("Event received!")

async def setter(event: asyncio.Event):
    await asyncio.sleep(2)
    event.set()

async def main():
    event = asyncio.Event()
    await asyncio.gather(
        waiter(event),
        setter(event)
    )
```

### Lock & Semaphore

```python
import asyncio

# asyncio.Lock - protect shared resource
async def access_shared_resource(n: int, lock: asyncio.Lock):
    async with lock:
        print(f"Task {n} acquired lock")
        await asyncio.sleep(1)
        print(f"Task {n} released lock")

async def main():
    lock = asyncio.Lock()
    await asyncio.gather(*[access_shared_resource(i, lock) for i in range(3)])

# asyncio.Semaphore - limit concurrency
async def limited_access(n: int, sem: asyncio.Semaphore):
    async with sem:
        print(f"Task {n} access granted")
        await asyncio.sleep(1)
        print(f"Task {n} access released")

async def main():
    sem = asyncio.Semaphore(2)  # Max 2 concurrent
    await asyncio.gather(*[limited_access(i, sem) for i in range(5)])
```

### Create Task Options

```python
import asyncio

async def main():
    # Options for create_task

    # 1. Basic
    task = asyncio.create_task(coro())

    # 2. With name (Python 3.8+)
    task = asyncio.create_task(coro(), name="my_task")
    print(task.get_name())

    # 3. With cancellation
    task = asyncio.create_task(coro())
    # Later...
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        print("Cancelled")

    # 4. Wait for task in different context
    # (Advanced) Use contextvars for task-local state
```

### Async Generator

```python
import asyncio

# Async generator
async def async_range(start: int, stop: int):
    for i in range(start, stop):
        await asyncio.sleep(0.1)
        yield i

# Using async generator
async def main():
    async for num in async_range(0, 5):
        print(num)

    # Convert to list
    result = [x async for x in async_range(0, 5)]
```

### Async Context Manager

```python
import asyncio

class AsyncResource:
    async def __aenter__(self):
        await asyncio.sleep(0.1)  # Connect
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await asyncio.sleep(0.1)  # Disconnect
        return False

async def main():
    async with AsyncResource() as resource:
        # Use resource
        pass
    # Automatically cleaned up

# Create async context manager
from contextlib import asynccontextmanager

@asynccontextmanager
async def managed_connection():
    conn = await connect()
    try:
        yield conn
    finally:
        await conn.disconnect()
```

### Best Practices

```python
# 1. Use TaskGroup for multiple tasks
async with asyncio.TaskGroup() as tg:
    tg.create_task(coro1())
    tg.create_task(coro2())

# 2. Always handle CancelledError
try:
    await task
except asyncio.CancelledError:
    # Clean up
    raise  # or don't re-raise if handled

# 3. Use timeout to prevent infinite wait
await asyncio.wait_for(coro(), timeout=10)

# 4. Don't block in async code
# Bad
time.sleep(1)
# Good
await asyncio.sleep(1)

# 5. Use semaphore for rate limiting
sem = asyncio.Semaphore(10)
async def limited():
    async with sem:
        # ...
```
