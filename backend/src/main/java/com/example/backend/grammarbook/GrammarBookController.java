package com.example.backend.grammarbook;

import com.example.backend.grammarbook.dto.SaveItemRequest;
import com.example.backend.grammarbook.dto.SavedItemView;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 文法の教科書で保存した項目 */
@RestController
@RequestMapping("/api/grammar-book")
public class GrammarBookController {

  private final GrammarBookService service;

  public GrammarBookController(GrammarBookService service) {
    this.service = service;
  }

  @GetMapping("/saved")
  public List<SavedItemView> saved() {
    return service.list();
  }

  @PutMapping("/saved")
  public ResponseEntity<Void> set(@RequestBody SaveItemRequest request) {
    service.set(request);
    return ResponseEntity.noContent().build();
  }
}
