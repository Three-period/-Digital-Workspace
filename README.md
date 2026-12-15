# 序集 · 需求工作台

单人使用的网页工作台。收集需求、确认关联、评估顺序、汇报进度。数据保存在当前浏览器。

- [产品说明](docs/PRD.md)
- [技术方案](docs/TECHNICAL_DESIGN.md)
- [GPT 协作与 Excel 格式](docs/AI_SPEC.md)
- [验收记录](docs/ACCEPTANCE.md)
- [业务与数据](docs/BUSINESS_RULES.md)
- [页面规范](docs/UI_SPEC.md)

## 使用

1. 打开需求池。手动新建，或从 GPT 导入。
2. 核对判断、评分与关联。建议先填写真实工时，再按周期容量排期。
3. 标记完成。运营看板进入汇报模式。
4. 每周及迁移前下载 JSON 备份。使用资产中心恢复。

## 本地开发

Node.js 24。依次运行 `npm ci`、`npm run dev`。运行 `npm test` 测试业务规则。
执行 `npm run build` 构建 dist。安装 Chromium 后运行 `npm run e2e`。也可指定 CHROMIUM_PATH。

## 发布

GitHub Pages 的发布源选 GitHub Actions。需仓库套餐及环境支持。工作流执行测试和构建，仅发布 dist。开发分支用于首版验收，后续转入 main 后可移除开发分支触发器。禁止提交真实需求、备份和密钥。
