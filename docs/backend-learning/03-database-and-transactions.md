# 03 数据库、SQL、索引、事务与数据演化

## 1. 数据库、数据库服务、表、行、列

**它是什么**：PostgreSQL 是数据库管理系统；一个实例能管理多个 database；每个 database 中可有 schema、表、索引等对象。表按列定义数据结构，每一行保存一个记录。

**为什么需要**：数据要跨进程重启长期保存，并由不同请求共同读取、更新，还需要并发和约束机制。

**前端类比**：一张表像一个有固定结构的对象数组，但数据库还提供独立进程、索引、事务、约束、权限和恢复机制，远不止持久化版数组。Zustand 是页面状态工具，不承担这些保证。

**项目实践**：本地默认文件型 H2；测试主要用内存 H2；production 配置和 Compose 使用 PostgreSQL。PG 安装 PostGIS、pgvector、pg_trgm 扩展，不能据此推断所有对应功能都已启用。

**坑**：启动 H2 看到数据，不代表 PostgreSQL 中有同一份数据；“本地前端”也不一定调用本地后端，需检查代理目标。

**易错题**：删除并重启 Java 进程，照片一定丢失吗？**答案**：不一定，数据库文件、PG volume 和上传目录在进程外；但纯内存数据会丢。

## 2. 当前数据模型总览

```mermaid
erDiagram
    APP_USER ||--o{ LOCATION : owns
    LOCATION ||--o{ PHOTO : contains
    APP_USER ||--o{ BLOG_POST : owns
    BLOG_CATEGORY o|--o{ BLOG_POST : classifies
    BLOG_POST ||--o{ BLOG_POST_TAG : links
    BLOG_TAG ||--o{ BLOG_POST_TAG : links
    BLOG_ASSET o|--o{ BLOG_POST : covers
    APP_USER ||--o{ SCORE_RECORD : owns
    SCORE_RECORD ||--o{ SCORE_FRAME : has
    SCORE_RECORD ||--o{ SCORE_IMAGE : has
    APP_USER ||--o{ SCORE_GALLERY_ENTRY : owns
    SCORE_GALLERY_ENTRY ||--o{ SCORE_GALLERY_IMAGE : has
    PHOTO ||--o| PHOTO_EMBEDDING : reserved
```

图省略部分 user_id 外键和普通字段；`location.cover_photo_id` 是业务引用，但 `init.sql` 未声明它到 photo 的外键。ER 图中的业务关系不代表数据库必然配置了同样强度的约束。

| 表 | 主要内容 | 建表来源 |
|---|---|---|
| app_user | owner/用户基础行 | init.sql、H2 schema |
| location | 地点、坐标、封面 id、旅行日期 | init.sql |
| photo | 文件 key、URL、尺寸、地点归属、状态 | init.sql |
| photo_embedding | 向量、描述、索引状态、重试字段 | init.sql、V2；无完整当前业务链路 |
| blog_category / blog_tag | 分类、标签 | init.sql、V3 |
| blog_asset | 博客图片对象元信息 | init.sql、V3 |
| blog_post / blog_post_tag | 文章、标签关联 | init.sql、V3 |
| score_record | 整场比分 | V4 |
| score_frame | 单局比分 | V5 |
| score_image | 比赛图片和顺序 | V6 |
| score_gallery_entry / image | 无须比分的独立图库 | V7 |

**易错题**：同一张比赛图片一定要依附 score_record 吗？**答案**：不一定，当前独立图库有单独的 entry/image 模型。

## 3. 主键、外键、唯一约束、检查约束

| 概念 | 它是什么/解决什么 | 项目例子 | 常见坑 |
|---|---|---|---|
| 主键 PK | 稳定唯一标识一行，非空 | `id BIGSERIAL PRIMARY KEY` | 自增序列会有空洞，不能当连续业务编号 |
| 外键 FK | 引用行必须存在，按规则限制删除 | photo.location_id | 存在关系不等于同一 owner；跨行归属仍需设计 |
| UNIQUE | 拒绝重复组合 | blog_post(user_id, slug) | 应用先查不能替代数据库唯一约束 |
| NOT NULL | 某列不能 null | score_one | 不等于非空字符串 |
| CHECK | 行内值必须满足表达式 | 局分不能相等、总分大于 0 | 跨表或聚合规则通常不能简单用一个 CHECK 表达 |
| DEFAULT | 没提供值时使用默认 | deleted=false | 明确写入 null 通常不会触发默认 |
| 复合主键 | 多列组合标识行 | blog_post_tag(post_id,tag_id) | 两个单独唯一索引不是同一含义 |

