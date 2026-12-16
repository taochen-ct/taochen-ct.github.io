---
title: K8S 部署与运维实践（1）：概述与版本规划
description: 规划 Kubernetes 集群的组件版本、高可用节点角色、网络网段和 LoadBalancer 地址池。
date: 2026-12-16
tags:
  - Kubernetes
  - Deployment
  - High Availability
  - Operations
---

# K8S 部署与运维实践（1）：概述与版本规划

## 版本与规划

### 版本清单

| 组件           | 版本                                   |
| -------------- | -------------------------------------- |
| Kubernetes     | v1.37.4                                |
| containerd     | 2.3.x（LTS）                           |
| Calico         | v3.33.1                                |
| Envoy Gateway  | v1.10.0（自带 Gateway API v1.6.1 CRD） |
| MetalLB        | v0.16.1                                |
| metrics-server | v0.9.0                                 |
| Harbor         | v2.16.0                                |
| Helm           | v4.3.x                                 |

- Kubernetes 1.38 计划于 2026-12-16 发布。生产环境建议等几个补丁版本、并确认网络插件和网关已适配后再升级。
- Calico 请使用 v3.33.1 或 v3.32.4 及以上版本，更早版本受 CVE-2026-129109（严重级别）影响。

### 机器规划（高可用示例）

| 主机名       | IP             | 角色                 | 建议配置     |
| ------------ | -------------- | -------------------- | ------------ |
| lb-1 / lb-2  | 10.4.7.11 / 12 | HAProxy + Keepalived | 2C4G         |
| （VIP）      | 10.4.7.10      | `k8s-api.od.com`     | -            |
| cp-1 ~ cp-3  | 10.4.7.21 ~ 23 | 控制面 + etcd        | 4C8G，SSD    |
| worker-1 ~ 2 | 10.4.7.31 / 32 | 工作节点             | 8C16G 起     |
| ops          | 10.4.7.200     | 部署机、Harbor、NFS  | 4C8G，大磁盘 |

网段：Pod `10.244.0.0/16`，Service `10.96.0.0/16`，LoadBalancer 地址池 `10.4.7.100-10.4.7.110`。三者不能与机房现有网段冲突。

学习环境可以缩减为 1 控制面 + 2 工作节点，省掉 LB，`controlPlaneEndpoint` 仍建议写域名，方便以后扩容。

---

下一篇：[在线部署](/devops/kubernetes/online-deployment)
