import { Platform } from 'react-native';

export const colors = {
  // Warm airy light canvas (inspired by reference)
  bg: '#F6F5F0',
  bgAccent: '#EEF6F3',
  surface: '#FFFFFF',
  surfaceSoft: '#F9F8F4',
  surfaceElevated: '#F2F1EC',
  border: '#ECEAE2',

  // Typography
  text: '#161A1D',
  textSecondary: '#64707D',
  textMuted: '#94A0AD',

  // Brand accents
  teal: '#2A9D8F',
  tealLight: '#3BB5A5',
  tealSoft: '#E3F5F2',

  coral: '#F48469',
  coralSoft: '#FDECE7',

  lime: '#B8F041',
  limeSoft: '#F1FBD9',

  ink: '#161A1D',

  amber: '#F2A93B',
  amberSoft: '#FEF4E1',

  violet: '#7C6CEB',
  violetSoft: '#EFEBFD',

  rose: '#E85D75',
  roseSoft: '#FCE8EC',

  blue: '#4A90E2',
  blueSoft: '#E8F2FC',
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 28,
  full: 999,
};

export const cardShadow = Platform.select({
  web: {
    boxShadow: '0px 8px 24px rgba(22, 26, 29, 0.05)',
  } as any,
  default: {
    shadowColor: '#161A1D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
});
