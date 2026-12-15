---
title: LangChain 基础
description: 整合 LangChain 生态、核心组件、Agent、工具、Memory 与 LCEL 的参考手册。
tags:
  - LangChain
  - LLM
  - Agent
---

# LangChain 基础

本文整合 LangChain 的框架概览、Agent 构建和 Memory 管理，作为 LangChain 应用的统一参考。

LangChain 是一个用于构建大语言模型（LLM）应用的框架，通过模块化组件和组合式编程（LCEL）简化开发流程。

## 生态架构

```
┌─────────────────────────────────────────────────────────────┐
│                    LangChain Ecosystem                       │
├─────────────────────────────────────────────────────────────┤
│  Applications                                                │
│  ├─ RAG Chatbots    ├─ Code Assistants   ├─ Data Agents     │
│  └─ Workflow Auto   └─ QA Systems       └─ Multi-Agent      │
├─────────────────────────────────────────────────────────────┤
│  LangChain / LangGraph                                       │
│  ├─ Chains (LCEL)   ├─ Agents (ReAct, Plan) ├─ Memory       │
│  ├─ Tools           ├─ Retrieval             ├─ Callbacks    │
│  └─ Graph State     └─ Streaming             └─ Checkpoints  │
├─────────────────────────────────────────────────────────────┤
│  LangChain Core (langchain-core)                             │
│  ├─ Base Models     ├─ Prompts    ├─ Output Parsers          │
│  ├─ Messages        ├─ Documents  ├─ Embeddings              │
│  └─ Runnables       └─ VectorStores                          │
├─────────────────────────────────────────────────────────────┤
│  Integrations (langchain-*)                                  │
│  ├─ OpenAI (langchain-openai)                                │
│  ├─ Anthropic (langchain-anthropic)                          │
│  ├─ AWS Bedrock (langchain-aws)                              │
│  ├─ Google (langchain-google)                                │
│  ├─ HuggingFace (langchain-huggingface)                      │
│  └─ Community (langchain-community)                          │
├─────────────────────────────────────────────────────────────┤
│  Ecosystem Tools                                             │
│  ├─ LangSmith (Observability)                                │
│  ├─ LangGraph (State Machines)                               │
│  └─ LangServe (Deployment)                                   │
└─────────────────────────────────────────────────────────────┘
```

## 包结构

| 包名 | 用途 | 安装 |
|------|------|------|
| `langchain-core` | 基础抽象：Messages, Runnables, Documents | `pip install langchain-core` |
| `langchain` | 高级组件：Chains, Agents, Memory, Retrieval | `pip install langchain` |
| `langchain-community` | 社区集成：第三方加载器、向量库 | `pip install langchain-community` |
| `langchain-openai` | OpenAI 集成 | `pip install langchain-openai` |
| `langchain-anthropic` | Anthropic 集成 | `pip install langchain-anthropic` |
| `langchain-aws` | AWS Bedrock/SageMaker | `pip install langchain-aws` |
| `langchain-huggingface` | HuggingFace 模型 | `pip install langchain-huggingface` |
| `langgraph` | 状态图与 Agent 工作流 | `pip install langgraph` |
| `langsmith` | 追踪与可观测性 | `pip install langsmith` |

## 快速参考手册

### 核心导入速查

