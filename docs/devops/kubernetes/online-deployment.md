---
title: K8S 部署与运维实践（2）：在线部署
description: 使用 kubeadm、containerd、HAProxy、Keepalived、Calico 和 Envoy Gateway 完成 Kubernetes 集群在线部署。
date: 2026-12-16
tags:
  - Kubernetes
  - Deployment
  - Calico
  - Envoy Gateway
---

# K8S 部署与运维实践（2）：在线部署

> K8S 部署与运维实践系列（2/5）。版本与机器规划见[《概述与版本规划》](/devops/kubernetes/overview-and-version-planning)。

## 1. 节点初始化（所有 K8S 节点）

```bash
# 主机名按节点修改
sudo hostnamectl set-hostname cp-1

cat <<'EOT' | sudo tee -a /etc/hosts
10.4.7.10  k8s-api.od.com
10.4.7.21  cp-1
10.4.7.22  cp-2
10.4.7.23  cp-3
10.4.7.31  worker-1
10.4.7.32  worker-2
10.4.7.200 harbor.od.com
EOT

# 关闭 swap
sudo swapoff -a
sudo sed -ri '/\sswap\s/s/^/#/' /etc/fstab

# 内核模块与参数
printf 'overlay\nbr_netfilter\n' | sudo tee /etc/modules-load.d/k8s.conf
sudo modprobe overlay && sudo modprobe br_netfilter
cat <<'EOT' | sudo tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOT
sudo sysctl --system

# 时间同步
sudo apt-get update && sudo apt-get install -y chrony
sudo systemctl enable --now chrony

# 确认 cgroup v2，应输出 cgroup2fs
stat -fc %T /sys/fs/cgroup
```

防火墙：学习环境可关闭 `ufw` / `firewalld`；生产环境按官方端口清单放行。

## 2. 安装 containerd（所有 K8S 节点）

```bash
sudo apt-get install -y ca-certificates curl gpg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update && sudo apt-get install -y containerd.io
containerd --version   # 确认是 2.x

sudo mkdir -p /etc/containerd
containerd config default | sudo tee /etc/containerd/config.toml >/dev/null
# 使用 systemd cgroup 驱动
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
# 启用按目录配置镜像仓库
sudo sed -i "/cri.v1.images'.registry\]/,/config_path/ s#config_path = .*#config_path = '/etc/containerd/certs.d'#" /etc/containerd/config.toml
sudo systemctl enable containerd && sudo systemctl restart containerd
```

注意 containerd 2.x 的配置路径与 1.x 不同，网上很多旧文章的 `io.containerd.grpc.v1.cri` 段落已经不适用。

国内网络可将 `download.docker.com/linux/ubuntu` 换成 `mirrors.aliyun.com/docker-ce/linux/ubuntu`。

## 3. 安装 kubeadm / kubelet / kubectl（所有 K8S 节点）

```bash
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.37/deb/Release.key \
  | sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.37/deb/ /' \
  | sudo tee /etc/apt/sources.list.d/kubernetes.list
sudo apt-get update
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl
sudo systemctl enable kubelet
```

- 国内源：`https://mirrors.aliyun.com/kubernetes-new/core/stable/v1.37/deb/`
- Rocky 9：使用 `https://pkgs.k8s.io/core:/stable:/v1.37/rpm/` 配置 yum 源，并将 SELinux 设为 permissive。

让 containerd 使用与 kubeadm 一致的 pause 镜像：

```bash
PAUSE=$(kubeadm config images list --kubernetes-version v1.37.4 | grep pause)
sudo sed -i -E "s#sandbox = .*#sandbox = '${PAUSE}'#" /etc/containerd/config.toml
sudo systemctl restart containerd
```

## 4. API Server 高可用（lb-1 / lb-2）

```bash
sudo apt-get install -y haproxy keepalived
```

`/etc/haproxy/haproxy.cfg`（两台相同）：

```haproxy
global
    log /dev/log local0
defaults
    log     global
    mode    tcp
    timeout connect 5s
    timeout client  4h
    timeout server  4h

frontend k8s_api
    bind *:6443
    default_backend k8s_api

backend k8s_api
    balance roundrobin
    option httpchk GET /readyz
    http-check expect status 200
    server cp-1 10.4.7.21:6443 check check-ssl verify none
    server cp-2 10.4.7.22:6443 check check-ssl verify none
    server cp-3 10.4.7.23:6443 check check-ssl verify none
```

`/etc/keepalived/keepalived.conf`（lb-2 改为 `state BACKUP`、`priority 90`）：

