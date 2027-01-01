package com.example.backend.idiom.dto;

/** 追加するイディオム。example と exampleJa は省略できる */
public record UserIdiomRequest(String phrase, String meaningJa, String example, String exampleJa) {
}
