---
title: Gitea HTTPS 拉取仓库认证失败与 403 排查
description: 排查通过 HTTPS 拉取自建 Gitea 仓库时出现 Authentication failed 或 HTTP 403 的问题。
---

# Gitea HTTPS 拉取仓库认证失败与 403 排查

## 问题背景

在使用自建 Gitea 服务时，通过 HTTPS 拉取仓库：

```bash
git clone https://gitea.example.com/local/model-platform.git
```

或者在已有仓库中执行：

```bash
git pull
```

出现认证失败：

```text
remote: Authentication failed
fatal: Authentication failed for 'https://gitea.example.com/local/model-platform.git/'
```

也可能返回 HTTP 403：

```text
remote: Forbidden
fatal: unable to access 'https://gitea.example.com/local/model-platform.git/': The requested URL returned error: 403
```

这类问题不一定是 Git 客户端配置错误，也可能与 Gitea 账号权限、访问令牌、仓库权限或服务端认证策略有关。

## 一、区分 Authentication Failed 和 403

两种错误需要结合服务端日志和实际请求判断。

| 错误                  | 常见含义                                         |
| --------------------- | ------------------------------------------------ |
| Authentication failed | 身份认证未通过                                   |
| HTTP 401              | 请求缺少有效认证信息或认证失败                   |
| HTTP 403              | 服务端拒绝当前请求，可能是权限不足或访问策略限制 |
| Repository not found  | 仓库不存在，或者当前账号无权访问                 |

需要注意，部分 Git 服务会出于安全考虑，对无权访问的私有仓库返回类似仓库不存在的错误，不能仅凭错误文本判断仓库是否真的不存在。

## 二、检查远程仓库地址

先确认当前仓库配置的 remote：

```bash
git remote -v
```

输出示例：

```text
origin  https://gitea.example.com/local/model-platform.git (fetch)
origin  https://gitea.example.com/local/model-platform.git (push)
```

检查以下内容：

1. Gitea 域名是否正确。
2. 仓库所属组织或用户是否正确。
3. 仓库名称是否正确。
4. URL 是否使用 HTTPS。
5. 是否存在错误的用户名或历史遗留地址。

如果地址不正确，可以修改：

```bash
git remote set-url origin \
  https://gitea.example.com/local/model-platform.git
```

## 三、检查账号认证方式

### 1. 不要直接使用账号密码作为默认方案

自建 Gitea 实例可能根据版本和服务端配置限制 HTTPS Git 操作使用账号密码。

可以优先考虑使用 Personal Access Token（个人访问令牌）。

在 Gitea 中创建令牌时，应根据实际操作需求授予必要权限。

例如：

- 只需要拉取仓库：授予仓库读取权限。
- 需要推送代码：还需要仓库写入权限。

具体权限名称以当前 Gitea 版本的令牌管理界面为准。

### 2. 使用 Token 进行 HTTPS 认证

执行：

```bash
git clone https://gitea.example.com/local/model-platform.git
```

出现认证提示时：

```text
Username: your-username
Password: your-access-token
```

其中 Password 输入的是 Token，而不是 Gitea 登录密码。

不要将 Token 直接写入仓库 URL 或提交到代码仓库。

例如，不推荐：

```bash
git clone https://username:token@gitea.example.com/local/model-platform.git
```

这种方式容易导致敏感信息进入 Shell 历史、进程参数、日志或 Git 配置。

## 四、检查本地 Git 凭据缓存

即使已经创建新的 Token，Git 仍可能使用此前缓存的错误凭据。

查看凭据助手配置：

```bash
git config --show-origin --get-all credential.helper
```

查看全局配置：

```bash
git config --global --list
```

如果使用 Git Credential Manager，可以检查其保存的凭据，并删除对应 Gitea 域名的旧凭据，再重新认证。

也可以通过配置的 credential helper 执行凭据清除。

例如：

```bash
printf "protocol=https\nhost=gitea.example.com\n\n" \
  | git credential reject
```

注意：该操作会通过当前配置的凭据助手清除匹配的凭据。不要随意删除其他 Git 服务的认证信息。

重新执行：

```bash
git pull
```

并输入正确的用户名和 Token。

## 五、检查仓库访问权限

认证成功不代表一定有仓库访问权限。

需要确认：

1. 当前账号是否存在于 Gitea。
2. 仓库是否为私有仓库。
3. 当前账号是否属于仓库所属组织。
4. 组织或仓库是否限制了成员访问。
5. Token 是否包含仓库读取或写入权限。
6. 是否存在仓库级别的访问限制。

如果同一个账号能够访问 Gitea 网页，但不能通过 Git HTTPS 拉取，需要进一步区分网页登录认证与 Git 操作认证。

两者使用的认证流程和权限检查可能不同。

## 六、排查 Git HTTP 请求

可以开启 Git HTTP 调试：

```bash
GIT_TRACE=1 \
GIT_CURL_VERBOSE=1 \
git ls-remote origin
```

`git ls-remote` 可以在不完整克隆仓库的情况下，测试远程仓库是否能够访问。

调试信息可以帮助确认：

- 请求是否到达正确的域名。
- 是否发生 HTTP 重定向。
- 服务端返回了什么 HTTP 状态码。
- 是否触发了认证挑战。
- 请求是否经过反向代理。

需要注意：

**调试日志可能包含 Cookie、Authorization 或其他认证信息。**

在分享日志前，应删除 Token、密码、Cookie 和其他敏感字段。

## 七、检查 Nginx 或反向代理

如果 Gitea 部署在 Nginx 后面，还需要检查反向代理配置。

一个基本的反向代理配置示例：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

重点检查：

- 请求是否转发到了正确的 Gitea 服务。
- `Host` 是否正确传递。
- HTTPS 终止位置是否与 Gitea 的配置一致。
- 是否存在代理层的访问控制。
- 是否有其他网关或认证服务拦截 Git 请求。

可以结合 Nginx access log 和 Gitea 服务日志进行排查。

如果网页访问正常，但 Git HTTPS 请求被拒绝，不应直接认定是 Nginx 的问题，需要根据实际响应和日志定位。

## 八、推荐排查顺序

建议按照以下步骤逐层排查：

### 第一步：确认远程地址

```bash
git remote -v
```

### 第二步：测试远程仓库访问

```bash
git ls-remote origin
```

### 第三步：确认认证信息

确认使用的账号、Token 是否正确，以及 Token 是否