**为什么需要**：多个进程、人工 SQL、迁移脚本都可能写表，规则不能仅依赖某个前端或某个 Service。

**前端类比**：表单校验管一个输入过程；数据库约束像所有写入口共用的最终类型与不变量检查，而且能处理并发竞争。

**项目细节**：blog slug 唯一性包含逻辑删除行，当前代码还专门查询历史 slug；删除文章后再次使用同名标题，会继续加后缀。这是产品规则，不应擅自“优化”为复用地址。

**易错题**：两个请求都先 SELECT 没查到同名分类，随后都 INSERT，能避免重复吗？**答案**：不能；需要 UNIQUE 兜底，并处理并发插入冲突或使用合适的 upsert。

## 4. 数据类型怎么选

| 类型 | 用途 | 项目/扩展注意事项 |
|---|---|---|
| BIGINT / Java Long | 主键、文件字节数 | API 要考虑 JS 安全整数 |
| INT / Integer | 计数、比分、序号 | 校验负数和上限 |
| VARCHAR(n) | 有明确长度的名称、slug、key | Java `@Size`、数据库限制、字节编码含义要核对 |
| TEXT | Markdown、描述 | 不是无限资源；需控制输入、响应和搜索成本 |
| BOOLEAN | deleted 等开关 | 逻辑删除状态不等于权限 |
| DOUBLE PRECISION | 地理坐标等近似数值 | 不用于精确资金结算 |
| NUMERIC(p,s) | 精确十进制 | 当前无金额业务，扩展支付时应考虑 |
| DATE / LocalDate | 旅行日、拍摄日 | 无时分秒，不要随意转 UTC 改日期 |
| TIMESTAMP / LocalDateTime | 现有创建、发布时间 | 当前类型不携带时区，必须统一解释 |
| TIMESTAMPTZ / Instant 等 | 跨时区事件时刻的常用组合 | 未来可迁移，但需要明确旧值语义 |
| geography(Point,4326) | 地理空间位置 | 当前 PG 有字段及触发器，H2 不等价支持 |
| vector(1024) | 固定维度向量 | 维数与模型输出必须匹配；当前只是数据基础 |
| JSONB | 弹性结构元信息 | 当前主模型未采用；不应把所有关系都塞 JSON |

**为什么需要**：选型决定精度、存储、排序、索引和可表达的约束；字段叫“日期”不等于应该保存任意字符串。

**易错题**：金额存 double，显示时保留两位小数就安全了吗？**答案**：不能保证中间运算精确；资金规则需要精确十进制和明确舍入。

## 5. 一对多、多对多、范式与冗余

**它是什么**：一对多通过子表外键表示；多对多通过中间表表示；规范化让一个事实尽量只有一个权威存储位置。

**为什么需要**：一个地点多张照片，一个文章多个标签且一个标签对应多篇文章，结构不同。把标签拼成逗号字符串会让约束、查询、重命名变难。

**前端类比**：把嵌套大对象拆成 `entitiesById` 和关系 id，有利于共享和更新；数据库通过关系和 JOIN 重组。

**项目实践**：照片有 location_id；blog_post_tag 关联文章和标签；比分记录下拆逐局与图片。`score_record.image_key` 保留首张图的兼容字段，同时有新版 score_image，这是兼容冗余，必须同步维护。

**坑**：冗余不必然错误，但要定义权威字段、同步时机和修复方式。照片同时有 user_id 和 location_id，需要服务层保证照片 owner 与地点 owner 一致，外键本身不自动保证两个 owner 相同。

**易错题**：给 blog_post 增加 tag1/tag2/tag3 三列合适吗？**答案**：通常不适合数量变化和共享标签，关联表更可维护。

## 6. SQL 最小必备语法

**它是什么**：关系数据库的查询和操作语言。MyBatis-Plus 最后也要执行 SQL，不能跳过学习。

以下是只读例子，需连接你自己的隔离数据库，不要把管理 SQL 粘贴到未知环境：

