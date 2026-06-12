# 启程智录

中国中考、高考家庭使用的升学规划 Demo。新界面采用 React、TypeScript、Vite、Tailwind CSS、Zustand、Recharts 与 Framer Motion。

## 数据保留方式

- 原 `data.js` 与 `imports/*.js` 全部继续加载，没有删除学校记录。
- 数据脚本将同一个 `DB` 对象暴露为 `window.__ADMISSIONS_DB__`。
- React 应用读取该对象，将全部学校用于搜索、筛选、推荐、对比和模拟志愿。
- `legacy-index.html` 保留改版前的静态界面。

## 运行

```bash
npm run check:data
npm run check:logic
npm run dev
```

桌面交付版可直接双击 `打开升学智选.command`。该入口使用内置 SPA 回退服务器，刷新 `/schools/:id` 等深层路由不会丢失页面。

生产构建：

```bash
npm run build
```

模拟概率、参考分、招生计划和建议仅供产品演示，正式使用前必须接入报考当年官方政策、计划、位次与录取数据。

全国省市区选择器使用 `china-area-data@5.0.1` 静态快照，并保留项目原有 34 个省级地区 ID。地区快照用于产品联动，不替代当年民政区划和教育招生文件。

## 业务架构

- `/onboarding`：新用户首次进入的三步规划引导，未完成档案不会直接进入复杂首页。
- `src/utils/profileCompletion.ts`：统一计算档案完成度、缺失项与推荐、模拟门槛。
- `src/utils/nextAction.ts`：根据档案、成绩、体育、位次、推荐和方案状态生成唯一下一步动作。
- `src/services/`：学生、成绩、体育、学校、推荐、模拟招录、方案、AI 与校标匹配 Mock API。
- `src/store/useAppStore.ts`：跨页面状态、通知、Toast、持久化和业务动作。
- `src/utils/routes.ts`：URL 路由和学校详情深层链接。
- `docs/INTERACTION_AUDIT.md`：逐页交互验收清单。

校标匹配原型不会在无法确认来源时乱配图片。正式上线可在 `logoResolverApi` 后接入后端代理、Bing Search API、SerpAPI 或自建检索服务，并由人工审核候选来源。
