import React, { useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  Animated,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';

const SWIPE_THRESHOLD = 60;

export interface SwipeableItemProps {
  children: React.ReactNode;
  mode?: 'actions' | 'complete';
  onComplete?: () => void;
  completeLabel?: string;
  onViewDetail?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Ẩn nút Xem chi tiết */
  hideViewDetail?: boolean;
  viewLabel?: string;
  editLabel?: string;
  deleteLabel?: string;
  wrapperStyle?: StyleProp<ViewStyle>;
}

export const SwipeableItem: React.FC<SwipeableItemProps> = ({
  children,
  mode = 'actions',
  onComplete,
  completeLabel = 'Hoàn thành',
  onViewDetail,
  onEdit,
  onDelete,
  hideViewDetail = false,
  viewLabel = 'Xem',
  editLabel = 'Sửa',
  deleteLabel = 'Xóa',
  wrapperStyle,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpenRef = useRef(false);
  const currentXRef = useRef(0);
  const [isOpen, setIsOpen] = useState(false);

  const isCompleteMode = mode === 'complete';
  const numButtons = hideViewDetail ? 2 : 3;
  const totalWidth = isCompleteMode ? 96 : numButtons * 64;

  const openActions = useCallback(() => {
    Animated.spring(translateX, {
      toValue: -totalWidth,
      useNativeDriver: true,
      tension: 80,
      friction: 12,
    }).start();
    currentXRef.current = -totalWidth;
    isOpenRef.current = true;
    setIsOpen(true);
  }, [translateX, totalWidth]);

  const closeActions = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 80,
      friction: 12,
    }).start();
    currentXRef.current = 0;
    isOpenRef.current = false;
    setIsOpen(false);
  }, [translateX]);

  const handleComplete = useCallback(() => {
    closeActions();
    onComplete?.();
  }, [closeActions, onComplete]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 10 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5;
      },
      onPanResponderGrant: () => {
        translateX.setOffset(currentXRef.current);
        translateX.setValue(0);
      },
      onPanResponderMove: (_, gestureState) => {
        const clamped = Math.max(-totalWidth - 25, Math.min(0, gestureState.dx));
        translateX.setValue(clamped);
      },
      onPanResponderRelease: (_, gestureState) => {
        translateX.flattenOffset();
        const { dx, vx } = gestureState;

        // Nếu ở chế độ vuốt để hoàn thành và vuốt kéo sâu sang trái (> 110px hoặc quẹt dứt khoát)
        if (isCompleteMode && (dx < -110 || (dx < -SWIPE_THRESHOLD && vx < -0.8))) {
          handleComplete();
          return;
        }

        if (!isOpenRef.current) {
          if (dx < -SWIPE_THRESHOLD || vx < -0.5) {
            openActions();
          } else {
            closeActions();
          }
        } else {
          if (dx > SWIPE_THRESHOLD || vx > 0.5) {
            closeActions();
          } else {
            openActions();
          }
        }
      },
      onPanResponderTerminate: () => {
        translateX.flattenOffset();
        if (isOpenRef.current) {
          openActions();
        } else {
          closeActions();
        }
      },
    })
  ).current;

  const handleViewDetail = () => {
    closeActions();
    onViewDetail?.();
  };

  const handleEdit = () => {
    closeActions();
    onEdit?.();
  };

  const handleDelete = () => {
    closeActions();
    onDelete?.();
  };

  return (
    <View style={[styles.wrapper, wrapperStyle]}>
      {/* Nền nút hành động */}
      <View style={[styles.actionsBackground, { width: totalWidth }]}>
        {isCompleteMode ? (
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnComplete, { width: totalWidth }]}
            onPress={handleComplete}
            activeOpacity={0.8}
          >
            <Text style={styles.actionBtnIcon}>✓</Text>
            <Text style={styles.actionBtnLabel}>{completeLabel}</Text>
          </TouchableOpacity>
        ) : (
          <>
            {!hideViewDetail && (
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnView]}
                onPress={handleViewDetail}
                activeOpacity={0.8}
              >
                <Text style={styles.actionBtnIcon}>👁</Text>
                <Text style={styles.actionBtnLabel}>{viewLabel}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnEdit]}
              onPress={handleEdit}
              activeOpacity={0.8}
            >
              <Text style={styles.actionBtnIcon}>✏️</Text>
              <Text style={styles.actionBtnLabel}>{editLabel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnDelete]}
              onPress={handleDelete}
              activeOpacity={0.8}
            >
              <Text style={styles.actionBtnIcon}>🗑</Text>
              <Text style={styles.actionBtnLabel}>{deleteLabel}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Nội dung item (có thể vuốt) */}
      <Animated.View
        style={[styles.itemContainer, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        {children}
        {/* Overlay tap-to-close khi swipe đang mở */}
        {isOpen && (
          <TouchableOpacity
            style={[StyleSheet.absoluteFill, { zIndex: 10 }]}
            onPress={closeActions}
            activeOpacity={1}
          />
        )}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  actionsBackground: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  actionBtn: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnView: {
    backgroundColor: '#3B82F6',
  },
  actionBtnComplete: {
    backgroundColor: '#10B981',
  },
  actionBtnEdit: {
    backgroundColor: '#F59E0B',
  },
  actionBtnDelete: {
    backgroundColor: '#EF4444',
  },
  actionBtnIcon: {
    fontSize: 20,
    marginBottom: 2,
  },
  actionBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  itemContainer: {
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
});