```conf
vrrp_script chk_haproxy {
    script "/usr/bin/killall -0 haproxy"
    interval 2
}
vrrp_instance VI_1 {
    state MASTER
    interface eth0          # 按实际网卡名修改
    virtual_router_id 51
    priority 100
    virtual_ipaddress {
        10.4.7.10/24
    }
    track_script {
        chk_haproxy
    }
}
```

```bash
sudo apt-get install -y psmisc    # 提供 killall
sudo systemctl enable haproxy keepalived
sudo systemctl restart haproxy keepalived
```

## 5. 初始化集群

在 cp-1 上创建 `kubeadm.yaml`：

```yaml
apiVersion: kubeadm.k8s.io/v1beta4
kind: InitConfiguration
localAPIEndpoint:
  advertiseAddress: 10.4.7.21
nodeRegistration:
  criSocket: unix:///run/containerd/containerd.sock
---
apiVersion: kubeadm.k8s.io/v1beta4
kind: ClusterConfiguration
kubernetesVersion: v1.37.4
controlPlaneEndpoint: k8s-api.od.com:6443
imageRepository: registry.k8s.io # 离线环境改为 harbor.od.com/k8s
networking:
  podSubnet: 10.244.0.0/16
  serviceSubnet: 10.96.0.0/16
---
apiVersion: kubelet.config.k8s.io/v1beta1
kind: KubeletConfiguration
cgroupDriver: systemd
---
apiVersion: kubeproxy.config.k8s.io/v1alpha1
kind: KubeProxyConfiguration
mode: nftables
```

```bash
sudo kubeadm init --config kubeadm.yaml --upload-certs

mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
```

按输出提示加入其他节点：

```bash
# 其他控制面
sudo kubeadm join k8s-api.od.com:6443 --token <token> \
  --discovery-token-ca-cert-hash sha256:<hash> \
  --control-plane --certificate-key <key>

# 工作节点
sudo kubeadm join k8s-api.od.com:6443 --token <token> \
  --discovery-token-ca-cert-hash sha256:<hash>

# token 过期后重新生成
kubeadm token create --print-join-command
# certificate-key 过期后重新生成
sudo kubeadm init phase upload-certs --upload-certs
```

此时节点是 `NotReady`，装完网络插件后恢复。

## 6. 安装网络插件 Calico

```bash
BASE=https://raw.githubusercontent.com/projectcalico/calico/v3.33.1/manifests
kubectl create -f $BASE/v3_projectcalico_org.yaml   # 适用于 K8S 1.36+
kubectl create -f $BASE/tigera-operator.yaml
curl -LO $BASE/custom-resources.yaml
```

编辑 `custom-resources.yaml` 的 `Installation` 资源：

```yaml
spec:
  calicoNetwork:
    linuxDataplane: Nftables # 与 kube-proxy 模式保持一致
    ipPools:
      - name: default-ipv4-ippool
        cidr: 10.244.0.0/16 # 与 podSubnet 一致
        blockSize: 26
        encapsulation: VXLANCrossSubnet
        natOutgoing: Enabled
        nodeSelector: all()
```

```bash
kubectl create -f custom-resources.yaml
kubectl get tigerastatus
kubectl get nodes
```

CoreDNS 由 kubeadm 自动安装，不再需要单独部署。验证 DNS：

```bash
kubectl run dns-test --rm -it --restart=Never --image=busybox:1.37 -- nslookup kubernetes.default
```

## 7. 安装 Helm、MetalLB、Envoy Gateway

