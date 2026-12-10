package com.example.backend.device;

import com.example.backend.device.DeviceService.DeviceLimitException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 登録できる端末の既定の台数は5台(application.properties の {@code app.max-devices=${MAX_DEVICES:5}})。
 * DeviceTests は上限を2に固定しているので、既定値はここで確かめる。環境変数 MAX_DEVICES を設定して実行すると、そちらが優先される
 */
@SpringBootTest(properties = "app.access-key=secret-words")
class DeviceDefaultLimitTests {

  @Autowired
  private DeviceService service;
  @Autowired
  private DeviceRepository repository;
  @Autowired
  private Environment environment;

  @BeforeEach
  void clear() {
    repository.findAll().forEach(d -> service.delete(d.getId()));
  }

  @Test
  void theDefaultLimitIsFiveDevices() {
    assertThat(environment.getProperty("app.max-devices", Integer.class)).isEqualTo(5);
    for (int i = 1; i <= 5; i++) {
      assertThat(service.register("secret-words", "端末" + i).token()).isNotBlank();
    }
    assertThat(repository.count()).isEqualTo(5);

    assertThatThrownBy(() -> service.register("secret-words", "端末6")).isInstanceOf(DeviceLimitException.class);
    assertThat(repository.count()).isEqualTo(5);
  }
}
