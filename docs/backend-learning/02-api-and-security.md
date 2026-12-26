# 02 接口契约、校验、错误处理与登录安全

## 1. API 与 REST

**它是什么**：API 是程序之间约定好的调用接口；REST 是围绕资源及统一接口组织服务的一种架构风格。写 JSON 接口不自动等于满足所有 REST 约束。

**为什么需要、解决什么**：前端需要明确“向哪里、用什么方法、传什么、收到什么”；后端内部重构时，可以保持外部契约稳定。

**前端类比**：组件 props 和回调是组件接口；HTTP API 是跨进程的接口，不能直接传 DOM、函数或任意 Java 对象。

**项目实践**：`GET /api/locations` 读资源；`POST /api/locations` 创建；博客的 `/publish` 是显式的业务动作。不要把 `POST=新增、PUT=修改` 当作完整的 HTTP 定义。

| 方法 | 一般语义 | 项目例子 | 应理解的边界 |
|---|---|---|---|
| GET | 获取表示 | 地点、博客、比分列表 | 不用 GET 发起业务删除 |
| HEAD | 类似 GET，但没有响应体 | 本项目未显式定义专用接口 | 框架可能支持；Security 方法匹配仍应检查 |
| OPTIONS | 描述通信选项；浏览器可用于预检 | Security 放行 OPTIONS | 放行预检不代表实际请求有权限 |
| POST | 由目标资源处理提交内容 | 登录、创建、发布、上传 | 默认不能假设重复执行安全 |
| PUT | 创建或替换目标资源状态的常用语义 | 当前地点更新实际为非 null 字段合并 | 当前实现与完整替换语义不同，契约要说明 |
| PATCH | 部分修改 | 当前未提供 | 引入需处理字段缺省、null、清空 |
| DELETE | 删除目标关联 | 逻辑删除地点或文章 | 重复删除可返回不同状态，最终效果仍可幂等 |