Helm 在部署机或 cp-1 上安装（从 [Helm Releases](https://github.com/helm/helm/releases) 下载二进制放到 `/usr/local/bin`）。

**MetalLB**（裸金属环境提供 LoadBalancer IP，云上环境跳过）：

```bash
helm repo add metallb https://metallb.github.io/metallb
helm install metallb metallb/metallb --version 0.16.1 -n metallb-system --create-namespace
kubectl -n metallb-system wait --for=condition=Available deploy --all --timeout=5m
```

```yaml
# metallb-pool.yaml
apiVersion: metallb.io/v1beta1
kind: IPAddressPool
metadata:
  name: default
  namespace: metallb-system
spec:
  addresses:
    - 10.4.7.100-10.4.7.110
---
apiVersion: metallb.io/v1beta1
kind: L2Advertisement
metadata:
  name: default
  namespace: metallb-system
spec:
  ipAddressPools:
    - default
```

**Envoy Gateway**：

```bash
kubectl apply -f metallb-pool.yaml
helm install eg oci://docker.io/envoyproxy/gateway-helm --version v1.10.0 \
  -n envoy-gateway-system --create-namespace
kubectl wait --timeout=5m -n envoy-gateway-system deploy/envoy-gateway --for=condition=Available
```

## 8. 用 Gateway API 暴露服务（替代 Ingress）

Gateway API 按角色拆分资源：

| 资源         | 谁维护   | 作用                         |
| ------------ | -------- | ---------------------------- |
| GatewayClass | 基础设施 | 指定由哪个控制器实现         |
| Gateway      | 运维     | 监听端口、域名、证书         |
| HTTPRoute    | 业务开发 | 路径、请求头匹配，转发与灰度 |

示例应用与网关：

```bash
kubectl create ns infra
kubectl create ns demo
kubectl label ns demo gateway-access=true
kubectl -n demo create deployment web-v1 --image=nginx:1.28 --replicas=2
kubectl -n demo create deployment web-v2 --image=nginx:1.29 --replicas=1
kubectl -n demo expose deployment web-v1 --port=80
kubectl -n demo expose deployment web-v2 --port=80

# 自签证书仅用于测试，生产建议用 cert-manager
openssl req -x509 -nodes -newkey rsa:2048 -days 365 -keyout tls.key -out tls.crt \
  -subj "/CN=*.od.com" -addext "subjectAltName=DNS:*.od.com"
kubectl -n infra create secret tls od-com-tls --cert=tls.crt --key=tls.key
```

```yaml
# gateway.yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: eg
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: public
  namespace: infra
spec:
  gatewayClassName: eg
  listeners:
    - name: http
      protocol: HTTP
      port: 80
      allowedRoutes:
        namespaces:
          from: Same
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.od.com"
      tls:
        mode: Terminate
        certificateRefs:
          - name: od-com-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              gateway-access: "true"
---
# HTTP 统一跳转 HTTPS
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: https-redirect
  namespace: infra
spec:
  parentRefs:
    - name: public
      sectionName: http
  rules:
    - filters:
        - type: RequestRedirect
          requestRedirect:
            scheme: https
            statusCode: 301
---
# 按权重灰度发布
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: web
  namespace: demo
spec:
  parentRefs:
    - name: public
      namespace: infra
      sectionName: https
  hostnames:
    - web.od.com
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: web-v1
          port: 80
          weight: 90
        - name: web-v2
          port: 80
          weight: 10
```

```bash
kubectl apply -f gateway.yaml
kubectl -n infra get gateway public          # ADDRESS 为 MetalLB 分配的 IP
kubectl -n demo describe httproute web       # 看 Accepted / ResolvedRefs
curl -k --resolve web.od.com:443:<ADDRESS> https://web.od.com/
```

**从 Ingress 迁移**：可以先用 SIG Network 的 [ingress2gateway](https://github.com/kubernetes-sigs/ingress2gateway) 生成初稿：

```bash
ingress2gateway print --providers=ingress-nginx -A > gateway-draft.yaml
```

转换结果必须人工复核，特别是 rewrite、超时、请求体大小、认证、snippet 这类依赖注解的行为。建议新旧入口并行，用不同 IP 验证后再切 DNS。

## 9. 存储与基础插件

**NFS 动态存储**（沿用原教程的 NFS 方案，改为 CSI 动态供给）：

```bash
# ops 机器
sudo apt-get install -y nfs-kernel-server
sudo mkdir -p /data/nfs-volume
echo '/data/nfs-volume 10.4.7.0/24(rw,sync,no_subtree_check,no_root_squash)' | sudo tee -a /etc/exports
sudo exportfs -ra

# 所有工作节点
sudo apt-get install -y nfs-common

# 集群
helm repo add csi-driver-nfs https://raw.githubusercontent.com/kubernetes-csi/csi-driver-nfs/master/charts
helm install csi-driver-nfs csi-driver-nfs/csi-driver-nfs -n kube-system --version 4.13.2
```

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: nfs-csi
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: nfs.csi.k8s.io
parameters:
  server: 10.4.7.200
  share: /data/nfs-volume
reclaimPolicy: Retain
mountOptions:
  - nfsvers=4.1
```

单台 NFS 是单点，数据库和核心业务建议用 Ceph、Longhorn 或企业存储。

**metrics-server 与 Headlamp**：

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.0/components.yaml

helm repo add headlamp https://kubernetes-sigs.github.io/headlamp/
helm install headlamp headlamp/headlamp -n headlamp --create-namespace
kubectl -n headlamp port-forward svc/headlamp 8080:80
```

kubeadm 默认的 kubelet 服务证书是自签的，metrics-server 可能报 x509 错误。正确做法是开启 `serverTLSBootstrap` 并审批 CSR；仅测试环境可给 metrics-server 加 `--kubelet-insecure-tls`。Headlamp 登录用的账号请按 RBAC 最小授权，不要直接给 `cluster-admin`。

---

上一篇：[概述与版本规划](/devops/kubernetes/overview-and-version-planning) ｜ 下一篇：[离线部署](/devops/kubernetes/offline-deployment)
