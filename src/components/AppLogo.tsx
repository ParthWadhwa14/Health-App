import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme';

const LOGO_IMAGE = require('../../assets/icon.png');

export const AppLogo: React.FC<{ size?: number; animated?: boolean }> = ({
  size = 44,
  animated = true,
}) => {
  const stride = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animated) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(stride, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(stride, {
          toValue: 0,
          duration: 260,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, stride]);

  const translateY = stride.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3.5],
  });

  const rotate = stride.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['-3deg', '4deg', '-3deg'],
  });

  const scaleX = stride.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.04],
  });

  return (
    <View
      style={[
        styles.outerRing,
        {
          width: size + 4,
          height: size + 4,
          borderRadius: (size + 4) * 0.32,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.wrap,
          {
            width: size,
            height: size,
            borderRadius: size * 0.28,
            transform: animated ? [{ translateY }, { rotate }, { scaleX }] : [],
          },
        ]}
      >
        <Image
          source={LOGO_IMAGE}
          style={{ width: size, height: size, borderRadius: size * 0.28 }}
          resizeMode="cover"
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerRing: {
    backgroundColor: colors.tealSoft,
    borderWidth: 1.5,
    borderColor: colors.tealLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  wrap: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
