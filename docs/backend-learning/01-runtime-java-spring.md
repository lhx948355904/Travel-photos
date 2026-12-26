# 01 从浏览器到 Java 后端：运行时、语言和 Spring

核对日期：2026-10-31。本文描述仓库源代码，运行中的服务器状态需要单独检查。

## 1. 后端到底是什么

**它是什么**：在用户浏览器之外运行、接收请求并执行规则的程序。这里主要指 `backend` 里的 Java 程序。广义的服务端还包括 Nginx、数据库和对象存储。

**为什么需要**：浏览器由使用者控制，代码可以被查看和修改；关闭浏览器后，内存也不会替所有访客保存公共数据。管理员密码、COS 永久密钥、全站共享照片、文章发布规则，需要由服务端管理。

**解决的问题**：可信地执行权限与业务规则，集中保存数据，让多个客户端看到一致的结果。

**前端类比**：React 组件管理一个页面的状态；后端管理许多用户共同访问的长期状态。但后端也会重启，不能把长期数据只放在 Java 字段里。

**项目怎么用**：浏览器向 `/api/blog/posts` 请求文章，`BlogController → BlogService → BlogPostMapper → 数据库` 查询已发布文章。

**常见坑**：有后端接口不等于已完成数据持久化；把数据库查询结果暂存在 Java 对象中，也不等于数据已经写进数据库。

**易错题**：浏览器中修改 `isAdmin=true` 能获得真实管理权限吗？**答案**：只能改变前端显示；后端仍然校验请求里的凭证和资源归属。

## 2. 机器、操作系统、进程、线程、端口

| 概念 | 从零理解 | 本项目例子 | 容易混淆的地方 |
|---|---|---|---|
| 机器/云服务器 | 提供 CPU、内存、磁盘和网络的计算机 | 部署 Docker 的主机 | 云服务器也是计算机，仍会磁盘满、进程退出 |
| 操作系统 | 管理进程、文件、网络等资源的软件 | 本机 Windows，部署文档描述 Ubuntu | Docker 镜像不等于完整虚拟机 |
| 进程 | 一个正在运行的程序实例 | `java -jar app.jar` | 两次启动会产生两个独立进程 |
| 线程 | 进程内执行任务的执行单元 | Web 请求处理线程 | 多个线程可以共享同一个 Service 对象 |
| 端口 | 同一网络地址上区分服务的入口编号 | Vite 3000、HTTP 后端 8080、PG 5432 | 前端页面端口和数据库端口用途不同 |
| socket | 代码使用网络通信的抽象 | Tomcat 接收 HTTP 连接 | 监听端口不证明业务已准备好 |
| localhost | 当前所在网络环境的回环地址 | 浏览器中的本机；容器中的容器自己 | 后端容器中 `localhost` 不是数据库容器 |

**为什么要学**：访问失败常常还没到 Controller：端口没监听、域名指错、容器网络不通，都可能表现为前端网络错误。

**前端类比**：浏览器一个页面里有主线程和 Worker；后端同样有并发执行，但许多请求会同时调用同一个对象。不能把 Java Service 想象成“每位访客独享的组件实例”。

**实际检查**（只读 PowerShell）：

```powershell
Test-NetConnection 127.0.0.1 -Port 8080
Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
```

**坑**：端口连得上，只代表有程序接受连接，不代表是你想要的版本，也不代表数据库、COS、业务规则可用。

**易错题**：两个后端实例能共享 `private List<?> records` 吗？**答案**：不能，进程内存互相独立；共享数据应由数据库、缓存服务等承担。

## 3. HTTP 请求和响应

HTTP 定义客户端怎样请求资源、服务端怎样返回结果。下面用便于阅读的 HTTP/1.1 文本形式展示；浏览器实际也可能使用 HTTP/2 或 HTTP/3。

```http
GET /api/scores?page=1&pageSize=12&month=2026-10 HTTP/1.1
Host: localhost:8080
Accept: application/json

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"code":0,"message":"success","data":{"items":[],"page":1,"pageSize":12,"total":0,"totalPages":0}}
```

