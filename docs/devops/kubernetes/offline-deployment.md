---
title: K8S 部署与运维实践（3）：离线部署
description: 整理 Kubernetes 离线部署所需物料和镜像同步流程，包括 Harbor 部署、containerd 镜像代理及插件安装。
date: 2026-12-16
tags:
  - Kubernetes
  - Offline Deployment
  - Harbor
  - containerd
---

# K8S 部署与运维实践（3）：离线部署

> K8S 部署与运维实践系列（3/5）。版本与机器规划见[《概述与版本规划》](/devops/kubernetes/overview-and-version-planning)。

## 1. 思路与选型

离线部署要解决四类物料：**系统软件包、容器镜像、Helm Chart / YAML、二进制工具**。

| 方式                     | 适合场景                 |
| ------------------------ | ------------------------ |
| kubeadm + Harbor（本文） | 想掌握细节、可控性要求高 |
| Kubespray offline        | 节点多、团队熟悉 Ansible |
| KubeKey / sealos         | 追求快速交付             |

三条原则：

1. 联网机与内网机的**操作系统版本、CPU 架构完全一致**。
2. 先在联网环境用同样的版本**完整预演一遍**，再据此导出物料清单。
3. 所有物料记录版本并做 `sha256sum` 校验。

## 2. 联网机：收集物料

**① 系统软件包**（在一台干净的同版本系统上执行，并先按[《在线部署》](/devops/kubernetes/online-deployment)第 2、3 节配好软件源）：

```bash
mkdir -p ~/offline/{debs,images,charts,manifests,bin}
mkdir -p ~/offline/debs/partial
sudo apt-get update
sudo apt-get install -y --download-only -o Dir::Cache::archives=$HOME/offline/debs \
  containerd.io kubelet kubeadm kubectl \
  chrony nfs-common nfs-kernel-server haproxy keepalived psmisc skopeo jq \
  docker-ce docker-ce-cli docker-buildx-plugin docker-compose-plugin
```

`--download-only` 只下载本机缺少的依赖，所以必须用干净系统。

**② Chart、YAML、二进制**：

```bash
cd ~/offline/charts
helm pull oci://docker.io/envoyproxy/gateway-helm --version v1.10.0
helm pull metallb --repo https://metallb.github.io/metallb --version 0.16.1
helm pull csi-driver-nfs --repo https://raw.githubusercontent.com/kubernetes-csi/csi-driver-nfs/master/charts --version 4.13.2
helm pull headlamp --repo https://kubernetes-sigs.github.io/headlamp/   # 记录下载到的版本号

cd ~/offline/manifests
BASE=https://raw.githubusercontent.com/projectcalico/calico/v3.33.1/manifests
curl -LO $BASE/v3_projectcalico_org.yaml -LO $BASE/tigera-operator.yaml -LO $BASE/custom-resources.yaml
curl -LO https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.0/components.yaml

cd ~/offline/bin
curl -LO https://github.com/goharbor/harbor/releases/download/v2.16.0/harbor-offline-installer-v2.16.0-amd64.tgz
# 另外下载 helm 二进制压缩包
```

**③ 镜像清单**：核心镜像用 kubeadm 生成；插件镜像很多是 Operator 或控制器运行时才拉起的（如 Calico 组件、Envoy 代理），从预演集群的**每个节点**导出最不容易漏。

```bash
# 核心组件
kubeadm config images list --kubernetes-version v1.37.4 > core.txt

# 预演集群各节点执行后合并去重
sudo crictl images -o json | jq -r '.images[].repoTags[]' | sort -u > images-$(hostname).txt
cat images-*.txt core.txt | sort -u > images.txt
```

把调试用的 `busybox`、示例用的 `nginx` 也一并带上。

**④ 导出镜像**：

```bash
while read -r img; do
  f=$(echo "$img" | tr '/:' '__')
  skopeo copy docker://$img oci-archive:$HOME/offline/images/$f.tar
done < images.txt

cp images.txt core.txt ~/offline/
cd ~ && tar czf offline.tar.gz offline && sha256sum offline.tar.gz > offline.tar.gz.sha256
```

多架构环境给 `skopeo copy` 加 `--all`。

## 3. 内网：安装软件包与 Harbor

所有机器拷入物料并安装所需的包。最简单的做法是按角色挑选安装；节点多时建议用这批 deb 搭一个内网 apt 源。

```bash
sha256sum -c offline.tar.gz.sha256 && tar xzf offline.tar.gz
cd offline/debs
# K8S 节点示例（依赖包会从同目录解析）
sudo apt-get install -y ./*.deb
```

整目录安装会把 LB、Harbor 用的包一起装上，生产环境请按角色分目录下载和安装。

内网没有公网 NTP，需指定一台机器做 chrony 服务端；域名可用内网 DNS（原教程的 bind9 仍然可用）或 `/etc/hosts`。

**在 ops 机器部署 Harbor**：

```bash
sudo mkdir -p /data/certs && cd /data/certs
# 自建 CA 并签发带 SAN 的证书
sudo openssl req -x509 -newkey rsa:4096 -nodes -days 3650 -keyout ca.key -out ca.crt -subj "/CN=od-ca"
sudo openssl req -newkey rsa:4096 -nodes -keyout harbor.key -out harbor.csr -subj "/CN=harbor.od.com"
echo "subjectAltName=DNS:harbor.od.com" | sudo tee san.ext
sudo openssl x509 -req -in harbor.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -extfile san.ext -out harbor.crt

sudo tar xzf ~/offline/bin/harbor-offline-installer-v2.16.0-amd64.tgz -C /opt
cd /opt/harbor && sudo cp harbor.yml.tmpl harbor.yml
# 修改 harbor.yml：hostname、https.certificate、https.private_key、harbor_admin_password、data_volume
sudo ./install.sh --with-trivy
```

