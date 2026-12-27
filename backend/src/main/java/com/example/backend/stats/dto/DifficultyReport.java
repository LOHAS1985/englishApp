package com.example.backend.stats.dto;

import java.util.List;

/**
 * 難易度レベル別の成績。uncounted は、解いた問題が問題集から無くなっている(入れ替えた)などで、
 * レベルが分からず数えられない解答の数。
 */
public record DifficultyReport(List<DifficultyItem> items, int uncounted) {
}