```sql
SELECT id, name, longitude, latitude
FROM location
WHERE user_id = 1 AND deleted = FALSE
ORDER BY created_at DESC, id DESC
LIMIT 12 OFFSET 0;

SELECT p.id, p.title, c.name AS category_name
FROM blog_post p
LEFT JOIN blog_category c ON c.id = p.category_id
WHERE p.deleted = FALSE AND p.status = 'PUBLISHED' AND p.user_id = 1
ORDER BY p.published_at DESC, p.id DESC;

SELECT location_id, COUNT(*) AS photo_count
FROM photo
WHERE deleted = FALSE AND status = 'approved' AND user_id = 1
GROUP BY location_id
HAVING COUNT(*) > 0;
```

掌握 SELECT/FROM/WHERE/ORDER BY/LIMIT、JOIN、GROUP BY/HAVING、INSERT/UPDATE/DELETE、事务 BEGIN/COMMIT/ROLLBACK。SQL 的结果集没有默认稳定顺序，必须显式排序。

**前端类比**：WHERE 类似 filter，SELECT 类似 map，GROUP BY 类似分组；区别是数据库优化器决定执行方式，并尽量在数据所在处处理。

**常见坑**：

- `= NULL` 不用于匹配空值，应用 `IS NULL`。
- LEFT JOIN 后在 WHERE 要求右表非空，可能消除本来保留的无关联行。
- GROUP BY 前过滤行用 WHERE，聚合后过滤组用 HAVING。
- UPDATE/DELETE 漏 WHERE 会影响大量行。
- 比较月份宜用 `[本月第一天, 下月第一天)`，避免月底时间精度边界；成绩模块已采用。

**易错题**：`SELECT * FROM table LIMIT 10` 每次一定是同十条吗？**答案**：没有排序就不保证。

## 7. JDBC、DataSource、连接池、Mapper

**它们是什么**：JDBC 是 Java 访问关系数据库的接口体系；驱动实现具体数据库协议；DataSource 提供连接；HikariCP 复用连接；MyBatis/MP 做 SQL、参数和对象映射。

**为什么需要**：建立连接有成本；请求不能每次无限开新连接；SQL 结果要转成 Java 对象。

**前端类比**：统一请求实例封装底层网络调用，但数据库连接可以被事务绑定、持有锁，不能仅按浏览器连接数理解。

**项目实际**：最大连接池 10、最小空闲 5、等连接超时 30000ms。它们是配置值，不是压测结论。

```text
Service → Mapper 代理 → MyBatis → JDBC Connection → PG 驱动 → PostgreSQL
                                 ↑ 由 HikariCP 复用
```

**坑**：最大连接数不是最大 HTTP 请求数；请求可能排队等待连接，也可能不访问数据库。扩大池不一定提速，数据库也可能已过载。事务中等待外部服务会延长连接/锁持有时间。

**易错题**：池只有 10 个连接，第 11 个请求必然立即失败吗？**答案**：不必然，可能等待连接释放；达到超时才失败。

## 8. MyBatis-Plus 与自定义 SQL

**它是什么**：减少通用 CRUD 样板的工具，不是替代数据库理解的黑盒。MyBatis 更接近 SQL 映射框架，不能套用 JPA 的所有概念。

**项目使用**：`BaseMapper<Location>` 提供通用操作；`LambdaQueryWrapper` 用方法引用构造条件；`@Select` 手写 bbox 查询。

```java
// 当前代码采用的条件表达方式，教学片段。
new LambdaQueryWrapper<ScoreRecord>()
    .eq(ScoreRecord::getUserId, ownerId)
    .orderByDesc(ScoreRecord::getPlayedAt)
    .orderByDesc(ScoreRecord::getId);
```

**为什么需要**：类型化字段引用减少拼错列名；但复杂统计、批量查询、索引优化仍需设计 SQL。

**常见坑**：

- `#{value}` 是值参数绑定，`${value}` 是文本替换，不能把用户输入直接放进后者。
- 自定义 SQL 不应默认依赖 MP 自动加 owner、deleted 或 status 条件，必须读实际 SQL。
- `updateById` 默认更新策略可能跳过 null；“set 字段为 null”不一定产生 SET column=NULL。
- `ScoreRecord` 对 venue/note/imageKey 使用 `FieldStrategy.ALWAYS`，是允许清空的真实例子；博客实体的可空关联没有同等声明，清空封面/分类应专项验证。
- `@TableField(exist=false)` 表示 ORM 不把该字段当普通数据库列读写，不表示数据库没有 geom。

