import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import Svg, {
  Path,
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Text as SvgText,
  G,
} from 'react-native-svg';
import { useThemeMode } from '../../context/ThemeContext';
import { colors, typography, spacing, borderRadius } from '../../theme';

export interface BMIGaugeChartProps {
  bmi?: number | string | null;
  height?: number | string | null;
  weight?: number | string | null;
  style?: StyleProp<ViewStyle>;
}

export const BMIGaugeChart: React.FC<BMIGaugeChartProps> = ({
  bmi,
  height,
  weight,
  style,
}) => {
  const { isDarkMode, colors: themeColors } = useThemeMode();

  // Parse or compute BMI
  let numBmi: number | null = null;
  if (bmi !== undefined && bmi !== null && !isNaN(Number(bmi)) && Number(bmi) > 0) {
    numBmi = Number(Number(bmi).toFixed(1));
  } else if (height && weight) {
    const h = Number(height);
    const w = Number(weight);
    if (h > 40 && h < 250 && w > 10 && w < 300) {
      const hM = h / 100;
      numBmi = +(w / (hM * hM)).toFixed(1);
    }
  }

  // Map BMI (15 to 35) to pointer angle (180deg = Left, 0deg = Right)
  const minBMI = 15;
  const maxBMI = 35;
  let pointerAngle = 90; // Default straight up
  if (numBmi !== null) {
    const clamped = Math.max(minBMI, Math.min(maxBMI, numBmi));
    const fraction = (clamped - minBMI) / (maxBMI - minBMI);
    pointerAngle = 180 - fraction * 180;
  }

  // Categorize
  let statusText = 'Chưa có dữ liệu';
  let badgeColor = '#94A3B8';
  let badgeBg = isDarkMode ? '#334155' : '#F1F5F9';

  if (numBmi !== null) {
    if (numBmi < 18.5) {
      statusText = 'Gầy (Thiếu cân)';
      badgeColor = '#EF4444';
      badgeBg = isDarkMode ? '#451A1A' : '#FEE2E2';
    } else if (numBmi < 23.0) {
      statusText = 'Bình thường (Chuẩn)';
      badgeColor = '#10B981';
      badgeBg = isDarkMode ? '#064E3B' : '#D1FAE5';
    } else if (numBmi < 25.0) {
      statusText = 'Tiền béo phì (Thừa cân)';
      badgeColor = '#F59E0B';
      badgeBg = isDarkMode ? '#451A03' : '#FEF3C7';
    } else {
      statusText = 'Béo phì';
      badgeColor = '#EF4444';
      badgeBg = isDarkMode ? '#451A1A' : '#FEE2E2';
    }
  }

  // Geometry constants
  const cx = 100;
  const cy = 92;
  const r = 68;
  const strokeW = 12;

  // Semi-circle endpoints (180° to 0°)
  const startX = cx - r; // 32
  const startY = cy;     // 92
  const endX = cx + r;   // 168
  const endY = cy;       // 92

  // Arc path from left to right (clockwise)
  const arcPath = `M ${startX} ${startY} A ${r} ${r} 0 0 1 ${endX} ${endY}`;

  // Needle calculation
  const angleRad = (pointerAngle * Math.PI) / 180;
  const needleLength = 52;
  const needleBaseWidth = 4.5;
  const needleTailLength = 10;

  const tipX = cx + needleLength * Math.cos(angleRad);
  const tipY = cy - needleLength * Math.sin(angleRad);

  const rightX = cx + needleBaseWidth * Math.sin(angleRad);
  const rightY = cy + needleBaseWidth * Math.cos(angleRad);

  const leftX = cx - needleBaseWidth * Math.sin(angleRad);
  const leftY = cy - needleBaseWidth * Math.cos(angleRad);

  const tailX = cx - needleTailLength * Math.cos(angleRad);
  const tailY = cy + needleTailLength * Math.sin(angleRad);

  const needlePath = `M ${tipX.toFixed(1)} ${tipY.toFixed(1)} L ${rightX.toFixed(1)} ${rightY.toFixed(1)} L ${tailX.toFixed(1)} ${tailY.toFixed(1)} L ${leftX.toFixed(1)} ${leftY.toFixed(1)} Z`;

  const needleColor = isDarkMode ? '#F8FAFC' : '#1E293B';
  const trackBgColor = isDarkMode ? '#334155' : '#E2E8F0';
  const textColor = isDarkMode ? '#F8FAFC' : themeColors.textPrimary;
  const subTextColor = isDarkMode ? '#94A3B8' : themeColors.textSecondary;

  return (
    <View style={[styles.container, style]}>
      {/* Biểu đồ nửa hình tròn */}
      <View style={styles.chartWrapper}>
        <Svg width={200} height={105} viewBox="0 0 200 105">
          <Defs>
            {/* Chuyển dần từ Đỏ -> Cam -> Vàng -> Xanh */}
            <LinearGradient id="bmiArcGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#EF4444" />
              <Stop offset="30%" stopColor="#F97316" />
              <Stop offset="65%" stopColor="#EAB308" />
              <Stop offset="100%" stopColor="#10B981" />
            </LinearGradient>
          </Defs>

          {/* Vòng nền mờ phía sau */}
          <Path
            d={arcPath}
            fill="none"
            stroke={trackBgColor}
            strokeWidth={strokeW + 2}
            strokeLinecap="round"
            opacity={0.35}
          />

          {/* Cung màu gradient chuyển dần đỏ -> cam -> vàng -> xanh */}
          <Path
            d={arcPath}
            fill="none"
            stroke="url(#bmiArcGradient)"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />

          {/* Nhãn giới hạn thang đo */}
          <SvgText
            x={startX - 2}
            y={startY + 12}
            fill={subTextColor}
            fontSize="9"
            fontWeight="bold"
            textAnchor="middle"
          >
            15
          </SvgText>

          <SvgText
            x={cx}
            y={cy - r - 8}
            fill={subTextColor}
            fontSize="9"
            fontWeight="bold"
            textAnchor="middle"
          >
            25
          </SvgText>

          <SvgText
            x={endX + 2}
            y={endY + 12}
            fill={subTextColor}
            fontSize="9"
            fontWeight="bold"
            textAnchor="middle"
          >
            35
          </SvgText>

          {/* Kim chỉ */}
          <G opacity={numBmi !== null ? 1 : 0.45}>
            <Path d={needlePath} fill={needleColor} />
            <Circle
              cx={cx}
              cy={cy}
              r={6.5}
              fill={needleColor}
              stroke={isDarkMode ? '#0F172A' : '#FFFFFF'}
              strokeWidth={1.5}
            />
            <Circle cx={cx} cy={cy} r={2.8} fill={badgeColor} />
          </G>
        </Svg>
      </View>

      {/* Ở dưới là chỉ số BMI và phân loại */}
      <View style={styles.bmiInfoRow}>
        <Text style={[styles.bmiText, { color: textColor }]}>
          BMI:{' '}
          <Text style={[styles.bmiNumber, { color: numBmi ? badgeColor : subTextColor }]}>
            {numBmi !== null ? numBmi : '--'}
          </Text>
          <Text style={[styles.bmiUnit, { color: subTextColor }]}> kg/m²</Text>
        </Text>

        <View style={[styles.badge, { backgroundColor: badgeBg }]}>
          <View style={[styles.badgeDot, { backgroundColor: badgeColor }]} />
          <Text style={[styles.badgeText, { color: badgeColor }]}>{statusText}</Text>
        </View>
      </View>
    </View>
  );
};

export const BMIGaugeCard = BMIGaugeChart;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bmiInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: -2,
    flexWrap: 'wrap',
  },
  bmiText: {
    fontSize: 14,
    fontWeight: '700',
  },
  bmiNumber: {
    fontSize: 16,
    fontWeight: '800',
  },
  bmiUnit: {
    fontSize: 12,
    fontWeight: '500',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
