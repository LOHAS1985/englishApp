package com.example.backend.backup;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 学習記録のバックアップ API。キーが合うときだけ返し、キーが未設定なら常に拒否する */
class BackupApiTests {

  @SpringBootTest(properties = "backup.key=test-backup-key")
  @AutoConfigureMockMvc
  @Nested
  class WithAKey {

    @Autowired
    private MockMvc mvc;

    @Test
    void aMissingOrWrongKeyIsRejected() throws Exception {
      mvc.perform(get("/api/backup")).andExpect(status().isForbidden());
      mvc.perform(get("/api/backup").header("X-Backup-Key", "wrong"))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void theRightKeyReturnsTheTablesWithoutCachingAndWithoutSecrets() throws Exception {
      mvc.perform(get("/api/backup").header("X-Backup-Key", "test-backup-key"))
          .andExpect(status().isOk())
          .andExpect(header().string("Cache-Control", containsString("no-store")))
          .andExpect(jsonPath("$.exportedAt").exists())
          .andExpect(jsonPath("$.tables.study_logs").isArray())
          // 端末の合言葉のトークンと IP を含む表は、メールで送る写しに入れない
          .andExpect(jsonPath("$.tables.devices").doesNotExist())
          .andExpect(jsonPath("$.tables.access_logs").doesNotExist());
    }
  }

  @SpringBootTest
  @AutoConfigureMockMvc
  @Nested
  class WithoutAKey {

    @Autowired
    private MockMvc mvc;

    @Test
    void everythingIsRejectedAndTheMessageNamesTheSetting() throws Exception {
      mvc.perform(get("/api/backup").header("X-Backup-Key", "anything"))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.error", containsString("BACKUP_KEY")));
    }
  }
}
