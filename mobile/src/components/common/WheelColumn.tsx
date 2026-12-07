import React, { useEffect, useRef } from 'react';
import { Platform, ScrollView, StyleProp, Text, TextStyle, TouchableOpacity, ViewStyle } from 'react-native';

interface WheelColumnProps {
  items: string[];
  value: string;
  onChange: (value: string) => void;
  itemHeight: number;
  itemStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  selectedTextStyle?: StyleProp<TextStyle>;
}

/**
 * Một cột của bánh xe chọn giờ/phút kiểu iPhone.
 * Trên web, ScrollView bỏ qua contentOffset và không phát onMomentumScrollEnd khi cuộn chuột,
 * nên cột tự cuộn tới giá trị đang chọn khi mở và tự chốt giá trị khi người dùng ngừng cuộn.
 */
export const WheelColumn: React.FC<WheelColumnProps> = ({
  items,
  value,
  onChange,
  itemHeight,
  itemStyle,
  textStyle,
  selectedTextStyle,
}) => {
  const ref = useRef<any>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialIndex = Math.max(0, items.indexOf(value));

  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: initialIndex * itemHeight, animated: false }), 60);
    return () => {
      clearTimeout(t);
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
    // Chỉ cuộn tới giá trị ban đầu khi cột vừa hiện ra
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const indexAt = (y: number) => Math.min(items.length - 1, Math.max(0, Math.round(y / itemHeight)));

  const commit = (y: number) => onChange(items[indexAt(y)]);

  const settleOnWeb = (y: number) => {
    if (Platform.OS !== 'web') return;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const idx = indexAt(y);
      onChange(items[idx]);
      ref.current?.scrollTo({ y: idx * itemHeight, animated: true });
    }, 150);
  };

  const pick = (idx: number) => {
    onChange(items[idx]);
    ref.current?.scrollTo({ y: idx * itemHeight, animated: true });
  };

  return (
    <ScrollView
      ref={ref}
      snapToInterval={itemHeight}
      decelerationRate="fast"
      showsVerticalScrollIndicator={false}
      contentOffset={{ y: initialIndex * itemHeight, x: 0 }}
      scrollEventThrottle={16}
      onScroll={(e) => settleOnWeb(e.nativeEvent.contentOffset.y)}
      onMomentumScrollEnd={(e) => commit(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => commit(e.nativeEvent.contentOffset.y)}
      contentContainerStyle={{ paddingVertical: itemHeight * 2 }}
    >
      {items.map((item, i) => (
        <TouchableOpacity key={item} style={itemStyle} onPress={() => pick(i)}>
          <Text style={[textStyle, value === item && selectedTextStyle]}>{item}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};