把它拆开：

1. **方法**：GET 表示读取，POST 常用来提交创建或动作。
2. **路径**：`/api/scores` 选择资源。
3. **查询参数**：分页、搜索、月份等选项。
4. **请求头**：内容类型、期望格式、Authorization 等元信息。
5. **请求体**：创建记录时提交的 JSON，或上传时的二进制表单。
6. **响应状态**：200、400、401、404、500 等 HTTP 层结果。
7. **响应头和响应体**：缓存规则、数据格式、实际业务数据。

**为什么需要**：前后端可以用不同语言实现，只要遵守同一接口契约就能通信。HTTP 不要求 Java 对端一定是 TypeScript。

**前端类比**：调用函数时有函数名、参数和返回值；HTTP 是跨网络的调用，还多了超时、鉴权、序列化、重试等失败因素。

**项目实践**：`frontend/src/api/request.ts` 设置 `/api` 为默认 baseURL，注入 Bearer token，并把 `{code,message,data}` 解包为 `data`。

**常见坑**：Network 中服务器返回完整包装，组件收到的却是拦截器解包后的内容；两者不能混用。`fetch` 对 HTTP 404 不会自动 reject，要检查 `response.ok`；Axios 默认把非 2xx 交给错误处理。

**易错题**：HTTP 200 能保证 `data` 是期望结构吗？**答案**：不能；还需检查业务协议和字段。TypeScript 类型声明本身不会校验网络响应。

## 4. 域名、DNS、TCP、TLS、HTTPS 分别负责什么

**它们是什么**：DNS 把域名解析为地址；TCP 提供有序可靠的字节流连接；TLS 为连接提供加密与对端身份验证；HTTPS 是使用 TLS 保护的 HTTP。HTTP/3 使用 QUIC，不能把所有 HTTP 都理解成 TCP。

**为什么需要**：用户用域名访问站点，不应知道容器地址；登录密码和 token 不应以明文在公网传输。

**项目使用**：`nginx/default.conf` 的 80 端口重定向到 HTTPS，443 使用证书接收请求，再通过内部网络转发给后端 8080。

**前端类比**：URL 是资源地址；TLS 保护传输通道。类似你把包裹交给带身份核验的运输通道，不能替代收件后的业务权限检查。

**坑**：HTTPS 不会阻止管理员写错业务规则，也不会阻止页面里的恶意脚本读取 localStorage。证书续期、域名解析、证书主机名匹配需要独立维护。

**易错题**：外部 HTTPS、内部 HTTP 一定错误吗？**答案**：不一定，取决于内部网络的信任和隔离要求；跨不可信网络时还要保护内部传输。

## 5. 请求在项目里怎样流动

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant N as Nginx 或 Vite 代理
    participant F as Security 过滤器
    participant C as Controller
    participant S as Service
    participant M as Mapper
    participant D as 数据库
    B->>N: HTTP 请求
    N->>F: 转发 /api
    F->>F: 解析 JWT，检查路由权限
    F->>C: Spring MVC 绑定参数与校验
    C->>S: 调用业务方法
    S->>M: 读取或写入
    M->>D: 参数化 SQL
    D-->>M: 行数据或受影响行数
    M-->>S: Entity
    S-->>C: VO 或业务结果
    C-->>B: JSON 响应，经代理返回
