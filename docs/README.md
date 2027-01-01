# 项目文档

| 目录 | 内容与入口 |
| --- | --- |
| 规划 | [P3 实施方案 · 内容包、世界模拟与跨设备续玩](architecture/p3-roadmap.md) |
| [architecture](architecture/) | [聊天核心、斗破内容与内置玩法](architecture/feature-modules.md) · [第一阶段 · 状态与提交规则](architecture/game-services.md) · [第二阶段 · 独立回合引擎](architecture/turn-engine-plan.md) · [第三阶段 · 回合玩法模块](architecture/turn-modules.md) · [第四阶段 · 上下文与页面资源](architecture/feature-loading.md) · [第五阶段 · ES Modules 与类型检查](architecture/es-modules.md) · [第六阶段 · 世界观内容包](architecture/content-packs.md) |
| [chat](chat/) | [预设工作台](chat/preset-workbench.md)、[请求组装](chat/tavern-request-wiring.md)、[Gemini 接入](chat/gemini-native.md)、[模型路由](chat/model-route-check.md) |
| [world](world/) | [大地图](world/world-map.md)、[地区扩展](world/world-regions-expansion.md)、[人物移动](world/world-movement.md)、[地点互动](world/place-interactions.md) |
| [gameplay](gameplay/) | [创角](gameplay/character-creation-redesign.md)、[乌坦行旅与修炼](gameplay/wutan-progression.md)、[驻地](gameplay/residence.md)、[战斗](gameplay/battle-system.md)、[存档](gameplay/save-library.md) |
| [art](art/) | [标题](art/title-motion-art.md)、[人物立绘](art/beauty-art.md)、[驻地画景](art/residence-art.md)、[地区素材清单](art/world-regions-art-manifest.json) |
| [hosting](hosting/) | [山河灯火](hosting/presence.md)、[Discord 授权](hosting/discord-community-auth.md)、[服务配置示例](hosting/discord-server.env.example) |
| [verification](verification/) | [历史验收 · 可选玩法与原画保护](verification/feature-modules-2026-11-28.md)、[结构与状态一致性](verification/structure-integrity.md)、地图和创角验证记录 |
| [superpowers](superpowers/) | 历史设计规格与实施方案 |

运行、测试和部署方式见[项目首页](../README.md)。