```python
# Messages
from langchain_core.messages import (
    HumanMessage,      # 用户消息
    AIMessage,         # AI 消息
    SystemMessage,     # 系统提示
    ToolMessage,       # 工具返回
)

# Prompts
from langchain_core.prompts import (
    ChatPromptTemplate,           # 聊天提示模板
    SystemMessagePromptTemplate,  # 系统消息模板
    HumanMessagePromptTemplate,   # 用户消息模板
    FewShotPromptTemplate,        # 少样本提示
    PromptTemplate,               # 字符串模板
)

# Output Parsers
from langchain_core.output_parsers import (
    StrOutputParser,               # 字符串解析
    JsonOutputParser,              # JSON 解析
    PydanticOutputParser,          # Pydantic 模型解析
    CommaSeparatedListOutputParser,# 逗号列表解析
)

# Documents
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

# Runnables (LCEL)
from langchain_core.runnables import (
    RunnableLambda,       # 自定义函数包装
    RunnableParallel,     # 并行执行
    RunnablePassthrough,  # 透传/赋值
    RunnableSequence,     # 序列组合
    RunnableBranch,       # 条件分支
)

# Vector Stores
from langchain_community.vectorstores import FAISS, Chroma
from langchain_openai import OpenAIEmbeddings
```

### LLM 初始化速查

```python
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain_anthropic import ChatAnthropic
from langchain_aws import ChatBedrock
from langchain_huggingface import HuggingFacePipeline

# OpenAI
openai_llm = ChatOpenAI(model="gpt-4o", temperature=0.7)
openai_embed = OpenAIEmbeddings(model="text-embedding-3-small")

# Anthropic
anthropic_llm = ChatAnthropic(model="claude-3-5-sonnet-20240620")

# AWS Bedrock
bedrock_llm = ChatBedrock(model_id="anthropic.claude-3-sonnet-20240229-v1:0")

# 本地 HuggingFace
local_llm = HuggingFacePipeline.from_model_id(
    model_id="meta-llama/Llama-2-7b-chat-hf",
    task="text-generation"
)
```

### Chain 构建模式

```python
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4o")
parser = StrOutputParser()

# 模式 1: 简单链
prompt = ChatPromptTemplate.from_template("解释 {topic}")
chain = prompt | llm | parser

# 模式 2: 并行链
from langchain_core.runnables import RunnableParallel

parallel = RunnableParallel(
    summary=(prompt | llm | parser),
    keywords=ChatPromptTemplate.from_template("列出 {topic} 的关键词") | llm | parser
)

# 模式 3: 带上下文的链
contextual = (
    RunnablePassthrough.assign(context=lambda x: retriever.invoke(x["question"]))
    | ChatPromptTemplate.from_template("""基于上下文:
{context}

回答问题: {question}""")
    | llm
    | parser
)

# 模式 4: 条件路由
from langchain_core.runnables import RunnableBranch

branch = RunnableBranch(
    (lambda x: "代码" in x["topic"], code_chain),
    (lambda x: "数据" in x["topic"], data_chain),
    default_chain
)
```

### Agent 速查

```python
from langchain import hub
from langchain.agents import AgentExecutor, create_react_agent, create_tool_calling_agent
from langchain.tools import tool
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4o")

@tool
def search(query: str) -> str:
    """搜索信息"""
    return "搜索结果..."

@tool
def calculate(expr: str) -> str:
    """计算表达式"""
    return str(eval(expr))

tools = [search, calculate]

# ReAct Agent (通用)
react_prompt = hub.pull("hwchase17/react")
react_agent = create_react_agent(llm, tools, react_prompt)
react_executor = AgentExecutor(agent=react_agent, tools=tools, verbose=True)

# Tool Calling Agent (OpenAI/Claude)
tc_prompt = hub.pull("hwchase17/openai-functions-agent")
tc_agent = create_tool_calling_agent(llm, tools, tc_prompt)
tc_executor = AgentExecutor(agent=tc_agent, tools=tools, verbose=True)

# 运行
result = tc_executor.invoke({"input": "计算 15 * 23 并搜索 Python"})
```

### RAG 速查

