---
title: Docker Compose 多容器共享 hosts 配置：使用 CoreDNS 解决维护问题
description: 在没有宿主机 root 权限的情况下，解决多个 Docker Compose 项目需要维护大量相同 hosts 映射的问题。
---

# Docker Compose 多容器共享 hosts 配置：使用 CoreDNS 解决维护问题

## 一、问题背景

在多服务部署环境中，不同 Docker Compose 项目可能需要访问相同的一批内部主机。

例如，宿主机的 `/etc/hosts` 中维护了约 90 条记录：

```text
192.168.1.10  service-a.internal
192.168.1.11  service-b.internal
192.168.1.12  service-c.internal
```

多个 Compose 项目中的容器都需要解析这些域名。

最直接的方式是在每个服务中配置 `extra_hosts`：

```yaml
services:
  app:
    image: my-app:latest
    extra_hosts:
      - "service-a.internal:192.168.1.10"
      - "service-b.internal:192.168.1.11"
      - "service-c.internal:192.168.1.12"
```

但当映射数量达到 90 条，并且存在多个 Compose 项目时，会出现几个问题：

- 每个服务都需要重复配置。
- IP 地址发生变化时，需要修改多份 Compose 文件。
- 新增服务时容易遗漏。
- 多项目之间难以保证配置一致。
- 宿主机 `/etc/hosts` 无法直接作为所有容器的共享配置文件。

此外，当前部署环境没有宿主机 root 权限，无法直接修改系统级 `/etc/hosts` 或 Docker 守护进程配置。

## 二、方案一：使用 extra_hosts

`extra_hosts` 是 Docker Compose 提供的静态主机名映射配置。

例如：

```yaml
services:
  app:
    image: my-app:latest
    extra_hosts:
      - "service-a.internal:192.168.1.10"
      - "service-b.internal:192.168.1.11"
```

Docker 会将这些映射写入容器自己的 hosts 文件。

容器内部可以通过以下命令查看：

```bash
cat /etc/hosts
```

### 优点

- 配置简单。
- 不需要额外 DNS 服务。
- 容器启动后即可使用。
- 不依赖宿主机 DNS 配置。

### 缺点

- 每个服务都需要维护映射。
- 多个 Compose 项目之间容易出现配置重复。
- 修改映射通常需要重新创建容器。
- 不适合大量、频繁变化的主机名映射。

如果只有少量固定映射，`extra_hosts` 是合理的选择。

但对于多个项目共享约 90 条映射的场景，继续复制配置会增加维护成本。

## 三、方案二：使用共享 CoreDNS 服务

更适合集中管理的方案是部署一个独立 DNS 服务，例如 CoreDNS。

整体思路：

1. 将 90 条主机名映射维护在一份统一配置中。
2. 启动一个 CoreDNS 容器。
3. CoreDNS 读取统一的 hosts 文件。
4. 多个 Compose 项目通过 Docker 网络访问 CoreDNS。
5. 各业务容器只需要配置 DNS 服务器地址。

架构示意：

```text
              ┌─────────────────────┐
              │    hosts 文件       │
              │    90 条映射        │
              └──────────┬──────────┘
                         │
                 ┌───────▼────────┐
                 │    CoreDNS     │
                 │  172.20.0.10   │
                 └───────┬────────┘
                         │
              ┌──────────┴──────────┐
              │                     │
       ┌──────▼──────┐       ┌──────▼──────┐
       │ Compose A   │       │ Compose B   │
       │             │       │             │
       │ App         │       │ App         │
       └─────────────┘       └─────────────┘
```

这样，主机名映射只需要维护一份。

## 四、创建统一 hosts 文件

例如创建：

```text
./dns/hosts
```

内容：

```text
192.168.1.10 service-a.internal
192.168.1.11 service-b.internal
192.168.1.12 service-c.internal
192.168.1.13 service-d.internal
```

后续新增映射时，只需要修改这一份文件。

CoreDNS 的 hosts 插件可以直接读取该文件。

## 五、配置 CoreDNS

创建：

```text
./dns/Corefile
```

内容：

```text
.:53 {
    hosts /etc/coredns/hosts {
        reload 30s
        fallthrough
    }

    forward . 127.0.0.11
    cache 30
    errors
    log
}
```

说明：

- `hosts`：读取统一的主机名映射文件。
- `reload 30s`：定期检查 hosts 文件变化。
- `fallthrough`：没有匹配到 hosts 记录时，继续执行后续插件。
- `forward`：将未匹配的 DNS 查询转发给上游 DNS。
- `cache`：缓存 DNS 查询结果。

这里的 `127.0.0.11` 是 Docker 容器网络中常见的内置 DNS 地址。该配置应结合实际 Docker 网络环境验证，不能假设所有部署环境都使用相同的上游 DNS。

## 六、部署 CoreDNS 容器

