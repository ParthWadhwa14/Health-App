import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme';

const LOGO_IMAGE = require('../../assets/icon.png');

export const AppLogo: React.FC<{ size?: number }> = ({ size = 42 }) => {
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
        },
      ]}
    >
      <Image
        source={LOGO_IMAGE}
        style={{ width: size, height: size, borderRadius: size * 0.3 }}
        resizeMode="cover"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
