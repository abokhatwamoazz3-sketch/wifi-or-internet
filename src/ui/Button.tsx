import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { space, type, useTheme } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  hint?: string;
  reduceMotion?: boolean;
}

/** A button that reacts on touch-down with a short spring, and has every state. */
export function Button({ label, onPress, kind = 'secondary', icon, disabled, hint, reduceMotion }: Props) {
  const t = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const [focused, setFocused] = useState(false);
  const to = (v: number) =>
    reduceMotion
      ? scale.setValue(1)
      : Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 0 }).start();

  const bg = kind === 'primary' ? t.accent : kind === 'danger' ? t.danger : kind === 'secondary' ? t.surface2 : 'transparent';
  const fg = kind === 'primary' ? t.onAccent : kind === 'danger' ? t.onDanger : kind === 'secondary' ? t.text : t.textDim;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.outer, focused && { borderColor: t.accentHi }]}
    >
      {({ pressed }) => (
        <Animated.View style={{ transform: [{ scale }], opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }}>
          <View
            style={[
              styles.inner,
              { backgroundColor: bg, borderColor: kind === 'secondary' ? t.border : 'transparent' },
              kind === 'primary' && pressed && { backgroundColor: t.accentDeep },
            ]}
          >
            {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
            <Text style={[type.headline, { color: fg }]}>{label}</Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: { borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  inner: {
    minHeight: 48,
    paddingHorizontal: space.l,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
});