创建独立的 Compose 项目：

```yaml
services:
  coredns:
    image: coredns/coredns:latest
    container_name: shared-coredns
    command: -conf /etc/coredns/Corefile
    restart: unless-stopped

    volumes:
      - ./dns/Corefile:/etc/coredns/Corefile:ro
      - ./dns/hosts:/etc/coredns/hosts:ro

    networks:
      shared-dns:
        ipv4_address: 172.20.0.10

networks:
  shared-dns:
    name: shared-dns
    driver: bridge
    ipam:
      config:
        - subnet: 172.20.0.0/24
```

启动：

```bash
docker compose up -d
```

这里需要提前确认：

- `172.20.0.0/24` 没有与现有 Docker 网络或宿主机网络冲突。
- Docker 网络允许其他 Compose 项目接入。
- 当前账号具有创建 Docker 网络和启动容器的权限。
- CoreDNS 镜像版本经过验证，生产环境建议固定版本或镜像摘要，而不是长期使用 `latest`。

## 七、其他 Compose 项目如何使用

其他 Compose 项目不需要重复配置 hosts 映射，只需要加入共享网络，并指定 DNS 地址。

例如：

```yaml
services:
  app:
    image: my-app:latest

    dns:
      - 172.20.0.10

    networks:
      - shared-dns
      - default

networks:
  shared-dns:
    external: true
    name: shared-dns
```

这样，容器就可以使用统一 DNS 服务解析：

```bash
getent hosts service-a.internal
```

也可以直接查询：

```bash
nslookup service-a.internal 172.20.0.10
```

注意：`dns` 是容器级 DNS 配置，不会自动修改宿主机的 DNS 配置。

此外，业务容器必须能够访问 CoreDNS 所在网络。仅配置 DNS 地址而没有正确的网络连通性，仍然无法完成解析。

## 八、没有 root 权限时需要注意什么

本方案不要求修改宿主机的：

```text
/etc/hosts
/etc/resolv.conf
/etc/docker/daemon.json
```

也不需要修改 Docker 守护进程的全局 DNS 配置。

但需要区分宿主机 root 权限和 Docker 管理权限：

- 没有 root 权限，不代表一定没有 Docker 管理权限。
- 能否创建网络、启动容器、挂载配置文件，取决于当前 Docker 权限。
- 如果当前账号没有 Docker API 管理权限，仍然需要管理员协助部署 CoreDNS。

另外，Docker socket 的访问权限通常具有较高的宿主机控制能力，不能简单地将加入 `docker` 用户组视为普通非特权操作。

## 九、备选方案：统一生成 extra_hosts

如果不希望引入 CoreDNS，也可以保留 `extra_hosts`，但将映射集中维护。

例如维护一份数据文件：

```text
service-a.internal=192.168.1.10
service-b.internal=192.168.1.11
service-c.internal=192.168.1.12
```

通过脚本生成 Compose 所需的 `extra_hosts` 配置。

生成后的配置：

```yaml
services:
  app:
    extra_hosts:
      - "service-a.internal:192.168.1.10"
      - "service-b.internal:192.168.1.11"
      - "service-c.internal:192.168.1.12"
```

这种方式的优点是：

- 不需要独立 DNS 服务。
- 映射源只有一份。
- 可以在部署阶段自动生成配置。

缺点是：

- 每个项目仍然需要生成和更新配置。
- IP 地址变化后，相关容器通常需要重新创建。
- 容易出现不同项目使用不同版本映射文件的问题。

它更适合映射变化不频繁、项目数量有限的场景。

## 十、两种方案对比

| 对比项   | extra_hosts 统一生成 | CoreDNS              |
| -------- | -------------------- | -------------------- |
| 映射维护 | 集中维护源文件       | 集中维护 hosts 文件  |
| 容器配置 | 每个项目生成映射     | 配置 DNS 地址        |
| 修改映射 | 通常需要重新创建容器 | DNS 服务重新加载     |
| 额外服务 | 不需要               | 需要 CoreDNS         |
| 运行依赖 | Docker Compose       | Docker Compose + DNS |
| 适用规模 | 少量项目             | 多项目共享映射       |

## 十一、总结

当多个 Docker Compose 项目需要共享大量主机名映射时，不建议在每个服务中重复维护几十甚至上百条 `extra_hosts`。

可以根据实际需求选择：

- 映射少、变化少：继续使用 `extra_hosts`。
- 映射多、多个项目共享：使用独立 CoreDNS 集中管理。
- 不方便引入 DNS 服务：维护统一映射文件，通过脚本生成 Compose 配置。

对于无法修改宿主机 `/etc/hosts`、没有 root 权限的环境，CoreDNS 容器是一种可行的集中管理方式，前提是当前用户具备必要的 Docker 管理权限，并且各业务容器能够访问共享 DNS 网络。
