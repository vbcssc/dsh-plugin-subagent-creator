---
description: "A standalone dsh Web plugin: create a subagent from the right Sidebar, with its own preset and task."
kind: "package-reference"
---

# dsh-plugin-subagent-creator

English | [中文](README.zh.md)

## Summary

Choose a preset, write the task, press one button. The plugin adds a **Subagent creator** page to the right Sidebar's start page, beside Files, Terminal, and Browser, plus a button in the conversation header immediately right of the preset label. The page composes the same `/agent` line a person could type into the composer, dispatches it, and reports whatever the Host answered; below the form it lists the children this Session already has and opens any one of them beside the page.

This is a standalone plugin. It registers through the published client extension points, ships its own build, and installs into a profile like any other third-party bundle; nothing in the harness repository changes.

## Table of Contents

- [Install](#install)
- [What it adds](#what-it-adds)
- [Creating one](#creating-one)
- [The `/agent` command](#the-agent-command)
- [Why a command and not a Remote call](#why-a-command-and-not-a-remote-call)
- [Configuration](#configuration)
- [Working on the plugin](#working-on-the-plugin)
- [Known limitations](#known-limitations)

-----

<a id="install"></a>
## Install

- **From the Web UI** — open **Plugins**, choose **Install a third-party plugin**, and give the absolute path of this directory.
- **From the CLI** — `pnpm dsh plugin --profile web add /absolute/path/to/dsh-plugin-subagent-creator`, then restart the server.

The package declares one bundle patch (`cordis.patch.yml`) with a single row, `subagent-creator`, named by the package itself. That row loads the Host half, which is what registers the command; client-modules then follows `dsh.client` in `package.json` and serves `lib/client.js` to the browser.

<a id="what-it-adds"></a>
## What it adds

- **The tab type** — `ctx.sidebarRightTabs.register(...)` with kind `subagent-creator` and id `dsh-plugin-subagent-creator`. The band stays at its default, `extension`.
- **The guide card** — one entry at order 50, so the start page shows it after Files (10), Terminal (20), Browser (30), and Prompt favorites (40).
- **The page body** — the keyed `sidebar.right.pane.tab` seat under that id.
- **The header entry** — `conversation.session.header.actions` at order 0: right of the preset label (−10), left of the subagent catalog (10) and background tasks (20).
- **The `/agent` command** — registered on the Host by the same package.
- **Eight dictionaries** — zh, en, ja, es, fr, de, ru, pt.

<a id="creating-one"></a>
## Creating one

The page has three fields, one switch, and one button:

- **Preset** — every preset the deployment offers, plus *Same as this session*, which starts the child inside the composition you are already in. A preset the Host reports as broken is listed but cannot be chosen.
- **Name** — the label the child appears under. Blank takes the task's first line, clipped to 60 characters.
- **Task** — the instruction. As many lines as you need.
- **Inherit this conversation** — the child continues from this Session's completed turns instead of starting fresh. Inheriting the conversation also inherits its composition, so the preset select is disabled while it is on; turn it off to pick a preset.

Pressing **Start subagent** dispatches `/agent` in the Session the page belongs to. Success clears the task and re-reads the child list; a refusal keeps the text so you can fix it.

Below the form, **Subagents in this session** lists every direct child the Session's catalog reports, with its label, lifecycle mode, and whether it is running. The arrow opens that child's Conversation in a pane beside the page. An entry with no Conversation of its own (`external`) states its mode and offers no arrow.

Each row also carries an archive button, and it uses dsh's own Session archive (`ctx.workspaces.archiveSession`) rather than a page-local hide flag: archiving here and archiving in the Workspace list are the same act. An archived child leaves the list, and the header grows a **Show archived** switch that brings it back — struck through, unopenable, with an Unarchive action. Archiving a child that is still running is refused by the Host, and the page says to stop it first; it never interrupts a child for you.

<a id="the-agent-command"></a>
## The `/agent` command

```text
/agent
--preset reviewer
--label Review the diff
Read the diff of the last commit and report what changed.
```

Options come first, then the task, and `--` marks where the options end. Two forms work:

- **One option per line**, with the task starting on the line after the options. Best for a multi-line task.
- **One line**, with `--` separating the last option from the task: `/agent --label Review the diff -- Read the last commit's diff.`

There is at most one option per line. A label may contain spaces and needs no quoting; a second flag on the same line is refused with a pointer to put it on its own line, rather than being read as part of the first option's value. A task whose first line starts with `--` therefore stays a task.

Both options are optional: without `--preset` the child joins the parent's current composition; without `--label` the label is derived from the task's first line.

`--inherit-context` is a switch with no value. It picks a backend that seeds the child with this conversation's completed turns (the stock `fork`):

```text
/agent
--inherit-context
Continue the investigation from here.
```

Inheriting the conversation also inherits its composition, so `--inherit-context` and `--preset` are refused together, with the reason stated, rather than one being silently dropped.

The command is registered with `recordInput: false`: the child's descriptor already records what was asked for, so the task text is not written into this Session's log a second time.

<a id="why-a-command-and-not-a-remote-call"></a>
## Why a command and not a Remote call

Creating a subagent is a Host seam, and the generated subagent Remote surface deliberately exposes only `prompt` and `interruptByParent` — no create. Creation requires the exact live parent Agent (`UNAUTHORIZED` otherwise), which only the Host holds. A registered command is the sanctioned crossing: the page and the composer reach the same handler, and the child is started by the same code path either way.

Adding a `subagents/create` Remote endpoint instead would mean a new Host `TypertRemoteService` method plus regenerated Remote sources, which only the harness repository can do.

<a id="configuration"></a>
## Configuration

```yaml
- id: subagent-creator
  name: dsh-plugin-subagent-creator
  config:
    provider: spawn
```

| Key | Meaning |
| --- | --- |
| `provider` | The backend this deployment uses for every start, named by its registered provider. Omitted, each start picks by need: a fresh child prefers `spawn`, an inheriting one prefers `fork`, and the first provider satisfying that request is the fallback. |

A created child needs a backend that satisfies this request and can be continued afterwards (`prepareContinuable`):

- **Fresh context** additionally needs an independent preset (`capabilities.agentPreset`). The stock `spawn` satisfies it.
- **Inherited context** needs the backend to seed the child with this conversation's completed turns (`inheritsParentContext`). Such a backend cannot also compose an independent preset. The stock `fork` satisfies it.

A configured name that is not registered, or that cannot do what this start asked for, is refused with the registered names listed — the plugin never quietly starts a child somewhere else.

Children are started with `delivery: 'parent'`, so the child's completion reaches the Session that asked for it.

<a id="working-on-the-plugin"></a>
## Working on the plugin

```sh
pnpm install
pnpm test     # vitest, node + jsdom
pnpm build    # lib/index.js, lib/client.js
pnpm check    # evaluates lib/client.js against a stub module table
```

Typechecking is split by face, as the harness does: `tsconfig.host.json` compiles the Host half against Node, `tsconfig.client.json` compiles the browser half against the DOM. `tsconfig.json` is a solution file referencing both, because each framework package declares its own `Context.sessions` and one program would report that conflict inside the harness rather than inside this plugin.

The layout mirrors the product's own client plugins:

| Path | What lives there |
| --- | --- |
| `src/index.ts` | Host half: the `/agent` registration |
| `src/agent-line.ts` | The line grammar |
| `src/provider.ts` | Choosing the backend |
| `src/start.ts` | One activation, and how a refusal reads |
| `src/client/index.ts` | Client registrations |
| `src/client/SubagentCreatorBody.tsx` | The page |
| `src/client/SubagentCreatorAction.tsx` | The header entry |
| `src/client/line.ts` | The line the page dispatches |
| `src/client/presets.ts` | The shared preset roster |
| `src/client/dispatch.ts` | Reading one Remote answer |
| `src/client/chat-address.ts` | A child's Conversation address |

<a id="known-limitations"></a>
## Known limitations

- **One direction only.** The page creates children, opens their Conversations, and archives them. It does not send follow-up messages to a continuable child or interrupt one — the catalog is the Host's projection, so the product's own catalog does the rest.
- **The deployment names a provider, and each start picks by need.** A configured `provider` handles every `/agent` start. Without one, a fresh child prefers `spawn` and an inheriting child (the switch or `--inherit-context`) prefers `fork`; a deployment with no backend that satisfies the request is refused, naming which half is missing.
- **Inherited context and an independent preset are mutually exclusive.** This is the service's constraint, not the plugin's preference: the stock backend that seeds a child with its parent's history (`fork`) does not compose with a preset, and the service rejects that combination.
- **The task is model-visible, not log-visible.** Because `recordInput` is false, this Session's log records the child's descriptor but not the text of the task; read that from the child's own Session.
