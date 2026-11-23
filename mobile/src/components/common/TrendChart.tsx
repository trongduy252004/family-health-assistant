import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Path,
  Line,
  Rect,
  Circle,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
  G,
} from 'react-native-svg';
import { colors, typography, spacing, borderRadius } from '../../theme';

import { AppIcon } from './AppIcon';
export type TimeRange = '7d' | '1m' | '1y' | '3y' | 'all';

export interface ChartDataPoint {
  label: string;
  value: number | null;
  secondaryValue?: number;
  dateStr?: string;
  measuredAt?: string;
  warningLevel?: 'normal' | 'warning' | 'danger' | string;
}

export type DataPoint = ChartDataPoint;

export interface TargetRange {
  min: number;
  max: number;
  secondaryMin?: number;
  secondaryMax?: number;
  label?: string;
}

interface TrendChartProps {
  title: string;
  unit: string;
  data: ChartDataPoint[];
  primaryColor?: string;
  secondaryColor?: string;
  type?: 'line' | 'bar';
  targetRange?: TargetRange;
  onRangeChange?: (range: TimeRange) => void;
  headerRight?: React.ReactNode;
}

export const TrendChart: React.FC<TrendChartProps> = ({
  title,
  unit,
  data,
  primaryColor = '#0D9488', // Teal modern
  secondaryColor = '#6366F1', // Indigo modern
  type = 'line',
  targetRange,
  onRangeChange,
  headerRight,
}) => {
  const [selectedRange, setSelectedRange] = useState<TimeRange>('7d');
  const [chartMode, setChartMode] = useState<'line' | 'bar'>(type);
  const [chartWidth, setChartWidth] = useState<number>(330);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const chartHeight = 200;
  const paddingLeft = 36;
  const paddingRight = 20;
  const paddingTop = 26;
  const paddingBottom = 32;

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - chartWidth) > 5) {
      setChartWidth(width);
    }
  };

  const handleRangeSelect = (range: TimeRange) => {
    setSelectedRange(range);
    setSelectedIndex(null);
    if (onRangeChange) onRangeChange(range);
  };

  // Derive default target ranges if not provided based on unit/title
  const resolvedTargetRange: TargetRange | undefined = targetRange || (() => {
    const t = title.toLowerCase();
    const u = unit.toLowerCase();
    if (t.includes('huyết áp') || u.includes('mmhg')) {
      return { min: 90, max: 120, secondaryMin: 60, secondaryMax: 80, label: 'Chuẩn WHO: 90-120/60-80' };
    }
    if (t.includes('nhịp tim') || u.includes('bpm')) {
      return { min: 60, max: 100, label: 'Chuẩn: 60-100 BPM' };
    }
    if (t.includes('spo2') || u.includes('%')) {
      return { min: 95, max: 100, label: 'Chuẩn: 95-100%' };
    }
    if (t.includes('đường huyết') || u.includes('mg/dl')) {
      return { min: 70, max: 130, label: 'Chuẩn đói: 70-130' };
    }
    if (t.includes('nhiệt độ') || u.includes('°c')) {
      return { min: 36.5, max: 37.5, label: 'Chuẩn: 36.5-37.5°C' };
    }
    return undefined;
  })();

  // Statistical calculations
  const values = data
    .map((d) => d.value)
    .filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const latestPoint = [...data].reverse().find((d) => typeof d.value === 'number' && !isNaN(d.value)) || null;
  const avgValue = values.length > 0 ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
  const minValue = values.length > 0 ? Math.min(...values) : 0;
  const maxValue = values.length > 0 ? Math.max(...values) : 0;

  // Percentage in safe target range
  const inTargetCount = resolvedTargetRange
    ? data.filter((d) => typeof d.value === 'number' && !isNaN(d.value) && d.value >= resolvedTargetRange.min && d.value <= resolvedTargetRange.max).length
    : 0;
  const targetPct = values.length > 0 ? Math.round((inTargetCount / values.length) * 100) : 100;

  // Compute Scales
  const allYValues: number[] = [];
  data.forEach((d) => {
    if (typeof d.value === 'number' && !isNaN(d.value)) allYValues.push(d.value);
    if (d.secondaryValue !== undefined) allYValues.push(d.secondaryValue);
  });
  if (resolvedTargetRange) {
    allYValues.push(resolvedTargetRange.min, resolvedTargetRange.max);
    if (resolvedTargetRange.secondaryMin) allYValues.push(resolvedTargetRange.secondaryMin);
    if (resolvedTargetRange.secondaryMax) allYValues.push(resolvedTargetRange.secondaryMax);
  }

  const rawMinY = allYValues.length > 0 ? Math.min(...allYValues) : 0;
  const rawMaxY = allYValues.length > 0 ? Math.max(...allYValues) : 100;

  // Ưu tiên trục OY bám theo vùng an toàn để vùng chuẩn hiển thị rõ và chiếm phần lớn biểu đồ.
  let minY: number;
  let maxY: number;

  if (resolvedTargetRange) {
    const safeSpan = Math.max(resolvedTargetRange.max - resolvedTargetRange.min, 1);
    const safePad = Math.max(safeSpan * 0.08, 1);

    const preferredMin = resolvedTargetRange.min - safePad;
    const preferredMax = resolvedTargetRange.max + safePad;

    minY = preferredMin;
    maxY = preferredMax;

    if (rawMinY < minY) {
      minY = rawMinY - safePad * 0.6;
    }
    if (rawMaxY > maxY) {
      maxY = rawMaxY + safePad * 0.6;
    }

    if (resolvedTargetRange.secondaryMin !== undefined) {
      minY = Math.min(minY, resolvedTargetRange.secondaryMin - safePad * 0.3);
    }
    if (resolvedTargetRange.secondaryMax !== undefined) {
      maxY = Math.max(maxY, resolvedTargetRange.secondaryMax + safePad * 0.3);
    }

    minY = Math.max(0, Math.floor(minY));
    maxY = Math.ceil(maxY);
  } else {
    const yMargin = Math.max((rawMaxY - rawMinY) * 0.15, 6);
    minY = Math.max(0, Math.floor(rawMinY - yMargin));
    maxY = Math.ceil(rawMaxY + yMargin);
  }

  const ySpan = Math.max(maxY - minY, 1);

  const plotWidth = Math.max(chartWidth - paddingLeft - paddingRight, 50);
  const plotHeight = chartHeight - paddingTop - paddingBottom;

  const getYCoord = (val: number) => {
    const clamped = Math.max(minY, Math.min(maxY, val));
    return paddingTop + plotHeight - ((clamped - minY) / ySpan) * plotHeight;
  };

  const getXCoord = (index: number) => {
    const timedRange = selectedRange === '1y' || selectedRange === '3y' || selectedRange === 'all';
    const timestamp = timedRange && data[index]?.measuredAt
      ? new Date(data[index].measuredAt as string).getTime()
      : NaN;

    if (timedRange && Number.isFinite(timestamp)) {
      const timestamps = data
        .map((point) => point.measuredAt ? new Date(point.measuredAt).getTime() : NaN)
        .filter((value) => Number.isFinite(value));

      if (timestamps.length > 0) {
        const domainStart = Math.min(...timestamps);
        const domainEnd = Math.max(
          new Date().getTime(),
          domainStart,
          ...timestamps
        );
        const span = Math.max(domainEnd - domainStart, 1);
        const ratio = Math.max(0, Math.min(1, (timestamp - domainStart) / span));
        return paddingLeft + ratio * plotWidth;
      }
    }

    if (data.length <= 1) return paddingLeft + plotWidth / 2;
    return paddingLeft + (index / (data.length - 1)) * plotWidth;
  };

  const movingAverageWindow = 3;
  const movingAveragePoints = data.map((d, i) => {
    if (typeof d.value !== 'number' || isNaN(d.value)) return null;
    const window = data
      .slice(Math.max(0, i - movingAverageWindow + 1), i + 1)
      .map((item) => (typeof item.value === 'number' && !isNaN(item.value) ? item.value : null))
      .filter((item): item is number => item !== null);
    const maValue = window.length > 0 ? window.reduce((sum, item) => sum + item, 0) / window.length : d.value;
    return { x: getXCoord(i), y: getYCoord(maValue) };
  });

  // Build SVG path strings with smooth curves
  const makeSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = i > 0 ? pts[i - 1] : pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = i != pts.length - 2 ? pts[i + 2] : p2;
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return d;
  };

  const buildSegments = (points: Array<{ x: number; y: number } | null>) => {
    const segments: string[] = [];
    let current: { x: number; y: number }[] = [];

    const pushCurrent = () => {
      if (current.length > 0) {
        segments.push(makeSmoothPath(current));
        current = [];
      }
    };

    points.forEach((point) => {
      if (point) {
        current.push(point);
      } else {
        pushCurrent();
      }
    });
    pushCurrent();

    return segments;
  };

  const primaryPoints = data.map((d, i) =>
    typeof d.value === 'number' && !isNaN(d.value) ? { x: getXCoord(i), y: getYCoord(d.value) } : null
  );
  const secondaryPoints = data
    .map((d, i) =>
      d.secondaryValue !== undefined && typeof d.secondaryValue === 'number' && !isNaN(d.secondaryValue)
        ? { x: getXCoord(i), y: getYCoord(d.secondaryValue) }
        : null
    );

  // Nối liên tục các lần đo hợp lệ gần nhất, không ngắt đoạn vì các điểm rỗng.
  const validPrimaryPoints = primaryPoints.filter((p): p is { x: number; y: number } => p !== null);
  const validSecondaryPoints = secondaryPoints.filter((p): p is { x: number; y: number } => p !== null);

  const primaryLinePath = makeSmoothPath(validPrimaryPoints);
  const secondaryLinePath = makeSmoothPath(validSecondaryPoints);
  const primaryLineSegments = primaryLinePath ? [primaryLinePath] : [];
  const secondaryLineSegments = secondaryLinePath ? [secondaryLinePath] : [];
  const movingAverageLineD = makeSmoothPath(movingAveragePoints.filter((p): p is { x: number; y: number } => p !== null));

  const baselineBottom = paddingTop + plotHeight;
  const primaryAreaSegments = primaryLineSegments.map((lineD) => {
    if (validPrimaryPoints.length === 0) return '';
    const last = validPrimaryPoints[validPrimaryPoints.length - 1];
    const first = validPrimaryPoints[0];
    return `${lineD} L ${last.x} ${baselineBottom} L ${first.x} ${baselineBottom} Z`;
  });

  // Currently focused point for interactive tooltip
  const activePoint =
    selectedIndex !== null && data[selectedIndex] && typeof data[selectedIndex].value === 'number' && !isNaN(data[selectedIndex].value)
      ? data[selectedIndex]
      : null;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {/* Header section */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.title}>{title}</Text>
            {resolvedTargetRange?.label && (
              <Text style={styles.targetBadge}><AppIcon name="bullseye-arrow" /> {resolvedTargetRange.label}</Text>
            )}
          </View>
          <View style={styles.headerRightWrap}>{headerRight}</View>
        </View>

        {/* Range Selector & Mode switcher */}
        <View style={styles.controlRow}>
          <View style={styles.rangeSelector}>
            {(['7d', '1m', '1y', '3y', 'all'] as TimeRange[]).map((range) => {
              const isActive = selectedRange === range;
              const labels: Record<TimeRange, string> = {
                '7d': '7N',
                '1m': '1T',
                '1y': '1Năm',
                '3y': '3Năm',
                all: 'Tất cả',
              };
              return (
                <TouchableOpacity
                  key={range}
                  style={[styles.rangePill, isActive && styles.rangePillActive]}
                  onPress={() => handleRangeSelect(range)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.rangeText, isActive && styles.rangeTextActive]}>
                    {labels[range]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Toggle Line / Bar */}
          <View style={styles.modeToggle}>
            <TouchableOpacity
              style={[styles.modeBtn, chartMode === 'line' && styles.modeBtnActive]}
              onPress={() => setChartMode('line')}
            >
              <Text style={[styles.modeText, chartMode === 'line' && styles.modeTextActive]}><AppIcon name="trending-up" /> Đường</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, chartMode === 'bar' && styles.modeBtnActive]}
              onPress={() => setChartMode('bar')}
            >
              <Text style={[styles.modeText, chartMode === 'bar' && styles.modeTextActive]}><AppIcon name="chart-bar" /> Cột</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* KPI Summary Chips */}
      {data.length > 0 && (
        <View style={styles.statsSummary}>
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>Gần nhất</Text>
            <Text style={[styles.statValue, { color: primaryColor }]}>
              {latestPoint?.value ?? '--'}
              {latestPoint?.secondaryValue !== undefined ? `/${latestPoint.secondaryValue}` : ''}{' '}
              <Text style={styles.statUnit}>{unit}</Text>
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>Trung bình</Text>
            <Text style={styles.statValue}>
              {avgValue} <Text style={styles.statUnit}>{unit}</Text>
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>Biên độ</Text>
            <Text style={styles.statValue}>
              {minValue}-{maxValue}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statChip}>
            <Text style={styles.statLabel}>Trong chuẩn</Text>
            <Text
              style={[
                styles.statValue,
                { color: targetPct >= 75 ? '#10B981' : targetPct >= 50 ? '#F59E0B' : '#EF4444' },
              ]}
            >
              {targetPct}%
            </Text>
          </View>
        </View>
      )}

      {/* Interactive Tooltip Card */}
      {activePoint && (
        <View style={styles.activeTooltipCard}>
          <View style={styles.tooltipHeader}>
            <Text style={styles.tooltipDate}>
              <AppIcon name="calendar-month-outline" /> {activePoint.dateStr || activePoint.label}
            </Text>
            <TouchableOpacity onPress={() => setSelectedIndex(null)}>
              <AppIcon name="close" style={styles.tooltipClose} standalone />
            </TouchableOpacity>
          </View>
          <View style={styles.tooltipBody}>
            <View style={styles.tooltipValueRow}>
              <View style={[styles.tooltipDot, { backgroundColor: primaryColor }]} />
              <Text style={styles.tooltipLabel}>Chỉ số chính:</Text>
              <Text style={styles.tooltipValueBold}>
                {activePoint.value} {unit}
              </Text>
            </View>
            {activePoint.secondaryValue !== undefined && (
              <View style={styles.tooltipValueRow}>
                <View style={[styles.tooltipDot, { backgroundColor: secondaryColor }]} />
                <Text style={styles.tooltipLabel}>Tâm trương:</Text>
                <Text style={styles.tooltipValueBold}>
                  {activePoint.secondaryValue} mmHg
                </Text>
              </View>
            )}
            <View style={styles.tooltipWarningBadge}>
              <Text style={styles.tooltipWarningText}>
                {activePoint.warningLevel === 'danger'
                  ? <><AppIcon name="alarm-light-outline" color="#DC2626" />{" Nguy cơ báo động y tế"}</>
                  : activePoint.warningLevel === 'warning'
                  ? <><AppIcon name="alert-outline" color="#D97706" />{" Vượt mức khuyến nghị"}</>
                  : <><AppIcon name="check-circle-outline" color="#16A34A" />{" Trong khoảng an toàn"}</>}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* SVG Canvas Area */}
      {data.length === 0 ? (
        <View style={styles.emptyChart}>
          <AppIcon name="trending-down" style={styles.emptyIcon} standalone />
          <Text style={styles.emptyText}>Chưa có đủ dữ liệu để vẽ biểu đồ xu hướng</Text>
          <Text style={styles.emptySubText}>Hãy nhập kết quả đo mới để bắt đầu theo dõi</Text>
        </View>
      ) : (
        <View style={styles.chartWrapper}>
          <Svg width={chartWidth} height={chartHeight}>
            <Defs>
              <LinearGradient id="primaryAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={primaryColor} stopOpacity="0.28" />
                <Stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
              </LinearGradient>
              <LinearGradient id="secondaryAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={secondaryColor} stopOpacity="0.2" />
                <Stop offset="100%" stopColor={secondaryColor} stopOpacity="0.01" />
              </LinearGradient>
            </Defs>

            {/* Target Range Shaded Area (Safe Zone) */}
            {resolvedTargetRange && (
              <G>
                {(() => {
                  const targetTop = getYCoord(resolvedTargetRange.max);
                  const targetBottom = getYCoord(resolvedTargetRange.min);
                  const h = Math.max(targetBottom - targetTop, 2);
                  return (
                    <G>
                      <Rect
                        x={paddingLeft}
                        y={targetTop}
                        width={plotWidth}
                        height={h}
                        fill="#10B981"
                        fillOpacity="0.10"
                        rx="4"
                      />
                      <Line
                        x1={paddingLeft}
                        y1={targetTop}
                        x2={paddingLeft + plotWidth}
                        y2={targetTop}
                        stroke="#10B981"
                        strokeDasharray="4,4"
                        strokeWidth="1.2"
                        strokeOpacity="0.8"
                      />
                      <Line
                        x1={paddingLeft}
                        y1={targetBottom}
                        x2={paddingLeft + plotWidth}
                        y2={targetBottom}
                        stroke="#10B981"
                        strokeDasharray="4,4"
                        strokeWidth="1.2"
                        strokeOpacity="0.8"
                      />
                    </G>
                  );
                })()}
              </G>
            )}

            {/* Horizontal Grid lines and Y labels */}
            {[0, 0.33, 0.66, 1].map((pct, idx) => {
              const yVal = Math.round(minY + pct * ySpan);
              const yPos = getYCoord(yVal);
              return (
                <G key={`grid-${idx}`}>
                  <Line
                    x1={paddingLeft}
                    y1={yPos}
                    x2={paddingLeft + plotWidth}
                    y2={yPos}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                    strokeDasharray="2,3"
                  />
                  <SvgText
                    x={paddingLeft - 6}
                    y={yPos + 3}
                    fill="#64748B"
                    fontSize="9"
                    fontWeight="500"
                    textAnchor="end"
                  >
                    {yVal}
                  </SvgText>
                </G>
              );
            })}

            {/* Render Line Chart */}
            {chartMode === 'line' ? (
              <G>
                {/* Primary Area Fill */}
                {primaryAreaSegments.map((areaD, idx) => (
                  <Path key={`area-${idx}`} d={areaD} fill="url(#primaryAreaGrad)" />
                ))}

                {/* Secondary Line (e.g. Diastolic) */}
                {secondaryLineSegments.map((segmentD, idx) => (
                  <Path
                    key={`secondary-line-${idx}`}
                    d={segmentD}
                    fill="none"
                    stroke={secondaryColor}
                    strokeWidth="2.2"
                    strokeDasharray="5,3"
                  />
                ))}

                {/* Primary Line */}
                {primaryLineSegments.map((segmentD, idx) => (
                  <Path
                    key={`primary-line-${idx}`}
                    d={segmentD}
                    fill="none"
                    stroke={primaryColor}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}

                {/* Active vertical crosshair */}
                {selectedIndex !== null && primaryPoints[selectedIndex] && (
                  <Line
                    x1={primaryPoints[selectedIndex].x}
                    y1={paddingTop}
                    x2={primaryPoints[selectedIndex].x}
                    y2={baselineBottom}
                    stroke="#0F766E"
                    strokeWidth="1.5"
                    strokeDasharray="3,3"
                  />
                )}

                {/* Data Points */}
                {data.map((d, i) => {
                  const pt = primaryPoints[i];
                  if (!pt || (typeof d.value !== 'number' && d.value !== null)) {
                    return null;
                  }

                  const isSelected = selectedIndex === i;
                  const isDanger = d.warningLevel === 'danger';
                  const isWarning = d.warningLevel === 'warning';
                  const dotColor = isDanger ? '#EF4444' : isWarning ? '#F59E0B' : primaryColor;

                  return (
                    <G key={`pt-${i}`} onPress={() => setSelectedIndex(i)}>
                      {/* Interactive Touch Target */}
                      <Circle
                        cx={pt.x}
                        cy={pt.y}
                        r="16"
                        fill="transparent"
                        onPress={() => setSelectedIndex(i)}
                      />
                      {/* Outer pulse ring for selected */}
                      {isSelected && (
                        <Circle
                          cx={pt.x}
                          cy={pt.y}
                          r="9"
                          fill={dotColor}
                          fillOpacity="0.25"
                        />
                      )}
                      {/* Data Point Dot */}
                      <Circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected ? 5.5 : 4}
                        fill="#FFFFFF"
                        stroke={dotColor}
                        strokeWidth={isSelected ? 3 : 2.5}
                      />
                      {/* Secondary point dot */}
                      {d.secondaryValue !== undefined && secondaryPoints[i] && (
                        <Circle
                          cx={secondaryPoints[i].x}
                          cy={secondaryPoints[i].y}
                          r="3"
                          fill="#FFFFFF"
                          stroke={secondaryColor}
                          strokeWidth="2"
                        />
                      )}
                    </G>
                  );
                })}
              </G>
            ) : (
              /* Render Bar Chart */
              <G>
                {movingAverageLineD && (
                  <G>
                    <Path
                      d={movingAverageLineD}
                      fill="none"
                      stroke={primaryColor}
                      strokeWidth="0.5"
                      strokeDasharray="6,4"
                      strokeOpacity="0.9"
                    />
                    <SvgText
                      x={paddingLeft + plotWidth - 4}
                      y={getYCoord(avgValue) - 6}
                      fill={primaryColor}
                      fontSize="9"
                      fontWeight="700"
                      textAnchor="end"
                    >
                      MA
                    </SvgText>
                  </G>
                )}

                {data.map((d, i) => {
                  const x = getXCoord(i);
                  if (d.value === null || typeof d.value !== 'number' || isNaN(d.value)) {
                    return null;
                  }
                  const y = getYCoord(d.value);
                  const barH = Math.max(baselineBottom - y, 4);
                  const barW = Math.min(Math.max(plotWidth / (data.length * 10), 3), 10);
                  const isSelected = selectedIndex === i;
                  const isDanger = d.warningLevel === 'danger';
                  const isWarning = d.warningLevel === 'warning';
                  const barFill = isDanger ? '#EF4444' : isWarning ? '#F59E0B' : primaryColor;

                  return (
                    <G key={`bar-${i}`} onPress={() => setSelectedIndex(i)}>
                      <Rect
                        x={x - barW / 2}
                        y={y}
                        width={barW}
                        height={barH}
                        rx="3"
                        fill={barFill}
                        fillOpacity={isSelected ? 1 : 0.82}
                        stroke={isSelected ? '#0F172A' : 'none'}
                        strokeWidth="1.2"
                      />
                      <SvgText
                        x={x}
                        y={y - 5}
                        fill="#334155"
                        fontSize="8"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        {d.value}
                      </SvgText>
                    </G>
                  );
                })}
              </G>
            )}

            {/* X Axis Labels */}
            {data.map((d, i) => {
              // Label thinning if too many data points
              const step = Math.ceil(data.length / 7);
              if (i % step !== 0 && i !== data.length - 1) return null;
              const x = getXCoord(i);
              return (
                <SvgText
                  key={`xlabel-${i}`}
                  x={x}
                  y={chartHeight - 10}
                  fill={selectedIndex === i ? '#0F766E' : '#64748B'}
                  fontSize="9.5"
                  fontWeight={selectedIndex === i ? '700' : '500'}
                  textAnchor="middle"
                >
                  {d.label}
                </SvgText>
              );
            })}
          </Svg>
        </View>
      )}

      {/* Legend & Guide footer */}
      <View style={styles.legendContainer}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: primaryColor }]} />
          <Text style={styles.legendText}>Chỉ số chính ({unit})</Text>
        </View>
        {data.some((d) => d.secondaryValue !== undefined) && (
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: secondaryColor }]} />
            <Text style={styles.legendText}>Tâm trương (mmHg)</Text>
          </View>
        )}
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, { backgroundColor: '#10B98133', borderColor: '#10B981' }]} />
          <Text style={styles.legendText}>Vùng chuẩn WHO</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginVertical: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  header: {
    marginBottom: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  targetBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0D9488',
    marginTop: 2,
  },
  headerRightWrap: {
    alignItems: 'flex-end',
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  rangeSelector: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
  },
  rangePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rangePillActive: {
    backgroundColor: '#0D9488',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 1,
  },
  rangeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  rangeTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
  },
  modeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  modeBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  modeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  modeTextActive: {
    fontWeight: '700',
    color: '#0F172A',
  },
  statsSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#EDF2F7',
  },
  statChip: {
    alignItems: 'center',
    flex: 1,
  },
  statDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  statLabel: {
    fontSize: 10,
    color: '#64748B',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  statUnit: {
    fontSize: 9,
    fontWeight: '500',
    color: '#64748B',
  },
  activeTooltipCard: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 10,
    marginVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  tooltipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 4,
    marginBottom: 6,
  },
  tooltipDate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  tooltipClose: {
    fontSize: 12,
    color: '#94A3B8',
    paddingHorizontal: 4,
  },
  tooltipBody: {
    gap: 4,
  },
  tooltipValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tooltipDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  tooltipLabel: {
    fontSize: 12,
    color: '#CBD5E1',
    marginRight: 6,
  },
  tooltipValueBold: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tooltipWarningBadge: {
    marginTop: 4,
    backgroundColor: '#1E293B',
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  tooltipWarningText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#38BDF8',
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  emptyChart: {
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  emptyIcon: {
    fontSize: 32,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  emptySubText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'center',
  },
  legendContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 5,
  },
  legendBox: {
    width: 12,
    height: 8,
    borderRadius: 2,
    borderWidth: 1,
    marginRight: 5,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
});
