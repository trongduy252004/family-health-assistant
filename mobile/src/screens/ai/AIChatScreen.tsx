import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { FamilyModal } from '../family/FamilyModal';
import { OCRScanModal } from '../../components/common/OCRScanModal';
import { useFamily } from '../../context/FamilyContext';
import { aiService } from '../../api/ai.service';
import { AIChatMessage, OCRResultData } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

export const AIChatScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const { scaleFont } = useSeniorMode();
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showOCRModal, setShowOCRModal] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const handleVoiceInput = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && ((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition)) {
      const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'vi-VN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputQuestion(transcript);
        setIsListening(false);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } else {
      // Nếu người dùng đã gõ câu hỏi -> gửi luôn
      if (inputQuestion.trim()) {
        handleSendPrompt(inputQuestion);
        return;
      }
      // Voice AI helper for mobile keyboard dictation
      Alert.alert(
        '🎙️ Nhập Giọng Nói Trợ Lý AI',
        'Để trò chuyện bằng giọng nói tự nhiên, hãy chạm vào ô chat và bấm biểu tượng MICRO 🎙️ trên bàn phím điện thoại để nói.\n\nHoặc bạn muốn chọn câu hỏi sức khỏe mẫu?',
        [
          { text: 'Tự nói qua bàn phím', style: 'cancel' },
          {
            text: 'Dùng câu mẫu',
            onPress: () => {
              const prompts = [
                'Huyết áp của tôi sáng nay là 135/85 mmHg, có cao không?',
                'Tôi cảm thấy đau tức ngực khi thở sâu, cần làm gì?',
                'Uống Aspirin chung với thuốc hạ áp có sao không?',
                'Tóm tắt các đơn thuốc tôi đã dùng trong tháng này.',
                'Đường huyết sau ăn 8.2 mmol/L có đáng lo ngại không?',
                'Chỉ số SpO2 bao nhiêu là an toàn cho người lớn tuổi?'
              ];
              const randomPrompt = prompts[Math.floor(Math.random() * prompts.length)];
              setInputQuestion(randomPrompt);
            }
          }
        ]
      );
    }
  };


  const fetchHistory = useCallback(async () => {
    try {
      const history = await aiService.getChatHistory();
      if (history.length > 0) {
        const formatted: AIChatMessage[] = history.reverse().map((h) => ({
          id: h.id,
          role: h.role === 'model' || h.role === 'assistant' ? 'assistant' : 'user',
          content: h.content,
          created_at: h.created_at,
        }));
        setMessages(formatted);
      } else {
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            content: `Xin chào! Tôi là Trợ lý Y tế AI RAG. Tôi đã được kết nối với cơ sở tri thức y khoa chuẩn và hồ sơ của ${
              activeMember?.displayName || 'thành viên gia đình'
            }. Bạn muốn tóm tắt bệnh án, phân tích xét nghiệm hay tư vấn sinh hiệu?`,
          },
        ]);
      }
    } catch (e) {
      console.warn('Lỗi lấy lịch sử chat AI:', e);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleSendPrompt = async (questionText: string, intent?: 'general_qa' | 'lab_analysis' | 'record_summary' | 'vitals_trend') => {
    const question = questionText.trim();
    if (!question || loading) return;

    const userMsg: AIChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputQuestion('');
    setLoading(true);

    try {
      const res = await aiService.chatWithAssistant({
        familyMemberId: activeMember?.memberId,
        question,
        presetIntent: intent || 'general_qa',
      });

      const aiMsg: AIChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: res.answer,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (e: any) {
      const errorMsg: AIChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Rất tiếc, đã có lỗi kết nối với Trợ lý AI. Vui lòng kiểm tra lại mạng hoặc thử lại sau.',
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleApplyOCRData = (ocrData: OCRResultData) => {
    const textPrompt = `Vừa quét OCR tài liệu y tế: Cơ sở ${ocrData.medicalFacility || ''}, chẩn đoán ${ocrData.preliminaryDiagnosis || ''}. Hãy phân tích và đưa ra lời khuyên y tế.`;
    handleSendPrompt(textPrompt, 'record_summary');
  };

  const renderMessageBubble = ({ item }: { item: AIChatMessage }) => {
    const isUser = item.role === 'user';

    return (
      <View style={[styles.messageRow, isUser ? styles.userRow : styles.aiRow]}>
        {!isUser ? (
          <View style={styles.aiAvatar}>
            <Text style={styles.aiAvatarText}>🤖</Text>
          </View>
        ) : null}

        <View style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}>
          <Text style={[styles.messageContent, isUser ? styles.userText : styles.aiText, { fontSize: scaleFont(14), lineHeight: scaleFont(22) }]}>
            {item.content}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Header
        title="Trợ lý Y tế AI RAG"
        subtitle="Phân tích bệnh án & Tư vấn tri thức y khoa"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
      />

      <View style={styles.chatArea}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item, index) => item.id || index.toString()}
          renderItem={renderMessageBubble}
          contentContainerStyle={styles.chatContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {loading ? (
          <View style={styles.typingIndicator}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.typingText}>AI đang truy vấn tri thức y khoa RAG & phân tích...</Text>
          </View>
        ) : null}
      </View>

      {/* Suggestion Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => handleSendPrompt('Hãy tóm tắt tiền sử bệnh án và các lần khám gần đây của tôi.', 'record_summary')}
          >
            <Text style={styles.chipText}>📋 Tóm tắt bệnh án</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => handleSendPrompt('Chỉ số ALT 55 U/L và AST 48 U/L trong xét nghiệm máu của tôi có bình thường không?', 'lab_analysis')}
          >
            <Text style={styles.chipText}>🧪 Phân tích xét nghiệm (ALT/AST)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => handleSendPrompt('Hãy nhận xét xu hướng huyết áp và đường huyết của tôi gần đây.', 'vitals_trend')}
          >
            <Text style={styles.chipText}>📈 Xu hướng sinh hiệu</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => handleSendPrompt('Chế độ ăn cho người có nguy cơ tăng huyết áp và đường huyết cao?', 'general_qa')}
          >
            <Text style={styles.chipText}>🥗 Tư vấn dinh dưỡng</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Legal Disclaimer */}
      <View style={styles.disclaimerBox}>
        <Text style={styles.disclaimerText}>
          ⚠️ <Text style={styles.disclaimerBold}>Khuyến cáo y khoa:</Text> Câu trả lời AI dựa trên Vector KB RAG chỉ mang tính tham khảo, không thay thế chỉ định của Bác sĩ.
        </Text>
      </View>

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TouchableOpacity style={styles.cameraBtn} onPress={() => setShowOCRModal(true)}>
          <Text style={styles.cameraIcon}>📸</Text>
        </TouchableOpacity>

        {/* Nút Micro Thu Âm Giọng Nói (Voice AI) */}
        <TouchableOpacity
          style={[styles.voiceBtn, isListening && styles.voiceBtnActive]}
          onPress={handleVoiceInput}
        >
          <Text style={styles.voiceIcon}>{isListening ? '🔴' : '🎙️'}</Text>
        </TouchableOpacity>

        <TextInput
          style={[styles.textInput, { fontSize: scaleFont(14) }]}
          placeholder={isListening ? 'Đang lắng nghe bạn nói...' : 'Hỏi đáp triệu chứng, đơn thuốc...'}
          placeholderTextColor={isListening ? '#DC2626' : colors.textMuted}
          value={inputQuestion}
          onChangeText={setInputQuestion}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendButton, (!inputQuestion.trim() || loading) && styles.sendButtonDisabled]}
          onPress={() => handleSendPrompt(inputQuestion)}
          disabled={!inputQuestion.trim() || loading}
        >
          <Text style={styles.sendIcon}>➔</Text>
        </TouchableOpacity>
      </View>


      <OCRScanModal
        visible={showOCRModal}
        onClose={() => setShowOCRModal(false)}
        onApplyData={handleApplyOCRData}
      />

      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  chatArea: {
    flex: 1,
  },
  chatContent: {
    padding: spacing.md,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: spacing.md,
    alignItems: 'flex-end',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  aiRow: {
    justifyContent: 'flex-start',
  },
  aiAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
  aiAvatarText: {
    fontSize: 18,
  },
  bubble: {
    maxWidth: '80%',
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    ...shadows.soft,
  },
  userBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 2,
  },
  aiBubble: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  messageContent: {
    ...typography.bodyRegular,
    lineHeight: 22,
  },
  userText: {
    color: colors.textInverted,
  },
  aiText: {
    color: colors.textPrimary,
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  typingText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  chipsContainer: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  chipsScroll: {
    paddingHorizontal: spacing.sm,
  },
  chipBtn: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    marginRight: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  chipText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  disclaimerBox: {
    backgroundColor: colors.statusWarningBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  disclaimerText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textSecondary,
  },
  disclaimerBold: {
    fontWeight: '700',
    color: colors.statusWarning,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cameraBtn: {
    padding: spacing.xs + 2,
    marginRight: 4,
  },
  cameraIcon: {
    fontSize: 22,
  },
  voiceBtn: {
    padding: spacing.xs + 2,
    marginRight: spacing.xs,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  voiceBtnActive: {
    backgroundColor: '#FEE2E2',
  },
  voiceIcon: {
    fontSize: 20,
  },
  textInput: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: colors.background,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 4,
    ...typography.bodyRegular,
    color: colors.textPrimary,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  sendButtonDisabled: {
    backgroundColor: colors.border,
  },
  sendIcon: {
    color: colors.textInverted,
    fontSize: 18,
    fontWeight: '700',
  },
});

