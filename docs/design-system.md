# 圆桌 Design System

圆桌的产品界面是一张正在工作的纸：讨论内容是主角，编排状态是批注，朱砂只用于需要用户注意或采取行动的地方。

视觉基线：

- [桌面工作台](./design/roundtable-workbench-desktop.png)
- [移动工作台](./design/roundtable-workbench-mobile.png)

## 设计原则

1. **会谈优先**：时间线占据最大面积；配置、议程、席势和结案不能与正文争夺注意力。
2. **状态可读**：运行、等待、完成、中断都同时使用图标与文字，不只靠颜色。
3. **纸墨现代化**：以暖白、墨黑、朱砂和细分隔线形成气质，不使用拟物卷轴、渐变、玻璃、霓虹或装饰性卡片阵列。
4. **组件优先**：通用交互来自 shadcn/ui；AI 会谈、计划、队列、checkpoint、artifact 和工作流图来自 AI Elements。
5. **成果可带走**：结案不是弹窗里的长文本，而是独立 Artifact，可阅读、复制、导出和分享。

## 色彩

令牌统一定义在 `app/globals.css`，使用 OKLCH 以保持明度关系：

| 语义                   | 用途                             |
| ---------------------- | -------------------------------- |
| `background` / `paper` | 暖白主纸面                       |
| `surface` / `card`     | 输入区、浮层和需要边界的局部表面 |
| `foreground` / `ink`   | 主文字                           |
| `muted-foreground`     | 时间、模型、说明等次级信息       |
| `border`               | 栏间、消息间和控件边界           |
| `primary` / `cinnabar` | 当前步骤、主行动、直播状态       |
| `success`              | 已保存、已完成                   |
| `destructive`          | 中断、删除、危险操作             |

朱砂不用于大面积背景；除主按钮外，应以文字、细线和小图标出现。

## 字体

- UI chrome：系统无衬线栈（SF Pro / 苹方 / 微软雅黑回退），用于导航、表单、按钮、标签、状态和元数据。
- Editorial：系统中文宋体栈（宋体 SC / 华文宋体 / 思源宋体回退），用于议题、轮次标题、席上发言和结案正文。
- 默认页面字体为 UI chrome；正文组件显式使用 `font-serif`，避免整个应用都像文章页。
- 不依赖远程 Google Fonts，构建和首屏渲染不受字体网络请求影响。

## 尺度

- 间距：4px 基准，常用 8 / 12 / 16 / 24 / 32。
- 圆角：控件 8px，输入与局部表面 12px，大型 Artifact 16px。
- 导航高：64px；桌面左右栏分别约 280px / 330px。
- 控件：桌面最小 36px；移动端关键触点最小 44px。
- 阴影：只用于输入区、浮层和 Artifact；主要栏位使用分隔线，不包成悬浮卡片。

## 组件语法

### App shell

- 桌面：席位/议程左栏 + Conversation 主栏 + Inspector 右栏。
- 移动：`席间 / 论势 / 结案` 三视图；Inspector 内容进入 Sheet，不压缩正文。
- 主导航保持安静，只放全局去向与账户；会话级分享、结案放入工作台。

### Conversation

- 使用 AI Elements `Conversation`、`Message`、`MessageResponse`。
- 不使用聊天气泡；每条发言是带作者栏的编辑式记录。
- 每条记录必须有稳定作者层级；轮次分隔来自显式 round 数据，不能靠主持消息数量猜测。
- 工具与来源默认折叠，使用 `Sources` / `Reasoning` 或 `Task` 的 disclosure 结构。

### PromptInput

- 使用 AI Elements `PromptInput` 组合，不另造 textarea 容器。
- `await_user` 时允许提交或直接续轮；流式时同一按钮变为停止。
- 桌面固定在主栏底部；移动端固定在安全区之上。

### Inspector

- `议程`：AI Elements `Plan`、`Queue`、`Checkpoint`，呈现当前 durable turn、后续队列和恢复点。
- `席势`：AI Elements `Canvas` / `Node` / `Edge`，仅表达发言流向，不制造评分、置信度或伪指标。
- `结案`：AI Elements `Artifact`，显示结构化成果和导出操作。

## 动效与无障碍

- 只对流式光标、当前节点、视图切换和保存状态做短动效。
- 尊重 `prefers-reduced-motion`。
- 焦点环清晰；所有图标按钮有可见或屏幕阅读器标签。
- 颜色状态必须配合文字或图标；长文保持可选择、可复制和正确标题层级。

## 禁止项

- 默认 SaaS 蓝紫渐变、玻璃拟态、霓虹光、bento 仪表盘。
- 为填满页面而增加的 badge、指标、图表、卡片或说明文案。
- 用自制 SVG/Canvas 重做已有成熟组件库提供的通用交互。
- 把整张概念图当作界面图片；所有真实 UI 文本和控件必须是代码原生。
