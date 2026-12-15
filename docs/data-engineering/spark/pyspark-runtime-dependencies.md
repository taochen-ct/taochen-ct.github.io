---
title: PySpark 运行环境与依赖兼容性排查
description: 梳理 PySpark 3.0.3 在多 Python 版本、Spark、Arrow 和 Docker 环境中的依赖兼容问题。
---

# PySpark 运行环境与依赖兼容性排查

## 一、问题背景

在基于 Python 和 Spark 构建数据处理运行环境时，依赖兼容性往往比安装 PySpark 本身更复杂。

此前的环境排查涉及以下问题：

- 使用 PySpark 3.0.3。
- 同一环境中存在多个 Python 版本。
- Spark 与 Python 版本之间的兼容关系。
- PyArrow 与 Spark 的版本兼容。
- Docker 镜像中的系统级依赖。
- 运行过程中可能出现 `libgomp` 等动态库缺失问题。

这些问题说明，PySpark 的运行环境并不只是一个 Python 虚拟环境，还涉及 JVM、Spark、Python、第三方 Python 包和操作系统动态库。

## 二、PySpark 的运行环境组成

一个典型的 PySpark 运行环境可以分为以下几层：

```text
┌──────────────────────────────────┐
│          Python Application      │
├──────────────────────────────────┤
│          PySpark API             │
├──────────────────────────────────┤
│          Py4J Bridge             │
├──────────────────────────────────┤
│          Spark Runtime           │
├──────────────────────────────────┤
│          JVM                     │
├──────────────────────────────────┤
│          Operating System        │
└──────────────────────────────────┘
```

除此之外，还可能涉及：

- PyArrow：用于部分 Python 与 JVM 之间的数据交换能力。
- NumPy、Pandas：数据处理依赖。
- OpenMP 运行库：部分科学计算和机器学习依赖需要。
- glibc 等系统基础库：动态链接库运行环境。

因此，排查时需要先明确错误属于哪一层。

## 三、PySpark 与 Python 版本兼容

PySpark 并不意味着可以直接使用任意 Python 版本。

不同 Spark 版本对 Python 版本有各自的支持范围。

此前讨论涉及 PySpark 3.0.3，因此需要特别注意：

- 不要直接套用新版 Spark 的 Python 兼容范围。
- 不要因为当前系统默认 Python 是较新版本，就认为旧版 PySpark 一定支持。
- Driver 和 Executor 使用的 Python 版本需要符合 Spark 的运行要求。

可以先检查环境：

```bash
python --version
python3 --version
which python
which python3
```

如果存在多个 Python 版本：

```bash
ls -l "$(which python)"
```

还可以指定 Python 解释器启动应用：

```bash
PYSPARK_PYTHON=/usr/bin/python3 \
PYSPARK_DRIVER_PYTHON=/usr/bin/python3 \
python app.py
```

其中：

- `PYSPARK_PYTHON`：指定 Spark Python Worker 使用的解释器。
- `PYSPARK_DRIVER_PYTHON`：指定 Driver 端使用的 Python 解释器。

在集群模式下，还需要确保 Executor 节点能够访问对应的 Python 环境。只配置 Driver 端解释器并不能保证所有 Worker 都能正常运行。

## 四、Spark 与 PySpark 版本需要匹配

Spark 的 JVM 运行时与 PySpark Python 包存在版本对应关系。

排查时可以查看：

```bash
python -m pip show pyspark
```

如果使用独立 Spark 安装包，也需要查看：

```bash
spark-submit --version
```

应重点核对：

1. Python 安装的 PySpark 版本。
2. 实际启动的 Spark 版本。
3. Spark 所使用的 Java 版本。
4. Py4J 依赖版本。
5. Driver 与 Executor 是否使用一致的运行环境。

不要只根据 `pip list` 判断 Spark 实际使用的版本，因为应用可能通过 `SPARK_HOME`、`spark-submit` 或容器环境变量加载另一套 Spark 运行时。

## 五、PyArrow 与 Spark 的兼容性

PyArrow 常用于 Spark 的 Pandas UDF、Arrow 数据传输等功能。

例如：

```python
import pandas as pd
from pyspark.sql.functions import pandas_udf
```

如果相关功能启用了 Arrow，PyArrow 就成为运行时依赖。

检查版本：

```bash
python -m pip show pyarrow
python -m pip show pandas
```

Spark 3.0.3 属于较早版本，不能直接假设最新版 PyArrow、Pandas 一定与它兼容。

建议：

