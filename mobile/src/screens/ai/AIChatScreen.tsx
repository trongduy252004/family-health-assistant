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
import { SymptomCheckerModal } from '../../components/common/SymptomCheckerModal';
import { VoiceHealthLoggerModal } from '../../components/ai/VoiceHealthLoggerModal';
import { DoctorVisitSummaryModal } from '../../components/ai/DoctorVisitSummaryModal';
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

  // Modals for AI 4.0 Suite
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showOCRModal, setShowOCRModal] = useState(false);
  const [showSymptomModal, setShowSymptomModal] = useState(false);
  const [showVoiceLoggerModal, setShowVoiceLoggerModal] = useState(false);
  const [showDoctorVisitSummaryModal, setShowDoctorVisitSummaryModal] = useState(false);

  const flatListRef = useRef<FlatList>(null);

  const handleVoiceInput = () => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      ((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition)
    ) {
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
      setShowVoiceLoggerModal(true);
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
            content: `Xin chào! Tôi là Trợ lý Y tế AI 4.0 (RAG & Multimodal). Tôi đã được kết nối với cơ sở tri thức y khoa chuẩn WHO và hồ sơ của ${
              activeMember?.displayName || 'thành viên gia đình'
            }.\n\n🛡️ Lưu ý: Hệ thống được đào tạo chuyên sâu và giới hạn nghiêm ngặt trong lĩnh vực Y tế, Sức khỏe, Đơn thuốc và Tiêm chủng. Bạn cần hỗ trợ gì hôm nay?`,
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

  const handleSendPrompt = async (
    questionText: string,
    intent?: 'general_qa' | 'lab_analysis' | 'record_summary' | 'vitals_trend'
  ) => {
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
    const textPrompt = `Vừa quét OCR tài liệu y tế: Cơ sở ${ocrData.medicalFacility || ''}, chẩn đoán ${
      ocrData.preliminaryDiagnosis || ''
    }. Hãy phân tích và đưa ra lời khuyên y tế.`;
    handleSendPrompt(textPrompt, 'record_summary');
  };

  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const handleSpeak = (text: string, msgId?: string) => {
    const id = msgId || 'unknown';
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (speakingMsgId === id) {
        window.speechSynthesis.cancel();
        setSpeakingMsgId(null);
        return;
      }
      window.speechSynthesis.cancel();
      const cleanText = text.replace(/[*#_•\-~`]/g, ' ');
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'vi-VN';
      utterance.rate = 1.0;
      utterance.onend = () => setSpeakingMsgId(null);
      utterance.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(id);
      window.speechSynthesis.speak(utterance);
    } else {
      Alert.alert('🔊 Giọng đọc Bác sĩ AI', text.slice(0, 300) + '...');
    }
  };

  const renderMessageBubble = ({ item }: { item: AIChatMessage }) => {
    const isUser = item.role === 'user';
    const isSpeaking = speakingMsgId === item.id;

    return (
      <View style={[styles.messageRow, isUser ? styles.userRow : styles.aiRow]}>
        {!isUser ? (
          <View style={styles.aiAvatar}>
            <Text style={styles.aiAvatarText}>🩺</Text>
          </View>
        ) : null}

        <View style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}>
          {!isUser && (
            <View style={styles.aiBadgeRow}>
              <Text style={styles.aiBadgeText}>Trợ lý Y tế 4.0 • RAG WHO</Text>
              <TouchableOpacity
                style={[styles.speakBtn, isSpeaking && styles.speakBtnActive]}
                onPress={() => handleSpeak(item.content, item.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.speakBtnText, isSpeaking && styles.speakBtnTextActive]}>
                  {isSpeaking ? '⏹ Dừng' : '🔊 Nghe đọc'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          <Text
            style={[
              styles.messageContent,
              isUser ? styles.userText : styles.aiText,
              { fontSize: scaleFont(14), lineHeight: scaleFont(22) },
            ]}
          >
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
        title="Trung tâm Trí tuệ Y tế AI 4.0"
        subtitle="Hỏi đáp y học RAG & Khám sàng lọc đa phương thức"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
      />

      {/* AI 4.0 Feature Hub (Thanh công cụ AI thế hệ 4.0) */}
      <View style={styles.hubContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hubScroll}>
          {/* 1. Voice Health Logger */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => setShowVoiceLoggerModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBg, { backgroundColor: '#EEF2FF' }]}>
              <Text style={styles.hubIcon}>🎙️</Text>
            </View>
            <Text style={styles.hubCardTitle}>Nhập Giọng Nói</Text>
            <Text style={styles.hubCardSub}>Bóc tách đa chỉ số</Text>
          </TouchableOpacity>

          {/* 2. Ada Symptom Triage */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => setShowSymptomModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBg, { backgroundColor: '#FEE2E2' }]}>
              <Text style={styles.hubIcon}>🩺</Text>
            </View>
            <Text style={styles.hubCardTitle}>Khám Ada Triage</Text>
            <Text style={styles.hubCardSub}>Sàng lọc 3 mức độ</Text>
          </TouchableOpacity>

          {/* 3. OCR Vision Scanner */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => setShowOCRModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBg, { backgroundColor: '#FEF3C7' }]}>
              <Text style={styles.hubIcon}>📸</Text>
            </View>
            <Text style={styles.hubCardTitle}>Quét Đơn/Máy Đo</Text>
            <Text style={styles.hubCardSub}>Vision Multimodal</Text>
          </TouchableOpacity>

          {/* 4. Doctor Visit Summary */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => setShowDoctorVisitSummaryModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBg, { backgroundColor: '#E0F2FE' }]}>
              <Text style={styles.hubIcon}>📄</Text>
            </View>
            <Text style={styles.hubCardTitle}>Tóm Tắt Bác Sĩ</Text>
            <Text style={styles.hubCardSub}>Hồ sơ tái khám</Text>
          </TouchableOpacity>

          {/* 5. Drug Collision Guard */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() =>
              handleSendPrompt(
                'Kiểm tra giúp tôi các loại thuốc điều trị hiện tại có tương tác hay xung đột dược lý nguy hiểm nào không?',
                'general_qa'
              )
            }
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBg, { backgroundColor: '#DCFCE7' }]}>
              <Text style={styles.hubIcon}>💊</Text>
            </View>
            <Text style={styles.hubCardTitle}>Đụng Độ Thuốc</Text>
            <Text style={styles.hubCardSub}>Kiểm tra xung đột</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Medical Guardrail Safety Notice */}
      <View style={styles.guardrailBanner}>
        <Text style={styles.guardrailIcon}>🛡️</Text>
        <Text style={styles.guardrailText}>
          <Text style={styles.guardrailBold}>Hàng rào an toàn Y tế 4.0:</Text> AI chuyên sâu và giới hạn nghiêm ngặt trong lĩnh vực Y tế, Chỉ số sinh hiệu, Đơn thuốc & Tiêm chủng.
        </Text>
      </View>

      {/* Chat Messages */}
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
            <Text style={styles.typingText}>Trợ lý AI đang đối soát tri thức y khoa RAG & phân tích...</Text>
          </View>
        ) : null}
      </View>

      {/* Quick Suggestion Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() =>
              handleSendPrompt('Huyết áp của tôi sáng nay là 135/85 mmHg, có cao không và cần xử lý thế nào?', 'vitals_trend')
            }
          >
            <Text style={styles.chipText}>🩸 Huyết áp 135/85</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() =>
              handleSendPrompt('Chỉ số ALT 55 U/L và AST 48 U/L trong xét nghiệm máu của tôi có bình thường không?', 'lab_analysis')
            }
          >
            <Text style={styles.chipText}>🧪 Xét nghiệm ALT/AST</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() =>
              handleSendPrompt('Hãy tóm tắt tiền sử bệnh án và các lần khám gần đây của tôi.', 'record_summary')
            }
          >
            <Text style={styles.chipText}>📋 Tóm tắt bệnh án</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() =>
              handleSendPrompt('Lịch tiêm chủng cho trẻ em từ 2 đến 4 tháng tuổi gồm những mũi nào?', 'general_qa')
            }
          >
            <Text style={styles.chipText}>💉 Tiêm chủng 2-4 tháng</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() =>
              handleSendPrompt('Uống Aspirin chung với thuốc hạ áp Amlodipine có an toàn không?', 'general_qa')
            }
          >
            <Text style={styles.chipText}>💊 Tương tác Aspirin</Text>
          </TouchableOpacity>
        </ScrollView>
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
          placeholder={isListening ? 'Đang lắng nghe giọng nói...' : 'Hỏi bác sĩ AI về triệu chứng, đơn thuốc...'}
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

      {/* AI Modals */}
      <SymptomCheckerModal
        visible={showSymptomModal}
        onClose={() => setShowSymptomModal(false)}
        onOpenChatWithIntent={(q) => handleSendPrompt(q, 'general_qa')}
      />

      <VoiceHealthLoggerModal
        visible={showVoiceLoggerModal}
        onClose={() => setShowVoiceLoggerModal(false)}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
        onSuccess={() => {
          handleSendPrompt('Tôi vừa cập nhật chỉ số sinh hiệu qua giọng nói AI. Hãy phân tích giúp tôi.', 'vitals_trend');
        }}
      />

      <DoctorVisitSummaryModal
        visible={showDoctorVisitSummaryModal}
        onClose={() => setShowDoctorVisitSummaryModal(false)}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
      />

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
  hubContainer: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  hubScroll: {
    paddingHorizontal: spacing.sm,
    gap: spacing.xs + 2,
  },
  hubCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
    alignItems: 'center',
    minWidth: 105,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.soft,
  },
  hubIconBg: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  hubIcon: {
    fontSize: 18,
  },
  hubCardTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
    fontSize: 11,
  },
  hubCardSub: {
    fontSize: 9,
    color: colors.textSecondary,
    marginTop: 1,
  },
  guardrailBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderBottomWidth: 1,
    borderBottomColor: '#DCFCE7',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  guardrailIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  guardrailText: {
    flex: 1,
    fontSize: 10.5,
    color: '#166534',
    lineHeight: 15,
  },
  guardrailBold: {
    fontWeight: '700',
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
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  aiAvatarText: {
    fontSize: 16,
  },
  bubble: {
    maxWidth: '82%',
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
  aiBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 6,
  },
  aiBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#15803D',
  },
  speakBtn: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  speakBtnActive: {
    backgroundColor: '#FEE2E2',
  },
  speakBtnText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#166534',
  },
  speakBtnTextActive: {
    color: '#DC2626',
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
    backgroundColor: '#F1F5F9',
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    marginRight: spacing.xs,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipText: {
    ...typography.caption,
    color: '#334155',
    fontWeight: '600',
    fontSize: 11.5,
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
    backgroundColor: '#EEF2FF',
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
