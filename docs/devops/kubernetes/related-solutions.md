---
title: K8S 部署与运维实践（5）：相关方案
description: 汇总 Kubernetes 故障速查、证书续期、etcd 备份、集群升级、可观测性与 CI/CD 实践要点。
date: 2026-12-16
tags:
  - Kubernetes
  - etcd
  - Observability
  - Operations
---

# K8S 部署与运维实践（5）：相关方案

> K8S 部署与运维实践系列（5/5）。版本与机器规划见[《概述与版本规划》](/devops/kubernetes/overview-and-version-planning)。

## 1. 故障速查

| 现象               | 优先检查                                                                  |
| ------------------ | ------------------------------------------------------------------------- |
| Pending            | 资源不足、污点、PVC 未绑定（看 Events）                                   |
| ImagePullBackOff   | 镜像名、`hosts.toml`、证书、仓库权限                                      |
| CrashLoopBackOff   | `logs --previous`、探针、配置                                             |
| OOMKilled          | 内存 limit、JVM 堆参数                                                    |
| NotReady           | kubelet、containerd、CNI、磁盘压力                                        |
| Gateway 无 ADDRESS | MetalLB 地址池、LoadBalancer Service                                      |
| HTTPRoute 不生效   | `status.conditions`、`allowedRoutes`、跨命名空间引用是否有 ReferenceGrant |

## 2. 证书续期

kubeadm 签发的组件证书默认有效期一年，升级集群时会自动续期。

```bash
sudo kubeadm certs check-expiration
sudo kubeadm certs renew all
```

续期后需重启控制面静态 Pod（逐台进行），并更新 `~/.kube/config`。

## 3. etcd 备份

```bash
kubectl -n kube-system exec etcd-cp-1 -- etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /var/lib/etcd/snapshot.db
sudo mv /var/lib/etcd/snapshot.db /backup/etcd-$(date +%F).db   # 在 cp-1 上执行
```

备份要异机保存，同时备份 `/etc/kubernetes/pki`。恢复使用 `etcdutl snapshot restore`，务必提前演练。

## 4. 集群升级

一次只升一个小版本，顺序：备份 etcd → 检查插件兼容性和废弃 API → 第一台控制面 → 其余控制面 → 工作节点。

先把 apt 源改为目标小版本，然后：

```bash
# 第一台控制面
sudo apt-mark unhold kubeadm && sudo apt-get update && sudo apt-get install -y kubeadm
sudo kubeadm upgrade plan
sudo kubeadm upgrade apply v1.x.y
# 其余节点改用：sudo kubeadm upgrade node

# 每台节点 drain 之后
sudo apt-mark unhold kubelet kubectl && sudo apt-get install -y kubelet kubectl
sudo apt-mark hold kubeadm kubelet kubectl
sudo systemctl daemon-reload && sudo systemctl restart kubelet
# 完成后 uncordon
```

## 5. 可观测性

原教程终章提出用 Telegraf + InfluxDB 替代 Prometheus。对 K8S 集群本身，目前更推荐下面的组合，生态和现成看板更完整；已有 InfluxDB 体系的场景可以继续沿用。

| 类型       | 方案                                                       |
| ---------- | ---------------------------------------------------------- |
| 指标与告警 | kube-prometheus-stack（Prometheus、Alertmanager、Grafana） |
| 日志       | Loki，或需要全文检索时用 ELK                               |
| 链路追踪   | OpenTelemetry 采集 + Jaeger 展示                           |

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm install monitoring prometheus-community/kube-prometheus-stack -n monitoring --create-namespace
```

**经验：InfluxDB 1.x 内存撑爆**。机器数多、沿用默认永久保留策略时，InfluxDB 可能内存持续上涨、反复重启直至连接被拒绝。应提前设置保留周期：

```sql
ALTER RETENTION POLICY "<rp_name>" ON "<db_name>" DURATION 7d DEFAULT
```

如果已经无法启动，原教程的应急办法是删除对应保留策略目录下较大的数据分片。这会**永久丢失数据**，操作前先把目录整体拷走。

## 6. CI/CD 与配置中心

- **构建**：Jenkins 可继续使用。containerd 节点上没有 `docker.sock`，原教程挂载宿主机 socket 的构建方式需改为 BuildKit 或 Buildah。
- **发布**：Argo CD 监听 Git 仓库同步到集群，回滚即回退提交；灰度可配合 Argo Rollouts 或 HTTPRoute 权重。
- **配置**：ConfigMap / Secret 满足多数场景；需要动态推送和多环境管理时继续用 Apollo。
- **制品**：Harbor 按项目隔离，开启镜像扫描和保留策略。

## 7. 上线前检查清单

- [ ] 控制面 3 节点，停掉任意一台 API 仍可用
- [ ] LB 主备切换验证过
- [ ] etcd 定时备份并演练过恢复
- [ ] 证书到期有告警
- [ ] 业务 Pod 配置了 requests / limits、探针、PDB
- [ ] NetworkPolicy、RBAC、Pod Security Admission 已启用
- [ ] 没有遗留的 ingress-nginx
- [ ] 镜像和组件版本固定，不使用 `latest`

---

上一篇：[常用操作命令](/devops/kubernetes/common-commands)