1. 先确认 Spark 版本。
2. 查看对应版本的官方兼容说明。
3. 根据实际功能选择 PyArrow 版本。
4. 在目标 Docker 镜像中执行实际数据转换测试。
5. 不要仅以 Python 包安装成功作为兼容性验证。

如果当前业务没有使用 Arrow 相关功能，也应先确认 Spark 配置是否启用了相关路径，再决定是否需要安装和维护 PyArrow。

## 六、Docker 环境中的系统依赖

Python 包安装成功，不代表容器运行时一定具备全部依赖。

一些 Python 包内部包含 C/C++ 扩展，运行时需要加载操作系统动态库。

此前排查涉及 `libgomp`。

`libgomp` 是 GNU OpenMP 运行时库，部分科学计算、机器学习和数据处理依赖会间接使用它。

如果容器运行时报类似错误：

```text
ImportError: libgomp.so.1: cannot open shared object file
```

说明动态链接器无法找到对应的共享库。

在 Debian 或 Ubuntu 系列镜像中，可以检查并安装：

```bash
apt-get update
apt-get install -y libgomp1
```

在 Alpine 系列镜像中，包管理方式不同，需要根据具体软件源和发行版确认对应运行库。

安装后可以检查：

```bash
ldconfig -p | grep libgomp
```

如果容器中没有 `ldconfig`，可以直接检查动态库文件：

```bash
find /usr/lib /lib -name 'libgomp.so*' 2>/dev/null
```

需要注意：

`libgomp` 只是一个具体案例。其他 Python 扩展还可能依赖 OpenSSL、libstdc++、glibc 等系统库，不能将所有动态库加载问题都归结为缺少 `libgomp`。

## 七、在 Docker 中建立可复现的运行环境

对于 PySpark 运行环境，建议将 Python 依赖和系统依赖分别管理。

一个简化的 Dockerfile 示例：

```dockerfile
FROM python:3.10-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["python", "app.py"]
```

`requirements.txt` 应根据项目实际兼容矩阵固定版本，而不是无条件使用最新版：

```text
pyspark==3.0.3
```

这里仅展示 PySpark 版本固定方式，不代表该文件已经包含完整依赖，也不代表任意 Python 版本都适合运行 PySpark 3.0.3。

对于需要固定运行环境的项目，还应记录：

- Python 版本。
- PySpark 版本。
- Spark 版本。
- Java 版本。
- PyArrow 版本。
- Pandas、NumPy 版本。
- 操作系统发行版。
- 系统动态库依赖。

## 八、推荐的排查顺序

当 PySpark 在开发环境正常、Docker 环境异常时，可以按以下顺序排查。

### 1. 检查 Python

```bash
python --version
which python
```

### 2. 检查 PySpark

```bash
python -m pip show pyspark
```

### 3. 检查 Spark

```bash
spark-submit --version
```

### 4. 检查 Java

```bash
java -version
```

### 5. 检查 Python 第三方依赖

```bash
python -m pip list
```

重点检查 PyArrow、Pandas、NumPy 等依赖。

### 6. 检查系统动态库

```bash
ldd --version
find /usr/lib /lib -name 'libgomp.so*' 2>/dev/null
```

如果是某个 Python 扩展加载失败，还可以定位其二进制文件并执行：

```bash
ldd /path/to/extension.so
```

查看是否存在 `not found` 的依赖项。

### 7. 执行最小化 Spark 测试

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder
    .appName("environment-check")
    .master("local[*]")
    .getOrCreate()
)

spark.range(10).show()

spark.stop()
```

先验证基础 Spark Session 和 DataFrame 操作，再逐步测试 Pandas UDF、Arrow 和业务依赖。

## 九、总结

PySpark 的运行环境涉及多个技术层次：

| 层次        | 重点检查内容            |
| ----------- | ----------------------- |
| Python      | 版本、解释器路径        |
| PySpark     | Python 包版本           |
| Spark       | JVM 运行时版本          |
| Java        | JDK/JRE 兼容性          |
| Arrow       | PyArrow 与 Spark 兼容性 |
| Python 扩展 | Pandas、NumPy 等        |
| 操作系统    | glibc、libgomp 等动态库 |

排查时应遵循从上到下、逐层验证的原则。

尤其是在 Docker 环境中，Python 依赖安装成功并不意味着运行环境完整。系统动态库缺失、Python 版本不匹配以及 Spark 与 PySpark 版本不一致，都可能导致运行失败。

对于长期维护的数据处理平台，建议将版本约束、系统依赖和最小化运行测试纳入镜像构建流程，确保开发环境与生产运行环境具有可复现性。
