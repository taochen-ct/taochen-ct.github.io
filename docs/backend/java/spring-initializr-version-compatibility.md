---
title: Spring Initializr 版本兼容：排查 Spring Boot 项目创建失败
description: 分析 Spring Initializr 创建项目时 Spring Boot 版本不兼容的问题，理解初始化服务、版本元数据和项目生成之间的关系。
---

# Spring Initializr 版本兼容：排查 Spring Boot 项目创建失败

## 一、问题背景

使用 Spring Initializr 创建 Spring Boot 项目时，通常可以通过网页或 HTTP API 指定：

- Spring Boot 版本。
- Java 版本。
- Maven 或 Gradle。
- 项目语言。
- 项目依赖。
- 项目元数据。

例如，通过接口下载项目：

```bash
curl -L \
  "https://start.spring.io/starter.zip?type=maven-project&language=java&bootVersion=3.5.7&baseDir=demo" \
  -o demo.zip
```

但在某些环境中，可能出现类似错误：

```json
{
  "timestamp": "2026-12-14T07:55:09.314Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Invalid Spring Boot version '3.5.7', Spring Boot compatibility range is >=4.0.0",
  "path": "/starter.zip"
}
```

这里最值得关注的信息是：

```text
Invalid Spring Boot version '3.5.7'
Spring Boot compatibility range is >=4.0.0
```

这并不意味着 Spring Boot 3.5.7 本身不存在，而是当前请求所访问的初始化服务不接受这个版本。

## 二、理解 Spring Initializr 的工作方式

Spring Initializr 不只是一个 ZIP 下载地址，它实际上是一个项目初始化服务。

典型流程：

```text
用户选择项目配置
       |
       v
构造 Initializr 请求
       |
       v
Spring Initializr 服务
       |
       v
校验版本与依赖兼容性
       |
       v
生成 Maven / Gradle 项目
       |
       v
返回 ZIP 文件
```

其中，版本校验发生在项目生成之前。

因此，即使某个 Spring Boot 版本确实存在，也不代表当前 Initializr 服务一定允许生成该版本的项目。

## 三、区分 Spring Boot 版本与 Initializr 版本范围

需要区分两个概念：

### 1. Spring Boot 版本

例如：

```text
3.5.7
4.0.0
```

这是项目实际使用的 Spring Boot 依赖版本。

### 2. Initializr 服务支持的版本范围

Initializr 服务会提供或维护一组可选的 Spring Boot 版本及其兼容信息。

不同服务版本、部署配置或定制初始化服务，可能暴露不同的版本范围。

例如，当前服务返回：

```text
Spring Boot compatibility range is >=4.0.0
```

说明它的校验规则不接受低于 4.0.0 的版本。

因此，问题应该从初始化服务的版本元数据和兼容规则入手，而不是直接修改业务代码。

## 四、排查步骤

### 第一步：确认请求地址

先确认实际访问的是哪个 Initializr 服务。

例如：

```bash
curl -I https://start.spring.io/starter.zip
```

如果使用了公司内部的 Spring Initializr、代理服务或自建服务，也要确认请求是否被转发到了预期地址。

不要仅凭客户端配置判断最终访问的服务。

### 第二步：查询服务支持的版本

Spring Initializr 提供项目元数据接口：

```bash
curl -s https://start.spring.io/metadata/client
```

可以通过返回的元数据查看服务支持的选项。

重点关注 Spring Boot 版本相关的配置，包括：

- 可用版本。
- 默认版本。
- 版本标记。
- 兼容范围。

如果使用自建 Initializr，则应检查对应服务实际暴露的元数据。

### 第三步：确认是否存在代理或定制服务

如果请求经过代理：

```text
本地开发工具
     |
     v
代理服务
     |
     v
Spring Initializr
```

需要确认代理是否修改了：

- 请求地址。
- 查询参数。
- 响应元数据。
- Spring Boot 版本限制。

还要检查是否使用了第三方 Spring Initializr 镜像或内部定制服务。

### 第四步：选择兼容版本

确认服务支持范围后，再选择符合条件的版本。

不要盲目将版本号改成错误提示中的最低版本，因为还需要确认：

- 项目依赖是否兼容。
- Java 版本是否满足要求。
- Maven 或 Gradle 插件是否兼容。
- 项目实际需要的 Spring Boot 功能。

如果必须使用特定版本，应选择能够生成该版本项目的初始化服务。

## 五、通过命令行验证

可以使用下面的方式测试不同版本。

```bash
curl -fL \
  "https://start.spring.io/starter.zip?type=maven-project&language=java&bootVersion=4.0.0&baseDir=demo" \
  -o demo.zip
```

下载后检查项目配置：

```bash
unzip -q demo.zip -d demo

grep -R "spring-boot" demo/pom.xml
```

对于 Maven 项目，还可以执行：

```bash
cd demo

./mvnw dependency:tree
```

如果项目生成成功，也不代表所有依赖都一定兼容。仍然需要执行编译和测试。

## 六、项目生成成功后还需要检查什么

Spring Initializr 负责生成项目骨架，不负责保证业务代码和所有第三方依赖完全兼容。

建议检查：

### Java 版本

```bash
java -version
```

同时检查 `pom.xml` 中的 Java 编译版本配置。

### Spring Boot Parent

Maven 项目通常会包含：

```xml
<parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>...</version>
</parent>
```

确认这里的版本符合预期。

### Maven Wrapper

```bash
./mvnw -version
```

确保项目使用的 Maven 版本满足构建要求。

### 依赖兼容性

执行：

```bash
./mvnw clean verify
```

通过实际构建和测试验证项目依赖组合，而不是只依赖 Initializr 的版本校验结果。

## 七、总结

Spring Initializr 创建项目失败时，需要区分：

- Spring Boot 版本是否存在。
- 当前 Initializr 服务是否支持该版本。
- 服务的版本元数据和兼容范围是否符合预期。
- 是否存在代理或定制初始化服务。

推荐排查顺序：

1. 确认实际请求的 Initializr 地址。
2. 查询 `/metadata/client` 返回的版本元数据。
3. 检查代理和内部定制服务。
4. 选择符合当前服务约束的版本。
5. 下载项目后检查 Java、Maven 和依赖兼容性。

**核心原则：项目依赖版本是否存在，与项目初始化服务是否允许生成该版本，是两个不同的问题。**
