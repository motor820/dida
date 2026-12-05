# Dida Android 首版架构

Android 首版是连接 Dida 自建服务的独立安装包。手机从「今天」进入任务页，经由清单抽屉、快速添加和任务详情完成日常操作。首版包括收集箱、最近 7 天、自定义清单、任务与子任务编辑、日期、重复、优先级、离线和同步。搜索、日历、系统通知和小组件留待后续。

## 平台与数据

- Android 使用轻量 Kotlin Activity，WebView 仅从安装包载入 React/Vite 资源。复用现有 SDK、JDK、Gradle 和构建缓存。Mac 继续使用 Tauri，Web 继续使用浏览器入口。
- Android 用平台 SQLite 保存与 Mac 相同的同步快照格式。在同一次数据库写入中持久化任务变更和待上传队列。任务读写、重复规则和冲突处理共用现有 TypeScript。
- Android 原生层用 HTTPS 请求现有 API，会话令牌用 Android Keystore 生成的密钥加密后保存在应用私有存储。令牌留在原生层。安装包页面经绑定到本地来源的 WebMessagePort 调用有限的同步操作。WebView 阻止外部导航和远程资源。
- 启动和回前台时尝试同步，前台定时拉取，网络恢复时重试。根据本地日期刷新智能清单和相对日期。后台进程可以暂停，离线修改依靠持久化队列恢复。
- 测试 APK 使用独立应用 ID，通过 ADB reverse 连接本机隔离 API。正式包固定访问现有 HTTPS 服务。

## 实现与验收

1. 建立 Android 构建、平台桥接、账号登录和离线存储。在真机验证冷启动以及本地队列持久化。
2. 完成手机清单、快速添加、任务详情、日期和优先级、子任务、清单管理及同步入口。验证中文输入、系统返回键和手势区。
3. 在隔离环境验证双方改动、断网重开、恢复补传、前台自动刷新和跨午夜。提供可覆盖升级的签名 APK，记录真机检查结果。

Android WebView 与密钥存储规范见 [WebView API](https://developer.android.com/reference/android/webkit/WebView#createWebMessageChannel())、[Android Keystore](https://developer.android.com/privacy-and-security/keystore)。

## 开发任务

- [#1 安装包、原生存储与同步接入](https://github.com/motor820/dida/issues/1)
- [#2 任务首页、快速添加与编辑](https://github.com/motor820/dida/issues/2)
- [#3 跨端验收与签名 APK](https://github.com/motor820/dida/issues/3)

## 本地构建

使用已有 Node 24、JDK 21、Android SDK 36 和 Gradle 8.14.2。工作目录为 `android/`，`ANDROID_HOME` 指向 SDK。运行 `./gradlew --offline :app:assembleDebug :app:assembleRelease`，构建会打包共享前端。试用 APK 支持 Android 8.0 起的设备。

调试包的应用 ID 是 `net.aiking.dida.debug`。通常用 `adb reverse tcp:18450 tcp:18450` 连接绑定在宿主机回环地址的隔离服务器。需要更换端口时使用 Gradle 的 `-PdidaTestPort`。正式包的应用 ID 是 `net.aiking.dida`，连接固定的生产 HTTPS 服务，使用专用发布密钥签名。发布密钥与密码存放在部署工作区的私有目录。

## 当前验证

调试与发布构建使用现有工具链通过。签名 APK 位于 [试用包目录](../trial-downloads/)，签名和 SHA-256 校验通过。Web 构建、同步、排序、重复任务、SQLite 数据持久化和服务端测试均通过。手机尺寸的浏览器测试用模拟原生桥接入隔离 API，验证了登录、快速添加、优先级、任务描述、子任务、清单管理、完成、同步到网页版、模拟离线重开、恢复补传和跨午夜刷新。

无线 ADB 已完成调试包安装。真机使用隔离服务登录，断开 API 后新建任务，杀进程并重开后任务仍在。恢复连接后回到前台自动补传，前台也能自动拉取远端改名。模拟本地日期跨过午夜，恢复前台后任务进入「已过期」。

真机触摸快速添加按钮后，软键盘自动弹出，提交按钮仍可见。系统返回键先收起软键盘，再关闭添加面板。签名试用包也已通过同一真机的安装与冷启动。生产账号登录与跨版本覆盖升级待后续验证。

## 0.1.1 清单范围记忆

Android 用应用私有偏好保存最后选中的清单 ID。冷启动恢复该清单，首次使用或该清单已删除时打开「今天」。设置保存在当前手机。0.1.1 使用与 0.1.0 相同的应用 ID 和发布签名，支持原位覆盖安装。
