# 多站每日签到助手（Microsoft Edge）

Edge 多站签到与统计助手用于管理多个 AI 服务站点的每日任务、查看签到与余额摘要，并按需导出脱敏统计。稳定适配站点包括 Agent Router、apikey.casa、ChatflowsAI、星驰 API、FreeGG、OmniAI、轻享站、AI福利站和 OpenMinds。1.23.0 增加 JarvisAI.to 实验性适配：状态与领取接口映射依据公开资料实现，尚未完成真实账户验收。

## 安装与使用

1. 下载并解压发布包，在 Edge 地址栏打开 `edge://extensions/`，开启“开发者模式”，选择“加载已解压的扩展程序”，并选中包含 `manifest.json` 的文件夹。
2. 在扩展弹窗中按站点分别启用或停用每日任务，并为每个站点设置执行时间。定时任务依赖 Edge 保持运行；电脑休眠或浏览器关闭期间不会执行。首次登录、验证码或站点安全验证由用户在对应网站完成。
3. 各站独立开关控制定时任务；顶部“立即执行”会按下述优先顺序运行待处理站点及账号。优先队列按星驰 API → AI福利站 → OmniAI → apikey.casa → ChatflowsAI → FreeGG → 轻享站 → OpenMinds → Agent Router 依次处理；单站账号按添加顺序处理。定时队列尊重各站开关，手动“立即执行”和单账号操作属于显式用户动作，仍可运行已关闭定时的站点；所有入口都会跳过当日已完成项目。JarvisAI 必须先在 JarvisAI 网站登录，并保持该站已登录页面为当前 Edge 前台活动标签，再通过独立渠道开关主动启用定时签到；前台标签要求适用于手动和定时触发。其状态/领取接口响应尚未完成真实账户验证，实验结果请在 JarvisAI 网站核对。
4. 对支持多账号的站点，可在对应网站登录后从扩展中添加账号；账号和任务记录按站点独立管理。FreeGG 的操作以余额刷新为主，不应将余额查询视为签到成功或奖励到账。

## 公益站点注册入口

| 站点 | 注册地址 |
| --- | --- |
| Agent Router | [注册](https://agentrouter.org/register?aff=dKdY) |
| apikey.casa | [注册](https://apikey.casa/register) |
| ChatflowsAI | [注册](https://ai.chatflowsai.com/register?aff=AFNDP6AEE48C) |
| 星驰 API | [注册](https://xingchiapi.com/register?aff=MVJ2B54JYLTS) |
| FreeGG | [注册](https://freegg.app/sign-up?aff=Jaxw) |
| OmniAI | [注册](https://sub.omniai.cc/register?aff=BXJQR745HZGE) |
| 轻享站 | [注册](https://gogo.aiqingxiang.xyz/register) |
| AI福利站 | [注册](https://apifuli.com/register) |
| OpenMinds | [注册](https://openminds.one/register?aff=2BVEMH5EERND) |
| JarvisAI.to（实验性适配） | [注册](https://jarvisai.to/register) |

注册页面、资格要求与站点活动以各网站当前显示为准。

## 主题、统计与导出

- 弹窗支持浅色、深色和跟随系统主题，偏好保存在本机。
- 弹窗提供统计摘要和“打开完整统计”入口。统计页在 Edge 新标签页中查看余额、最近奖励、签到记录及只读定时设置，并支持站点/账号搜索和余额单位筛选。统计页仅读取本机扩展数据，不触发签到或余额刷新。
- 可从弹窗导出脱敏 JSON，供个人备份或互操作使用；导出不自动同步到其他应用。统计页和导出会隐藏账号标识等信息。

## JarvisAI 实验性适配

JarvisAI.to 适配作为 1.23.0 实验功能提供，需要单独启用。请先在 JarvisAI 网站登录，再在扩展的渠道设置中启用 JarvisAI。签到状态与领取接口按公开页面/资料中的路径映射，响应字段与真实账户执行结果尚未实测；首次使用后请到 JarvisAI 页面核对状态与奖励。自动化测试使用模拟响应，不代表真实站点验收。

## 隐私与权限

扩展需要访问所支持站点，以便执行用户开启的任务；并使用浏览器闹钟、存储和通知能力处理定时设置、任务状态及结果提示。账号信息、设置、余额与签到记录保存在当前浏览器的扩展本地存储，不会自动上传到 GitHub 或第三方服务。请勿分享包含账户信息的浏览器配置、未脱敏日志或截图。

## 测试与打包

需要 Node.js 20 或更高版本。项目不依赖 npm 安装包。运行自动化回归测试：

```powershell
node --test tests/*.test.js
```

测试使用模拟会话，不会为真实账户提交签到；测试通过不等于本机或真实账户实测通过，也不能替代真实账户验收。需要验收时，请由账户持有人在 Edge 中逐项确认站点状态与结果。

在项目目录运行 `npm run package`，可在 `dist` 生成 `edge-checkin-assistant-1.23.0.zip`（实际文件名会随版本号更新）和可加载扩展目录。解压发布包后，在 Edge 的扩展管理页使用“加载已解压的扩展程序”选择相应目录。打包过程不执行测试；测试与真实账户验收需分别进行。

## 项目

源码与问题反馈：[CorgiTu/edge-checkin-assistant](https://github.com/CorgiTu/edge-checkin-assistant)