**易错题**：前端传 null 清封面，Java 对象字段也为 null，就保证数据库清空吗？**答案**：不保证，还要看更新策略和 SQL。

## 9. 索引是什么，为什么不是越多越好

**它是什么**：数据库为某些检索方式维护的额外数据结构，减少扫描代价。索引还可用于唯一性约束、排序等。

**为什么需要**：照片、博客逐渐增加后，逐行扫描或排序会慢。索引需要占空间，并增加插入、更新、删除成本。

**前端类比**：用 Map 按 id 查对象比每次数组 find 更直接；数据库索引支持持久化、范围、复合键和更复杂的数据结构，不能直接等同 JS Map。

| 索引类型 | 主要用途 | 当前例子 |
|---|---|---|
| B-tree | 等值、范围、排序等 | user_id、played_at 等 |
| 复合索引 | 按多字段顺序组织 | `(user_id, status, published_at DESC)` |
| 部分索引 | 只索引满足条件的行 | `WHERE deleted=FALSE` 的公开文章索引 |
| 表达式索引 | 对计算结果建索引 | 合并文本 lower(...) 的 trigram 索引 |
| GiST | 地理等可扩展查询 | location.geom |
| GIN + pg_trgm | 文本片段匹配 | 博客搜索基础 |
| HNSW + pgvector | 近似向量检索 | photo_embedding.embedding，当前无完整检索接口 |

