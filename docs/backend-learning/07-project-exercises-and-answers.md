# 07 可运行实验、项目练习、学习路线与易错题答案

## 1. 先运行一个不依赖Spring的HTTP实验

**目标**：把“浏览器发请求、后端路由、参数解析、业务校验、存储、状态码”连起来，暂时去掉框架配置负担。

完整代码：`docs/backend-learning/examples/FullstackHttpLab.java`。只绑定127.0.0.1:18080，使用虚构的内存比赛数据，不调用当前项目API，不读取.env，不连数据库或COS。没有鉴权、事务和持久化，不能用于生产服务。

在仓库根目录的PowerShell中，先确认安装JDK17：

```powershell
java -version
java --add-modules jdk.httpserver docs/backend-learning/examples/FullstackHttpLab.java
```

保持窗口运行，用另一窗口发请求。若本机JDK出现 `Unable to establish loopback connection` 且堆栈涉及UnixDomainSockets，可以为JDK内部临时socket指定一个存在且可写的短目录。本次机器使用下列方式启动成功：

```powershell
java '-Djdk.net.unixdomain.tmpdir=C:\Windows\Temp' --add-modules jdk.httpserver docs/backend-learning/examples/FullstackHttpLab.java
```

这个参数需要整体引号，防止PowerShell错误拆分；若你无权写该目录，换成自己的短路径临时目录。它不是HTTP业务代码里的数据库配置。

先读健康状态和空列表：

```powershell
Invoke-RestMethod http://127.0.0.1:18080/lab/health
Invoke-RestMethod http://127.0.0.1:18080/lab/scores
```

创建一场比赛：

```powershell
$labBody = 'title=' + [uri]::EscapeDataString('周末练习赛') + '&scoreOne=3&scoreTwo=2'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:18080/lab/scores `
  -ContentType 'application/x-www-form-urlencoded' `
  -Body $labBody
Invoke-RestMethod http://127.0.0.1:18080/lab/scores
```

这里刻意用标准表单编码，避免在无依赖实验里假造一个不可靠的JSON解析器；响应是JSON。实际Spring项目使用Jackson解析JSON。

再提交0:0，应HTTP400；JSON体应HTTP415，因为此实验明确只接受表单；PUT/DELETE应405；未知路径应404；超过4096字节请求体应413。

停止方式：运行窗口Ctrl+C。再次启动内存列表为空，这能直观看见“进程内状态”与“持久化”差别。

## 2. 代码每一层怎样工作

```text
HttpServer接收网络请求
→ handle：相当于Controller，匹配路径和方法、解析表单、转整数
→ ScoreService：业务层，检查名字、分数范围、不能0:0
→ ScoreRepository：保存到ConcurrentHashMap，AtomicLong生成实验id
→ 序列化固定JSON结构并返回HTTP状态
```

**为什么这样分**：HTTP格式变化不应修改比赛规则；存储改成PG不应迫使Controller重写所有业务；错误需要明确映射到HTTP。

**与项目对应**：

| 实验 | Spring项目 |
|---|---|
| 手动匹配path/method | @RequestMapping/@GetMapping等 |
| 手动解析表单 | @RequestBody/@RequestParam和转换器 |
| 手动构造依赖 | Spring构造器注入 |
| ApiError | BusinessException + 全局异常处理 |
| ScoreService | ScoreRecordService |
| 内存Repository | Mapper + JDBC + 数据库 |
| 手动JSON字符串编码 | Jackson |

**边界**：线程安全Map不等于完整事务；实验id不提供分布式唯一策略；health只代表实验进程回应，不代表依赖健康；限体积不等于完整生产抗滥用能力。

**本次实测**：11个HTTP检查通过：健康、初始空列表、含中文和引号的标题创建、0:0拒绝、缺整数拒绝、错误媒体类型、未知路由、错误方法、重复表单字段、请求体上限、最终读回且无非法写入。测试后已停止实验服务。这些结果只属于实验，不代表现有Spring后端全量测试通过。

**易错题**：把实验的Repository换成普通ArrayList，并发下仍然安全吗？**答案**：不能默认安全；集合、id生成、复合操作和业务一致性都要重新分析。

## 3. 阅读真实项目的顺序

每次只追一条链路，记录输入、输出、数据库表和失败分支。

