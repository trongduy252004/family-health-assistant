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
} from 'react-native';
import { Header } from '../../components/common/Header';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { aiService } from '../../api/ai.service';
import { AIChatMessage } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const AIChatScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const fetchHistory = useCallback(async () => {
    try {
      const history = await aiService.getChatHistory();
      if (history.length > 0) {
        // Chuyển đổi định dạng history từ DB
        const formatted: AIChatMessage[] = history.reverse().map((h) => ({
          id: h.id,
          role: h.role === 'model' || h.role === 'assistant' ? 'assistant' : 'user',
          content: h.content,
          created_at: h.created_at,
        }));
        setMessages(formatted);
      } else {
        // Mở đầu tin nhắn chào của AI
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            content: `Xin chào! Tôi là Trợ lý Y tế AI. Tôi đã được kết nối với hồ sơ bệnh án của ${
              activeMember?.displayName || 'thành viên gia đình'
            }. Bạn cần tư vấn về chỉ số sinh hiệu, triệu chứng hay chế độ dinh dưỡng nào?`,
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

  const handleSend = async () => {
    const question = inputQuestion.trim();
    if (!question || loading) return;

    // Push tin nhắn của người dùng vào giao diện ngay lập tức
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
          <Text style={[styles.messageContent, isUser ? styles.userText : styles.aiText]}>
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
        title="Trợ lý Y tế AI"
        subtitle="Hỏi đáp y tế cá nhân hóa"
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
            <Text style={styles.typingText}>Trợ lý AI đang phân tích dữ liệu y tế...</Text>
          </View>
        ) : null}
      </View>

      {/* Chân trang Khuyến cáo Y khoa Pháp lý */}
      <View style={styles.disclaimerBox}>
        <Text style={styles.disclaimerText}>
          ⚠️ <Text style={styles.disclaimerBold}>Khuyến cáo pháp lý:</Text> Thông tin từ Trợ lý AI chỉ mang tính chất tham khảo y khoa, không thay thế cho chẩn đoán và điều trị của Bác sĩ chuyên khoa.
        </Text>
      </View>

      {/* Thanh nhập tin nhắn */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          placeholder="Nhập câu hỏi triệu chứng, đơn thuốc..."
          placeholderTextColor={colors.textMuted}
          value={inputQuestion}
          onChangeText={setInputQuestion}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendButton, (!inputQuestion.trim() || loading) && styles.sendButtonDisabled]}
          onPress={handleSend}
          disabled={!inputQuestion.trim() || loading}
        >
          <Text style={styles.sendIcon}>➔</Text>
        </TouchableOpacity>
      </View>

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
  disclaimerBox: {
    backgroundColor: colors.statusWarningBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.statusWarning + '30',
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