**项目里特别值得学**：博客已有“拼接后的 lower 文本”表达式索引，但当前查询是 title/excerpt/content 分别 lower LIKE 后用 OR 组合。不能仅看有 GIN 就宣称查询已经命中它。表达式索引要对应实际查询表达式，再看执行计划。[PG 表达式索引说明](https://www.postgresql.org/docs/15/indexes-expressional.html)

**坑**：为所有布尔列单独建索引；忽略选择性、数据分布和读写比例；误认为每个联合索引都能高效支持任意子集；在几十行测试数据上看到顺序扫描就判断索引无效。

**易错题**：数据库选择 Seq Scan 就一定错误吗？**答案**：不一定，小表或需要返回大量行时可能更便宜。

## 10. EXPLAIN 与慢查询

**它是什么**：EXPLAIN 展示优化器的计划；EXPLAIN ANALYZE 还会实际执行并记录运行数据。

**为什么需要**：优化要以扫描行数、耗时、排序、回表/缓冲等证据判断，不能凭“加了索引”自我确认。

**项目练习**：在隔离 PG 上对公开博客列表和月份筛选执行：

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, played_at
FROM score_record
WHERE user_id = 1 AND deleted = FALSE
  AND played_at >= TIMESTAMP '2026-10-01 00:00:00'
  AND played_at < TIMESTAMP '2026-11-01 00:00:00'
ORDER BY played_at DESC, id DESC
LIMIT 12;
```

**前端类比**：React Profiler 告诉你哪段渲染贵；执行计划告诉你数据库怎样取数据。两者都需要接近真实的数据规模。

**常见坑**：ANALYZE 用于写 SQL 会真的执行写入；线上重查询也有负载。本文示例仅为 SELECT，仍建议隔离练习。

**易错题**：给慢接口加数据库索引能解决全部耗时吗？**答案**：不能，可能主要耗在逐张 COS 检查或响应体过大。

## 11. 分页与稳定排序

**它是什么**：一次只返回一部分记录；offset 分页跳过前面的行；游标分页从上次排序位置继续。

**为什么需要**：限制响应、内存和数据库工作量；但深 offset 仍有开销。

**项目用法**：博客 pageSize 1～50；成绩 1～30；分页插件 maxLimit=50。成绩按 playedAt DESC 再 id DESC；图库当前返回全列表，没有分页。

**前端类比**：分页组件和虚拟列表不同。虚拟列表减少 DOM，不会自动减少网络与数据库查询；后端分页才限制取数范围。

**游标 SQL 教学例子**：

```sql
SELECT id, title, played_at
FROM score_record
WHERE user_id = 1 AND deleted = FALSE
  AND (played_at, id) < (TIMESTAMP '2026-10-20 20:00:00', 100)
ORDER BY played_at DESC, id DESC
LIMIT 12;
```

游标应包含所有排序键，并绑定筛选条件；当前 API 没有实现这类游标参数。

**坑**：只按非唯一时间排序会出现翻页重复或漏项；COUNT 总数也有代价；并发插入时 offset 翻页不等于同一快照。

**易错题**：前端只显示 12 行，但服务端取 10 万行再 slice，算分页完成了吗？**答案**：没有控制数据库和服务内存成本。

## 12. 事务与 ACID

**它是什么**：把一组数据库操作放进同一个提交/回滚边界。成功一起提交，失败按规则回滚数据库操作。

**为什么需要**：创建地点要同时创建照片并设置封面；保存比赛要同时更新主记录、逐局记录和图片顺序，不能留下半套数据。

**前端类比**：一次提交希望多个状态一起更新；但 React batching 只组织渲染，不能提供跨进程持久化和故障恢复。`Promise.all` 也不会回滚已成功请求。

| 属性 | 基础解释 | 项目理解 |
|---|---|---|
| A 原子性 | 事务内数据库修改按规则一起生效或撤销 | 地点和照片不能半成功 |
| C 一致性 | 合法状态经正确规则变成合法状态 | 需要约束和业务逻辑共同维护 |
| I 隔离性 | 并发事务间看到什么、怎样互相影响 | 级别不同，保证不同 |
| D 持久性 | 已提交结果在约定故障模型下持久保存 | 不替代备份、复制和灾难恢复 |

**项目实际**：`createLocation`、博客创建/发布/删除、成绩创建/更新/删除等标注 `@Transactional`。成绩更新先删除旧逐局/图片行再插入新行，依赖事务避免中间状态提交。

**教学流程**：

```text
开启事务
  插入地点，得到 id
  插入照片 A
  插入照片 B → 如果这里抛出运行时异常
  更新封面
提交

失败路径：回滚上述数据库修改；此前上传到 COS 的文件不在该数据库事务里。
```

**易错题**：有 `@Transactional` 就能自动删除失败业务上传的 COS 对象吗？**答案**：不能。

## 13. Spring 事务什么时候会失效或不按预期回滚

**项目版本相关规则**：按 Spring 6.1 默认语义，RuntimeException 和 Error 会触发默认回滚；受检异常默认不触发，除非配置 rollbackFor 等规则。[Spring 6.1 Transactional API](https://docs.spring.io/spring-framework/docs/6.1.8/javadoc-api/org/springframework/transaction/annotation/Transactional.html)

**常见坑**：

1. 自己 new 对象，没走 Spring 代理。
2. 同类内部调用方法，期望内部注解新建事务，但没经过代理。
3. 捕获异常后正常返回，未标记回滚。
4. 新线程执行数据库操作，想当然以为继承原线程事务。
5. 事务包太大，把上传、AI、长时间网络等待放进去。
6. 只回滚数据库，却认为内存缓存和文件也被恢复。
7. 看日志某条 INSERT 执行过，就认为一定已提交。

**传播行为是什么**：多个事务方法互相调用时如何组合。默认 REQUIRED 通常加入现有事务，否则新建；REQUIRES_NEW 创建独立事务，可能多占连接且内外提交结果不同。不要为了“确保事务”给每个方法都 REQUIRES_NEW。

**只读事务是什么**：给事务管理和数据库的读意图提示及相关优化选择，不应当作应用级禁止写入的万能安全开关。

**易错题**：内层 REQUIRES_NEW 成功提交，外层随后失败回滚，内层结果会撤销吗？**答案**：通常不会，它是独立事务；这可能正好违背整体业务要求。

## 14. 隔离级别、MVCC 与并发异常

**它是什么**：隔离级别规定一个事务可以看到其他事务哪些变化。MVCC 通过多个行版本支持并发读取，不代表没有锁。

**为什么需要**：同时编辑文章、同时插同名 slug、同时追加照片，都可能出现“我查询时是这样，写入时已经变了”。

**前端类比**：两个浏览器标签页都基于旧表单提交，后提交覆盖先提交；后端必须决定如何处理冲突。

| 现象 | 基础含义 | 项目可能场景 |
|---|---|---|
| 脏读 | 读到另一事务未提交的数据 | PG 常用级别不允许 |
| 不可重复读 | 同事务两次读同一行得到不同已提交结果 | 读文章后他人修改 |
| 幻读 | 相同条件查询结果集合变化 | 查询同名记录后另一个事务新增 |
| 丢失更新 | 基于旧值写回覆盖别人修改 | 两个编辑页面保存文章 |
| 写偏差 | 读一组约束后分别改不同记录使整体约束失败 | 将来有跨记录容量/预约规则时 |

PG 默认 Read Committed；PG 的 Read Uncommitted 实际按 Read Committed 处理；Repeatable Read 的实现保证也不能照搬其他数据库。隔离级别不是“高了就免费安全”，还会出现等待、冲突和需重试的失败。[PG15 隔离级别](https://www.postgresql.org/docs/15/transaction-iso.html)

**易错题**：每个保存方法都有事务，就不会覆盖旧表单吗？**答案**：不会自动避免，通常需要版本校验或锁等明确方案。

## 15. 乐观锁、悲观锁、唯一约束与死锁

**乐观锁是什么**：写入时检查版本是否仍然是读取时的版本；不符就报冲突。适合文章编辑等读多、冲突少场景。当前未发现 version 字段或 MP 乐观锁插件。

```sql
-- 教学方案：需要先新增 version 列，并让接口传递预期版本。
UPDATE blog_post
SET title = '新标题', version = version + 1
WHERE id = 10 AND user_id = 1 AND deleted = FALSE AND version = 3;
-- 受影响行数为 0：可能不存在、无权或版本冲突，需按契约区分。
```

**悲观锁是什么**：例如事务中 SELECT ... FOR UPDATE，锁住符合条件的行后再操作，适合短小的竞争更新。需要固定加锁顺序、控制事务时长、处理锁等待。

**唯一约束是什么角色**：同名 slug 竞争用 UNIQUE 最终兜底；仅锁一个不存在的“未来行”通常不能解决创建竞争。

**死锁是什么**：A 等 B 持有的锁，B 又等 A 的锁，数据库需打断其中事务。应用要识别适合重试的失败，且只在整个操作幂等或安全时有限重试。

**前端类比**：乐观锁像提交时带上初始版本；与“乐观 UI 提前显示成功”是不同概念。后者可以与任一后端并发策略组合。

**项目坑**：追加照片按 count 决定起始排序，删除造成空洞或并发追加时可能重复顺序。即使用 max+1，两个请求仍可同时得到同一个 max，需要约束和并发策略。

**易错题**：加 synchronized 能保证两个 Docker 后端实例不同时创建 owner 吗？**答案**：不能，它只控制同一 JVM 对象；数据库约束仍必要。

## 16. 逻辑删除、物理删除、级联和文件删除

**它们是什么**：逻辑删除改 deleted 标记；物理删除移除数据库行；外键级联在父行真实删除时按规则删除子行；对象存储删除是另一套 API。

**为什么需要**：页面不显示、数据库不可查询、数据可恢复、文件不再计费、隐私已清除，是不同目标。

**项目实际**：

- Location/Photo/BlogPost/ScoreRecord/GalleryEntry 有逻辑删除。
- 地点删除当前只对父 location 调用 deleteById；没有循环逻辑删除照片或删除 COS 对象。
- 成绩主记录逻辑删除时，score_frame/score_image 的 ON DELETE CASCADE 不会触发，因为没有物理 DELETE 父行。
- 博客删除显式删除 post_tag 关系，再逻辑删除文章。
- 照片删除后封面 id 可能仍指旧照片；展示逻辑会从剩余照片回退选择，但这不等于字段已修复。

**前端类比**：把 item.hidden=true 不等于从数组删除，更不等于服务器删除文件。

**坑**：把软删除当备份；只在 ORM 自动查询过滤 deleted，自定义 SQL 忘过滤；逻辑删除后唯一约束仍占值；以为级联会跟着 update deleted 自动生效。

**易错题**：照片从页面消失，就停止 COS 存储计费了吗？**答案**：不一定，文件可能仍在。

## 17. Flyway 迁移、初始化脚本与 H2 schema

**它们是什么**：初始化脚本用于建立起始数据库；迁移按版本演进结构和数据；H2 schema 是本地/测试替代环境的建表路径。

**为什么需要**：线上数据库不是每次部署重建；新代码需要逐步升级旧数据结构，且记录执行历史。

**项目当前路径**：

```text
新 PostgreSQL 空数据卷
→ Postgres 镜像初始化时运行挂载的 init.sql
→ 后端 production 启动 Flyway
→ 按基线 1 和 V2～V7 迁移演进

本地默认 H2
→ schema-h2.sql
→ 默认关闭 Flyway
```

init.sql 里已包含部分后续结构，V2/V3 使用 IF NOT EXISTS 等兼容；V4～V7 另建成绩表。当前 baselineVersion=1 不能理解成仓库一定存在 V1 文件。

**前端类比**：前端代码更新可以覆盖静态文件，数据库却带着用户长期数据，不能像 dist 那样随意清空重建。

**常见坑**：

- 修改 init.sql 不会自动改已有 PG volume。
- 已应用迁移不要直接修改历史文件，新增 V8 等新迁移并在隔离库演练。
- `baseline-on-migrate` 便利但会掩盖选错库的危险，生产应清楚目标库与基线。
- 新增 NOT NULL 列前，先考虑旧数据回填；大表建索引和重写数据可能长时间锁表。
- 应用回滚不自动回滚数据库；采用先扩展兼容、迁移数据、再收紧/删除旧结构的流程。

**易错题**：改 H2 schema 后测试通过，PG 是否已具备新列？**答案**：没有，需正式 PG 迁移及验证。

## 18. H2 不是 PostgreSQL 的完整替身

**它是什么**：H2 提供轻量数据库与部分兼容模式，便于本地和测试，不是 PG 的同一实现。

**项目差异**：H2 schema 没有 PG 的完整 PostGIS/向量/GIN/HNSW 功能；SQL 方言、排序、约束、锁、时间类型、迁移路径、执行计划都可能不同。

**为什么需要**：快速业务测试用 H2 很方便；发布前还要用真实 PG 验证迁移、查询、空间/向量能力和并发。

**前端类比**：jsdom 测试不等于真实 Chrome、Safari 测试，Mock 能覆盖一类问题，不能代替全部平台行为。

**易错题**：MODE=PostgreSQL 就能测试 PostGIS 空间索引吗？**答案**：不能。

## 19. 地理坐标、PostGIS 与坐标系

**它是什么**：PostGIS 为 PG 增加空间类型与函数；坐标必须带正确语义。WGS84、GCJ-02、BD-09 不能只因都长得像经纬度就混用。

**项目实际**：PG 触发器从 longitude/latitude 生成 SRID 4326 geography；当前 bbox Mapper 直接用两列 BETWEEN，没有调用 geom 或 ST_DWithin。使用高德地图时应核验坐标系转换边界；本次源码阅读不证明当前每条坐标都已正确转换。

**为什么需要**：混用坐标系会偏移；交换纬经会落到错误位置；跨日期变更线的 bbox 不能总用简单 min/max 理解。

**前端类比**：CSS 像素、设备像素和地图投影坐标都需要正确单位；“都是数字”不等于可以相加比较。

**教学空间查询**：

```sql
-- 仅适用于坐标确为 WGS84 的隔离 PG/PostGIS。
SELECT id, name
FROM location
WHERE user_id = 1 AND deleted = FALSE
  AND ST_DWithin(
    geom,
    ST_SetSRID(ST_MakePoint(120.155, 30.245), 4326)::geography,
    5000
  );
```

这里 geography 距离参数以米解释，geometry 的距离单位则受坐标参考系统影响，参见 [PostGIS ST_DWithin](https://postgis.net/docs/ST_DWithin.html)。当前接口尚未实现此附近查询。

**易错题**：给 GCJ-02 数字标上 SRID 4326 就完成转 WGS84 吗？**答案**：不是，标注和实际坐标转换是两件事。

## 20. 数据生命周期与建模复盘

新功能建表前依次问：谁拥有数据？创建与修改规则是什么？哪些值唯一？删除后要恢复还是彻底清除？时间含义是什么？哪些查询最频繁？需要哪些约束和索引？旧数据怎样迁移？文件与缓存何时清理？

这比先背一组数据库面试题更容易建立项目判断力。当前三个模块已覆盖一对多、多对多、软删除、发布状态、聚合一致性、兼容迁移等核心练习点。