1. `frontend/src/api/request.ts`：拦截前后的响应结构是什么？401做什么？
2. `AuthController → AuthService → JwtService → JwtAuthenticationFilter`：密码到身份的变化。
3. `LocationController.create → LocationService.createLocation → Location/Photo Mapper`：父子表事务。
4. `BlogAdminController.publish → BlogService.publish`：状态、slug、标签、封面、权限。
5. `ScoreRecordAdminController.create → ScoreRecordService.create`：总比分与逐局不变量。
6. `ScoreRecordService.list`：分页、批量关联和内存分组。
7. `CosController → CosStsService → cosUpload.ts`：谁传文件、谁保存元数据。
8. `application-production.yml → docker-compose.yml → nginx/default.conf → deploy-server.sh`：运行环境。

**验收**：能不看代码复述请求方法/路径、身份来源、数据归属、校验层次、事务范围、返回值与至少3个失败分支。

## 4. 练习A：为地点API补齐输入契约

**目标**：合法数据行为保持符合约定；常规错误输入得到可理解的4xx。

**涉及文件**：地点Request、Controller、Service、异常处理和对应测试；可能影响前端表单错误展示，不需要默认改表。

**先决定而不是直接写注解**：允许无照片地点吗？空描述能否清除？PUT是完整替换还是合并？经纬度是什么坐标系？bbox跨日期变更线如何处理？非法bbox应拒绝还是回退？这些会影响产品行为，若仓库不能推断，应先明确。

**实施路线**：用LocalDate或显式日期解析错误 → 字段长度、范围、照片数量及嵌套项校验 → bbox独立解析器 → 错误统一映射 → 前端按契约提交和显示。

**验收条件**：正常创建读回一致；null/空白/越界/非法日期/坏JSON各自有断言；无效输入不写半套记录；更新字段缺省与null语义明确；匿名写仍被拒绝。

**你会掌握**：DTO边界、Bean Validation、解析与业务校验、HTTP状态、回归测试。

## 5. 练习B：减少地图与博客的N+1

**目标**：随着页面记录数增长，核心关联SQL次数不再按每项增加；可见结果和权限一致。

**涉及模块**：LocationService/PhotoMapper、BlogService/分类标签Mapper，必要时新增查询DTO；不需要改API形状。

**实施路线**：记录原SQL与COS调用次数 → 参照成绩列表批量取关联 → 分组与封面选择 → 区分对象存在与无法确认 → 测量结果。

**边界**：空列表、没有照片、封面被删、跨owner、deleted、图片missing、COS超时、分页排序。

**验收**：同一测试数据的返回条目和顺序符合原契约；主子SQL次数有前后对比；不批量泄露他人照片；不把所有COS错误当404；用接近真实量级测p95。

**你会掌握**：批量查询、JOIN取舍、内存分组、性能证据和依赖降级。

## 6. 练习C：博客并发编辑保护

**目标**：两个标签页基于同版本编辑，第二次旧版本提交应提示冲突，而不是静默覆盖。

**影响范围**：新迁移增加版本字段；Entity/Request/VO带版本；Service条件更新；前端保存冲突交互；发布与撤下也需要定义版本变化。

**实施路线**：明确冲突契约 → 新增版本列及旧数据默认值 → 写操作WHERE带预期版本并版本+1 → 判断受影响行数 → 前端保留用户草稿并给出重新加载/比较入口。

**验收**：同版本并发最多一方成功；冲突不改标签、封面或正文；普通保存、发布、撤下版本一致；软删除不能被旧版本复活；H2和真实PG都验证。

**易错题**：只给Entity加 `@Version` 就完成了吗？**答案**：还需对应插件或SQL支持、接口传输、错误处理、前端交互与事务内其他写入的一致性。

## 7. 练习D：上传会话和孤儿清理

**目标**：能追踪“上传后没绑定”“绑定后删除”的资源，并在保留期后安全清理。

**影响**：上传会话/资产与任务表、COS服务、建地点/博客/成绩的资源绑定、后台任务、状态查询与监控。

**实施路线**：先统一对象所有权和引用 → 设计上传状态机 → 验证后附加 → 提交后清理任务 → 有限重试和人工失败入口。

**验收**：同一确认可重试；已绑定对象不误删；其他模块合法引用不误删；删除失败可恢复；进程重启不丢任务；无权用户查不到他人会话；临时URL过期不等于对象不存在。

**你会掌握**：文件与数据库一致性、状态机、幂等、持久任务、保留期、对账。