离线环境下 Trivy 需要另行导入漏洞库，否则扫描不可用。

让 ops 机器信任 CA，然后建项目、推镜像：

```bash
sudo cp /data/certs/ca.crt /usr/local/share/ca-certificates/od-ca.crt
sudo update-ca-certificates

read -rsp 'Harbor admin 密码: ' HP; echo
for p in k8s k8s-mirror dockerhub quay ghcr; do
  curl -u "admin:$HP" -H 'Content-Type: application/json' \
    -d "{\"project_name\":\"$p\",\"metadata\":{\"public\":\"true\"}}" \
    https://harbor.od.com/api/v2.0/projects
done
skopeo login harbor.od.com -u admin

cd ~/offline
# 1) 插件镜像：保留原仓库路径，按来源归到不同项目
while read -r img; do
  host=${img%%/*}; path=${img#*/}
  case $host in
    docker.io)       proj=dockerhub ;;
    quay.io)         proj=quay ;;
    ghcr.io)         proj=ghcr ;;
    registry.k8s.io) proj=k8s-mirror ;;
    *) echo "未处理的仓库: $img"; continue ;;
  esac
  f=$(echo "$img" | tr '/:' '__')
  skopeo copy oci-archive:images/$f.tar docker://harbor.od.com/$proj/$path
done < images.txt

# 2) 核心镜像：按 kubeadm 期望的路径再推一份（coredns 的层级会不同）
kubeadm config images list --kubernetes-version v1.37.4 --image-repository harbor.od.com/k8s > core-local.txt
paste -d' ' core.txt core-local.txt | while read -r src dst; do
  f=$(echo "$src" | tr '/:' '__')
  skopeo copy oci-archive:images/$f.tar docker://$dst
done
```

## 4. 内网：让 containerd 从 Harbor 拉镜像

所有 K8S 节点按[《在线部署》](/devops/kubernetes/online-deployment)第 1、2 节完成初始化和 containerd 配置（软件包改为本地安装），并拷入 `ca.crt`：

```bash
sudo mkdir -p /etc/containerd/certs.d
sudo cp ca.crt /etc/containerd/certs.d/od-ca.crt

mirror() {   # $1=原仓库  $2=上游地址  $3=Harbor 项目
  sudo mkdir -p /etc/containerd/certs.d/$1
  cat <<EOT | sudo tee /etc/containerd/certs.d/$1/hosts.toml
server = "$2"
[host."https://harbor.od.com/v2/$3"]
  capabilities = ["pull", "resolve"]
  override_path = true
  ca = "/etc/containerd/certs.d/od-ca.crt"
EOT
}
mirror docker.io       https://registry-1.docker.io  dockerhub
mirror quay.io         https://quay.io               quay
mirror ghcr.io         https://ghcr.io               ghcr
mirror registry.k8s.io https://registry.k8s.io       k8s-mirror

# 直接访问 harbor.od.com 时信任 CA
sudo mkdir -p /etc/containerd/certs.d/harbor.od.com
cat <<'EOT' | sudo tee /etc/containerd/certs.d/harbor.od.com/hosts.toml
server = "https://harbor.od.com"
[host."https://harbor.od.com"]
  ca = "/etc/containerd/certs.d/od-ca.crt"
EOT

PAUSE=$(kubeadm config images list --kubernetes-version v1.37.4 --image-repository harbor.od.com/k8s | grep pause)
sudo sed -i -E "s#sandbox = .*#sandbox = '${PAUSE}'#" /etc/containerd/config.toml
sudo systemctl restart containerd

sudo crictl pull docker.io/library/busybox:1.37   # 验证镜像代理
```

这样所有 YAML 和 Chart 都**不用改镜像地址**。

## 5. 内网：初始化与安装插件

1. 按[《在线部署》](/devops/kubernetes/online-deployment)第 4 节部署 LB。
2. 将 `kubeadm.yaml` 中的 `imageRepository` 改为 `harbor.od.com/k8s`，按[《在线部署》](/devops/kubernetes/online-deployment)第 5 节初始化（保留 `kubernetesVersion`，避免联网查询）。
3. 插件改用本地文件安装：

```bash
cd ~/offline/manifests
kubectl create -f v3_projectcalico_org.yaml -f tigera-operator.yaml
kubectl create -f custom-resources.yaml      # 先按《在线部署》第 6 节修改
kubectl apply -f components.yaml

cd ~/offline/charts
helm install metallb ./metallb-*.tgz -n metallb-system --create-namespace
helm install eg ./gateway-helm-*.tgz -n envoy-gateway-system --create-namespace
helm install csi-driver-nfs ./csi-driver-nfs-*.tgz -n kube-system
helm install headlamp ./headlamp-*.tgz -n headlamp --create-namespace
```

地址池、Gateway、StorageClass 的 YAML 与[《在线部署》](/devops/kubernetes/online-deployment)一致。

---

上一篇：[在线部署](/devops/kubernetes/online-deployment) ｜ 下一篇：[常用操作命令](/devops/kubernetes/common-commands)
