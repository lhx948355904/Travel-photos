# 前端转全栈：当前项目的后端知识手册

> 编写与源码核对：2026-10-31。面向熟悉HTML/CSS/JS/TS、React/Vue，正在学习后端的开发者。
>
> 本手册区分：当前源码已实现、只有基础或预留、尚未实现、本次实际验证。源码存在不等于线上正在运行；有测试文件不等于本次已执行通过。

## 先给结论

你需要建立的能力是：把页面操作连接到HTTP接口、可信业务规则、数据库、权限、文件、测试和部署，并能解释并发、重复、超时和故障时数据如何保持正确。

当前项目包含**旅行照片地图、知识博客、台球成绩与独立图库**。主栈是**Java17、Spring Boot3.2.5、MyBatis-Plus3.5.5、Spring Security、PostgreSQL15/PostGIS**，另有H2本地/测试路径、Flyway、腾讯COS、Docker Compose和Nginx。版本来自源码配置，不代表最新推荐。

仓库原有《后端知识体系梳理_前端转全栈.md》带只读属性，本次保留。旧文引用的JwtUtil和部分签名已过时；当前JWT实现为 `service/JwtService.java`。这套手册以新核对的代码为准。

## 八章详细教材

每章包括原理、为什么需要、前端类比、项目代码/流程、常见坑和易错题；07章提供完整可运行代码、练习与答案。

| 章节 | 覆盖内容 | 掌握标准 |
|---|---|---|
| [01 运行时、Java与Spring](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/01-runtime-java-spring.md) | 进程/线程/端口、HTTP/DNS/TLS、JDK/JVM/Maven、类/泛型/集合/null、Bean/DI/AOP、同步与配置 | 能沿请求找到每层职责，解释框架何时生效 |
| [02 接口与安全](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/02-api-and-security.md) | REST、参数/JSON、DTO/VO/Entity、三层校验、错误、BCrypt、JWT/Session/Cookie、CORS、CSRF/XSS/越权 | 能定义完整接口与身份/权限边界 |
| [03 数据库与事务](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/03-database-and-transactions.md) | 表关系/约束、SQL、JDBC/连接池、MP、索引/EXPLAIN、分页、ACID/隔离/锁、删除、迁移、坐标 | 能解释数据如何持久、并发与失败怎样处理 |
| [04 文件、第三方与AI](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/04-files-third-party-and-ai.md) | COS、直传/代传、STS、分片/续传、校验、签名URL、本地降级、补偿、SDK、RAG/SSE | 能画上传闭环并指出恢复点 |
| [05 性能与分布式](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/05-performance-and-distributed-systems.md) | 指标、N+1/批量、缓存/Redis、限流、线程安全、幂等、任务/MQ/Outbox、多实例、架构 | 能用测量和业务条件选择方案 |
| [06 测试、部署与运维](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/06-testing-deployment-and-operations.md) | 测试分层/现有用例、隔离、构建、Docker/Compose/Nginx、HTTPS、配置、备份/恢复、CI/CD、观测/排错 | 能验证、部署和定位全栈故障 |
| [07 实验、练习与答案](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/07-project-exercises-and-answers.md) | 完整Java17实验、源码阅读顺序、6个项目练习、学习路线、40道综合题及答案 | 能从读懂代码走向独立实现和验证 |
| [08 缺失能力与深入主题](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/08-missing-capabilities-and-deeper-topics.md) | OpenAPI、条件缓存、状态机、权限模型、OAuth/OIDC、Webhook/支付、JVM、WAL/VACUUM、搜索/编码/供应链 | 能理解项目没做的能力及适用场景 |

完整示例：[FullstackHttpLab.java](C:/Users/Microsoft/Desktop/travail/docs/backend-learning/examples/FullstackHttpLab.java)。只绑定本机18080，使用内存虚构数据，不连项目数据库、COS或线上接口。

## 一、项目能力现状