## 8. 练习E：新增评论，作为完整全栈毕业小项目

这是当前没有的功能。先做一层评论，不先做无限嵌套、点赞、实时推送。

**目标与产品边界**：谁能评论？访客或登录用户？是否审核后公开？谁能删除？是否允许编辑？如何处理垃圾信息？在未确定这些行为前，不把它们藏进实现默认值。

**最小数据模型教学方案**：comment(id, post_id, author_id或访客身份字段, content, status, created_at, updated_at, deleted)。这些字段需按最终身份方案调整，不能把客户端自报用户名当已验证身份。

**接口示意，尚未实现**：GET `/api/blog/posts/{slug}/comments`；POST相同路径创建；管理端审核/删除路由。公开列表只返回文章可见且评论已批准、未删除的数据；评论内容长度、链接和安全渲染要规定。

**实现顺序**：需求与状态机 → 表和迁移 → DTO → Mapper → Service权限与规则 → Controller → Security → 前端 → 测试 → 部署与监控。

**验收**：草稿文章不可被评论探测；未批准评论不公开；A不能修改B评论；伪造authorId无效；重复提交可控；恶意Markdown/HTML不执行；分页稳定；审核记录可追踪；删除文章后的评论策略明确。

**你会掌握**：把整份知识地图变成一个真实功能，而不是只背术语。

## 9. 练习F：为未来AI做可靠索引任务

**目标**：上传与绑定照片后，异步建立描述/向量；失败可追踪，重复执行不重复收费或写出过期数据。

**实施路线**：先写假模型适配器 → job持久化 → Worker认领与lease → 版本/hash去重 → timeout/重试/限额 → 真实供应商适配 → 检索权限 → 证据回答与评测。

**验收**：删除照片后旧job不复活索引；同内容重试复用结果；模型维度不匹配明确失败；同owner隔离；供应商故障不阻塞地图；无证据明确拒答；费用、失败率、延迟可观察。

**常见坑**：为了看到一个AI回答，先把公开接口开放、去掉权限和限额；这会让演示成功掩盖系统边界缺失。

## 10. 分阶段学习路线

不按固定天数承诺，按能够完成的行为升级。

| 阶段 | 学什么 | 完成标准 |
|---|---|---|
| 1 请求入门 | HTTP、JSON、状态、路由 | 运行实验并解释每个错误分支 |
| 2 Java/Spring | 类、异常、集合、DI、Bean、代理 | 独立追一条Controller到Mapper链路 |
| 3 数据库 | 表、约束、SQL、JOIN、索引 | 为评论设计表并说明查询路径 |
| 4 业务一致性 | 事务、状态机、归属、空值更新 | 能证明失败不半提交、无权不能写 |
| 5 安全边界 | BCrypt、Session/JWT、CORS、XSS/CSRF | 画出登录与每次请求鉴权链路 |
| 6 文件外部系统 | 直传、签名URL、补偿、重试 | 能解释并恢复上传各阶段失败 |
| 7 测试上线 | PG集成、Docker、Nginx、备份恢复 | 在隔离环境完成部署及恢复演练 |
| 8 性能并发 | N+1、执行计划、版本锁、幂等 | 用指标证明改进并覆盖并发边界 |
| 9 扩展能力 | 缓存、任务、MQ、AI | 用实际需求选择一个能力并做闭环 |

## 11. 综合易错题：先作答，再看答案