```python
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough

# 1. 加载
loader = PyPDFLoader("doc.pdf")
docs = loader.load()

# 2. 切分
splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
splits = splitter.split_documents(docs)

# 3. 存储
embeddings = OpenAIEmbeddings()
vectorstore = Chroma.from_documents(splits, embeddings)
retriever = vectorstore.as_retriever(search_kwargs={"k": 4})

# 4. 检索生成
prompt = ChatPromptTemplate.from_template("""
基于以下上下文回答问题:
{context}

问题: {question}
""")

rag_chain = (
    {"context": retriever | (lambda docs: "\n\n".join(d.page_content for d in docs)),
     "question": RunnablePassthrough()}
    | prompt
    | ChatOpenAI(model="gpt-4o")
    | StrOutputParser()
)

response = rag_chain.invoke("文档主要内容是什么？")
```

### Memory 速查

```python
from langchain.memory import (
    ConversationBufferMemory,       # 全量缓冲
    ConversationBufferWindowMemory, # 滑动窗口
    ConversationSummaryMemory,      # 摘要压缩
    VectorStoreRetrieverMemory,     # 向量检索记忆
)

# 基础用法
memory = ConversationBufferMemory(return_messages=True, memory_key="history")
memory.save_context({"input": "你好"}, {"output": "你好！有什么可以帮忙？"})
vars = memory.load_memory_variables({})  # {'history': [HumanMessage, AIMessage]}

# 结合 Chain
from langchain.chains import ConversationChain

chat = ConversationChain(llm=llm, memory=memory, verbose=True)
```

### Callbacks & 追踪

```python
from langchain.callbacks.base import BaseCallbackHandler
from langchain.callbacks.tracers import LangChainTracer

# 自定义回调
class LogCallback(BaseCallbackHandler):
    def on_llm_start(self, serialized, prompts, **kwargs):
        print(f"[LLM] 调用 {serialized.get('name', 'unknown')}")
    def on_tool_start(self, serialized, input_str, **kwargs):
        print(f"[Tool] {serialized.get('name')}: {input_str}")

# LangSmith 追踪
import os
os.environ["LANGCHAIN_API_KEY"] = "ls-..."
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ["LANGCHAIN_PROJECT"] = "my-project"

chain.invoke({"topic": "AI"}, config={"callbacks": [LogCallback()]})
```

### Streaming & Async

```python
# 同步流式
for chunk in chain.stream({"topic": "AI"}):
    print(chunk, end="")

# 异步流式
async for chunk in chain.astream({"topic": "AI"}):
    print(chunk, end="")

# 批量处理
results = chain.batch([{"topic": "AI"}, {"topic": "ML"}, {"topic": "DL"}])

# 异步并发
results = await chain.abatch([{"topic": "AI"}, {"topic": "ML"}])
```

### LangGraph 状态图

```python
from langgraph.graph import StateGraph, END
from typing import TypedDict, Annotated
import operator

class AgentState(TypedDict):
    messages: Annotated[list, operator.add]
    next_step: str

workflow = StateGraph(AgentState)

# 定义节点
workflow.add_node("agent", call_llm)
workflow.add_node("tools", tool_node)

# 定义边
workflow.set_entry_point("agent")
workflow.add_conditional_edges(
    "agent",
    lambda state: "tools" if should_call_tools(state) else END,
    {"tools": "tools", END: END}
)
workflow.add_edge("tools", "agent")

app = workflow.compile()
result = app.invoke({"messages": [HumanMessage(content="Hello")]})
```

## 常用设计模式

| 模式 | 适用场景 | 关键组件 |
|------|---------|---------|
| **Sequential Chain** | 多步骤流水线 | `RunnableSequence` 或 `\|` 操作符 |
| **Parallel Chain** | 多任务并发 | `RunnableParallel` |
| **Router Chain** | 动态路由请求 | `RunnableBranch` 或自定义路由函数 |
| **RAG** | 知识问答 | `Retriever + Prompt + LLM` |
| **ReAct Agent** | 工具调用推理 | `create_react_agent` |
| **Plan & Execute** | 复杂任务分解 | `PlanAndExecute` Agent |
| **Multi-Agent** | 多角色协作 | `LangGraph` 多节点图 |

## 环境变量配置

