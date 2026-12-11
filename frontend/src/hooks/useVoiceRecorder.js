import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudio } from '../api/client';

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const resolveTranscriptRef = useRef(null);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  const startRecording = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();
        setIsRecording(false);

        if (blob.size === 0) {
          resolveTranscriptRef.current?.(null);
          return;
        }

        setIsTranscribing(true);
        try {
          const data = await transcribeAudio(blob, `voice.${ext}`);
          resolveTranscriptRef.current?.(data.text || '');
        } catch (err) {
          setError(err.message || 'Voice transcription failed');
          resolveTranscriptRef.current?.(null);
        } finally {
          setIsTranscribing(false);
          setDurationSec(0);
        }
      };

      recorder.start(250);
      setDurationSec(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setDurationSec((s) => s + 1);
      }, 1000);
      return true;
    } catch (err) {
      cleanupMedia();
      setError(err.message || 'Microphone access denied.');
      return false;
    }
  }, [cleanupMedia]);

  const stopRecording = useCallback(
    () =>
      new Promise((resolve) => {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
          resolve(null);
          return;
        }
        resolveTranscriptRef.current = resolve;
        mediaRecorderRef.current.stop();
      }),
    []
  );

  return {
    isRecording,
    isTranscribing,
    durationSec,
    error,
    clearError: () => setError(null),
    startRecording,
    stopRecording,
  };
}
