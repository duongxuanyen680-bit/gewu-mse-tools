# 格物（材科基教学网站）托管与交接说明

线上地址：https://mse-tools.pages.dev
托管平台：Cloudflare Pages，项目名 `mse-tools`，生产分支 `main`
本包源码版本：主线 5d6ccdd（2026-10-21 17:49 台北时间）

## 1. 环境
- Node.js 20 或更高（原环境为 20.19.2）。
- Node 20 只能用 wrangler 3（wrangler 4 需要 Node 22+）。用 Node 22+ 可以换成 `npx wrangler deploy` 系列的新版命令。

## 2. 安装与本地运行
```
npm ci                         # 按 package-lock.json 装依赖
npm run dev                    # 本地开发，浏览器打开终端里给出的地址
```

## 3. 上线前必须过的检查
```
npm run lint                   # 分层约束、未定义标识符、无用导入
npm test                       # 单元测试和架构约束（docs/architecture/ADR.md）
npm run audit                  # 三元相图全量审计，几分钟
npx playwright install chromium   # 第一次跑截图对照前装浏览器
npm run verify                 # 截图对照
```
本分支合并后要在本机补拍奥氏体转变新加的 4 张截图基准：`npm run verify -- --update --only ttt`（`--update` 只写缺失或超阈值的基准，已有的原样不动）。补拍前 `npm run verify` 会报这 4 项「缺少基准」，是预期的。回火色条由八段改成九段，但变化在比较阈值以下，原有 41 张基准不用重拍（已用改动前的代码拍基准、对当前代码跑过，41/41 通过）。

注意：截图对照要用的基准图片不在精简包里，跑 verify 前要向用户要完整版源码包。没有基准图片时，至少要保证 `npm test` 和 `npm run build` 都能通过。

## 4. 构建
```
npm run build                  # 输出到 dist/
```
`public/_headers` 会一起打进 dist：`/assets/*` 设成长期缓存。文件名带内容哈希，所以每次部署后用户拿到的都是新文件。

## 5. 部署
第一次在新电脑上部署要先登录：
```
npx wrangler@3 login           # 浏览器弹出 Cloudflare 授权，需要用户本人确认
```
或者不登录，改用环境变量：`CLOUDFLARE_API_TOKEN`（权限选 Cloudflare Pages: Edit），加上 `CLOUDFLARE_ACCOUNT_ID`。令牌由用户在 Cloudflare 后台创建，不要写进代码或日志。

部署命令（只上传构建好的 dist，不上传源码）：
```
WRANGLER_CACHE_DIR=/tmp/wrangler-cache npx wrangler@3 pages deploy dist \
  --project-name mse-tools --branch main --commit-dirty=true
```
- 用 `--branch main` 部署的是生产环境，会直接替换线上网站。
- 用 `--branch preview` 之类的其他分支名，会得到一个预览地址，线上不受影响。上线前可以先在预览地址上看一遍。

## 6. 上线后检查
1. 打开 https://mse-tools.pages.dev ，强制刷新一次（Ctrl+F5）。
2. 浏览器标签页的标题和网站小图标都是「格物」。
3. 逐个点开各个模块，亮色和暗色主题都看一遍；在手机宽度（375px）下看看铁碳相图。
4. 打开浏览器控制台，确认没有报错。

## 7. 回滚
Cloudflare 后台：Workers & Pages → mse-tools → Deployments，在旧的那次部署上选 Rollback。也可以把旧版本的提交重新构建、再部署一次。

## 8. 维护规矩（沿用至今的约定）
- 已有测试锁定的行为不能随便改；旧断言不改也不删。
- 不改 `src/core` 和三元相图的几何部分，除非任务本身就是改它们。
- 提交里不要出现 `.skip`、`.only`、`console.log`。
- 截图基准图片只能在确认过的合并之后统一重拍。
- 对外一律称为「材科基教学网站」，站名是「格物」。
- 课本相关的专业判断要有出处。课本原文不放进仓库。
- 项目约定见 `README.md`。
