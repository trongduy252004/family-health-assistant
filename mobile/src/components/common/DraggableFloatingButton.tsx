import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Nút nổi kéo thả được (dùng cho nút SOS): kéo để dời chỗ khi nút che nội dung,
 * thả ra thì nút tự hít vào mép trái/phải gần nhất và nhớ vị trí cho lần mở sau.
 * Chạm nhanh / nhấn giữ vẫn hoạt động như nút bình thường; một lần kéo không bị tính là chạm.
 */
interface Props {
  /** Khóa lưu vị trí */
  storageKey: string;
  size: number;
  /** Vị trí mặc định tính từ góc dưới-phải của vùng chứa */
  right?: number;
  bottom?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  onPress?: () => void;
  onPressIn?: () => void;
  /** wasDragged = true khi lần chạm này là kéo thả, không phải bấm */
  onPressOut?: (wasDragged: boolean) => void;
  accessibilityLabel?: string;
}

const EDGE = 8;
const TOP_SAFE = 64;
const DRAG_THRESHOLD = 6;

const readSaved = async (key: string): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
};

const writeSaved = (key: string, value: string) => {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } else {
      SecureStore.setItemAsync(key, value).catch(() => {});
    }
  } catch {
    // Không lưu được vị trí thì lần sau nút về chỗ mặc định
  }
};

export const DraggableFloatingButton: React.FC<Props> = ({
  storageKey,
  size,
  right = 20,
  bottom = 24,
  style,
  children,
  onPress,
  onPressIn,
  onPressOut,
  accessibilityLabel,
}) => {
  // Độ lệch so với vị trí mặc định (x âm = sang trái, y âm = lên trên)
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const offset = useRef({ x: 0, y: 0 });
  const dragged = useRef(false);
  const [measured, setArea] = useState<{ w: number; h: number } | null>(null);
  // onLayout có thể không chạy trên web khi màn hình được dựng lúc đang ẩn: tạm dùng kích thước cửa sổ
  // (trừ phần thanh tab và đầu trang) cho tới khi đo được vùng chứa thật
  const win = useWindowDimensions();
  const area = measured ?? { w: win.width, h: Math.max(200, win.height - 140) };
  const areaRef = useRef(area);
  areaRef.current = area;

  const clamp = (x: number, y: number) => {
    const a = areaRef.current;
    if (!a) return { x, y };
    const minX = -(a.w - size - right - EDGE);
    const maxX = right - EDGE;
    const minY = -(a.h - size - bottom - TOP_SAFE);
    const maxY = bottom - EDGE;
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
      minX,
    };
  };

  // Hít vào mép trái hoặc phải gần nhất
  const snap = (x: number, y: number) => {
    const c = clamp(x, y) as { x: number; y: number; minX?: number };
    const minX = c.minX ?? 0;
    const snappedX = c.x < minX / 2 ? minX : 0;
    return { x: snappedX, y: c.y };
  };

  // Khôi phục vị trí đã lưu khi biết kích thước vùng chứa
  useEffect(() => {
    let cancelled = false;
    readSaved(storageKey).then((raw) => {
      if (cancelled) return;
      let saved = offset.current;
      if (raw) {
        try {
          const p = JSON.parse(raw);
          if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) saved = { x: p.x, y: p.y };
        } catch {
          // bỏ qua dữ liệu hỏng
        }
      }
      const next = snap(saved.x, saved.y);
      offset.current = next;
      pan.setValue(next);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area.w, area.h, storageKey]);

  const finishDrag = (dx: number, dy: number) => {
    pan.flattenOffset();
    const next = snap(offset.current.x + dx, offset.current.y + dy);
    offset.current = next;
    Animated.spring(pan, { toValue: next, useNativeDriver: false, friction: 7 }).start();
    writeSaved(storageKey, JSON.stringify(next));
    // Giữ cờ "vừa kéo" thêm chút để sự kiện chạm/nhả phát sinh sau đó không mở SOS
    setTimeout(() => {
      dragged.current = false;
    }, 120);
  };

  const panResponder = useMemo(
    () => {
      const shouldDrag = (_: unknown, g: { dx: number; dy: number }) => {
        const move = Math.abs(g.dx) > DRAG_THRESHOLD || Math.abs(g.dy) > DRAG_THRESHOLD;
        if (move) dragged.current = true;
        return move;
      };
      return PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: shouldDrag,
        onMoveShouldSetPanResponderCapture: shouldDrag,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          dragged.current = true;
          pan.setOffset(offset.current);
          pan.setValue({ x: 0, y: 0 });
        },
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
        onPanResponderRelease: (_, g) => finishDrag(g.dx, g.dy),
        onPanResponderTerminate: (_, g) => finishDrag(g.dx, g.dy),
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const onAreaLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width < 1 || height < 1) return;
    if (!measured || Math.abs(measured.w - width) > 1 || Math.abs(measured.h - height) > 1) {
      setArea({ w: width, h: height });
    }
  };

  return (
    <View style={styles.area} pointerEvents="box-none" onLayout={onAreaLayout}>
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.holder,
          { right, bottom, width: size, height: size, transform: pan.getTranslateTransform() },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Kéo để di chuyển nút"
          onPress={onPress ? () => !dragged.current && onPress() : undefined}
          onPressIn={onPressIn}
          onPressOut={onPressOut ? () => onPressOut(dragged.current) : undefined}
          style={style}
        >
          {children}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  area: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
  },
  holder: {
    position: 'absolute',
  },
});