“已实现”指找到执行路径，不代表本次已做生产验证。

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| HTTP接口、Controller/Service/Mapper | 已实现 | controller、service、mapper包 |
| 统一响应和错误处理 | 已实现，有边界 | ApiResponse、GlobalExceptionHandler；部分解析/约束错误缺专项映射 |
| 参数校验 | 部分完整 | 比分较完整，地点坐标/日期/更新/追加等还需补边界 |
| 关系数据与CRUD | 已实现 | PG生产路径，H2本地/测试路径 |
| 事务、约束与索引 | 已实现 | 主要写方法@Transactional，SQL有FK/UNIQUE/CHECK；外部文件不在事务内 |
| 数据库演化 | 已实现 | Flyway基线1，V2～V7；已有库不能靠修改init.sql升级 |
| 逻辑删除 | 已实现 | @TableLogic，不等于级联软删、物理删除或COS清理 |
| 管理员登录、BCrypt、JWT | 已实现 | AuthService、JwtService、JWT Filter；单管理员模型 |
| 完整账户体系 | 未发现实现 | 无注册、找回密码、邮箱验证、封禁等完整链路 |
| 动态RBAC/多租户 | 只有基础 | 有user_id和role，但有效JWT固定授予ADMIN，地图固定owner |
| refresh token、撤销、多因素 | 未发现实现 | 前端logout只清本机token |
| CORS | 已实现 | 来源白名单，不能代替鉴权；COS需自己的CORS |
| COS直传、STS、分片与续传 | 已实现 | credential/complete、cosUpload.ts |
| 后端代传、本地文件与降级 | 已实现 | 缺COS配置也可走本地分支 |
| 文件基本校验 | 已实现，有边界 | 格式头/部分尺寸/长度；不是完整内容审核 |
| 私有媒体授权 | 只有基础 | 签名URL、公有读选项、公开资产302；不等于草稿附件保密体系 |
| 自动缩略图/转码 | 未发现完整流水线 | 有字段，但部分返回复用原图URL |
| 上传会话/孤儿清理/删除补偿 | 未发现完整实现 | 文件与业务入库仍是分离步骤 |
| 博客草稿/发布/分类/标签/slug | 已实现 | 状态、历史地址、owner、关系表逻辑 |
| 博客搜索/分页/RSS/sitemap | 已实现 | LIKE搜索与分页；索引命中需实测 |
| 比赛/逐局/多图/独立图库 | 已实现 | 业务不变量、事务、列表批量关联 |
| 自动化测试 | 有测试源码 | 路由、鉴权、博客、比分等；不代表本次全套通过 |
| Redis/共享业务缓存 | 未发现实现 | owner内存缓存与HTTP缓存不能替代Redis能力 |
| 登录/API限流 | 未发现执行机制 | 只有429异常及处理，不等于计数限流 |
| 持久任务/MQ/调度Worker | 未发现实现 | 状态/重试字段不等于任务执行器 |
| 乐观锁/统一幂等 | 未发现完整实现 | 无系统version/幂等键机制 |
| AI/RAG照片问答 | 有预留，未完整实现 | embedding表、示例变量、辅助方法、设计文档，缺完整调用链 |
| SSE/WebSocket | 未发现当前实现 | 旧/ws/activity被测试为404 |
| Thrift RPC | 有依赖/配置，未见完整服务 | 未找到当前IDL/handler/server链路，9090不证明监听 |
| Docker/Nginx/HTTPS | 有配置和脚本 | 本次未上线或核验证书状态 |
| 数据备份 | 有部署前dump基础 | 未见完整异地定期备份和恢复演练闭环 |
| CI/指标/Tracing/审计 | 尚不完整 | 普通日志/发布脚本存在，未见完整平台能力 |

## 二、请求怎样穿过这些代码

```mermaid
flowchart LR
    B[浏览器 React/TS] -->|HTTP| N[Vite代理 或 Nginx]
    N --> F[Security过滤器]
    F --> C[Controller 协议与参数]
    C --> S[Service 规则与事务]
    S --> M[Mapper SQL映射]
    M --> D[(H2 或 PostgreSQL)]
    S --> O[COS 或 本地文件]
    B -->|临时凭证直传| O
```