“安全方法”指客户端没有请求业务状态变化；“幂等”指重复执行的预期效果与执行一次相同，不要求每次返回相同内容。[HTTP 语义规范](https://www.rfc-editor.org/rfc/rfc9110.html)明确区分这两者。

**易错题**：第二次 DELETE 返回 404，第一次返回 200，还能幂等吗？**答案**：可以，两次之后资源都处于已删除状态。

## 2. 路由与参数绑定

**它是什么**：路由用 HTTP 方法和路径找到处理方法；参数绑定把 URL、头、JSON 或表单转换成 Java 方法参数。

**项目源码**：`LocationController`、`BlogController`、`ScoreRecordAdminController`。

```java
// 现有项目结构的教学摘录。
@GetMapping("/{id}")
public ApiResponse<LocationDetailVO> detail(@PathVariable Long id) { /* ... */ }

@GetMapping
public ApiResponse<List<LocationVO>> list(@RequestParam(required = false) String bbox) { /* ... */ }

@PostMapping
public ApiResponse<Map<String, Long>> create(@Valid @RequestBody LocationCreateRequest request) { /* ... */ }
```

片段省略方法体，不能单独编译；可运行的完整网络示例见第 07 章。

| 输入来源 | 注解 | 示例 |
|---|---|---|
| 路径片段 | `@PathVariable` | `/posts/123` 的 123 |
| 查询字符串 | `@RequestParam` | `?page=2&q=java` |
| JSON 请求体 | `@RequestBody` | `{ "title": "..." }` |
| multipart 文件部分 | `@RequestPart` 或 `@RequestParam` | 名为 `file` 的部分 |
| 已认证身份 | `@AuthenticationPrincipal` | JWT 解析后的 principal |
| 请求头 | `@RequestHeader` | 扩展时可读取 `If-Match` 等 |

**为什么需要**：查询参数和 JSON 请求体不是一回事；不匹配会出现缺参数、类型转换失败或 415。

**前端类比**：React Router 的 params 与 `URLSearchParams` 也分来源；服务端还有请求体反序列化。

**常见坑**：`/api/blog/posts/{slug}` 接收字符串，管理端 `/api/admin/blog/posts/{id}` 接收数字；不要把 slug 当 id。浏览器发 FormData 时通常让浏览器生成 Content-Type 和 boundary，不手写一个缺 boundary 的表单头。

**易错题**：JSON 里传 `{"page":2}`，一定能绑定 `@RequestParam long page` 吗？**答案**：不能，当前注解期望查询参数或对应表单参数，不是 JSON 字段。

## 3. JSON 序列化与数据类型

**它是什么**：Jackson 把 JSON 转 Java 对象，叫反序列化；把 Java 对象转 JSON，叫序列化。

**为什么需要**：网络传的是字节，不是内存对象引用。双方要统一字段名、类型、空值和时间格式。

**项目使用**：请求的 `contentMarkdown` 对应 DTO 字段；数据库的 `content_markdown` 又经映射变成 Java 字段，网络和数据库不必用同一种命名。

**前端类比**：`JSON.parse/stringify`，但 Jackson 还会依据 Java 类型做转换。TypeScript 的 `as SomeType` 不等价于 Jackson 或 schema 校验。

**常见坑**：

- Java Long 最大值超过 JS 安全整数范围；ID 变大时应约定用字符串传输，不能等精度丢失后补救。
- `undefined` 不会以普通 JSON 字段值发送；null、空字符串、缺字段是不同状态。
- `LocalDateTime` 没有时区；浏览器 `Date` 和 ISO 字符串不能随意互换。
- 字段设置为 String 不代表能直接解析成合法日期；当前地点 Service 用 `LocalDate.parse`，错误日期可能落入通用 500 处理。

**易错题**：前端声明 `id: number` 会让后端 Long 自动不超安全范围吗？**答案**：不会。

## 4. DTO、VO、Entity 与过度绑定

**它们是什么**：DTO 用来传递数据，本项目常以 `Request` 命名入参；VO 是面向页面的返回对象；Entity 表示持久化模型。名称是项目约定，不是 Java 强制规则。

**为什么需要、解决什么**：请求可写字段、数据库保存字段、页面需读字段往往不同。把 Entity 全部给客户端修改，会让 `userId`、`status`、`deleted` 等敏感字段混入输入边界。

**前端类比**：表单值、接口提交类型、页面 view model 分开设计，避免把整个全局状态直接交给一个表单修改。

| 模型 | 现有示例 | 特点 |
|---|---|---|
| 请求 | `LocationCreateRequest` | 有 `photos`、`coverIndex` 等操作输入 |
| 实体 | `Location` | 有 userId、deleted、createdAt 等持久化字段 |
| 列表返回 | `LocationVO` | 有封面 URL 和照片数 |
| 详情返回 | `LocationDetailVO` | 有完整照片列表 |

**项目实践**：Service 负责明确复制允许的字段，建立 Entity，再构建 VO 返回；客户端不能通过新增一个 `userId` 字段改变保存对象的所有者。

**坑**：命名为 DTO 不自动安全，仍需判断它允许哪些字段；返回 Entity 也不一定立刻泄露，但会让持久化结构和 API 耦合并增加风险。

**易错题**：VO 和 Entity 字段暂时一样，可以认为永远不必区分吗？**答案**：不能，决定依据是职责与演化边界，而不是今天字段是否重复。

## 5. 三层校验：结构、业务、数据库

**它是什么**：结构校验检查类型和单字段范围；业务校验检查上下文规则；数据库约束保证最终存储的一致性。

**为什么需要**：前端可以被绕过；单字段合法不代表整体业务合法；并发下，先查询再判断也可能同时通过。

**项目中的完整例子：比赛比分**：

1. DTO：比分非 null，0～99；名字非空；图片最多 20 张；逐局最多 35 局。
2. Service：总比分不能 0:0；单局不能平分；逐局胜局数等于总比分；图片属于当前用户且能确认存在。
3. 数据库：总比分非负、总和大于 0；局分 0～200 且不相等；同一比赛的局号唯一。

**前端类比**：表单字段 rules + 提交时交叉校验 + 服务端最终保存约束；数据库是跨请求的最终约束，不是 another 表单校验。

| 注解 | null 情况 | 作用 |
|---|---|---|
| `@NotNull` | 不允许 | 非空引用；空字符串/空集合不一定被拒绝 |
| `@NotEmpty` | 不允许 | 字符串/集合等必须有内容；空格字符串仍需注意 |
| `@NotBlank` | 不允许 | 字符串不能全是空白 |
| `@Size` | 通常允许 null | 长度或集合大小，必要时叠加非空约束 |
| `@Min/@Max` | 通常允许 null | 数值范围，不替代 `@NotNull` |
| `@Valid` | 级联校验 | 进入嵌套对象；是否禁止 null 元素需另定 |

**当前不完整的地方**：地点创建只要求照片列表非 null，空列表仍可通过；经纬度只检查非 null，没有范围约束；更新与追加照片没有同等完整的 `@Valid` 边界。数组项也要考虑 null、数量上限、字段长度和文件确权。

**教学改进片段，尚未修改项目**：

```java
public record CoordinateInput(
    @jakarta.validation.constraints.NotNull
    @jakarta.validation.constraints.DecimalMin("-180.0")
    @jakarta.validation.constraints.DecimalMax("180.0") Double longitude,
    @jakarta.validation.constraints.NotNull
    @jakarta.validation.constraints.DecimalMin("-90.0")
    @jakarta.validation.constraints.DecimalMax("90.0") Double latitude
) {}
```

还需约定坐标系、bbox 四个值的大小关系、非有限数、跨日期变更线等语义，不能只加两个范围注解就认为结束。

**易错题**：双方比分都是合法的 0～99，就能保存 0:0 吗？**答案**：不能，交叉字段业务规则还会拒绝。

## 6. HTTP 状态码与业务码

| 状态 | 一般含义 | 在本项目应该怎样理解 |
|---|---|---|
| 200 | 请求成功 | 多数现有成功接口 |
| 201 | 创建成功 | 可作为未来契约选择，当前多数创建返回 200 |
| 204 | 成功，无响应体 | 不能再让 Axios 解包 JSON；当前删除仍返回包装 |
| 400 | 请求错误 | DTO 校验、业务输入错误 |
| 401 | 缺少有效认证 | token 缺失、无效或过期 |
| 403 | 已理解请求但拒绝 | 权限或对象归属不足；身份上下文要看实际路径 |
| 404 | 资源不存在 | 也可用于隐藏其他用户资源的存在性 |
| 409 | 当前状态冲突 | 可用于并发版本、唯一冲突等，尚未系统映射 |
| 413 | 请求体过大 | 上传层拒绝 |
| 415 | 媒体类型不支持 | JSON 与 multipart 类型不匹配 |
| 429 | 请求太频繁 | 有异常类和处理器，未发现实际限流算法 |
| 500 | 服务内部错误 | 不应把常规输入错误都归入它 |
| 502/503/504 | 代理/上游不可用或超时等 | 需看 Nginx 和服务日志，不能只查 Controller |

**为什么区分两层码**：HTTP 状态供浏览器、代理、监控、客户端通用处理；业务码可以表达更细的领域原因。当前 `code=0` 表示业务成功，错误多用类似 HTTP 数字。

**项目使用**：`GlobalExceptionHandler` 将 `BusinessException` 映射为对应 HTTP 状态及响应包装；Security 未登录入口自行写出 401 JSON。

**常见坑**：认为所有错误都已统一。当前缺少专门的 JSON 格式错误、路径参数类型错误、日期解析错误、唯一约束冲突等映射，部分可能成为通用 500。代理产生的 HTML 错误也不保证有 `{message}`。

**易错题**：接口总返回 HTTP 200，只在 body 放 code=401，会怎样？**答案**：通用 HTTP 客户端、监控和当前前端按 HTTP 401 清登录态的逻辑可能无法正确响应。

## 7. 统一异常处理

**它是什么**：业务通过抛异常表达失败，由集中处理器转换成 HTTP 响应；不是让每个 Controller 都写一遍 try/catch。

**为什么需要**：减少重复、保持错误格式、隐藏堆栈和内部信息，同时在服务端留下排查证据。

**前端类比**：Axios 错误拦截器集中把网络错误转成 UI 友好的消息；React Error Boundary 的捕获范围与网络拦截器不同，服务端也有范围边界。

**项目实际**：`BusinessException extends RuntimeException`；通用未知异常记录完整服务端日志，对客户端返回“系统异常，请稍后重试”。

**坑**：捕获异常后返回 success；返回原始 SQL、文件路径或密钥；把 warn 当成无须监控；全局兜底 500 只是最后防线，不是所有异常都应归 500。

**易错题**：catch 住插照片异常后继续正常 return，事务一定回滚吗？**答案**：不一定。异常没有传播给事务边界，也没有显式标记回滚时，可能提交部分结果。

## 8. 认证 Authentication 与授权 Authorization

**认证**回答“你是谁、凭证是否有效”；**授权**回答“这个身份能做什么”。还需要**对象级授权**：这条记录是否属于你。

**为什么需要**：登录过的普通用户不应自动成为管理员；管理员 A 也不应随意读取私有租户 B 的数据。

**前端类比**：页面路由守卫和按钮权限只是 UI；后端的权限检查必须对直接 HTTP 调用也生效。

**项目实际边界**：

- 单管理员登录，由配置中的用户名和 BCrypt 哈希验证。
- 验证后的 JWT 在过滤器中被授予 `ROLE_ADMIN`；不是读取完整的动态权限体系。
- 博客与成绩管理路由要求 ADMIN。
- 地图写入和 COS 路由要求已认证；地图数据由 `SiteOwnerService` 指向站点所有者。
- 博客与成绩管理方法用 principal 的 userId 检查资源归属。

**常见坑**：已有 app_user 表、有 userId、有 role 字段，就宣称完成了注册、多用户和动态 RBAC。当前仍是单站点管理员模型，扩展注册前必须重审 token 角色和地图固定 owner 的用法。

**易错题**：JWT 有 uid=2，是否代表它可以删除 id=100 的文章？**答案**：还要查询文章并检查它的 userId 是否匹配。

## 9. BCrypt：密码应该如何保存

**它是什么**：适合密码校验的一类带盐、带计算成本的单向哈希算法。登录时用 `matches(明文, 已存哈希)` 验证，而不是解密出原密码。

**为什么需要**：数据库或配置泄露时，不应直接暴露明文密码；普通快速摘要不适合抵抗大量密码猜测。

**前端类比**：没有直接等价物。不要把它当成前端 Base64 编码，也不要以为浏览器先 MD5 一次就能替代服务端密码哈希和 HTTPS。

**项目实际**：`WebSecurityConfig` 注册 BCryptPasswordEncoder；`AuthService` 读取 `ADMIN_PASSWORD_HASH`，并不从 app_user.password_hash 验证管理员密码；站点 owner 行使用禁用登录占位值。

**坑**：每次 `encode` 结果可能不同，因为盐不同；不能比较两次 encode 的字符串是否相等。哈希不能放在前端。泄露哈希仍需重置密码、评估凭证风险。

**易错题**：同一密码两次 BCrypt encode 不相同，是算法坏了吗？**答案**：不是，使用 matches 验证即可。

## 10. Cookie、Session、JWT、Bearer 的区别

| 概念 | 它是什么 | 主要职责 | 常见误区 |
|---|---|---|---|
| Cookie | 浏览器保存并按规则自动附带的小数据 | 传输/保存会话标识等 | Cookie 本身不是登录方案 |
| Session | 服务端保存会话状态的机制 | 通过不透明标识查会话 | 多实例要考虑共享存储和失效 |
| JWT | 有结构的令牌格式 | 携带可验证 claims | 不等于加密，也不天然支持撤销 |
| Bearer | 持有凭证即可使用的认证方式 | 常通过 Authorization 头提交 | 不校验持有者本人，泄露可被滥用 |

**为什么需要区分**：JWT 可以放 Cookie；Session ID 也可以通过不同方式传输。格式、传输位置、服务端状态，是不同设计维度。

**项目用法**：当前把 JWT 存 localStorage，用请求拦截器放到 Authorization，不以登录 Session 保存状态。`STATELESS` 说明 Security 不用 Session 维持认证，不代表整个系统没有数据库状态。

**方案比较**：单体站点若重视立即退出和统一会话管理，服务端 Session 是合理方案；跨服务校验可用短期 JWT，但要管理密钥、有效期和撤销；Cookie HttpOnly 可减少脚本直接读取 token 的机会，但需同时设计 CSRF，XSS 仍可能借用户浏览器发请求。

**易错题**：用了 JWT 就绝对不能用 Redis 吗？**答案**：可以用 Redis 做撤销、限流、会话版本等，只是设计不再是完全不查服务端状态的认证。

## 11. 当前登录完整链路

```text
登录表单提交用户名密码
→ AuthController 的 @Valid 校验
→ AuthService 比较配置用户名并用 BCrypt matches 验证
→ SiteOwnerService 获取或创建 owner 行
→ JwtService 生成含 sub/uid/iat/exp 的 HS256 token
→ 浏览器 localStorage 保存 token
→ Axios 给后续请求加入 Authorization: Bearer ...
→ JwtAuthenticationFilter 校验签名与过期时间
→ 创建认证身份并放入 SecurityContext
→ Security 检查路由权限
→ Service 检查目标对象归属
```

**JWT 细节**：当前用 HMAC-SHA256 自行实现签名和验签；签名由共享密钥持有者计算。payload 是 Base64URL 编码，能被读取；不要放密码和敏感资料。官方安全资料也强调签名不提供保密性。[OWASP JWT 指南](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)

**当前缺口**：未发现 refresh token、服务端 logout 撤销、token 黑名单、会话版本、多因素认证或完整 issuer/audience/kid/密钥轮换治理；只清 localStorage 不能让已复制的 token 立即失效。当前 JwtService 不是成熟 JWT 库的全部功能替代品。

**项目实践建议**：继续学习时可使用成熟验证库或 Spring Security 对应能力，明确算法白名单、预期签发者/受众、时间声明、密钥强度及轮换。不必为了学习先手写完整安全协议。

**易错题**：把 payload 里的 uid 改成别人 id，再 Base64URL 编码，能通过当前验签吗？**答案**：不知道密钥就无法生成匹配签名，应当失败。若线上使用公开默认密钥则破坏此前提，因此必须检查实际部署配置；本次没有读取真实密钥。

## 12. Security 过滤器链、中间件、拦截器

**它是什么**：在请求进入业务前执行公共处理。Servlet Filter 位于更外层；Spring MVC Interceptor 处在 MVC 调用链；AOP 代理围绕 Bean 方法。

**为什么需要**：身份、跨域、日志等不应每个接口复制。

**前端类比**：中间件洋葱模型或请求拦截器；注意三种机制的执行层次不同。

**项目实际**：`JwtAuthenticationFilter extends OncePerRequestFilter`，在常用用户名密码过滤器位置之前加入。坏 token 会清上下文，再由路由授权决定是否拒绝；所以一个公开 GET 即使带失效 token，也可能仍可匿名成功。

**重要边界**：`WebSecurityConfig` 最后是 `anyRequest().permitAll()`。这不表示现有管理员接口完全无保护，但意味着今后新增且未匹配规则的路由可能默认公开；应为每个新端点写权限验收。若改为默认拒绝，还要明确静态资源、公开入口、错误分发等必要规则，不能盲改一行。

**易错题**：失效 token 访问公开博客列表，必须返回 401 吗？**答案**：按当前过滤器和路由规则，不一定。

## 13. CORS 与同源

**它是什么**：浏览器的跨源资源共享规则；源由协议、主机和端口共同确定。

**为什么需要**：3000 的开发页面直接请求 8080 时跨源；后端通过允许来源等响应头告诉浏览器是否允许脚本访问响应。

**前端类比**：这是浏览器网络边界，前端已接触过，但需要补上服务器响应的一半。

**项目实际**：`CorsConfig` 为 `/api/**` 和 `/uploads/**` 声明来源白名单；Vite proxy 和 Nginx 把 API 放在同源路径，可减少浏览器跨源调用；COS 直传还需要存储桶自身的 CORS 配置，应用 API 的 CORS 不能替它配置。

**坑**：

- CORS 不会阻止 curl、脚本或其他后端调用你的接口，不能代替认证。
- Authorization 和 application/json 等可触发预检；OPTIONS 成功不代表 POST 有权限。
- `localhost` 与 `127.0.0.1` 是不同主机名；HTTP 与 HTTPS 是不同源。
- 需要 Cookie 凭证时还要设计 credentials、具体允许来源与 Cookie 属性，不能简单所有地方 `*`。

**易错题**：删除 CORS 来源就能防止别人调用公开 GET 吗？**答案**：不能，只影响符合浏览器 CORS 机制的脚本访问。

## 14. CSRF、XSS、SQL 注入、IDOR、SSRF

| 威胁 | 是什么、解决方式 | 本项目关联 | 误区与易错题答案 |
|---|---|---|---|
| CSRF | 借浏览器自动附带的凭证发起非用户本意请求；需按凭证传输设计防护 | 当前关闭 CSRF，使用主动注入 Bearer | “无状态必然免疫”错误；改成 Cookie 后必须重审 |
| XSS | 不可信内容成为页面可执行脚本；需安全渲染、编码、CSP 等 | Markdown 渲染有危险协议过滤，未开启 raw HTML 插件 | React 默认转义不是所有场景都安全；localStorage token 可被同源脚本读取 |
| SQL 注入 | 输入被拼成 SQL 语法；用参数化查询与受控标识符 | Mapper 使用 `#{}`；查询 apply 使用参数占位 | “用了 ORM 就绝不注入”错误；动态拼排序字段也要白名单 |
| IDOR/对象越权 | 换一个 id 就访问他人资源；服务端检查 owner | requireOwnedPost/owned 等 | token 有效不代表任意资源都可写 |
| SSRF | 服务端按用户 URL 访问内部或敏感网络；需严格允许范围和解析/重定向校验 | 将来加入远程图片抓取、AI URL 输入时需重点设计 | 当前返回 URL 不自动等于 SSRF；关键是服务端是否替用户访问 |
| 路径遍历 | 输入 `../` 等逃出文件目录；规范化并限制根目录 | COS 本地路径有 normalize/startsWith | 仅删一次 `../` 不充分，还要考虑符号链接与部署权限 |
| 暴力猜密码 | 大量尝试凭证；限流、告警、二次验证 | 当前未见登录限流实现 | 有 429 异常类不等于已限流 |
| 敏感信息暴露 | 日志、前端 bundle、错误响应或 Git 泄露密钥 | .env、JWT secret、COS 长期密钥 | .gitignore 不会删除已提交的历史秘密 |

不要因本表列出威胁就推断项目已经发生攻击；这是理解现有边界与设计扩展所需的知识。CSRF 机制可核对 [Spring Security 官方说明](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)。

## 15. 从单管理员扩展到用户系统，还差什么

**当前未实现的功能**：注册、邮箱验证、找回密码、改密、封禁、用户资料、刷新令牌、会话撤销、细分角色/权限、第三方登录、租户隔离。

**这些是什么、何时需要**：让更多人各自管理数据时，就不再能把所有请求都当作 owner；需要账户生命周期、身份凭证管理和数据授权。OAuth2 主要是授权框架；OIDC 在其上提供身份认证协议，不能简单把 OAuth2 访问令牌当作用户身份全部证明。

**前端类比**：单一全局状态升级为按用户隔离的状态空间，但真正隔离必须在后端查询、写入、对象存储、缓存键和任务里都贯彻。

**项目落地顺序**：先明确角色和数据归属 → 所有查询限定 userId → 数据库唯一约束按租户设计 → token 和角色解析改造 → 注册与凭证生命周期 → 安全回归和迁移。

**常见坑**：只增加一个注册 Controller，原 JWT Filter 仍把所有 token 授予 ADMIN；地图仍写固定 owner；公开读接口误读所有用户私有数据。

**易错题**：有 user_id 列就完成多租户隔离了吗？**答案**：没有，每个访问路径以及缓存、异步任务都必须执行相应边界。

## 本章掌握标准

能定义一份完整 API 契约；能分清 401、403、404；能解释密码哈希、JWT 签名与 Cookie；能指出当前单管理员模型的边界；能为新路由列出匿名、有效身份、失效凭证、他人资源四类验收。