```

这是一条典型链路。公开 GET 可以没有 JWT；文件上传还可能直接从浏览器到 COS；Security 提前拒绝时不会执行 Controller；转换请求体失败时也到不了 Service。

**为什么需要**：定位问题要先判断失败在哪一层，再去对应位置看证据。

**项目实践**：`POST /api/locations` 最终调用 `createLocation(ownerId, request)`，在事务中插入地点、照片并回写封面。

**常见坑**：把所有 401 都当成 Controller 报错。过滤器在 MVC 外层，MVC 的全局异常处理器不能自然接管所有过滤器异常。

**易错题**：为什么在 Controller 第一行打断点却没命中？**答案**：请求可能被代理、Security、参数解析或路由匹配提前处理了。

## 6. Java、JDK、JRE、JVM、jar、Maven

| 名称 | 它是什么 | 在项目里怎么用 | 前端类比 |
|---|---|---|---|
| Java | 编写后端的语言 | `src/main/java` | TypeScript/JavaScript |
| JDK | 编译和开发工具集 | Java 17，编译 `.java` | Node 工具链加编译工具，不能一一等同 |
| JVM | 执行 Java 字节码的运行时 | 启动 Spring Boot | 类似 JS 引擎承担执行工作 |
| JRE | 运行 Java 所需的环境 | 运行阶段 Docker 镜像使用 JRE | 不包含完整开发工具链 |
| class | Java 编译后的字节码文件 | 编译产物 | 类似编译后的代码产物，非源码 |
| jar | 打包 Java 类和资源的格式 | 最终 `app.jar` | 可部署构建包 |
| Maven | 依赖与构建工具 | `pom.xml` | npm + 构建任务管理 |
| Spring Boot | 组织和启动 Spring 应用的框架 | 3.2.5，读取仓库 POM | 类似一套应用启动与工程约定 |

**为什么需要**：写 Java 文件、编译成功、打包成功、进程运行、接口可用，是不同阶段。编译产物也可能运行失败。

**常见命令**（在 `backend` 目录，先准备本地隔离环境）：

```powershell
java -version
mvn -version
mvn test
mvn package
```

`mvn test` 会走前面的构建生命周期，包括 generate-sources。POM 配置了 Thrift 插件；当前没找到 Thrift IDL 和服务实现，插件到底是否需要编译器要看实际构建输出，不能只根据端口配置判断 RPC 已可用。

`-DskipTests` 跳过测试执行，不代表所有测试相关阶段都消失，也不代表通过测试。仓库后端 Dockerfile 构建使用这一选项。

**易错题**：Maven 下载依赖成功等于后端启动成功吗？**答案**：不等于，后续编译、配置、数据库连接、迁移等仍可能失败。

## 7. 读懂 Java 类、接口、泛型和 record

**类**定义对象的字段和行为；**接口**描述可调用的方法契约；**泛型**给容器或包装声明内部数据类型。

```java
// 教学片段：与当前项目的类型表达方式对应。
List<Photo> photos;                     // 装 Photo 的列表
Map<String, Long> result;                // 字符串键、Long 值
ApiResponse<List<LocationVO>> response;  // 响应里装地点列表
```

**为什么需要**：Java 编译器能检查许多类型错误；但数据库内容、JSON 入参、null、权限仍然需要运行时处理。

**前端类比**：`ApiResponse<T>` 和 TypeScript 的 `type ApiResponse<T> = {...}` 相似。差别是 Java 类也会参与运行时对象创建、反射和 JSON 绑定，TypeScript 的普通类型标注构建后会被擦除。

**项目使用**：`JwtService.JwtPrincipal` 是 Java record，表达认证后的身份信息。`Mapper extends BaseMapper<Entity>` 通过接口继承获得通用数据库方法，具体调用由框架代理实现。

**常见坑**：Mapper 没有手写实现类，不等于方法没人执行；框架在运行时创建代理。`record` 不是深不可变，若字段引用可变对象，其内容仍可能变。

**易错题**：`Long` 与 `long` 一样吗？**答案**：`long` 是基本类型，不能是 null；`Long` 是对象包装，可为 null，自动拆箱 null 会抛空指针异常。

## 8. Java 中最容易沿用 JavaScript 习惯而写错的地方

| 知识点 | 解释与项目用途 | 常见坑 | 简例或正确理解 |
|---|---|---|---|
| `==` 与 `.equals` | 对象相等通常比较内容 | 两个 Long 用 `==` 可能比较引用 | `Objects.equals(a, b)` 可容忍 null |
| `Integer` 拆箱 | `scoreOne + scoreTwo` 会转成整数 | null 在加法时异常 | 先校验 `@NotNull`，内部调用也要有前提 |
| `BigDecimal` | 精确十进制，适合金额 | 用 double 算资金、用字符串转浮点后再建 BigDecimal | `new BigDecimal("0.10")`，金额功能当前没有 |
| `List`/`Map`/`Set` | 有序列表/键值映射/去重集合 | 把集合可变性或线程安全当成默认保证 | `List.of()` 不能增删元素 |
| `stream().map()` | 把集合元素转换成另一种值 | 误以为自动并发 | `stream()` 默认顺序执行 |
| `filter()` | 保留符合条件的数据 | 在内存过滤大量数据 | 可由 SQL 过滤的条件优先下推数据库 |
| `collect`/`groupingBy` | 归并和分组 | 在循环里查数据库 | 成绩列表先批量取再分组是好示例 |
| checked exception | 编译器要求处理或声明的一类异常 | 认为所有异常默认触发事务回滚 | 看事务章节 |
| RuntimeException | 非受检异常的一类 | 捕获后静默忽略 | `BusinessException` 继承它 |
| try-with-resources | 作用域结束自动关闭资源 | 输入流、连接不关闭 | 上传代码里的 `try (InputStream in = ...)` |
| 字符串不可变 | 修改会创建新字符串 | 循环拼超大内容 | RSS 使用 `StringBuilder` |

**为什么需要**：这些不是背语法题，而是会直接影响接口的正确性、内存和资源释放。

**易错题**：`List.of(1,2).add(3)` 可用吗？**答案**：编译通常能通过，但运行时不支持修改。

## 9. Spring IoC、Bean 和依赖注入 DI

**它是什么**：让 Spring 负责创建和组装对象。由 Spring 管理的对象叫 Bean；把对象需要的依赖传给它，叫依赖注入。

**为什么需要、解决什么**：Controller 不必自己创建 Service；Service 不必自己组装数据库访问对象。依赖可以集中配置，也更方便替换成测试对象。

**前端类比**：像组件从外部接收 props 或通过 Vue provide/inject 获取服务；但 Spring 管理的是整个应用的服务对象生命周期。

**项目用法**：

```java
@Service
@RequiredArgsConstructor
public class PhotoService {
    private final PhotoMapper photoMapper;
    // Lombok 生成构造器，Spring 传入 photoMapper Bean。
}
```

这等价于声明一个接收 `PhotoMapper` 的构造器，再由 Spring 调用。不是 `final` 字段自己会生成实例，也不是 `@RequiredArgsConstructor` 负责数据库访问。

**常见坑**：自己 `new PhotoService(...)` 不会自动得到 Spring 的事务代理；单例 Bean 的实例字段会被并发请求共享。Spring 单例是“一个容器通常一个实例”，不是整个世界只有一个。

**易错题**：单例 Service 可以把当前登录用户存到 `private Long currentUserId` 吗？**答案**：不可以，会在并发请求间串用户。通过参数或安全上下文获取请求身份。

关于容器负责实例化、组装和管理 Bean 的定义，参考 [Spring IoC 文档](https://docs.spring.io/spring-framework/reference/core/beans/introduction.html)。本文不依赖最新版新增 API，项目版本以 POM 为准。

## 10. 注解不是同一种“魔法”

| 注解 | 谁主要处理 | 解决什么 |
|---|---|---|
| `@Data`、`@RequiredArgsConstructor` | Lombok 编译期处理 | 减少 getter、setter、构造器样板 |
| `@SpringBootApplication` | Spring Boot | 应用启动、配置与组件扫描 |
| `@RestController`、`@Service`、`@Component` | Spring | 注册特定职责的 Bean |
| `@Configuration`、`@Bean` | Spring | 声明配置及工厂产生的 Bean |
| `@RequestMapping` 等 | Spring MVC | 匹配请求路径与方法 |
| `@RequestBody`、`@RequestParam` | Spring MVC | 把网络参数转成方法参数 |
| `@Valid`、`@NotBlank` | MVC 与 Bean Validation | 检查输入约束 |
| `@TableName`、`@TableLogic` | MyBatis-Plus | 对象表映射和逻辑删除 |
| `@Transactional` | Spring 事务机制 | 为调用建立事务边界 |

**为什么需要**：知道由谁处理，才能知道何时生效。普通方法内调用不是一次新的 HTTP 请求；直接调用 Service 也不会自动执行 Controller 的参数校验。

**易错题**：给 DTO 加 `@NotBlank`，任意 Java 代码 `new DTO()` 都会立刻报错吗？**答案**：不会，必须有校验执行入口。

## 11. AOP、代理与横切逻辑

**它是什么**：代理在调用业务方法的前后增加处理，例如开启事务、提交或回滚。AOP 是组织这类跨业务公共逻辑的一种方式。

**为什么需要**：不希望每个业务方法都重复编写 begin/commit/rollback。

**前端类比**：高阶函数包装原函数，在前后加日志；Axios 拦截器也体现了公共逻辑集中处理的思想。代理不是把函数源码随意改写。

```text
Controller → Spring 创建的 Service 代理 → 真正业务方法
                         开始事务        执行业务
                         提交/回滚       返回/抛异常
