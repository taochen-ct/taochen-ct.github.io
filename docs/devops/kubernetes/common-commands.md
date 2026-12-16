---
title: K8S 部署与运维实践（4）：常用操作命令
description: 汇总 Kubernetes 日常运维常用的查询、变更、回滚、节点维护和节点排障命令。
date: 2026-12-16
tags:
  - Kubernetes
  - kubectl
  - Operations
  - Troubleshooting
---

# K8S 部署与运维实践（4）：常用操作命令

> K8S 部署与运维实践系列（4/5）。版本与机器规划见[《概述与版本规划》](/devops/kubernetes/overview-and-version-planning)。

```bash
# 建议先配置补全和别名
echo 'source <(kubectl completion bash)' >> ~/.bashrc
echo 'alias k=kubectl; complete -o default -F __start_kubectl k' >> ~/.bashrc
```

## 1. 查：Pod 级

```bash
kubectl get po -A | grep $PODNAME                    # 先找命名空间和名称
kubectl describe po -n $NS $POD                      # 启动问题看底部 Events
kubectl logs -n $NS $POD --tail=200 -f               # 应用日志
kubectl logs -n $NS $POD -c $CONTAINER --previous    # 上一次崩溃的日志
kubectl exec -it -n $NS $POD -- /bin/sh
kubectl debug -it -n $NS $POD --image=busybox:1.37 --target=$CONTAINER   # 镜像里没 shell 时
kubectl events -n $NS --types=Warning
kubectl get deploy -n $NS $DEPLOY -o yaml | grep $KEYWORD
kubectl get svc,endpointslices -n $NS
```

查找异常 Pod（包括 Running 但未就绪的）：

```bash
kubectl get po -A -o wide --no-headers \
  | awk '{split($3,r,"/"); if ($4!="Completed" && ($4!="Running" || r[1]!=r[2])) print}'
```

## 2. 查：节点与资源

```bash
kubectl get nodes -o wide
kubectl cluster-info
kubectl top node
kubectl top pod -A --sort-by=memory
kubectl describe node $NODE | grep -A10 'Allocated resources'
```

各节点容量与申请量（含 GPU）：

```bash
for node in $(kubectl get node -o name); do
  echo "====== $node"
  kubectl describe $node | grep -A12 '^Capacity:' | grep -E 'cpu:|memory:|nvidia.com/gpu|vcuda'
  echo "= requests / limits:"
  kubectl describe $node | grep -A10 '^Allocated resources:'
done
```

## 3. 增与改

```bash
kubectl apply -f app.yaml
kubectl diff -f app.yaml                      # 变更前先看差异
kubectl run my-pod --image=nginx --port=80
kubectl edit deploy -n $NS $DEPLOY
kubectl set image deploy/$DEPLOY -n $NS $CONTAINER=$IMAGE
kubectl scale deploy/$DEPLOY -n $NS --replicas=3
kubectl rollout status  deploy/$DEPLOY -n $NS
kubectl rollout history deploy/$DEPLOY -n $NS
kubectl rollout undo    deploy/$DEPLOY -n $NS                  # 回滚到上一版
kubectl rollout undo    deploy/$DEPLOY -n $NS --to-revision=2
```

## 4. 重启与删除

```bash
kubectl rollout restart deploy/$DEPLOY -n $NS      # 首选：滚动重启
kubectl delete po -n $NS $POD                      # 有控制器的 Pod 会自动重建
```

批量操作前**先只打印、确认范围**：

```bash
# 按名称过滤
kubectl get po -A --no-headers | grep -E 'testA|testB' | awk '{print $1, $2}'
# 确认无误后追加：
#   | while read ns pod; do kubectl delete po -n $ns $pod; done

# 删除失败状态的 Pod
kubectl delete po -A --field-selector=status.phase=Failed

# 删除某命名空间全部 Pod（慎用）
kubectl delete po --all -n $NS
```

`--grace-period=0 --force` 只是从 API 中移除对象，容器可能还在节点上运行。有状态服务上使用可能导致数据损坏，只在确认节点已下线时用。

删除工作负载前先备份：

```bash
kubectl get deploy -n $NS -o yaml > backup-$NS-$(date +%F).yaml
```

## 5. 节点维护

```bash
kubectl cordon $NODE                                              # 停止调度
kubectl drain $NODE --ignore-daemonsets --delete-emptydir-data    # 驱逐
kubectl uncordon $NODE                                            # 恢复
kubectl taint node $NODE key=value:NoSchedule                     # 打污点
kubectl taint node $NODE key=value:NoSchedule-                    # 去污点
```

## 6. 节点上排查

```bash
systemctl status kubelet containerd
journalctl -u kubelet -f
sudo crictl ps -a          # 替代 docker ps
sudo crictl logs $CID
sudo crictl images
sudo crictl rmi --prune    # 清理未使用镜像
```

---

上一篇：[离线部署](/devops/kubernetes/offline-deployment) ｜ 下一篇：[相关方案](/devops/kubernetes/related-solutions)
