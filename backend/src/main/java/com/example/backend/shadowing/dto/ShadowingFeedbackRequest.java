package com.example.backend.shadowing.dto;

/** AI に発音を聞かせる依頼。audioWavBase64 は録音(16kHz・モノラル・16bit の WAV)の base64 */
public record ShadowingFeedbackRequest(String setId, Integer sentenceIndex, String audioWavBase64) {
}