```

**项目用法**：`BlogService.publish` 与 `ScoreRecordService.create` 上有 `@Transactional`。

**常见坑**：默认代理方式下，同一对象里 `this.otherMethod()` 不会经过外层代理，新方法的事务注解不能按预期额外生效；如果原调用已经在事务中，内部普通方法依然可以使用该事务，这是两件事。不要笼统记成“内部调用永远没有事务”。

**易错题**：`createLocation` 调用私有 `insertPhoto`，插照片就不在事务里了吗？**答案**：仍在外部已经建立的事务中；私有方法不需要另开注解才参与。

## 12. 同步调用、阻塞和并发

**它是什么**：当前多数 Controller 调用同步 Service；查询数据库、访问 COS 时，当前请求线程可能等待外部结果。

**为什么需要理解**：前端 `await` 没有占住 JS 主线程，不代表后端等待 COS 时没有占用工作线程或数据库连接。

**前端类比**：Promise 描述异步结果，不会自动创造后端的异步任务。客户端提前返回也不代表服务端停止执行。

**项目观察**：列表会逐张检查对象是否存在；远程存储变慢可拖慢整页。并发优化不能只在前端 `Promise.all`，还要看服务端工作量、连接池与限额。

**常见坑**：无上限创建线程、无上限 parallelStream 访问外部服务；事务中长时间调用 COS；认为 HTTP 超时等于服务端事务回滚。

**易错题**：Axios 30 秒超时后，服务端第 31 秒还能提交成功吗？**答案**：可能，所以写接口的重试需要幂等性。

## 13. 配置如何成为运行时行为

**它是什么**：同一份代码读取不同配置，连接不同数据库、存储或域名。

**项目关键点**：

- `application.yml` 导入可选 `.env`，默认用文件型 H2。
- `application-production.yml` 要求提供 PostgreSQL 配置，缺失时不静默退回 H2。
- `@Value` 注入单个配置；`CosProperties` 用 `@ConfigurationProperties(prefix="cos")` 绑定一组配置。
- Docker Compose 激活 production，并通过容器网络连接 `db:5432`。
- Vite 配置读取 `VITE_DEV_API_TARGET`；示例环境说明普通开发模式可能代理生产域名，`npm run dev:local` 使用本机后端。

**前端类比**：Vite 的 mode 和环境变量；区别在于后端多数配置在进程启动时读取，而 `VITE_*` 值通常构建进静态 JS。

**常见坑**：配置文件里写了 `thrift.server.enabled=true`，却没有组件读取并启动服务；配置存在不能证明功能存在。把永久密钥放进 `VITE_*` 会暴露给浏览器。

**易错题**：改容器运行时环境变量能让已构建的前端 JS 自动换 API 地址吗？**答案**：当前 Vite 构建方式通常不能，需要重新构建，或另做运行时配置机制。

## 本章掌握标准

能沿着一次请求指出代理、过滤器、Controller、Service、Mapper 和数据库；能解释 Bean 为什么可注入；知道 Java 线程共享 Service，知道网络超时不等于业务失败；能从 POM 和配置区分编译、启动和运行阶段。