| 题目 | 答案与原因 |
|---|---|
| 1. React隐藏管理按钮就足够安全吗？ | 不够，直接HTTP请求可绕过，后端必须授权。 |
| 2. TypeScript接口能校验服务端JSON吗？ | 不能，普通类型被擦除；需要运行时校验或可信契约流程。 |
| 3. DTO有注解就会在任何Java调用时校验吗？ | 不会，需要MVC、Validator或方法校验等入口。 |
| 4. @NotNull List会拒绝空数组吗？ | 不会，空数组非null；按需求用NotEmpty/Size。 |
| 5. @Min会自动拒绝null Integer吗？ | 通常不会，要同时声明NotNull。 |
| 6. PUT天然等于任意部分修改吗？ | 不是，当前地点实现是合并语义，需要明确契约。 |
| 7. HTTP200和业务code=0可以混用吗？ | 两层语义不同，客户端和监控要分别处理。 |
| 8. JWT payload被Base64URL编码就保密了吗？ | 没有，能解码；签名负责完整性/来源验证。 |
| 9. localStorage清token等于服务端撤销吗？ | 不是，已复制token仍可能有效直到过期/撤销。 |
| 10. 有效JWT能访问任意id吗？ | 不能，仍需角色和对象归属检查。 |
| 11. STATELESS就可以一律关闭CSRF吗？ | 不能，关键看浏览器是否自动附带认证凭证。 |
| 12. CORS能阻止curl吗？ | 不能，它是浏览器访问控制机制。 |
| 13. BCrypt同密码不同hash是错误吗？ | 不是，盐不同，用matches验证。 |
| 14. MyBatis-Plus删除会触发ON DELETE CASCADE吗？ | 逻辑删除只是UPDATE，不触发物理删除级联。 |
| 15. @Transactional会回滚COS吗？ | 不会，外部系统需要补偿或状态协调。 |
| 16. catch异常后返回success还能保证回滚吗？ | 不保证，要看事务状态和回滚规则。 |
| 17. @Transactional方法内部调用私有方法，其SQL不在事务里吗？ | 若外层事务已建立，私有方法SQL仍可参与。 |
| 18. 多请求都SELECT不存在，再INSERT就不会重复吗？ | 仍会竞争，UNIQUE等最终约束不可少。 |
| 19. 主键从1跳到3说明丢了一行吗？ | 不一定，序列分配失败/回滚也可能留下空洞。 |
| 20. 有索引就保证命中吗？ | 不保证，要看表达式、条件、数据分布和计划。 |
| 21. 有geom和GiST就表示当前bbox走空间索引吗？ | 不是，当前Mapper是经纬度BETWEEN。 |
| 22. H2兼容模式通过就等于PG通过吗？ | 不是，扩展、方言、锁和迁移不同。 |
| 23. 前端上传进度100%就代表地图已保存吗？ | 不一定，完成确认和业务入库仍可能失败。 |
| 24. MD5元数据存在就证明后端重算了整文件MD5吗？ | 不能，只证明存在该元数据字段。 |
| 25. 签名URL过期就等于文件被删除吗？ | 不是，重新授权可能仍可读。 |
| 26. approved字段证明完成内容审核了吗？ | 不能，当前主要表示现有基本校验流程结果。 |
| 27. COS超时能当不存在吗？ | 不能，应该区分未知与明确缺失。 |
| 28. 请求超时后重发POST必然只创建一次吗？ | 不保证，需要幂等协议。 |
| 29. @Async就能重启后恢复任务吗？ | 不能，内存任务不持久。 |
| 30. synchronized可以锁住三个实例吗？ | 不行，只对相应JVM对象生效。 |
| 31. 缓存TTL越长越好吗？ | 不一定，新鲜度、权限和签名有效期会受影响。 |
| 32. MQ可以天然exactly-once业务效果吗？ | 不能这样假定，需幂等、事务与故障恢复设计。 |
| 33. Docker Running等于接口Ready吗？ | 不是，依赖、迁移、业务可能仍不可用。 |
| 34. EXPOSE9090证明Thrift服务可用吗？ | 不是，当前仅有相关依赖/配置，未见完整实现。 |
| 35. 有photo_embedding和AI变量就等于有RAG吗？ | 没有，还缺模型、任务、检索、权限、生成和评测闭环。 |
| 36. 修改init.sql就升级已有数据库了吗？ | 不会自动升级已有volume，需新迁移。 |
| 37. git回滚能恢复数据库和用户文件吗？ | 不能，代码、schema、数据、对象各有恢复机制。 |
| 38. 最大连接池10等于最多10个用户吗？ | 不是，取决于请求并发、连接持有和工作量。 |
| 39. 前端虚拟列表自动消除后端全量查询吗？ | 不会，需后端分页或查询优化。 |
| 40. 用了微服务就一定更可靠更快吗？ | 不是，会新增网络、一致性和运维复杂度。 |

## 12. 每学完一个功能，用这张卡片复盘

```text
功能名称：
谁调用，谁有权：
HTTP方法/路径/输入/输出：
输入结构校验与业务校验：
数据表、外键、唯一约束、索引：
事务边界和并发策略：
外部服务与超时：
重复请求与失败恢复：
缓存与失效：
日志、指标和审计：
测试与验收：
部署、迁移与回滚：
```

能够把这张卡完整填出来，你就开始具备“把一个功能从页面做进服务与数据、再安全上线”的全栈能力。
