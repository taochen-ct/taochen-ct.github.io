---
title: Go 数据库 Upsert 与函数返回值契约
description: 从 Go 函数返回值不匹配出发，讨论 Upsert 操作、错误处理和数据访问层接口设计。
---

# Go 数据库 Upsert 与函数返回值契约

在 Go 项目中，函数调用的返回值数量必须与函数声明完全匹配。

这是一条基础语言规则，但在业务代码与数据库访问层协作时，容易因为接口设计不一致而出现编译错误。

例如，一个用户数据写入函数只返回 `error`：

```go
func upsertUser(ctx context.Context, user User) error {
    // 执行数据库写入
    return nil
}
```

调用方却写成：

```go
savedUser, err := upsertUser(ctx, user)
```

这会产生编译错误，因为函数只返回一个值。

## 1. 先明确函数真正需要返回什么

修复方式并不是简单地增加一个返回值，而是先明确业务需求。

通常有两种设计。

### 1.1 只关心写入是否成功

如果调用方只需要知道数据库操作是否成功：

```go
func upsertUser(ctx context.Context, user User) error {
    // INSERT ... ON CONFLICT ...
    return nil
}
```

调用方：

```go
if err := upsertUser(ctx, user); err != nil {
    return err
}
```

这是最简单的设计。

### 1.2 需要返回写入后的用户

如果数据库会生成 ID、更新时间或其他字段，调用方需要获取数据库最终状态：

```go
func upsertUser(
    ctx context.Context,
    user User,
) (*User, error) {
    // 执行写入并读取最终结果
    return &user, nil
}
```

调用方：

```go
savedUser, err := upsertUser(ctx, user)
if err != nil {
    return err
}

log.Printf("saved user: %s", savedUser.Sub)
```

此处只是接口设计示意，实际返回对象应该来自数据库执行结果，而不是简单地假定输入对象就是最终结果。

## 2. Upsert 解决什么问题

Upsert 是 Insert 和 Update 的组合操作。

典型场景：

- 用户第一次登录时创建用户。
- 用户再次登录时更新资料。
- 同一个外部身份不能重复创建记录。

例如 PostgreSQL：

```sql
INSERT INTO users (
    sub,
    email,
    name
)
VALUES (
    $1,
    $2,
    $3
)
ON CONFLICT (sub)
DO UPDATE SET
    email = EXCLUDED.email,
    name = EXCLUDED.name
RETURNING sub, email, name;
```

其中：

- `ON CONFLICT (sub)` 指定冲突判断字段。
- `EXCLUDED` 表示本次准备插入的数据。
- `DO UPDATE` 定义冲突后的更新行为。
- `RETURNING` 可以返回写入后的数据。

`sub` 应当具有唯一约束，否则不能依赖它实现预期的冲突控制。

## 3. Go 数据访问层设计

可以使用明确的 Repository 接口：

```go
type UserRepository interface {
    Upsert(
        ctx context.Context,
        user User,
    ) (*User, error)
}
```

或者在业务不需要返回用户对象时：

```go
type UserRepository interface {
    Upsert(
        ctx context.Context,
        user User,
    ) error
}
```

接口应该由调用方的真实需求决定，而不是为了方便而随意增加返回值。

## 4. 错误处理边界

数据库错误应该在适当层级处理。

Repository 层负责：

- 执行 SQL。
- 处理数据库驱动错误。
- 返回数据或错误。

Service 层负责：

- 组合业务逻辑。
- 判断业务规则。
- 决定是否重试或转换错误。

HTTP Handler 负责：

- 将业务结果转换为 HTTP 响应。
- 隐藏不应暴露给客户端的内部错误。

示例：

```go
func (s *UserService) Login(
    ctx context.Context,
    user User,
) error {
    _, err := s.users.Upsert(ctx, user)
    if err != nil {
        return fmt.Errorf("upsert user: %w", err)
    }

    return nil
}
```

使用 `%w` 可以保留错误链，方便上层通过 `errors.Is` 或 `errors.As` 判断错误类型。

## 5. 不要为了消除编译错误而忽略返回值

例如：

```go
_, err := upsertUser(ctx, user)
```

只有当函数本身确实返回两个值时，这种写法才成立。

如果函数只返回一个 `error`，应该直接写：

```go
err := upsertUser(ctx, user)
```

不要为了让调用代码通过编译而随意修改函数签名。应该先确认函数契约和业务意图。

## 6. 测试建议

至少测试：

1. 用户不存在时创建成功。
2. 用户已存在时更新成功。
3. 数据库连接失败。
4. 唯一约束冲突。
5. 数据库生成字段是否正确返回。
6. 并发 Upsert 是否符合预期。

对于依赖数据库特性的 SQL，建议使用目标数据库进行集成测试，不要只依赖 Mock 测试。

## 总结

Go 函数返回值数量不匹配，本质上是调用方和被调用方的接口契约不一致。

在数据库 Upsert 场景中，应该先回答一个问题：

**调用方到底需要知道操作是否成功，还是需要获得数据库写入后的数据？**

确定这一点之后，再设计函数签名和错误处理方式。
