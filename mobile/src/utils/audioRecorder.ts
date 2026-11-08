import { useState, useRef, useCallback } from 'react';
import { Platform } from 'react-native';

export const RecordingPresets = {
  HIGH_QUALITY: {
    extension: '.m4a',
    sampleRate: 44100,
    numberOfChannels: 2,
    bitrate: 128000,
  },
};

export interface AudioRecordingPermissionResponse {
  granted: boolean;
  status: 'granted' | 'denied' | 'undetermined';
  canAskAgain: boolean;
  expires: 'never' | number;
}

export const requestRecordingPermissionsAsync = async (): Promise<AudioRecordingPermissionResponse> => {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Dừng track ngay sau khi xin quyền thành công để không giữ mic
        stream.getTracks().forEach((track) => track.stop());
        return {
          granted: true,
          status: 'granted',
          canAskAgain: true,
          expires: 'never',
        };
      } catch (e) {
        return {
          granted: false,
          status: 'denied',
          canAskAgain: true,
          expires: 'never',
        };
      }
    }
    return {
      granted: true,
      status: 'granted',
      canAskAgain: true,
      expires: 'never',
    };
  }

  // Trên Mobile Native (nếu chạy không qua native binary expo-audio)
  return {
    granted: true,
    status: 'granted',
    canAskAgain: true,
    expires: 'never',
  };
};

export const setAudioModeAsync = async (_mode: {
  allowsRecording?: boolean;
  playsInSilentMode?: boolean;
}): Promise<void> => {
  return Promise.resolve();
};

export interface AudioRecorderHook {
  isRecording: boolean;
  uri: string | null;
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
}

export const useAudioRecorder = (_preset?: any): AudioRecorderHook => {
  const [isRecording, setIsRecording] = useState(false);
  const [uri, setUri] = useState<string | null>(null);

  const mediaRecorderRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const prepareToRecordAsync = useCallback(async () => {
    setUri(null);
    audioChunksRef.current = [];

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        // Ưu tiên audio/webm trên trình duyệt
        const mimeType = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
            const blobUrl = URL.createObjectURL(audioBlob);
            setUri(blobUrl);
          }
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
          }
        };

        mediaRecorderRef.current = recorder;
      } catch (err) {
        console.warn('Không thể khởi tạo MediaRecorder trên web:', err);
      }
    }
  }, []);

  const record = useCallback(() => {
    setIsRecording(true);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
      audioChunksRef.current = [];
      mediaRecorderRef.current.start(250);
    }
  }, []);

  const stop = useCallback(async () => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      await new Promise<void>((resolve) => {
        const handleStop = () => {
          resolve();
        };
        if (mediaRecorderRef.current) {
          mediaRecorderRef.current.addEventListener('stop', handleStop, { once: true });
          mediaRecorderRef.current.stop();
        } else {
          resolve();
        }
      });
    }
  }, []);

  return {
    isRecording,
    uri,
    prepareToRecordAsync,
    record,
    stop,
  };
};

