package com.example.backend.accesslog;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * API へのアクセスを記録する。対象は /api/** のみ(/health の死活監視や静的ファイル、
 * アクセス履歴の閲覧自体は記録しない)。
 */
@Component
public class AccessLogFilter extends OncePerRequestFilter {

  private final AccessLogService accessLogService;
  private final ErrorEventService errorEvents;

  // フィルタはサーバーが接続を受け付ける前に作られる。どちらも DB を使うので、@Lazy で最初の /api 呼び出しまで作らない
  // (DB の接続・Flyway・Hibernate の準備を、ポートが開いた後に回して起動を速くする)
  public AccessLogFilter(@Lazy AccessLogService accessLogService, @Lazy ErrorEventService errorEvents) {
    this.accessLogService = accessLogService;
    this.errorEvents = errorEvents;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    String path = request.getRequestURI();
    return "OPTIONS".equals(request.getMethod())
        || !path.startsWith("/api/")
        || path.startsWith("/api/access-logs");
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    accessLogService.record(clientIp(request), request.getMethod(), request.getRequestURI(),
        request.getHeader("User-Agent"));
    try {
      chain.doFilter(request, response);
    } catch (IOException | ServletException | RuntimeException e) {
      errorEvents.record("HTTP", request.getMethod() + " " + normalize(request.getRequestURI()) + " 例外",
          e.getClass().getSimpleName() + ": " + e.getMessage());
      throw e;
    }
    // サーバー側の失敗(5xx)だけを記録する。4xx は入力の誤りや未登録の端末なので、異常として数えない
    if (response.getStatus() >= 500) {
      errorEvents.record("HTTP", request.getMethod() + " " + normalize(request.getRequestURI()) + " "
          + response.getStatus(), null);
    }
  }

  /** 集計しやすいよう、パスの中の数字の ID を {id} にまとめる */
  static String normalize(String path) {
    return path.replaceAll("/\\d+(?=/|$)", "/{id}");
  }

  /** Render などのプロキシ経由では、接続元は X-Forwarded-For の先頭に入る */
  static String clientIp(HttpServletRequest request) {
    String forwarded = request.getHeader("X-Forwarded-For");
    if (forwarded != null && !forwarded.isBlank()) {
      return forwarded.split(",")[0].trim();
    }
    return request.getRemoteAddr();
  }
}
