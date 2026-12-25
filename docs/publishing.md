# 站点手动发布

开发与构建无需云端账号。不设置自动发布工作流，不上传本地配置。发布命令要求检出正确分支、远端提交一致、Git 工作区干净，并在上传前再次核验。发布需要独立授权。

| 分支 | 构建 | 手动演练 |
| --- | --- | --- |
| main | `npm run build:site` | `npm run deploy:worker -- --dry-run` |
| preview | `npm run build:site:preview` | `npm run deploy:worker:preview -- --dry-run` |
| multiplayer-web | `npm run build:multiplayer` | `npm run deploy:multiplayer -- --dry-run` |

`--dry-run` 执行本地验证并跳过上传。`--verify-only` 会只读比较已配置的线上页面和资源。实际发布前先运行测试、提交、推送，用 `git ls-remote origin refs/heads/<branch>` 核对。取得发布授权后，去掉演练参数才能上传。失败时不要自动重试上传。

正式与预览站使用同一个自有 Worker，设置 `FMM_WORKER_NAME` 和 `FMM_SITE_ORIGIN`，后者为不带路径的完整 HTTPS 来源。默认预览来源为主站名前加 `preview.`，需要时可设置 `FMM_PREVIEW_ORIGIN`。联机站使用独立的 Worker 和配置，见该分支说明。所有配置从当前进程环境读取，不提交生产值。Wrangler 配置只在本地 `tmp/config` 生成，站点资源在 `tmp/workers`，两者互不包含。

正式构建强制禁用调试，预览强制启用调试并加上 noindex。站点校验覆盖页面、脚本、内嵌界面样式及五个资源包的长度与 SHA-256。发布后检查对应分支和提交标识，保留上一提交的完整资源清单与构建物。
