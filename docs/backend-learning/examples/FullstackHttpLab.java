import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

/**
 * Java 17 HTTP learning lab. Binds only to loopback and uses synthetic in-memory data.
 * It does not access the project's API, database, environment secrets, or storage.
 * This is a protocol/layering example, not a production server or a JWT demo.
 */
public class FullstackHttpLab {
    public static void main(String[] args) throws IOException {
        ScoreService service = new ScoreService(new ScoreRepository());
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 18080), 0);
        ThreadPoolExecutor workers = new ThreadPoolExecutor(
                2, 4, 30, TimeUnit.SECONDS,
                new ArrayBlockingQueue<>(32), new ThreadPoolExecutor.CallerRunsPolicy());
        server.setExecutor(workers);
        server.createContext("/", exchange -> handle(exchange, service));
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            server.stop(1);
            workers.shutdownNow();
        }));
        server.start();
        System.out.println("Local lab: http://127.0.0.1:18080/lab/health (Ctrl+C to stop)");
    }

    // Controller: inspect HTTP, bind inputs, call Service, serialize the result.
    private static void handle(HttpExchange exchange, ScoreService service) throws IOException {
        try {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            if (path.equals("/lab/health")) {
                exchange.getResponseHeaders().set("Allow", "GET");
                if (!method.equals("GET")) throw new ApiError(405, "Method not allowed");
                send(exchange, 200, "{\"code\":0,\"message\":\"success\",\"data\":{\"status\":\"UP\"}}");
                return;
            }
            if (!path.equals("/lab/scores")) throw new ApiError(404, "Not found");
            exchange.getResponseHeaders().set("Allow", "GET, POST");
            if (method.equals("GET")) {
                String items = service.list().stream().map(FullstackHttpLab::scoreJson)
                        .collect(Collectors.joining(","));
                send(exchange, 200, "{\"code\":0,\"message\":\"success\",\"data\":[" + items + "]}");
                return;
            }
            if (!method.equals("POST")) throw new ApiError(405, "Method not allowed");
            String type = exchange.getRequestHeaders().getFirst("Content-Type");
            if (type == null || !type.split(";", 2)[0].trim()
                    .equalsIgnoreCase("application/x-www-form-urlencoded")) {
                throw new ApiError(415, "Use application/x-www-form-urlencoded");
            }
            byte[] body = exchange.getRequestBody().readNBytes(4097);
            if (body.length > 4096) throw new ApiError(413, "Body too large");
            Map<String, String> input = parseForm(new String(body, StandardCharsets.UTF_8));
            Score created = service.create(input.get("title"),
                    integer(input.get("scoreOne")), integer(input.get("scoreTwo")));
            exchange.getResponseHeaders().set("Location", "/lab/scores");
            send(exchange, 201, "{\"code\":0,\"message\":\"success\",\"data\":" + scoreJson(created) + "}");
        } catch (ApiError error) {
            send(exchange, error.status,
                    "{\"code\":" + error.status + ",\"message\":" + quote(error.getMessage()) + ",\"data\":null}");
        } catch (Exception error) {
            error.printStackTrace();
            send(exchange, 500, "{\"code\":500,\"message\":\"Internal error\",\"data\":null}");
        } finally {
            exchange.close();
        }
    }

    private static Map<String, String> parseForm(String body) {
        Map<String, String> values = new LinkedHashMap<>();
        if (body.isEmpty()) return values;
        try {
            for (String pair : body.split("&")) {
                String[] parts = pair.split("=", 2);
                String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
                String value = URLDecoder.decode(parts.length == 2 ? parts[1] : "", StandardCharsets.UTF_8);
                if (values.putIfAbsent(key, value) != null) throw new ApiError(400, "Duplicate form field");
            }
            return values;
        } catch (IllegalArgumentException error) {
            throw new ApiError(400, "Invalid form encoding");
        }
    }

    private static int integer(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException error) {
            throw new ApiError(400, "Scores must be integers");
        }
    }

    private static void send(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }

    private static String scoreJson(Score score) {
        return "{\"id\":" + score.id() + ",\"title\":" + quote(score.title())
                + ",\"scoreOne\":" + score.scoreOne() + ",\"scoreTwo\":" + score.scoreTwo() + "}";
    }

    // A tiny JSON string encoder for this fixed schema. Real applications use Jackson.
    private static String quote(String value) {
        StringBuilder result = new StringBuilder("\"");
        for (char ch : value.toCharArray()) {
            switch (ch) {
                case '"' -> result.append("\\\"");
                case '\\' -> result.append("\\\\");
                case '\n' -> result.append("\\n");
                case '\r' -> result.append("\\r");
                case '\t' -> result.append("\\t");
                default -> {
                    if (ch < 0x20) result.append(String.format("\\u%04x", (int) ch));
                    else result.append(ch);
                }
            }
        }
        return result.append('"').toString();
    }

    record Score(long id, String title, int scoreOne, int scoreTwo) {}

    // Service: validate the business rule before storing a new record.
    static final class ScoreService {
        private final ScoreRepository repository;
        ScoreService(ScoreRepository repository) { this.repository = repository; }
        Score create(String title, int first, int second) {
            if (title == null || title.isBlank() || title.length() > 100)
                throw new ApiError(400, "Title must contain 1-100 characters");
            if (first < 0 || first > 99 || second < 0 || second > 99 || first + second == 0)
                throw new ApiError(400, "Scores must be 0-99 and cannot both be zero");
            return repository.insert(title.strip(), first, second);
        }
        List<Score> list() { return repository.list(); }
    }

    // Repository: in-memory only. It provides no database transaction or durability.
    static final class ScoreRepository {
        private final AtomicLong sequence = new AtomicLong();
        private final ConcurrentHashMap<Long, Score> records = new ConcurrentHashMap<>();
        Score insert(String title, int first, int second) {
            Score score = new Score(sequence.incrementAndGet(), title, first, second);
            records.put(score.id(), score);
            return score;
        }
        List<Score> list() {
            return records.values().stream().sorted(Comparator.comparingLong(Score::id).reversed()).toList();
        }
    }

    static final class ApiError extends RuntimeException {
        final int status;
        ApiError(int status, String message) { super(message); this.status = status; }
    }
}