```bash
# OpenAI
export OPENAI_API_KEY="sk-..."

# Anthropic
export ANTHROPIC_API_KEY="sk-ant-..."

# LangSmith（追踪）
export LANGCHAIN_TRACING_V2="true"
export LANGCHAIN_API_KEY="ls-..."
export LANGCHAIN_PROJECT="my-project"

# AWS
export AWS_ACCESS_KEY_ID="..."
export AWS_SECRET_ACCESS_KEY="..."
export AWS_REGION="us-east-1"
```

## 参考

- [LangChain 官方文档](https://python.langchain.com/)
- [LangGraph 文档](https://langchain-ai.github.io/langgraph/)
- [LangSmith 平台](https://smith.langchain.com/)
- [API 参考](https://api.python.langchain.com/)
- [LangChain 生态 llms.txt](https://docs.langchain.com/llms.txt)

## LangChain Agent

Building AI agents with LangChain, supporting tools, skills, and MCP.

### Basic Agent

```python
from langchain.agents import AgentExecutor, create_openai_functions_agent
from langchain_openai import ChatOpenAI
from langchain import hub

# Initialize LLM
llm = ChatOpenAI(model="gpt-4", temperature=0)

# Get prompt from hub
prompt = hub.pull("hwchase17/openai-functions-agent")

# Create agent
agent = create_openai_functions_agent(llm, tools, prompt)

# Create executor
agent_executor = AgentExecutor(
    agent=agent,
    tools=tools,
    verbose=True,
    max_iterations=10
)

# Run
result = agent_executor.invoke({"input": "What's the weather in Tokyo?"})
print(result["output"])
```

### Tools Integration

```python
from langchain.tools import tool
from langchain.agents import AgentExecutor, create_openai_functions_agent

@tool
def calculate(expression: str) -> str:
    """Evaluate a mathematical expression."""
    try:
        return str(eval(expression))
    except Exception as e:
        return f"Error: {e}"

@tool
def get_weather(location: str, unit: str = "celsius") -> str:
    """Get weather for a location.
    
    Args:
        location: City name
        unit: celsius or fahrenheit
    """
    return f"Weather in {location}: 22C"

@tool
def search_web(query: str) -> str:
    """Search the web for information."""
    return "Search results..."

tools = [calculate, get_weather, search_web]

# Build agent with tools
agent = create_openai_functions_agent(llm, tools, prompt)
executor = AgentExecutor(agent=agent, tools=tools, verbose=True)
```

### Custom Tools with Structured Output

```python
from langchain_core.tools import tool
from pydantic import BaseModel, Field

class WeatherInput(BaseModel):
    location: str = Field(description="City name")
    unit: str = Field(description="Temperature unit", enum=["celsius", "fahrenheit"])

@tool(args_schema=WeatherInput)
def get_weather(location: str, unit: str = "celsius") -> str:
    """Get weather for a location."""
    return f"{location}: 22 degrees"
```

### Skill Integration

```python
from langchain.tools import tool
from langchain.agents import AgentExecutor, create_openai_functions_agent

# Define skills as tools
@tool
def analyze_code(code: str) -> str:
    """Analyze code for issues and improvements.
    
    Args:
        code: Source code to analyze
    """
    issues = []
    if "eval(" in code:
        issues.append("Use of eval() is dangerous")
    return f"Found {len(issues)} issues: {issues}" if issues else "No issues found"

@tool
def write_test(code: str, framework: str = "pytest") -> str:
    """Generate unit tests for code."""
    return f"# Tests for {framework}"

@tool
def refactor_code(code: str, style: str = "pep8") -> str:
    """Refactor code to follow best practices."""
    return "# Refactored code"

skills = [analyze_code, write_test, refactor_code]

# Use skills in agent
agent = create_openai_functions_agent(llm, skills, prompt)
executor = AgentExecutor(agent=agent, tools=skills)
```

### MCP Integration

```bash
pip install langchain-mcp
```

```python
from langchain_mcp import MCPTool

# Connect to MCP server
mcp_tools = await MCPTool.from_server(
    server_url="http://localhost:8000",
    server_name="my_mcp_server"
)

# Connect to multiple servers
mcp_tools = await MCPTool.from_servers([
    {"url": "http://localhost:8000", "name": "server1"},
    {"url": "http://localhost:8001", "name": "server2"},
])

# Combine with regular tools
all_tools = [*mcp_tools, *custom_tools]

agent = create_openai_functions_agent(llm, all_tools, prompt)
```

### MCP Server Example

```python
from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import Tool, TextContent
import asyncio

app = Server("my-tools")

@app.list_tools()
async def list_tools() -> list[Tool]:
    return [
        Tool(
            name="file_read",
            description="Read file contents",
            inputSchema={
                "type": "object",
                "properties": {"path": {"type": "string"}},
                "required": ["path"]
            }
        ),
        Tool(
            name="run_command",
            description="Run shell command",
            inputSchema={
                "type": "object",
                "properties": {"command": {"type": "string"}},
                "required": ["command"]
            }
        )
    ]

@app.call_tool()
async def call_tool(name: str, arguments: dict) -> list[TextContent]:
    if name == "file_read":
        with open(arguments["path"]) as f:
            return [TextContent(type="text", text=f.read())]
    elif name == "run_command":
        proc = await asyncio.create_subprocess_shell(
            arguments["command"],
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, _ = await proc.communicate()
        return [TextContent(type="text", text=stdout.decode())]
    return [TextContent(type="text", text="Unknown tool")]

async def main():
    async with stdio_server() as streams:
        await app.run(streams[0], app.create_initialization_options())

asyncio.run(main())
```

### LCEL Agent (LangGraph)

```python
from langgraph.graph import StateGraph, END
from langgraph.prebuilt import ToolExecutor, ToolNode

# Define tool node
tool_node = ToolNode(tools)

# Build graph
workflow = StateGraph(AgentState)

workflow.add_node("agent", call_model)
workflow.add_node("tools", tool_node)

workflow.set_entry_point("agent")
workflow.add_conditional_edges(
    "agent",
    should_continue,
    {"continue": "tools", "end": END}
)
workflow.add_edge("tools", "agent")

agent = workflow.compile()
```

### Combine Tools, Skills, MCP

```python
from langchain.agents import AgentExecutor, create_openai_functions_agent

# 1. Regular tools
@tool
def calculator(expr: str) -> str:
    """Calculate math expression."""
    return str(eval(expr))

# 2. Skills (as tools)
@tool
def code_reviewer(code: str) -> str:
    """Review code for issues."""
    return "OK" if len(code) < 500 else "File too large"

# Combine all
all_tools = [calculator, code_reviewer]  # + mcp_tools

# Build agent
prompt = hub.pull("hwchase17/openai-functions-agent")
agent = create_openai_functions_agent(llm, all_tools, prompt)

executor = AgentExecutor(
    agent=agent,
    tools=all_tools,
    max_iterations=15,
    verbose=True,
    handle_parsing_errors="Error. Please try again."
)

# Run
result = executor.invoke({
    "input": "Calculate 2+2 and review: def foo(): pass"
})
```

### Error Handling

```python
executor = AgentExecutor(
    agent=agent,
    tools=tools,
    max_iterations=10,
    handle_parsing_errors="""An error occurred. 
    Please check your tool calls and try again.
    Error: {error}"""
)
```

### Streaming

```python
for event in agent_executor.stream({"input": "What's 2+2?"}):
    if "agent" in event:
        print(f"Agent: {event['agent']['messages'][0].content}")
    if "tools" in event:
        print(f"Tool: {event['tools']['messages']}")
```

### Memory with Agent

```python
from langchain.memory import ConversationBufferMemory
from langchain.agents import AgentExecutor, create_openai_functions_agent

memory = ConversationBufferMemory(
    memory_key="chat_history",
    return_messages=True
)

agent = create_openai_functions_agent(llm, tools, prompt, memory=memory)
executor = AgentExecutor(agent=agent, tools=tools)

# Multi-turn
executor.invoke({"input": "My name is Alice"})
result = executor.invoke({"input": "What's my name?"})
```

## LangChain Memory

Memory 让 LLM 具备多轮对话的记忆能力，是对话系统的核心组件。

### Memory 类型对比

| 类型 | 原理 | Token 消耗 | 适合场景 |
|------|------|-----------|---------|
| **ConversationBufferMemory** | 全量存储所有历史 | 高 | 短对话（< 10 轮） |
| **ConversationBufferWindowMemory** | 只保留最近 N 轮 | 可控 | 日常聊天 |
| **ConversationSummaryMemory** | 用 LLM 压缩成摘要 | 中等 | 长对话 |
| **ConversationSummaryBufferMemory** | 摘要 + 最近 N 轮组合 | 中等 | 复杂长对话 |
| **VectorStoreRetrieverMemory** | 向量化存储，语义检索 | 低 | 跨会话持久记忆 |

### 快速开始

#### 1. ConversationBufferMemory（全量缓冲）

最基础的 Memory，保存所有对话历史。

```python
from langchain.memory import ConversationBufferMemory
from langchain.chains import ConversationChain
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4o", temperature=0)

memory = ConversationBufferMemory(
    return_messages=True,      # 返回 Message 对象
    memory_key="history"       # prompt 中的变量名
)

chain = ConversationChain(llm=llm, memory=memory, verbose=True)

# 多轮对话
chain.invoke({"input": "我叫小明，喜欢打篮球"})
chain.invoke({"input": "我刚才说了什么爱好？"})  # 能记住
```

#### 2. ConversationBufferWindowMemory（滑动窗口）

只保留最近 N 轮对话，控制上下文长度。

```python
from langchain.memory import ConversationBufferWindowMemory

memory = ConversationBufferWindowMemory(
    k=3,                    # 保留最近 3 轮
    return_messages=True
)

chain = ConversationChain(llm=llm, memory=memory)
```

#### 3. ConversationSummaryMemory（摘要压缩）

用 LLM 将历史对话压缩成摘要，适合长对话。

```python
from langchain.memory import ConversationSummaryMemory

memory = ConversationSummaryMemory(
    llm=llm,                # 需要 LLM 来做摘要
    return_messages=True
)

chain = ConversationChain(llm=llm, memory=memory)
```

**工作原理：**
- 每次新对话加入后，Memory 会调用 LLM 对历史进行摘要
- 摘要会不断累积更新
- 代价：每次对话多一次 LLM 调用

#### 4. ConversationSummaryBufferMemory（混合模式）

结合摘要和窗口：超过 token 阈值的部分做摘要，最近的保留原文。

```python
from langchain.memory import ConversationSummaryBufferMemory

memory = ConversationSummaryBufferMemory(
    llm=llm,
    max_token_limit=1000,   # 超过 1000 token 的部分做摘要
    return_messages=True
)
```

#### 5. VectorStoreRetrieverMemory（向量检索）

将对话向量化存储，按语义相关性检索，而非时间顺序。

```python
from langchain.memory import VectorStoreRetrieverMemory
from langchain_community.vectorstores import Chroma
from langchain_openai import OpenAIEmbeddings

# 创建向量存储
vectorstore = Chroma(embedding_function=OpenAIEmbeddings())
retriever = vectorstore.as_retriever(search_kwargs={"k": 3})

memory = VectorStoreRetrieverMemory(
    retriever=retriever,
    memory_key="history"
)

# 保存对话（自动向量化）
memory.save_context(
    {"input": "Python 的装饰器是什么？"},
    {"output": "装饰器是一个函数..."}
)
memory.save_context(
    {"input": "Django 怎么部署？"},
    {"output": "使用 gunicorn + nginx..."}
)

# 语义检索：问 Python web 相关，会召回 Django 部署那段
vars = memory.load_memory_variables({"input": "Python web 部署"})
```

**适用场景：** 用户偏好记忆、跨会话知识、FAQ 系统。

### 结合 LCEL 使用（推荐方式）

LangChain 官方推荐使用 LCEL 手动组装 Memory，而非 `ConversationChain`：

```python
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.runnables import RunnablePassthrough
from langchain_openai import ChatOpenAI
from langchain.memory import ConversationBufferMemory

llm = ChatOpenAI(model="gpt-4o")
memory = ConversationBufferMemory(return_messages=True, memory_key="chat_history")

# 提示词中预留历史消息位置
prompt = ChatPromptTemplate.from_messages([
    ("system", "你是一个助手"),
    MessagesPlaceholder(variable_name="chat_history"),  # 注入历史
    ("human", "{input}"),
])

# 手动组装链
def load_history(_):
    return memory.load_memory_variables({})["chat_history"]

chain = (
    RunnablePassthrough.assign(chat_history=load_history)
    | prompt
    | llm
)

# 使用
response = chain.invoke({"input": "你好"})

# 手动保存到 Memory
memory.save_context(
    {"input": "你好"},
    {"output": str(response.content)}
)
```

### Memory 持久化

默认 Memory 存在内存中，程序重启后丢失。需要持久化到文件系统或数据库。

#### 文件持久化

```python
import json
from langchain.memory import ConversationBufferMemory

MEMORY_FILE = "memory.json"

def save_memory(memory):
    with open(MEMORY_FILE, "w") as f:
        json.dump(memory.chat_memory.messages, f, default=str)

def load_memory():
    memory = ConversationBufferMemory(return_messages=True)
    try:
        with open(MEMORY_FILE, "r") as f:
            # 从 JSON 恢复 Message 对象
            pass
    except FileNotFoundError:
        pass
    return memory
```

#### Redis 持久化

```python
from langchain.memory import ConversationBufferMemory
from langchain.memory.chat_message_histories import RedisChatMessageHistory

message_history = RedisChatMessageHistory(
    session_id="user_123",
    url="redis://localhost:6379/0"
)

memory = ConversationBufferMemory(
    chat_memory=message_history,
    return_messages=True
)
```

#### 数据库持久化（SQLite）

```python
from langchain.memory.chat_message_histories import SQLChatMessageHistory

message_history = SQLChatMessageHistory(
    session_id="user_123",
    connection="sqlite:///memory.db"
)

memory = ConversationBufferMemory(
    chat_memory=message_history,
    return_messages=True
)
```

### 选型决策

```
对话轮数少（< 10）？
├─ YES → ConversationBufferMemory
│
└─ NO → 需要记住很久以前的内容？
         ├─ YES → VectorStoreRetrieverMemory（语义检索）
         │
         └─ NO → 控制 Token 成本？
                  ├─ YES → BufferWindowMemory(k=5)
                  │
                  └─ NO → 对话非常长？
                           ├─ YES → SummaryBufferMemory
                           │
                           └─ NO → SummaryMemory
```

### 最佳实践

1. **控制上下文长度** — 全量缓冲容易超出模型上下文窗口，优先使用 Window 或 Summary 模式
2. **Memory 按用户隔离** — 使用 `session_id` 区分不同用户的对话历史
3. **VectorStore 适合长期记忆** — 用户偏好、历史知识等不常变化但需要回忆的信息
4. **LCEL 优于 ConversationChain** — 官方推荐用 Runnable 手动组装，灵活性更高
5. **注意保存时机** — 每次对话后调用 `memory.save_context()`，或在 LCEL 中自动处理
