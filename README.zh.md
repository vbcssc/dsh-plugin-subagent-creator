---
description: "一个独立的 dsh Web 插件：在右侧边栏选预设、写任务，直接创建子代理。"
kind: "package-reference"
---

# dsh-plugin-subagent-creator

[English](README.md) | 中文

## 概述

选一个预设，写下任务，按一个按钮。插件在右侧边栏起始页加了一个**子代理创建**页面，和文件、终端、浏览器放在一起；在会话标题栏里，预设模式标签的右边也加了一个入口按钮。页面拼出和手打完全一样的 `/agent` 命令，发给 Host，然后把 Host 的回答原样显示出来；表单下面是本会话已有的子代理列表，点箭头就能在旁边的窗格里打开它。

这是一个独立插件：它只用已发布的客户端扩展点，自带构建产物，像其他第三方插件一样装进某个 profile，harness 仓库本身不需要任何改动。

## 目录

- [安装](#install)
- [加了什么](#what-it-adds)
- [怎么创建一个](#creating-one)
- [`/agent` 命令](#the-agent-command)
- [为什么用命令而不是 Remote 调用](#why-a-command-and-not-a-remote-call)
- [配置](#configuration)
- [开发](#working-on-the-plugin)
- [已知限制](#known-limitations)

-----

<a id="install"></a>
## 安装

- **在 Web 界面里**——打开**插件**，选**安装第三方插件**，填这个目录的绝对路径。
- **在命令行里**——`pnpm dsh plugin --profile web add /绝对路径/dsh-plugin-subagent-creator`，然后重启服务。

包里声明了一个 bundle patch（`cordis.patch.yml`），只有一行 `subagent-creator`，名字就是包名。这一行负责加载 Host 半边，也就是注册命令的那部分；随后 client-modules 会按 `package.json` 里的 `dsh.client` 去取 `lib/client.js` 发给浏览器。

<a id="what-it-adds"></a>
## 加了什么

- **页面类型**——`ctx.sidebarRightTabs.register(...)`，kind 是 `subagent-creator`，id 是 `dsh-plugin-subagent-creator`。分级保持默认的 `extension`。
- **引导卡片**——一张，order 50，所以起始页排在文件（10）、终端（20）、浏览器（30）、提示词收藏（40）之后。
- **页面本体**——挂在这个 id 下的 `sidebar.right.pane.tab` 座位。
- **标题栏入口**——`conversation.session.header.actions` 的 order 0：预设标签（−10）右边，子代理目录（10）和后台任务（20）左边。
- **`/agent` 命令**——由同一个包的 Host 半边注册。
- **八套词典**——zh、en、ja、es、fr、de、ru、pt。

<a id="creating-one"></a>
## 怎么创建一个

页面三个字段、一个开关、一个按钮：

- **预设**——Host 提供的全部预设，外加「与当前会话相同」，表示子代理进入你现在的组合。Host 报告为损坏的预设会列出来但选不了。
- **名称**——子代理在列表里显示的名字。留空则取任务首行，超过 60 字截断。
- **任务**——写给子代理的说明，多少行都行。
- **继承本会话上下文**——勾上后子代理从本会话已完成的对话处接着做，而不是从零开始。继承会话也就继承了它的组合，所以此时预设下拉被禁用；要另选预设就取消勾选。

按**启动子代理**，就相当于在页面所属的会话里发出 `/agent`。成功会清空任务并刷新列表；被拒绝则保留原文，方便改。

表单下面的**本会话的子代理**列出该会话直接子代理的目录信息：名字、生命周期模式、是否在运行。点箭头会在页面旁边的窗格里打开那个子代理的对话。没有自己对话的条目（`external`）只显示模式，不提供箭头。

每行还有一个归档按钮，用的是 dsh 自己的会话归档（`ctx.workspaces.archiveSession`），不是页面私有的隐藏标记：归档的子代理在这里和 Workspace 列表里是同一件事。归档后该行默认从列表消失，列表头会出现**显示已归档**开关，勾上才看得到（灰化、不能打开，带「取消归档」）。归档一个还在运行的子代理会被 Host 拒绝并提示先停掉它——页面不会替你中断它。

<a id="the-agent-command"></a>
## `/agent` 命令

```text
/agent
--preset reviewer
--label 审阅这次改动
把这一个提交的 diff 读一遍，说明改了什么。
```

先选项、后任务，`--` 标出选项在哪结束。两种写法都行：

- **一个选项一行**，任务从选项之后的那一行开始。任务有多行时用这个。
- **写在一行里**，用 `--` 把最后一个选项和任务分开：`/agent --label 审阅这次改动 -- 把这一个提交的 diff 读一遍。`

一行最多一个选项。名称里可以有空格、不用引号；同一行再写一个选项会被拒绝，并提示你把它单独放一行——而不是把那串字符悄悄算进前一个选项的值里。因此首行以 `--` 开头的任务仍然是任务。

三个选项都可以不给：不给 `--preset` 就并入父会话当前的组合，不给 `--label` 就从任务首行取，不给 `--inherit-context` 就从零开始。

`--inherit-context` 是个开关，不带值：

```text
/agent
--inherit-context
接着刚才的排查往下走。
```

它会选一个能把本会话已完成的对话作为初始上下文的后端（随包的 `fork`）。继承会话同时也就继承了它的组合，所以 `--inherit-context` 和 `--preset` 不能一起给——Host 会明确拒绝并说明原因，而不是悄悄丢掉其中一个。

命令用 `recordInput: false` 注册：子代理的描述符已经记录了要做什么，任务原文不必在这个会话的日志里再存一遍。

<a id="why-a-command-and-not-a-remote-call"></a>
## 为什么用命令而不是 Remote 调用

创建子代理是 Host 的接缝，而生成的 subagent Remote 表面只暴露 `prompt` 和 `interruptByParent`，没有 create。创建要求拿到确切的、活着的父 Agent（否则 `UNAUTHORIZED`），那只有 Host 有。注册命令是官方留的过桥方式：页面和输入框走同一个 handler，子代理的启动路径只有一条。

换成为此新增一个 `subagents/create` Remote 端点，意味着要在 Host 上新增 `TypertRemoteService` 方法并重新生成 Remote 源码——那只有 harness 仓库本身能做。

<a id="configuration"></a>
## 配置

```yaml
- id: subagent-creator
  name: dsh-plugin-subagent-creator
  config:
    provider: spawn
```

| 键 | 含义 |
| --- | --- |
| `provider` | 这个部署统一使用的后端（已注册的 subagent provider 名）。不填时按每次创建的需要挑：普通子代理优先后端 `spawn`，勾了「继承本会话上下文」的优先 `fork`，前者都不可用时取第一个满足该次需求的 provider。 |

被创建的子代理需要一个既能满足这次请求、之后又还能继续（`prepareContinuable`）的后端：

- **不继承上下文**时，后端还要接受它自己的预设（`capabilities.agentPreset`）。随包的 `spawn` 满足。
- **继承上下文**时，后端要能把本会话已完成的对话作为初始上下文（`inheritsParentContext`）；这样的后端不能再套预设。随包的 `fork` 满足。

配置的名字没注册、或者做不到这一次请求要求的那一条，都会直接拒绝并列出已注册的名字——插件不会悄悄换个后端启动。

子代理以 `delivery: 'parent'` 启动，所以它的完成通知会回到发起它的那个会话。

<a id="working-on-the-plugin"></a>
## 开发

```sh
pnpm install
pnpm test     # vitest，node + jsdom
pnpm build    # lib/index.js、lib/client.js
pnpm check    # 用桩模块表求值 lib/client.js
```

类型检查按编译面拆开，和 harness 自己的做法一致：`tsconfig.host.json` 按 Node 检查 Host 半边，`tsconfig.client.json` 按 DOM 检查浏览器半边。`tsconfig.json` 只是引用两者的解决方案文件——各个框架包都声明了自己的 `Context.sessions`，合成一个程序会把那个冲突报在 harness 里而不是这个插件里。

目录结构与产品自带的客户端插件一致：

| 路径 | 内容 |
| --- | --- |
| `src/index.ts` | Host 半边：注册 `/agent` |
| `src/agent-line.ts` | 命令行语法 |
| `src/provider.ts` | 选择后端 |
| `src/start.ts` | 一次激活，以及拒绝怎么写 |
| `src/client/index.ts` | 客户端注册 |
| `src/client/SubagentCreatorBody.tsx` | 页面 |
| `src/client/SubagentCreatorAction.tsx` | 标题栏入口 |
| `src/client/line.ts` | 页面发出的那一行 |
| `src/client/presets.ts` | 共用预设列表 |
| `src/client/dispatch.ts` | 读取一次 Remote 回答 |
| `src/client/chat-address.ts` | 子代理对话的地址 |

<a id="known-limitations"></a>
## 已知限制

- **只有单向。** 页面负责创建子代理、打开它们的对话、归档它们；它不给可继续的子代理发后续消息、不打断——目录是 Host 的投影，其余的事由产品自带的目录界面负责。
- **后端的名字由部署决定，但每次创建会按需求挑。** 配置的 `provider` 一旦给出，这个部署的 `/agent` 都用它；不给时，普通子代理优先 `spawn`，勾了「继承本会话上下文」（或写了 `--inherit-context`）则优先 `fork`。挑不到能同时满足「继承」「可继续」的后端时会拒绝，并说明缺的是哪一条。
- **继承上下文与自选预设二选一。** 这是产品服务的约束，不是插件的取舍：随包能继承父会话的后端（`fork`）不支持独立预设，服务层也会拒绝这样的组合。
- **任务对模型可见，对日志不可见。** 因为 `recordInput` 是 false，这个会话的日志里只有子代理的描述符、没有任务原文；要看原文请去子代理自己的会话。
