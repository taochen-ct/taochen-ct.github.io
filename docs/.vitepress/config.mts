import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Engineering Notes',
  description: '工程实践与技术沉淀：后端开发、基础设施、数据工程、AI 工程与系统架构。',
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: '/favicon-96x96.png', sizes: '96x96' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'manifest', href: '/site.webmanifest' }],
  ],
  themeConfig: {
    search: { provider: 'local' },
    nav: [
      { text: '首页', link: '/' },
      { text: '后端开发', link: '/backend/' },
      { text: '运维与基础设施', link: '/devops/' },
      { text: '工程实践', link: '/engineering/' },
      { text: '数据工程', link: '/data-engineering/' },
      { text: 'AI 工程', link: '/ai-engineering/' },
      { text: '系统架构', link: '/architecture/' },
    ],
    sidebar: {
      '/backend/': [
        { text: '后端开发', link: '/backend/' },
        { text: 'Go', collapsed: false, items: [
          { text: '概览与目录', link: '/backend/go/' },
          { text: '语言基础', link: '/backend/go/basics' },
          { text: '数据库访问', link: '/backend/go/database' },
          { text: 'Upsert 与返回值契约', link: '/backend/go/database-upsert-and-error-handling' },
          { text: 'HTTP Client', link: '/backend/go/http-client' },
          { text: '中间件与 ResponseWriter', link: '/backend/go/http-responsewriter' },
          { text: 'CORS 中间件排查', link: '/backend/go/cors-middleware-not-applied' },
          { text: 'Gin', link: '/backend/go/gin' },
          { text: 'gRPC', link: '/backend/go/grpc' },
          { text: '测试', link: '/backend/go/testing' },
        ]},
        { text: 'Python', collapsed: false, items: [
          { text: '概览与目录', link: '/backend/python/' },
          { text: '语言基础', link: '/backend/python/basics' },
          { text: 'FastAPI', link: '/backend/python/fastapi' },
          { text: 'FastAPI async 路由中的同步代码', link: '/backend/python/fastapi-sync-code-in-async-route' },
          { text: 'SQLAlchemy', link: '/backend/python/sqlalchemy' },
          { text: 'httpx', link: '/backend/python/httpx' },
          { text: 'pytest', link: '/backend/python/pytest' },
          { text: 'Logging', link: '/backend/python/logging' },
          { text: 'Poetry', link: '/backend/python/poetry' },
          { text: 'Jupyter 中文文件名乱码', link: '/backend/python/jupyter-chinese-filename-encoding' },
          { text: '多分隔符字符串解析', link: '/backend/python/splitting-strings-by-multiple-delimiters' },
        ]},
        { text: 'Java', collapsed: false, items: [
          { text: '概览与目录', link: '/backend/java/' },
          { text: 'Spring Initializr 版本兼容', link: '/backend/java/spring-initializr-version-compatibility' },
        ]},
      ],
      '/devops/': [
        { text: '运维与基础设施', link: '/devops/' },
        { text: 'Docker', collapsed: false, items: [
          { text: '概览与目录', link: '/devops/docker/' },
          { text: '容器管理', link: '/devops/docker/container' },
          { text: 'Dockerfile', link: '/devops/docker/dockerfile' },
          { text: 'Docker Compose', link: '/devops/docker/compose' },
          { text: 'RustFS 多节点部署', link: '/devops/docker/rustfs' },
          { text: '多服务配置与统一管理', link: '/devops/docker/docker-compose-service-management' },
          { text: '多容器共享 hosts', link: '/devops/docker/docker-compose-shared-hosts-dns' },
          { text: '入口脚本与进程信号', link: '/devops/docker/docker-entrypoint-service-mode-and-signals' },
          { text: '镜像迁移（SSH）', link: '/devops/docker/image-migration-over-ssh' },
          { text: '悬空镜像与磁盘占用', link: '/devops/docker/dangling-images-and-disk-usage' },
          { text: '常见问题', link: '/devops/docker/error' },
        ]},
        { text: 'Linux', collapsed: false, items: [
          { text: '概览与目录', link: '/devops/linux/' },
          { text: '常用命令', link: '/devops/linux/commands' },
          { text: '网络', link: '/devops/linux/network' },
          { text: 'systemd', link: '/devops/linux/systemd' },
        ]},
        { text: 'Nginx', collapsed: false, items: [
          { text: '概览与目录', link: '/devops/nginx/' },
          { text: '多前端路径前缀与 SPA 路由', link: '/devops/nginx/multiple-spa-prefix-routing' },
          { text: '反向代理与 URI 重写', link: '/devops/nginx/reverse-proxy-and-uri-rewriting' },
        ]},
        { text: 'Kubernetes', collapsed: false, items: [
          { text: '概览与目录', link: '/devops/kubernetes/' },
          { text: '概述与版本规划', link: '/devops/kubernetes/overview-and-version-planning' },
          { text: '在线部署', link: '/devops/kubernetes/online-deployment' },
          { text: '离线部署', link: '/devops/kubernetes/offline-deployment' },
          { text: '常用操作命令', link: '/devops/kubernetes/common-commands' },
          { text: '相关方案', link: '/devops/kubernetes/related-solutions' },
        ]},
        { text: 'Shell', collapsed: false, items: [
          { text: 'sh 与 bash 的 pipefail 差异', link: '/devops/shell/sh-vs-bash-pipefail' },
        ]},
      ],
      '/engineering/': [
        { text: '工程实践', link: '/engineering/' },
        { text: 'AI 辅助研发', collapsed: false, items: [
          { text: 'AI 辅助研发工程实践标准', link: '/engineering/ai-assisted-development-standard' },
        ]},
        { text: 'Git', collapsed: false, items: [
          { text: '分类说明', link: '/engineering/git/' },
          { text: 'Git Worktree 管理', link: '/engineering/git/git-worktree-management' },
          { text: 'Gitea HTTPS 认证失败', link: '/engineering/git/gitea-https-authentication-failed' },
          { text: 'Merge Commit 的 Revert 与再次合并', link: '/engineering/git/merge-revert-and-remerge' },
        ]},
        { text: '开发工具链', collapsed: false, items: [
          { text: '分类说明', link: '/engineering/tooling/' },
          { text: 'pnpm 版本不一致', link: '/engineering/tooling/pnpm-version-resolution' },
        ]},
      ],
      '/data-engineering/': [
        { text: '数据工程', link: '/data-engineering/' },
        { text: 'Spark', collapsed: false, items: [
          { text: '分类说明', link: '/data-engineering/spark/' },
          { text: 'PySpark 运行环境与依赖兼容性', link: '/data-engineering/spark/pyspark-runtime-dependencies' },
        ]},
        { text: 'Redis', collapsed: false, items: [
          { text: '分类说明', link: '/data-engineering/redis/' },
          { text: '连接配置与连接池', link: '/data-engineering/redis/redis-connection-configuration' },
        ]},
        { text: '任务调度', collapsed: false, items: [
          { text: '分类说明', link: '/data-engineering/scheduler/' },
          { text: 'APScheduler JobStore 选型', link: '/data-engineering/scheduler/apscheduler-redis-jobstore' },
        ]},
      ],
      '/ai-engineering/': [
        { text: 'AI 工程', link: '/ai-engineering/' },
        { text: '基础与协议', collapsed: false, items: [
          { text: 'Transformers', link: '/ai-engineering/transformers' },
          { text: 'MCP', link: '/ai-engineering/mcp' },
          { text: 'A2A', link: '/ai-engineering/a2a' },
          { text: 'Skill', link: '/ai-engineering/skill' },
        ]},
        { text: 'Agent 与应用', collapsed: false, items: [
          { text: '概览与目录', link: '/ai-engineering/agent/' },
          { text: 'Agent Loop', link: '/ai-engineering/agent/agent-loop' },
          { text: 'Context Engineering', link: '/ai-engineering/agent/context' },
          { text: 'Harness Engineering', link: '/ai-engineering/agent/harness' },
          { text: 'Deep Agents', link: '/ai-engineering/agent/deepagents' },
          { text: 'RAG', link: '/ai-engineering/agent/rag' },
          { text: 'Prompt Engineering', link: '/ai-engineering/agent/prompt' },
          { text: 'Function Calling', link: '/ai-engineering/agent/function' },
        ]},
        { text: 'LangChain', collapsed: false, items: [
          { text: 'LangChain 基础', link: '/ai-engineering/langchain/' },
          { text: 'OpenCode 独立长期记忆系统', link: '/ai-engineering/langchain/opencode-custom-memory-integration' },
        ]},
        { text: 'AI 编程工具', collapsed: false, items: [
          { text: '概览与目录', link: '/ai-engineering/ai-coding/' },
          { text: 'OpenCode Docker Server 部署', link: '/ai-engineering/ai-coding/opencode-docker-server-deployment' },
          { text: 'Codex invalid_encrypted_content', link: '/ai-engineering/ai-coding/codex-invalid-encrypted-content-session' },
        ]},
        { text: '模型部署', collapsed: false, items: [
          { text: 'LLM Deployment', link: '/ai-engineering/deployment' },
          { text: 'Ollama', link: '/ai-engineering/ollama' },
          { text: 'vLLM', link: '/ai-engineering/vllm' },
        ]},
      ],
      '/architecture/': [
        { text: '系统架构', link: '/architecture/' },
        { text: '身份认证', collapsed: false, items: [
          { text: '分类说明', link: '/architecture/authentication/' },
          { text: 'Go OIDC 登录与 Session 管理', link: '/architecture/authentication/go-oidc-login-and-session-management' },
        ]},
        { text: '消息系统', collapsed: false, items: [
          { text: '分类说明', link: '/architecture/messaging/' },
          { text: 'Go WebSocket 私聊服务', link: '/architecture/messaging/go-websocket-private-chat' },
          { text: '失败处理与投递可靠性', link: '/architecture/messaging/message-delivery-reliability-and-security' },
        ]},
        { text: '分布式系统', items: [{ text: '分类说明', link: '/architecture/distributed-systems/' }] },
      ],
    },
    outline: { level: [2, 3] },
    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: { text: '最后更新于' },
  },
})
