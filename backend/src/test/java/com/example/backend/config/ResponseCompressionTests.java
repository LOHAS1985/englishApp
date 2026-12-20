package com.example.backend.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.zip.GZIPInputStream;

import static org.assertj.core.api.Assertions.assertThat;

/** 大きい JSON(単語帳の一覧など)は gzip で返す。圧縮に対応しない呼び出しには、これまでどおりそのまま返す */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ResponseCompressionTests {

  @LocalServerPort
  private int port;

  private final HttpClient client = HttpClient.newHttpClient();

  private HttpResponse<byte[]> get(String path, boolean gzip) throws Exception {
    HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
    if (gzip) {
      request.header("Accept-Encoding", "gzip");
    }
    return client.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
  }

  @Test
  void largeJsonIsGzipped() throws Exception {
    HttpResponse<byte[]> plain = get("/api/wordbook/words", false);
    HttpResponse<byte[]> gzipped = get("/api/wordbook/words", true);

    assertThat(plain.statusCode()).isEqualTo(200);
    assertThat(plain.headers().firstValue("Content-Encoding")).isEmpty();
    assertThat(gzipped.headers().firstValue("Content-Encoding")).hasValue("gzip");
    byte[] unzipped = new GZIPInputStream(new ByteArrayInputStream(gzipped.body())).readAllBytes();
    assertThat(unzipped).isEqualTo(plain.body());
    assertThat(gzipped.body().length).isLessThan(plain.body().length / 3);
    System.out.println("COMPRESSION /api/wordbook/words plain=" + plain.body().length + " gzip=" + gzipped.body().length);
  }

  @Test
  void smallResponseIsLeftAsIs() throws Exception {
    assertThat(get("/health", true).headers().firstValue("Content-Encoding")).isEmpty();
  }
}