| 层 | 回答什么问题 | 前端类比 |
|---|---|---|
| 代理/HTTP | 去哪个服务、怎样传字节 | URL、网络与开发代理 |
| Security | 身份和路由权限 | 可信服务端的守卫，还需对象授权 |
| Controller | 从哪取参数、返回哪种响应 | 协议适配层 |
| DTO/VO | 可以提交/读取哪些字段 | 表单类型与view model |
| Service | 哪些操作允许、哪些一起提交 | 独立业务函数，但有可信边界 |
| Mapper | 怎样查写数据库 | 数据访问适配器 |
| 数据库 | 持久、约束、并发和查询 | 不能只当成对象数组或全局状态 |
| 存储 | 二进制怎样上传与读取 | File/URL背后的服务 |
| 测试/运维 | 怎样证明、上线和恢复 | 从构建扩展到完整交付 |

## 三、以三条真实链路为主线学习

### A. 创建地点：事务与文件系统

读 [LocationController](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/controller/LocationController.java)、[LocationService](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/service/LocationService.java)、[CosStsService](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/service/CosStsService.java)。

```text
先上传文件取得key（独立请求/外部系统）
→ POST /api/locations提交元数据
→ JSON绑定、创建DTO校验、取得站点owner
→ 事务插入location、photo、回写封面
→ 提交并返回id
```

要掌握：HTTP请求不等于数据库事务；key不等于URL；外键不等于所有业务归属；SQL回滚不删除COS文件。

边界练习：空照片、非法日期、坐标越界、伪造key、封面索引越界、中途插入失败、上传完断线、删封面后的回退。

### B. 发布博客：状态、归属与关系

读 [BlogAdminController](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/controller/BlogAdminController.java)、[BlogService](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/service/BlogService.java)。

```text
JWT → ADMIN路由 → principal.userId
→ 查文章并检查归属 → 检查发布条件
→ 更新正文、分类、封面、标签
→ 首次发布确定slug与publishedAt → 提交
→ 公开查询只返回owner下PUBLISHED且未删除内容
```

要掌握：认证、授权、对象归属、状态机、多对多、唯一约束、时间、逻辑删除和地址保留规则。

边界练习：草稿公开404、同名slug、并发抢slug、他人封面、撤下、已发布不能普通存草稿、null是否真正清字段、标签保存失败回滚。

### C. 保存比分：业务不变量与批量查询

读 [ScoreRecordAdminController](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/controller/ScoreRecordAdminController.java)、[ScoreRecordService](C:/Users/Microsoft/Desktop/travail/backend/src/main/java/com/photomap/service/ScoreRecordService.java)。

```text
DTO检查必填、范围、局数与图片上限
→ Service检查非0:0、逐局分胜负、胜局数等于总比分
→ 检查图片key → 事务保存主记录、逐局与图片顺序
→ 列表分页主记录，再批量查子记录并分组
```

要掌握：结构校验、业务校验、数据库约束、事务内替换关联、分页、稳定排序、月份区间与N+1。

边界练习：各字段合法但局分矛盾、重复图片、图片超过20、局数超过35、月份错误、清备注、重复提交、旧表单覆盖新修改。

## 四、真实API速查

JSON通常为 `{code,message,data}`；资产302、XML和静态文件例外。路径组中以顿号列出的为不同端点。

| 方法 | 路径 | 行为/权限 |
|---|---|---|
| POST | /api/auth/login | 管理员登录，公开入口 |
| GET | /api/locations、/api/locations/{id} | 公开地点列表/详情，列表可带bbox |
| POST | /api/locations | 登录后创建地点与照片 |
| PUT/DELETE | /api/locations/{id} | 登录后合并更新/逻辑删除 |
| POST | /api/locations/{id}/photos | 登录后追加照片 |
| DELETE | /api/photos/{id} | 登录后删除照片记录 |
| GET | /api/cos/credential | 登录后申请STS |
| POST | /api/cos/upload、/api/cos/complete | 登录后代传/直传确认 |
| GET | /api/blog/posts、/api/blog/posts/{slug} | 公开文章列表/详情 |
| GET | /api/blog/categories、/api/blog/tags | 公开分类/标签 |
| GET | /api/blog/assets/{id} | 公开302到图片地址 |
| GET | /api/blog/feed.xml、/api/blog/sitemap.xml | RSS、站点地图 |
| GET | /api/admin/blog/posts、/api/admin/blog/posts/{id} | 管理员文章列表/详情 |
| POST | /api/admin/blog/posts | 管理员创建草稿 |
| PUT/DELETE | /api/admin/blog/posts/{id} | 管理员存草稿/删除 |
| POST | /api/admin/blog/posts/{id}/publish、/api/admin/blog/posts/{id}/unpublish | 管理员发布/撤下 |
| POST | /api/admin/blog/assets | 管理员上传博客图片 |
| GET | /api/scores、/api/scores/capabilities、/api/scores/gallery | 公开比分/能力/独立图库 |
| POST | /api/admin/scores | 管理员创建比分 |
| PUT/DELETE | /api/admin/scores/{id} | 管理员修改/删除比分 |
| POST | /api/admin/scores/image | 管理员上传比分/图库图片 |
| POST | /api/admin/scores/gallery | 管理员创建独立图库 |
| DELETE | /api/admin/scores/gallery/{id} | 管理员删除独立图库 |

