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
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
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

  // Trạng thái thu gọn/mở rộng thanh công cụ & banner (tránh che màn hình)
  const [showToolsBar, setShowToolsBar] = useState(false);
  const [showToolsMenuModal, setShowToolsMenuModal] = useState(false);
  const [dismissGuardrail, setDismissGuardrail] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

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
            content: `Xin chào! Tôi là Trợ lý Y tế AI 4.0 kết nối dữ liệu y khoa chuẩn WHO và hồ sơ sức khỏe của ${
              activeMember?.displayName || 'thành viên gia đình'
            }.\n\nBạn có thể hỏi đáp triệu chứng, phân tích đơn thuốc, hoặc chạm vào nút "+" để quét đơn, ghi âm sinh hiệu nhanh.`,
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

    // Tự động thu gọn thanh công cụ khi bắt đầu chat để tối ưu diện tích
    setShowToolsBar(false);
    setShowToolsMenuModal(false);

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
        {!isUser && (
          <View style={styles.aiAvatar}>
            <Text style={styles.aiAvatarText}>🩺</Text>
          </View>
        )}

        <View style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}>
          {!isUser && (
            <View style={styles.aiBadgeRow}>
              <Text style={styles.aiBadgeText}>Bác sĩ AI • RAG WHO</Text>
              <TouchableOpacity
                style={[styles.speakBtn, isSpeaking && styles.speakBtnActive]}
                onPress={() => handleSpeak(item.content, item.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.speakBtnText, isSpeaking && styles.speakBtnTextActive]}>
                  {isSpeaking ? '⏹ Dừng' : '🔊 Đọc'}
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

  // List Header: Công cụ & Câu hỏi gợi ý cuộn tự nhiên theo hội thoại (KHÔNG ghim cứng làm chật màn hình)
  const renderListHeader = () => {
    return (
      <View style={styles.listHeaderContainer}>
        {/* Banner lưu ý an toàn y tế (cuộn tự nhiên cùng tin nhắn) */}
        {!dismissGuardrail && (
          <View style={styles.inlineGuardrailBanner}>
            <Text style={styles.guardrailIcon}>🛡️</Text>
            <Text style={styles.guardrailText}>
              Trợ lý AI chuyên biệt về y tế & sức khỏe gia đình. Dữ liệu đối soát dựa trên tri thức WHO & Bộ Y tế.
            </Text>
            <TouchableOpacity onPress={() => setDismissGuardrail(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.guardrailClose}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 5 Thẻ công cụ nhanh (Đặt trong danh sách cuộn, không ghim cứng trên màn hình) */}
        <View style={styles.toolsGridWrapper}>
          <Text style={styles.toolsGridTitle}>Tính năng AI chuyên sâu</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hubScroll}>
            {/* 1. Voice Logger */}
            <TouchableOpacity
              style={styles.hubCard}
              onPress={() => setShowVoiceLoggerModal(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.hubIconBg, { backgroundColor: '#EEF2FF' }]}>
                <Text style={styles.hubIcon}>🎙️</Text>
              </View>
              <Text style={styles.hubCardTitle}>Nói Sinh Hiệu</Text>
              <Text style={styles.hubCardSub}>Bóc tách tự động</Text>
            </TouchableOpacity>

            {/* 2. Symptom Triage */}
            <TouchableOpacity
              style={styles.hubCard}
              onPress={() => setShowSymptomModal(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.hubIconBg, { backgroundColor: '#FEE2E2' }]}>
                <Text style={styles.hubIcon}>🩺</Text>
              </View>
              <Text style={styles.hubCardTitle}>Khám Triệu Chứng</Text>
              <Text style={styles.hubCardSub}>Sàng lọc 3 mức độ</Text>
            </TouchableOpacity>

            {/* 3. OCR Scanner */}
            <TouchableOpacity
              style={styles.hubCard}
              onPress={() => setShowOCRModal(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.hubIconBg, { backgroundColor: '#FEF3C7' }]}>
                <Text style={styles.hubIcon}>📸</Text>
              </View>
              <Text style={styles.hubCardTitle}>Quét Đơn Thuốc</Text>
              <Text style={styles.hubCardSub}>OCR máy đo & sổ</Text>
            </TouchableOpacity>

            {/* 4. Doctor Summary */}
            <TouchableOpacity
              style={styles.hubCard}
              onPress={() => setShowDoctorVisitSummaryModal(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.hubIconBg, { backgroundColor: '#E0F2FE' }]}>
                <Text style={styles.hubIcon}>📄</Text>
              </View>
              <Text style={styles.hubCardTitle}>Tóm Tắt Bác Sĩ</Text>
              <Text style={styles.hubCardSub}>Hồ sơ khám bệnh</Text>
            </TouchableOpacity>

            {/* 5. Drug Collision */}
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
              <Text style={styles.hubCardSub}>Kiểm tra tương tác</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Gợi ý câu hỏi nhanh (Chỉ cuộn trong nội dung đầu trang) */}
        <View style={styles.quickPromptsSection}>
          <Text style={styles.quickPromptsTitle}>Gợi ý câu hỏi phổ biến</Text>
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
                handleSendPrompt('Chỉ số men gan ALT 55 U/L và AST 48 U/L trong xét nghiệm máu có bình thường không?', 'lab_analysis')
              }
            >
              <Text style={styles.chipText}>🧪 Xét nghiệm men gan</Text>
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
              <Text style={styles.chipText}>💉 Lịch tiêm 2-4 tháng</Text>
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
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* HEADER SIÊU TINH GỌN (CHỈ 50PX, KHÔNG CHIẾM DIỆN TÍCH) */}
      <View style={styles.compactHeader}>
        <View style={styles.headerLeft}>
          <View style={styles.doctorBadgeIcon}>
            <Text style={{ fontSize: 16 }}>🩺</Text>
            <View style={styles.onlineDot} />
          </View>
          <View>
            <Text style={styles.headerTitleText}>Bác sĩ AI 4.0</Text>
            <Text style={styles.headerStatusText}>Trực tuyến • RAG WHO</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {/* Nút chọn thành viên gia đình */}
          <TouchableOpacity
            style={styles.memberPillBtn}
            onPress={() => setShowFamilyModal(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.memberPillText} numberOfLines={1}>
              👤 {activeMember?.displayName || 'Thành viên'} ▾
            </Text>
          </TouchableOpacity>

          {/* Nút mở rộng/thu gọn thanh công cụ nhanh */}
          <TouchableOpacity
            style={[styles.toolsToggleBtn, showToolsBar && styles.toolsToggleBtnActive]}
            onPress={() => setShowToolsBar((prev) => !prev)}
            activeOpacity={0.7}
          >
            <Text style={[styles.toolsToggleBtnText, showToolsBar && styles.toolsToggleBtnTextActive]}>
              ✨ {showToolsBar ? 'Đóng' : 'Công cụ'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* THANH CÔNG CỤ NHANH XỔ XUỐNG KHI BẤM "CÔNG CỤ" (MẶC ĐỊNH ẨN ĐỂ MÀN HÌNH RỘNG RÃI) */}
      {showToolsBar && (
        <View style={styles.dropdownToolsBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dropdownToolsScroll}>
            <TouchableOpacity
              style={styles.dropdownToolItem}
              onPress={() => {
                setShowToolsBar(false);
                setShowOCRModal(true);
              }}
            >
              <Text style={styles.dropdownToolEmoji}>📸</Text>
              <Text style={styles.dropdownToolLabel}>Quét đơn</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dropdownToolItem}
              onPress={() => {
                setShowToolsBar(false);
                setShowVoiceLoggerModal(true);
              }}
            >
              <Text style={styles.dropdownToolEmoji}>🎙️</Text>
              <Text style={styles.dropdownToolLabel}>Nói sinh hiệu</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dropdownToolItem}
              onPress={() => {
                setShowToolsBar(false);
                setShowSymptomModal(true);
              }}
            >
              <Text style={styles.dropdownToolEmoji}>🩺</Text>
              <Text style={styles.dropdownToolLabel}>Khám Ada</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dropdownToolItem}
              onPress={() => {
                setShowToolsBar(false);
                setShowDoctorVisitSummaryModal(true);
              }}
            >
              <Text style={styles.dropdownToolEmoji}>📄</Text>
              <Text style={styles.dropdownToolLabel}>Tóm tắt</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dropdownToolItem}
              onPress={() => {
                setShowToolsBar(false);
                handleSendPrompt('Kiểm tra giúp tôi các loại thuốc điều trị hiện tại có tương tác hay xung đột nào không?', 'general_qa');
              }}
            >
              <Text style={styles.dropdownToolEmoji}>💊</Text>
              <Text style={styles.dropdownToolLabel}>Đụng thuốc</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {/* TOÀN BỘ KHÔNG GIAN MÀN HÌNH DÀNH CHO KHUNG CHAT (RỘNG RÃI, THOÁNG ĐÃNG) */}
      <View style={styles.chatArea}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item, index) => item.id || index.toString()}
          renderItem={renderMessageBubble}
          ListHeaderComponent={renderListHeader}
          contentContainerStyle={styles.chatContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {loading && (
          <View style={styles.typingIndicator}>
            <ActivityIndicator size="small" color="#0D9488" />
            <Text style={styles.typingText}>Bác sĩ AI đang phân tích & đối soát dữ liệu...</Text>
          </View>
        )}
      </View>

      {/* KHUNG NHẬP LIỆU CHAT TIÊU CHUẨN (GỌN GÀNG, KHÔNG BỊ CHE KHUẤT) */}
      <View style={styles.inputBar}>
        {/* Nút menu "+" mở tiện ích y tế */}
        <TouchableOpacity
          style={styles.plusMenuBtn}
          onPress={() => setShowToolsMenuModal(true)}
          activeOpacity={0.7}
        >
          <Text style={styles.plusMenuText}>＋</Text>
        </TouchableOpacity>

        {/* Nút micro nói trực tiếp */}
        <TouchableOpacity
          style={[styles.voiceBtn, isListening && styles.voiceBtnActive]}
          onPress={handleVoiceInput}
          activeOpacity={0.7}
        >
          <Text style={styles.voiceIcon}>{isListening ? '🔴' : '🎙️'}</Text>
        </TouchableOpacity>

        {/* Ô nhập nội dung câu hỏi */}
        <TextInput
          style={[styles.textInput, { fontSize: scaleFont(14) }]}
          placeholder={isListening ? 'Đang nghe...' : 'Hỏi bác sĩ AI về bệnh, đơn thuốc...'}
          placeholderTextColor={isListening ? '#DC2626' : '#94A3B8'}
          value={inputQuestion}
          onChangeText={setInputQuestion}
          multiline
          maxLength={1000}
        />

        {/* Nút gửi */}
        <TouchableOpacity
          style={[styles.sendButton, (!inputQuestion.trim() || loading) && styles.sendButtonDisabled]}
          onPress={() => handleSendPrompt(inputQuestion)}
          disabled={!inputQuestion.trim() || loading}
          activeOpacity={0.8}
        >
          <Text style={styles.sendIcon}>➔</Text>
        </TouchableOpacity>
      </View>

      {/* MENU TIỆN ÍCH AI KHI BẤM NÚT "+" DƯỚI THANH CHAT */}
      <Modal visible={showToolsMenuModal} transparent animationType="fade" onRequestClose={() => setShowToolsMenuModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowToolsMenuModal(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.toolsMenuCard}>
              <View style={styles.toolsMenuHeader}>
                <Text style={styles.toolsMenuTitle}>Công cụ Trợ lý Y tế AI 4.0</Text>
                <TouchableOpacity onPress={() => setShowToolsMenuModal(false)}>
                  <Text style={styles.toolsMenuClose}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.toolsMenuGrid}>
                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    setShowOCRModal(true);
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#FEF3C7' }]}>
                    <Text style={styles.toolsMenuEmoji}>📸</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Quét đơn thuốc</Text>
                  <Text style={styles.toolsMenuItemSub}>OCR máy đo & sổ</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    setShowVoiceLoggerModal(true);
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#EEF2FF' }]}>
                    <Text style={styles.toolsMenuEmoji}>🎙️</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Ghi âm sinh hiệu</Text>
                  <Text style={styles.toolsMenuItemSub}>Nói chỉ số tự động</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    setShowSymptomModal(true);
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#FEE2E2' }]}>
                    <Text style={styles.toolsMenuEmoji}>🩺</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Khám triệu chứng</Text>
                  <Text style={styles.toolsMenuItemSub}>Sàng lọc Ada Triage</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    setShowDoctorVisitSummaryModal(true);
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#E0F2FE' }]}>
                    <Text style={styles.toolsMenuEmoji}>📄</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Tóm tắt bác sĩ</Text>
                  <Text style={styles.toolsMenuItemSub}>Hồ sơ tái khám</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    handleSendPrompt('Kiểm tra giúp tôi các loại thuốc điều trị hiện tại có tương tác hay xung đột nào không?', 'general_qa');
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#DCFCE7' }]}>
                    <Text style={styles.toolsMenuEmoji}>💊</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Đụng độ thuốc</Text>
                  <Text style={styles.toolsMenuItemSub}>Kiểm tra xung đột</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.toolsMenuItem}
                  onPress={() => {
                    setShowToolsMenuModal(false);
                    handleSendPrompt('Hãy tóm tắt lịch sử sinh hiệu và sức khỏe gần đây của tôi.', 'vitals_trend');
                  }}
                >
                  <View style={[styles.toolsMenuIconBg, { backgroundColor: '#F0FDFA' }]}>
                    <Text style={styles.toolsMenuEmoji}>📊</Text>
                  </View>
                  <Text style={styles.toolsMenuItemTitle}>Xu hướng sức khỏe</Text>
                  <Text style={styles.toolsMenuItemSub}>Phân tích đồ thị</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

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
    backgroundColor: '#F8FAFC',
  },

  // Header siêu tinh gọn
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  doctorBadgeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  headerTitleText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerStatusText: {
    fontSize: 10.5,
    color: '#0D9488',
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberPillBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    maxWidth: 130,
  },
  memberPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  toolsToggleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  toolsToggleBtnActive: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
  },
  toolsToggleBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0D9488',
  },
  toolsToggleBtnTextActive: {
    color: '#FFFFFF',
  },

  // Dropdown Tools Bar (Khi mở)
  dropdownToolsBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 8,
  },
  dropdownToolsScroll: {
    paddingHorizontal: 12,
    gap: 8,
  },
  dropdownToolItem: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 6,
    paddingHorizontal: 12,
    minWidth: 72,
  },
  dropdownToolEmoji: {
    fontSize: 16,
    marginBottom: 2,
  },
  dropdownToolLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },

  // Chat Area (Rộng rãi 100%)
  chatArea: {
    flex: 1,
  },
  chatContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 16,
  },

  // List Header (Cuộn tự nhiên cùng tin nhắn)
  listHeaderContainer: {
    marginBottom: 10,
  },
  inlineGuardrailBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 12,
  },
  guardrailIcon: {
    fontSize: 13,
    marginRight: 6,
  },
  guardrailText: {
    flex: 1,
    fontSize: 11,
    color: '#15803D',
    lineHeight: 16,
  },
  guardrailClose: {
    fontSize: 13,
    color: '#15803D',
    paddingHorizontal: 4,
  },

  toolsGridWrapper: {
    marginBottom: 14,
  },
  toolsGridTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
  },
  hubScroll: {
    gap: 8,
    paddingRight: 10,
  },
  hubCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    minWidth: 96,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  hubIconBg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  hubIcon: {
    fontSize: 16,
  },
  hubCardTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
  },
  hubCardSub: {
    fontSize: 9,
    color: '#64748B',
    marginTop: 1,
  },

  quickPromptsSection: {
    marginBottom: 10,
  },
  quickPromptsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
  },
  chipsScroll: {
    gap: 6,
    paddingRight: 10,
  },
  chipBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },

  // Message Bubbles
  messageRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'flex-end',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  aiRow: {
    justifyContent: 'flex-start',
  },
  aiAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  aiAvatarText: {
    fontSize: 14,
  },
  bubble: {
    maxWidth: '85%',
    padding: 12,
    borderRadius: 14,
  },
  userBubble: {
    backgroundColor: '#0D9488',
    borderBottomRightRadius: 2,
  },
  aiBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  aiBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  aiBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0F766E',
  },
  speakBtn: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  speakBtnActive: {
    backgroundColor: '#DC2626',
  },
  speakBtnText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0369A1',
  },
  speakBtnTextActive: {
    color: '#FFFFFF',
  },
  messageContent: {
    fontSize: 14,
    lineHeight: 21,
  },
  userText: {
    color: '#FFFFFF',
  },
  aiText: {
    color: '#0F172A',
  },

  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 8,
  },
  typingText: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
  },

  // Input Bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  plusMenuBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusMenuText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0D9488',
    lineHeight: 22,
  },
  voiceBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBtnActive: {
    backgroundColor: '#FEE2E2',
  },
  voiceIcon: {
    fontSize: 16,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    color: '#0F172A',
    maxHeight: 90,
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#CBD5E1',
  },
  sendIcon: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  // Tools Menu Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  toolsMenuCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  toolsMenuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  toolsMenuTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  toolsMenuClose: {
    fontSize: 16,
    color: '#64748B',
    padding: 4,
  },
  toolsMenuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  toolsMenuItem: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    alignItems: 'center',
  },
  toolsMenuIconBg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  toolsMenuEmoji: {
    fontSize: 20,
  },
  toolsMenuItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  toolsMenuItemSub: {
    fontSize: 10.5,
    color: '#64748B',
  },
});