旧搜索/AI索引/WebSocket接口不可按早期路线图假定可用，见 [SecurityRouteTest](C:/Users/Microsoft/Desktop/travail/backend/src/test/java/com/photomap/SecurityRouteTest.java)。

## 五、反复区分的核心概念

| 易混概念 | 正确区分 |
|---|---|
| TS类型与输入校验 | 编译类型不验证网络事实，服务端仍需检查 |
| 身份与权限 | JWT有效后仍需角色与对象归属 |
| JWT编码与加密 | 当前payload可读，签名不保密 |
| 前端退出与撤销 | 清本机token不让被复制凭证立即失效 |
| 有429处理与限流 | 还缺实际计数、算法与执行入口 |
| 数据库事务与全局原子 | 不自动回滚文件、消息和模型费用 |
| 逻辑删除与外键级联 | UPDATE deleted不触发ON DELETE CASCADE |
| 字符长度与字节配额 | @Size正文限制不等于整请求1MiB |
| 有索引与命中索引 | 需看表达式、分布和EXPLAIN |
| Map线程安全与业务事务 | 单个操作安全不等于多步业务原子 |
| synchronized与多实例 | JVM内锁不约束其他后端实例 |
| 超时与失败 | 服务端可能已提交，重试会重复 |
| @Async与可靠任务 | 内存任务不会自动重启恢复 |
| URL过期与对象删除 | 授权失效不等于文件不在 |
| approved与内容审核 | 当前只是既有校验结果，不证明完整审核 |
| 配置/依赖/端口与功能 | 需有读取、启动、调用和验证链路 |
| H2通过与PG通过 | 扩展、方言、锁、迁移不同 |
| 构建与测试通过 | 后端Docker构建明确跳过测试执行 |
| 数据库备份与整站恢复 | 还需文件、配置、证书和恢复演练 |

## 六、学习与实践顺序

1. 运行07章HTTP实验，观察各状态码与重启丢内存数据。
2. 追登录链路，连接token、过滤器、principal和对象归属。
3. 追地点创建，画SQL事务和COS的不同边界。
4. 用SQL查博客标签关系，理解JOIN与多对多。
5. 读比分规则，解释“单字段合法、整体业务非法”。
6. 在隔离环境做输入校验与N+1优化练习。
7. 做版本冲突或上传会话，理解并发和失败恢复。
8. 再按真实需求选择评论、缓存、任务或AI索引。

**环境提醒**：页面在localhost不代表数据在本地。`.env.example`说明普通dev可能代理生产；`npm run dev:local`指向本机后端但不会启动Java。release/push/deploy是实际提交与发布脚本，阅读无需执行。

## 七、本次交付与验证范围

- 新增本手册目录、8章详细内容和1份完整Java17实验；保留只读旧笔记与业务代码。
- 核对主要业务Controller/Service/DTO/Entity/Mapper、SQL、鉴权、前端请求/上传、配置、测试与部署脚本。
- HTTP实验实测11项通过，测试后已停止服务；具体范围见07章。
- 文档文件路径、源码引用、Markdown结构和独立示例做检查，最终结果见本次聊天交付说明。
- 未修改真实.env、数据库或线上部署；未声称Spring全套测试通过。本机未发现直接可用的mvn，完整后端构建需准备工具链与隔离环境后另行验证。

新功能复盘始终回答：契约、身份、数据、事务、外部依赖、并发、失败恢复、缓存、测试、观测、部署与回滚是否都已想清楚。
